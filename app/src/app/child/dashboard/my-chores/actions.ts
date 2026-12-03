"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { checkChorePhoto } from "@/lib/photoCheck";
import { createServiceClient } from "@/lib/supabase/service";
import { getChildSession } from "@/lib/childSession";
import { notifyAllParents } from "@/lib/notifications";
import { isLiveCaptureFile } from "@/lib/liveCapture";

export async function submitChoreProof(_prevState: unknown, formData: FormData) {
  const assignmentId = String(formData.get("assignmentId") || "");
  const photo = formData.get("photo") as File | null;

  if (!assignmentId) {
    return { error: "Missing chore." };
  }

  const session = await getChildSession();
  if (!session) {
    return { error: "Your session has expired. Please log in again." };
  }

  const supabase = createServiceClient();

  const { data: assignment } = await supabase
    .from("chore_assignments")
    .select(
      "id, child_id, status, chore_instances ( chores ( name, info, photo_guidance, family_id, requires_proof ) )"
    )
    .eq("id", assignmentId)
    .maybeSingle();

  const instance = Array.isArray(assignment?.chore_instances)
    ? assignment.chore_instances[0]
    : assignment?.chore_instances;
  const chore = Array.isArray(instance?.chores) ? instance.chores[0] : instance?.chores;

  if (!assignment || assignment.child_id !== session.childId || chore?.family_id !== session.familyId) {
    return { error: "Chore not found." };
  }
  if (!["assigned", "accepted", "incomplete"].includes(assignment.status)) {
    return { error: "This chore can't be submitted right now." };
  }
  if (chore?.requires_proof && (!photo || photo.size === 0)) {
    return { error: "This chore requires a photo before you can submit it." };
  }
  // Proof must come from the in-app live camera (LiveCameraCapture) — a
  // photo picked from the gallery/file picker is rejected.
  if (photo && photo.size > 0 && !isLiveCaptureFile(photo)) {
    return { error: "Please take the photo with the in-app camera." };
  }

  let proofPhotoUrl: string | null = null;
  let photoBuffer: Buffer | null = null;
  if (photo && photo.size > 0) {
    const ext = "jpg";
    const path = `${session.familyId}/${assignmentId}-${Date.now()}.${ext}`;
    const buffer = Buffer.from(await photo.arrayBuffer());
    photoBuffer = buffer;
    const { error: uploadError } = await supabase.storage
      .from("chore-proofs")
      .upload(path, buffer, { contentType: photo.type });
    if (uploadError) {
      return { error: `Could not upload photo: ${uploadError.message}` };
    }
    proofPhotoUrl = path;
  }

  const { error } = await supabase
    .from("chore_assignments")
    .update({
      status: "unverified",
      proof_photo_url: proofPhotoUrl,
      submitted_at: new Date().toISOString(),
      incomplete_reason: null,
      // A resubmission starts fresh — clear any verdict from the old photo.
      ai_verdict: null,
      ai_reason: null,
      ai_checked_at: null,
    })
    .eq("id", assignmentId);

  if (error) {
    return { error: error.message };
  }

  // Suggest-only AI check of the proof photo, run via after() so the child's
  // submission returns immediately and the function isn't frozen mid-request
  // (same reason as chore embeddings). Failure/no API key just means no
  // suggestion shows up for the parent.
  if (photoBuffer) {
    const imageBase64 = photoBuffer.toString("base64");
    const choreName = chore?.name ?? "Chore";
    const choreInfo = chore?.info ?? null;
    const photoGuidance = chore?.photo_guidance ?? null;
    after(async () => {
      const result = await checkChorePhoto({
        imageBase64,
        mediaType: "image/jpeg",
        choreName,
        choreInfo,
        photoGuidance,
      });
      if (!result) return;
      await supabase
        .from("chore_assignments")
        .update({
          ai_verdict: result.verdict,
          ai_reason: result.reason,
          ai_checked_at: new Date().toISOString(),
        })
        .eq("id", assignmentId)
        .eq("status", "unverified");
    });
  }

  await supabase
    .from("chore_status_events")
    .insert({ chore_assignment_id: assignmentId, event_type: "submitted" });

  await notifyAllParents(supabase, {
    familyId: session.familyId,
    action: "chore_completion",
    message: `${session.nickname} submitted a chore for review: ${chore?.name ?? "Chore"}.`,
    link: "/parent/dashboard/validate",
  });

  revalidatePath("/child/dashboard/my-chores");
  return { success: true };
}
