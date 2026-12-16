"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_BASE, ApiError, getJobStatus } from "@/lib/api";
import {
  ALL_STIMULUS_EXTENSIONS,
  decodeAudioWaveformBars,
  extractVideoFirstFrame,
  formatBytes,
  formatEtaSeconds,
  validateStimulusFile,
} from "@/lib/stimulus";
import type { JobStatus, StimulusKind } from "@/lib/types";

type QueueState =
  | "queued"
  | "uploading"
  | "processing"
  | "completed"
  | "failed";

interface QueueRow {
  id: string;
  file: File;
  kind: StimulusKind | null;
  previewUrl: string | null;
  waveformBars: number[] | null;
  audioDurationS: number | null;
  loaded: number;
  total: number;
  bytesPerSec: number | null;
  etaSeconds: number | null;
  state: QueueState;
  backendStatus: JobStatus | null;
  neuralStatus: "completed" | "unavailable" | "failed" | null;
  jobId: string | null;
  error: string | null;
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

function uploadStimulusWithProgress(
  file: File,
  onProgress: (loaded: number, total: number) => void
): Promise<{ job_id: string; stimulus_kind?: StimulusKind }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("video", file);

    xhr.open("POST", `${API_BASE}/jobs`);

    xhr.upload.addEventListener("progress", (event) => {
      const total =
        event.lengthComputable && event.total > 0 ? event.total : file.size;
      onProgress(Math.min(event.loaded, total), total);
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            job_id?: unknown;
            stimulus_kind?: unknown;
          };
          if (typeof parsed.job_id === "string" && parsed.job_id.length > 0) {
            resolve({
              job_id: parsed.job_id,
              stimulus_kind:
                parsed.stimulus_kind === "video" ||
                parsed.stimulus_kind === "audio" ||
                parsed.stimulus_kind === "image"
                  ? parsed.stimulus_kind
                  : undefined,
            });
            return;
          }
          reject(new ApiError(xhr.status, "Backend response omitted job_id."));
        } catch {
          reject(
            new ApiError(xhr.status, "Invalid JSON response from backend.")
          );
        }
        return;
      }
      reject(new ApiError(xhr.status, parseXhrError(xhr)));
    });

    xhr.addEventListener("error", () => {
      reject(new ApiError(0, "Network error while uploading stimulus."));
    });

    xhr.addEventListener("abort", () => {
      reject(new ApiError(0, "Upload was cancelled."));
    });

    xhr.send(form);
  });
}

function DoneCheckSvg() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-ok"
    >
      <path
        d="M2.5 7.4 5.5 10.4 11.5 3.6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="cutwise-upload-check"
      />
    </svg>
  );
}

function AudioWaveformPreview({
  bars,
  playing,
  onTogglePlay,
}: {
  bars: number[] | null;
  playing: boolean;
  onTogglePlay: () => void;
}) {
  return (
    <div className="flex h-9 w-24 shrink-0 items-center gap-1.5 px-1">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onTogglePlay();
        }}
        aria-label={playing ? "Pause audio preview" : "Play audio preview"}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-surface-1 text-text transition-colors hover:border-coral hover:text-coral"
      >
        {playing ? (
          <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true">
            <rect x="1" y="1" width="2" height="6" />
            <rect x="5" y="1" width="2" height="6" />
          </svg>
        ) : (
          <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true">
            <path d="M2 1.2 7 4 2 6.8V1.2Z" />
          </svg>
        )}
      </button>

      {bars && bars.length > 0 ? (
        <div
          aria-hidden="true"
          className="flex h-7 flex-1 items-center gap-[1.5px]"
        >
          {bars.slice(0, 16).map((amp, i) => (
            <span
              key={i}
              style={{
                height: `${Math.round(amp * 100)}%`,
                animationDelay: `${(i % 6) * 90}ms`,
              }}
              className={`w-[2px] rounded-full transition-colors ${
                playing ? "cutwise-wave-bar bg-coral" : "bg-text-secondary/55"
              }`}
            />
          ))}
        </div>
      ) : (
        <span className="font-mono text-[10px] text-text-muted">audio</span>
      )}
    </div>
  );
}

