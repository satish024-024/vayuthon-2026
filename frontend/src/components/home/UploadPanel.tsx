"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { useRouter } from "next/navigation";
import { API_BASE, ApiError } from "@/lib/api";

const ALLOWED_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".mkv",
  ".webm",
  ".avi",
  ".m4v",
] as const;

const MAX_BYTES = 200 * 1024 * 1024; // 200 MB

interface UploadProgress {
  loaded: number;
  total: number;
}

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

function fileExtBadge(filename: string): string {
  const dot = filename.lastIndexOf(".");
  if (dot < 0) return "VID";
  return filename.slice(dot + 1).toUpperCase().slice(0, 4) || "VID";
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseXhrError(xhr: XMLHttpRequest): string {
  const text = xhr.responseText;
  if (text) {
    try {
      const json = JSON.parse(text) as { detail?: unknown; message?: unknown };
      if (typeof json.detail === "string") return json.detail;
      if (typeof json.message === "string") return json.message;
    } catch {
      // plain text fallback
    }
    return text;
  }
  return xhr.statusText || `HTTP ${xhr.status}`;
}

function uploadVideoWithProgress(
  file: File,
  onProgress: (progress: UploadProgress) => void
): Promise<{ job_id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("video", file);

    xhr.open("POST", `${API_BASE}/jobs`);

    xhr.upload.addEventListener("progress", (event) => {
      const total = event.lengthComputable && event.total > 0 ? event.total : file.size;
      onProgress({
        loaded: Math.min(event.loaded, total),
        total,
      });
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { job_id?: unknown };
          if (typeof parsed.job_id === "string" && parsed.job_id.length > 0) {
            resolve({ job_id: parsed.job_id });
            return;
          }
          reject(new ApiError(xhr.status, "Backend response omitted job_id."));
        } catch {
          reject(new ApiError(xhr.status, "Invalid JSON response from backend."));
        }
        return;
      }
      reject(new ApiError(xhr.status, parseXhrError(xhr)));
    });

    xhr.addEventListener("error", () => {
      reject(new ApiError(0, "Network error while uploading video."));
    });

    xhr.addEventListener("abort", () => {
      reject(new ApiError(0, "Upload was cancelled."));
    });

    xhr.send(form);
  });
}

export function UploadPanel() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    setSelectedFile(file);
    setProgress({ loaded: 0, total: file.size });

    const clientError = validateFileClient(file);
    if (clientError) {
      setError(clientError);
      setProgress(null);
      return;
    }

    setUploading(true);
    try {
      const { job_id } = await uploadVideoWithProgress(file, (next) => {
        setProgress(next);
      });
      setProgress({ loaded: file.size, total: file.size });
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

  function onDragEnter(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (!uploading) {
      setDragging(true);
    }
  }

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!uploading && !dragging) {
      setDragging(true);
    }
  }

  function onDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  }

  const ratio =
    progress && progress.total > 0
      ? Math.max(0, Math.min(1, progress.loaded / progress.total))
      : 0;
  const uploadCompleteAwaitingServer =
    uploading && progress !== null && progress.total > 0 && progress.loaded >= progress.total;

  return (
    <section aria-labelledby="upload-heading" className="flex flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="upload-heading" className="type-title text-text">
          Upload a video
        </h2>
        <span className="type-mono rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] text-text-secondary">
          max 200 MB
        </span>
      </div>

      <div
        role="button"
        tabIndex={uploading ? -1 : 0}
        aria-disabled={uploading}
        aria-label="Select or drop a video file to analyse"
        onClick={() => !uploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`group relative flex min-h-[208px] cursor-pointer flex-col items-center justify-center rounded-[24px] border px-6 py-8 text-center transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[var(--ease-out)] motion-reduce:transform-none motion-reduce:transition-none ${
          dragging
            ? "scale-[1.015] border-coral bg-tint-peach shadow-[0_0_0_5px_var(--accent-ring)]"
            : uploading
              ? "cursor-wait border-[var(--border)] bg-surface-1 shadow-warm"
              : "border-dashed border-[var(--border)] bg-surface-1 hover:border-sky hover:bg-tint-sky/35 shadow-warm"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(",")}
          onChange={onInputChange}
          disabled={uploading}
          className="hidden"
        />

        {selectedFile && (uploading || error) ? (
          <div className="flex w-full max-w-md flex-col gap-3 text-left">
            <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--hairline)] bg-surface-2/80 px-3.5 py-2.5 transition-all duration-200 ease-[var(--ease-out)] motion-reduce:transition-none">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-9 shrink-0 items-center justify-center rounded-[10px] font-mono text-[10.5px] font-semibold ${
                    error
                      ? "bg-tint-peach text-danger"
                      : "bg-tint-sky text-sky-ink"
                  }`}
                >
                  {fileExtBadge(selectedFile.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-text">
                    {selectedFile.name}
                  </p>
                  <p className="type-mono text-[11px] text-text-secondary">
                    {progress && uploading
                      ? `${formatMegabytes(progress.loaded)} / ${formatMegabytes(progress.total)}`
                      : formatMegabytes(selectedFile.size)}
                  </p>
                </div>
              </div>

              <span className="type-mono shrink-0 text-[11px] font-medium text-text-secondary">
                {error
                  ? "failed"
                  : uploadCompleteAwaitingServer
                    ? "queued"
                    : `${formatMegabytes(progress?.loaded ?? 0)}`}
              </span>
            </div>

            {uploading && progress ? (
              <div className="flex flex-col gap-1.5">
                <div
                  role="progressbar"
                  aria-label="Upload bytes progress"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.loaded}
                  className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
                >
                  <div
                    className="h-full rounded-full bg-coral transition-[width] duration-150 ease-out motion-reduce:transition-none"
                    style={{ width: `${(ratio * 100).toFixed(1)}%` }}
                  />
                </div>
                <p className="text-[12px] text-text-secondary">
                  {uploadCompleteAwaitingServer
                    ? "Bytes received — creating analysis job…"
                    : "Uploading video bytes to local backend…"}
                </p>
              </div>
            ) : (
              <p className="text-center text-[12px] text-text-secondary">
                Click or drop another file to try again
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div
              aria-hidden="true"
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition-all duration-200 motion-reduce:transition-none ${
                dragging
                  ? "-translate-y-1 border-coral bg-coral text-surface-1"
                  : "border-[var(--hairline)] bg-tint-sky text-sky-ink group-hover:-translate-y-0.5 group-hover:bg-sky group-hover:text-surface-1"
              }`}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 18 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 12V3.5" />
                <path d="M5.5 7 9 3.5 12.5 7" />
                <path d="M3 13.5v.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-.5" />
              </svg>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[14.5px] font-medium text-text">
                {dragging
                  ? "Release to upload video"
                  : "Drop a video file here, or click to browse"}
              </span>
              <span className="type-mono text-[11px] text-text-muted">
                {ALLOWED_EXTENSIONS.join("  ")}
              </span>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[12px] border border-danger/40 bg-tint-peach px-3.5 py-2.5 text-[12.5px] text-danger"
        >
          {error}
        </div>
      )}
    </section>
  );
}
