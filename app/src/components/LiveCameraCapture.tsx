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
export default function LiveCameraCapture({
  name = "photo",
  label,
}: {
  name?: string;
  label: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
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
      setOpen(true);
      // The <video> mounts on the next render; attach the stream then.
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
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
        if (inputRef.current) {
          const dt = new DataTransfer();
          dt.items.add(file);
          inputRef.current.files = dt.files;
        }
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

  function retake() {
    if (inputRef.current) inputRef.current.value = "";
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
          <button type="button" onClick={retake} className="self-start text-sm text-calm-text/60 underline">
            Retake
          </button>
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
