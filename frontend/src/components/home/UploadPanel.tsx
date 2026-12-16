"use client";

import { useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, uploadVideo } from "@/lib/api";

const ALLOWED_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".mkv",
  ".webm",
  ".avi",
  ".m4v",
] as const;

const MAX_BYTES = 200 * 1024 * 1024; // 200 MB

function validateFileClient(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasValidExt) {
    return `Unsupported file extension. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`;
  }
  if (file.size > MAX_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File is ${sizeMb} MB, which exceeds the 200 MB limit.`;
  }
  return null;
}

export function UploadPanel() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    setSelectedFile(file);

    const clientError = validateFileClient(file);
    if (clientError) {
      setError(clientError);
      return;
    }

    setUploading(true);
    try {
      const { job_id } = await uploadVideo(file);
      router.push(`/jobs/${encodeURIComponent(job_id)}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Upload failed.");
      }
      setUploading(false);
    }
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = "";
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface-1 p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-text">Upload video</h2>
        <span className="font-mono text-xs text-text-muted tabular-nums">
          max 200 MB
        </span>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Select or drop a video file to analyse"
        onClick={() => !uploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex min-h-[168px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius)] border border-dashed px-4 py-6 text-center transition-colors ${
          dragging
            ? "border-accent bg-accent-dim"
            : "border-border bg-surface-2 hover:border-text-muted"
        } ${uploading ? "cursor-wait opacity-70" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(",")}
          onChange={onInputChange}
          disabled={uploading}
          className="hidden"
        />

        {uploading && selectedFile ? (
          <div className="flex flex-col items-center gap-1">
            <span className="text-sm font-medium text-text">
              Uploading {selectedFile.name}
            </span>
            <span className="font-mono text-xs text-text-muted tabular-nums">
              {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
            </span>
          </div>
        ) : (
          <>
            <span className="text-sm font-medium text-text">
              Drop a video file here, or click to browse
            </span>
            <span className="font-mono text-xs text-text-muted">
              {ALLOWED_EXTENSIONS.join("  ")}
            </span>
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius)] border border-danger bg-surface-2 px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      )}
    </section>
  );
}
