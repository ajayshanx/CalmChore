"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIVE_CAPTURE_PREFIX } from "@/lib/liveCapture";

const MAX_WIDTH = 1600;
const JPEG_QUALITY = 0.8;

// In-page camera: opens the device camera via getUserMedia and only ever
// produces a frame captured right now. There is deliberately no file picker
// and no gallery fallback — a plain <input type="file" capture> is only a
// browser hint and, on many phones, still offers the photo library.
// The captured frame is attached to a hidden file input so it posts with the
// surrounding <form> under `name` exactly like the old input did.
// Shown when a chore has no parent-written guidance. Aimed at photos that can
// actually be checked: the finished result, not evidence of effort.
const GENERIC_TIPS = [
  "Show the finished result, not just the tools.",
  "Get the whole area in the frame.",
  "Use good light.",
  "Keep faces out of the picture.",
];

export default function LiveCameraCapture({
  name = "photo",
  label,
  guidance,
}: {
  name?: string;
  label: string;
  // What this chore's photo should show (chores.photo_guidance). Shown after
  // the photo is taken, before the child confirms it.
  guidance?: string | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // The photo only attaches to the form once the child taps "Use this photo".
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Attach the stream once the <video> is actually mounted, then play it
  // when its metadata is ready (calling play() earlier can leave it black).
  useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    const start = () => {
      void video.play().catch(() => {
        setError("Couldn't start the camera preview. Tap Cancel and try again.");
      });
    };
    if (video.readyState >= 1) {
      start();
    } else {
      video.addEventListener("loadedmetadata", start, { once: true });
    }
    return () => {
      video.removeEventListener("loadedmetadata", start);
    };
  }, [open]);

  async function openCamera() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This device or browser can't open the camera here.");
      return;
    }
    setStarting(true);
    try {
      // Ask for 720p rather than the device default (often 4K), which starts
      // noticeably faster and is plenty for a proof photo (output is capped
      // at 1600px wide anyway).
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setStarting(false);
      // The <video> doesn't exist until this renders; the effect below
      // attaches the stream once it does (attaching here raced the render,
      // which left the preview black on the first open).
      setOpen(true);
    } catch {
      setStarting(false);
      setError("Camera access was blocked. Allow camera permission for this app and try again.");
    }
  }

  function capture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) {
      setError("Camera isn't ready yet — try again in a second.");
      return;
    }
    const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Couldn't capture the photo. Please try again.");
          return;
        }
        const file = new File([blob], `${LIVE_CAPTURE_PREFIX}${Date.now()}.jpg`, { type: "image/jpeg" });
        setPendingFile(file);
        setConfirmed(false);
        setPreviewUrl(URL.createObjectURL(blob));
        stopStream();
        setOpen(false);
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  }

  function cancelCamera() {
    stopStream();
    setOpen(false);
  }

  function usePhoto() {
    if (!pendingFile || !inputRef.current) return;
    const dt = new DataTransfer();
    dt.items.add(pendingFile);
    inputRef.current.files = dt.files;
    setConfirmed(true);
  }

  function retake() {
    if (inputRef.current) inputRef.current.value = "";
    setPendingFile(null);
    setConfirmed(false);
    setPreviewUrl(null);
    void openCamera();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-calm-text/70">{label}</span>

      {/* Holds the captured frame so it posts with the parent <form>. Hidden
          and never user-clickable — there is no way to pick a file here. */}
      <input ref={inputRef} type="file" name={name} className="hidden" tabIndex={-1} aria-hidden="true" />
      <canvas ref={canvasRef} className="hidden" />

      {open && (
        <div className="flex flex-col gap-2">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full rounded-lg bg-black"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={capture}
              className="rounded-xl bg-calm-green px-4 py-2 text-sm font-medium text-white"
            >
              Take photo
            </button>
            <button type="button" onClick={cancelCamera} className="text-sm text-calm-text/60 underline">
              Cancel
            </button>
          </div>
        </div>
      )}

      {!open && previewUrl && (
        <div className="flex flex-col gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Captured proof" className="w-full rounded-lg" />

          <div className="rounded-lg bg-calm-greenLight px-3 py-2 text-sm text-calm-text/80">
            {guidance?.trim() ? (
              <>
                <p className="font-medium text-calm-green">Does your photo show this?</p>
                <p>{guidance.trim()}</p>
              </>
            ) : (
              <>
                <p className="font-medium text-calm-green">Check your photo:</p>
                <ul className="list-disc pl-5">
                  {GENERIC_TIPS.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {confirmed ? (
            <p className="text-sm font-medium text-emerald-700">✓ Photo attached</p>
          ) : (
            <p className="text-xs text-calm-text/60">Tap &ldquo;Use this photo&rdquo; to attach it.</p>
          )}
          <div className="flex items-center gap-3">
            {!confirmed && (
              <button
                type="button"
                onClick={usePhoto}
                className="rounded-xl bg-calm-green px-4 py-2 text-sm font-medium text-white"
              >
                Use this photo
              </button>
            )}
            <button type="button" onClick={retake} className="text-sm text-calm-text/60 underline">
              Retake
            </button>
          </div>
        </div>
      )}

      {!open && !previewUrl && (
        <button
          type="button"
          onClick={openCamera}
          disabled={starting}
          className="self-start rounded-xl border border-calm-green px-4 py-2 text-sm font-medium text-calm-green disabled:opacity-60"
        >
          {starting ? "Starting camera…" : "Open camera"}
        </button>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
