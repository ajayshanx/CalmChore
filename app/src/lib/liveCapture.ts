// Shared by the in-page camera (client) and the submit action (server) —
// kept in a plain module because a constant exported from a "use client"
// file can't be read as a value from server code.
export const LIVE_CAPTURE_PREFIX = "live-capture-";
export const MAX_PROOF_PHOTO_BYTES = 8 * 1024 * 1024;

// True only for a file produced by LiveCameraCapture: a JPEG with its
// generated name. This rejects the ordinary gallery/file-picker path (which
// yields original names and HEIC/PNG types). It's a guard against that path,
// not a cryptographic proof — the canvas re-encode also strips EXIF, so
// capture time can't be verified server-side.
export function isLiveCaptureFile(file: File): boolean {
  return (
    file.type === "image/jpeg" &&
    file.name.startsWith(LIVE_CAPTURE_PREFIX) &&
    file.size > 0 &&
    file.size <= MAX_PROOF_PHOTO_BYTES
  );
}