function RowThumbnail({
  row,
  playingAudioId,
  onToggleAudio,
}: {
  row: QueueRow;
  playingAudioId: string | null;
  onToggleAudio: (row: QueueRow) => void;
}) {
  if (row.kind === "audio") {
    return (
      <AudioWaveformPreview
        bars={row.waveformBars}
        playing={playingAudioId === row.id}
        onTogglePlay={() => onToggleAudio(row)}
      />
    );
  }

  if (row.previewUrl) {
    return (
      // Local blob preview URL rendered from dropped video frame canvas or image file
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={row.previewUrl}
        alt=""
        className="h-9 w-14 shrink-0 rounded-[6px] border border-[var(--hairline)] object-cover"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-14 shrink-0 items-center justify-center rounded-[6px] border border-[var(--hairline)] bg-surface-2/70 font-mono text-[10px] uppercase text-text-muted"
    >
      {row.kind ?? "file"}
    </span>
  );
}

function laneSummary(row: QueueRow): string {
  if (row.kind === "image") return "converted still stimulus (ffmpeg 2s silent mp4)";
  if (row.kind === "audio") return "audio-only · waveform preview · neural unavailable";
  if (row.kind === "video") return "video · full shot + neural import path";
  return "unsupported stimulus";
}

function formatProcessingStatusText(row: QueueRow): string {
  if (row.state === "uploading") {
    const pct = row.total > 0 ? Math.round((row.loaded / row.total) * 100) : 0;
    return `Stage: Upload (${pct}%) -> Shots -> Neural -> Experiments`;
  }
  if (row.state === "processing") {
    const step =
      row.backendStatus === "validating"
        ? row.kind === "image"
          ? "converting still via ffmpeg"
          : "validating container"
        : row.backendStatus === "analysing_shots"
          ? "detecting shot boundaries"
          : row.backendStatus ?? "preparing media";
    return `Stage: Upload done -> Shots (${step}) -> Neural -> Experiments`;
  }
  if (row.state === "completed") {
    if (row.kind === "audio") {
      return "Stage: Upload done · Shots unavailable (audio-only) · Neural unavailable for audio-only";
    }
    if (row.kind === "image") {
      return "Stage: Upload done -> Converted still processed -> Opening workspace";
    }
    return "Stage: Upload done -> Shots ready -> Opening workspace";
  }
  if (row.state === "failed") {
    return `Stage: Stopped (${row.error ?? "upload failed"})`;
  }
  return "Stage: Queued for upload";
}

export function UploadPanel({
  sampleJobId,
  onJobCompleted,
}: {
  sampleJobId: string | null;
  onJobCompleted?: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const previewUrlsRef = useRef<string[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);

  const [dragging, setDragging] = useState(false);
  const [dragCount, setDragCount] = useState(1);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const updateRow = useCallback(
    (id: string, patch: Partial<QueueRow> | ((prev: QueueRow) => QueueRow)) => {
      setQueue((prev) =>
        prev.map((row) =>
          row.id === id
            ? typeof patch === "function"
              ? patch(row)
              : { ...row, ...patch }
            : row
        )
      );
    },
    []
  );

  const pollJobUntilDone = useCallback(
    (rowId: string, jobId: string, kind: StimulusKind | null) => {
      let stopped = false;

      async function tick() {
        if (stopped) return;
        try {
          const st = await getJobStatus(jobId);
          if (stopped) return;

          if (st.status === "completed") {
            updateRow(rowId, (prev) => ({
              ...prev,
              state: "completed",
              backendStatus: st.status,
              neuralStatus: st.neural_status ?? "unavailable",
              loaded: prev.total,
            }));
            onJobCompleted?.();
            if (kind === "video" || kind === "image") {
              navTimerRef.current = window.setTimeout(() => {
                router.push(`/jobs/${encodeURIComponent(jobId)}`);
              }, 850);
            }
            return;
          }

          if (st.status === "failed") {
            const firstErr = st.stage_errors?.[0]?.error;
            updateRow(rowId, {
              state: "failed",
              backendStatus: "failed",
              error: firstErr || "Backend pipeline failed.",
            });
            onJobCompleted?.();
            return;
          }

          updateRow(rowId, {
            state: "processing",
            backendStatus: st.status,
            neuralStatus: st.neural_status ?? null,
          });
          pollTimerRef.current = window.setTimeout(tick, 900);
        } catch {
          if (!stopped) {
            pollTimerRef.current = window.setTimeout(tick, 1400);
          }
        }
      }

      void tick();
      return () => {
        stopped = true;
      };
    },
    [onJobCompleted, router, updateRow]
  );

  const startUploadRow = useCallback(
    async (row: QueueRow) => {
      if (!row.kind) return;
      const startedAt = performance.now();
      setActiveId(row.id);
      updateRow(row.id, {
        state: "uploading",
        loaded: 0,
        total: row.file.size,
        bytesPerSec: null,
        etaSeconds: null,
        error: null,
      });

      try {
        const res = await uploadStimulusWithProgress(
          row.file,
          (loaded, total) => {
            const elapsedS = Math.max(0.15, (performance.now() - startedAt) / 1000);
            const rate = loaded / elapsedS;
            const remaining = Math.max(0, total - loaded);
            const eta = rate > 0 ? remaining / rate : null;
            updateRow(row.id, {
              loaded,
              total,
              bytesPerSec: rate,
              etaSeconds: eta,
            });
          }
        );
        updateRow(row.id, {
          state: "processing",
          jobId: res.job_id,
          backendStatus: "queued",
          loaded: row.file.size,
          total: row.file.size,
          etaSeconds: 0,
        });
        pollJobUntilDone(row.id, res.job_id, res.stimulus_kind ?? row.kind);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Upload failed.";
        updateRow(row.id, { state: "failed", error: msg });
      }
    },
    [pollJobUntilDone, updateRow]
  );

  const enqueueFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const built: QueueRow[] = files.map((file, idx) => {
        const check = validateStimulusFile(file);
        const rowId = `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
        let previewUrl: string | null = null;
        if (check.kind === "image" && !check.error) {
          previewUrl = URL.createObjectURL(file);
          previewUrlsRef.current.push(previewUrl);
        }

        return {
          id: rowId,
          file,
          kind: check.kind,
          previewUrl,
          waveformBars: null,
          audioDurationS: null,
          loaded: 0,
          total: Math.max(1, file.size),
          bytesPerSec: null,
          etaSeconds: null,
          state: check.error ? "failed" : "queued",
          backendStatus: null,
          neuralStatus: null,
          jobId: null,
          error: check.error,
        };
      });

      setQueue((prev) => [...built, ...prev].slice(0, 6));

      for (const row of built) {
        if (row.kind === "video" && !row.error) {
          void extractVideoFirstFrame(row.file).then((thumb) => {
            if (thumb) updateRow(row.id, { previewUrl: thumb });
          });
        } else if (row.kind === "audio" && !row.error) {
          void decodeAudioWaveformBars(row.file).then(({ bars, durationS }) => {
            updateRow(row.id, {
              waveformBars: bars,
              audioDurationS: durationS,
            });
          });
        }
      }

      const firstValid = built.find((r) => !r.error && r.kind !== null);
      if (firstValid) {
        void startUploadRow(firstValid);
      } else if (built[0]) {
        setActiveId(built[0].id);
      }
    },
    [startUploadRow, updateRow]
  );

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files.length > 0) {
      enqueueFiles(e.target.files);
    }
    e.target.value = "";
  }

  function countDraggedFiles(e: DragEvent<HTMLLabelElement>): number {
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      const fileItems = Array.from(e.dataTransfer.items).filter(
        (it) => it.kind === "file"
      );
      if (fileItems.length > 0) return fileItems.length;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      return e.dataTransfer.files.length;
    }
    return 1;
  }

  function onDragEnter(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragCount(countDraggedFiles(e));
    setDragging(true);
  }

  function onDragOver(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!dragging) setDragging(true);
  }

  function onDragLeave(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      enqueueFiles(e.dataTransfer.files);
    }
  }

  function toggleAudioPreview(row: QueueRow) {
    if (playingAudioId === row.id) {
      audioElRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }

    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    const url = URL.createObjectURL(row.file);
    previewUrlsRef.current.push(url);
    const el = new Audio(url);
    audioElRef.current = el;
    el.onended = () => setPlayingAudioId(null);
    void el.play().catch(() => setPlayingAudioId(null));
    setPlayingAudioId(row.id);
  }

  function removeRow(id: string) {
    if (playingAudioId === id && audioElRef.current) {
      audioElRef.current.pause();
      setPlayingAudioId(null);
    }
    setQueue((prev) => prev.filter((r) => r.id !== id));
    if (activeId === id) {
      setActiveId(null);
    }
  }

  const activeRow = queue.find((r) => r.id === activeId) ?? queue[0] ?? null;
  const statusLine = useMemo(
    () => (activeRow ? formatProcessingStatusText(activeRow) : null),
    [activeRow]
  );

  return (
    <section aria-labelledby="upload-heading" className="w-full">
      <style>{`
        @keyframes cutwiseRowEnter {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes cutwiseCheckDraw {
          from { stroke-dashoffset: 18; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes cutwiseWaveBar {
          0%, 100% { transform: scaleY(0.7); }
          50% { transform: scaleY(1.15); }
        }
        .cutwise-row-enter {
          animation: cutwiseRowEnter 220ms var(--ease-out) both;
        }
        .cutwise-upload-check {
          stroke-dasharray: 18;
          stroke-dashoffset: 0;
          animation: cutwiseCheckDraw 240ms var(--ease-out) both;
        }
        .cutwise-wave-bar {
          transform-origin: center;
          animation: cutwiseWaveBar 650ms ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-row-enter,
          .cutwise-upload-check,
          .cutwise-wave-bar {
            animation: none !important;
          }
        }
      `}</style>

      <h2 id="upload-heading" className="sr-only">
        Upload stimulus
      </h2>

      {/* Full-width 16:9 stage over exact mockup artwork background */}
      <div className="w-full bg-[#FBF5EC]">
        <div
          role="region"
          aria-label="CUTWISE upload stage: drag and drop video, audio, or still image stimuli for shot analysis and predicted fMRI responses"
          className="relative mx-auto aspect-[1672/941] w-full max-w-[1440px] bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/upload-bg.png')" }}
        >
          {/* Open sample workspace transparent overlay pill */}
          {sampleJobId ? (
            <Link
              href={`/jobs/${encodeURIComponent(sampleJobId)}`}
              aria-label="Open sample workspace"
              style={{
                left: "76.97%",
                top: "1.59%",
                width: "20.16%",
                height: "5.53%",
              }}
              className="absolute z-20 rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neg"
            >
              <span className="sr-only">Open sample workspace</span>
            </Link>
          ) : (
            <span
              aria-disabled="true"
              aria-label="Open sample workspace unavailable"
              style={{
                left: "76.97%",
                top: "1.59%",
                width: "20.16%",
                height: "5.53%",
              }}
              className="absolute z-20 cursor-not-allowed rounded-full bg-transparent"
            />
          )}

          {/* Dropzone transparent overlay matching dashed border */}
          <label
            htmlFor="stimulus-file-input"
            data-dragging={dragging ? "true" : "false"}
            aria-label="Drop a video, audio clip, or still image here, or browse files. Limits: 200 MB, up to 300 s."
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            style={{
              left: "40.55%",
              top: "31.77%",
              width: "56.04%",
              height: "42.40%",
            }}
            className={`absolute z-10 flex cursor-pointer items-center justify-center rounded-[20px] transition-colors duration-150 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-neg motion-reduce:transition-none ${
              dragging
                ? "border-2 border-dashed border-coral bg-[#E0483E]/12"
                : "border-0 bg-transparent"
            }`}
          >
            <input
              ref={inputRef}
              id="stimulus-file-input"
              type="file"
              multiple
              accept={ALL_STIMULUS_EXTENSIONS.join(",")}
              onChange={onInputChange}
              className="sr-only"
            />

            {dragging ? (
              <span className="pointer-events-none mt-[2.5%] rounded-full border border-coral bg-surface-1 px-7 py-2.5 text-[13px] font-semibold text-text shadow-sm sm:text-[15px]">
                Release to add {dragCount} {dragCount === 1 ? "file" : "files"}
              </span>
            ) : null}
          </label>

          {/* Browse files transparent overlay button */}
          <button
            type="button"
            aria-label="Browse files"
            onClick={() => inputRef.current?.click()}
            style={{
              left: "60.89%",
              top: "51.86%",
              width: "15.07%",
              height: "5.31%",
            }}
            className={`absolute z-20 rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neg ${
              dragging ? "pointer-events-none" : "cursor-pointer"
            }`}
          >
            <span className="sr-only">Browse files</span>
          </button>
        </div>
      </div>

      {/* Processing status + staggered queue rows below stage */}
      {queue.length > 0 ? (
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 pt-6 sm:px-8">
          {statusLine ? (
            <p
              role="status"
              className="font-mono text-[12px] text-text-secondary"
            >
              {statusLine}
            </p>
          ) : null}

          <ul
            aria-label="Uploaded stimulus queue"
            className="flex flex-col divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]"
          >
            {queue.map((row, idx) => {
              const pct =
                row.state === "completed" || row.state === "processing"
                  ? 100
                  : row.total > 0
                    ? Math.round((row.loaded / row.total) * 100)
                    : 0;
              const barColor =
                row.state === "failed"
                  ? "bg-danger"
                  : row.state === "completed"
                    ? "bg-ok"
                    : "bg-coral";

              return (
                <li
                  key={row.id}
                  style={{ animationDelay: `${idx * 55}ms` }}
                  className="cutwise-row-enter relative flex flex-col gap-2 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <RowThumbnail
                        row={row}
                        playingAudioId={playingAudioId}
                        onToggleAudio={toggleAudioPreview}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium text-text">
                          {row.file.name}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-text-secondary">
                          {row.state === "uploading"
                            ? `${formatBytes(row.loaded)} / ${formatBytes(row.total)}${
                                row.bytesPerSec
                                  ? ` · ${formatBytes(row.bytesPerSec)}/s`
                                  : ""
                              } · ${formatEtaSeconds(row.etaSeconds)}`
                            : `${formatBytes(row.file.size)} · ${laneSummary(row)}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      {row.state === "completed" ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-ok">
                          <DoneCheckSvg />
                          {row.kind === "audio" ? "audio-only ready" : "100%"}
                        </span>
                      ) : row.state === "failed" ? (
                        <span className="font-mono text-[11.5px] text-danger">
                          failed
                        </span>
                      ) : (
                        <span className="font-mono text-[11.5px] tabular-nums text-text-secondary">
                          {row.state === "processing"
                            ? row.backendStatus || "processing"
                            : `${pct}%`}
                        </span>
                      )}

                      {row.jobId && row.state === "completed" ? (
                        <Link
                          href={`/jobs/${encodeURIComponent(row.jobId)}`}
                          className="font-mono text-[11.5px] font-semibold text-coral hover:text-coral-hover"
                        >
                          Open workspace →
                        </Link>
                      ) : null}

                      {row.state === "failed" && row.kind !== null && row.file.size > 0 ? (
                        <button
                          type="button"
                          onClick={() => void startUploadRow(row)}
                          className="text-[12px] font-medium text-coral hover:text-coral-hover"
                        >
                          Retry
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        className="text-[12px] text-text-muted hover:text-text"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {row.error ? (
                    <p role="alert" className="text-[12px] text-danger">
                      {row.error}
                    </p>
                  ) : null}

                  <div
                    role="progressbar"
                    aria-label={`Upload progress for ${row.file.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    className="h-[2px] w-full overflow-hidden bg-[var(--hairline)]"
                  >
                    <div
                      className={`h-full transition-[width] duration-150 ease-out motion-reduce:transition-none ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
