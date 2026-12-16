"use client";

import {
  useCallback,
  useEffect,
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
  STIMULUS_LANES,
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

const RAIL_STAGES = ["Upload", "Shots", "Neural", "Experiments"] as const;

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
  bars: number[];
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
              playing
                ? "cutwise-wave-bar bg-coral"
                : "bg-text-secondary/55"
            }`}
          />
        ))}
      </div>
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
        bars={row.waveformBars ?? [0.3, 0.6, 0.9, 0.5, 0.7, 0.4, 0.8, 0.6, 0.4, 0.7, 0.5, 0.3, 0.6, 0.8, 0.5, 0.3]}
        playing={playingAudioId === row.id}
        onTogglePlay={() => onToggleAudio(row)}
      />
    );
  }

  if (row.previewUrl) {
    return (
      // Blob preview URL generated locally from dropped video canvas frame or image file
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

function laneLabel(row: QueueRow): string {
  if (row.kind === "image") return "converted still stimulus (ffmpeg 2s silent mp4)";
  if (row.kind === "audio") return "audio-only · waveform preview · neural unavailable";
  if (row.kind === "video") return "video · full shot + neural import path";
  return "unsupported stimulus";
}

function ProcessingStagesRail({ activeRow }: { activeRow: QueueRow | null }) {
  const kind = activeRow?.kind ?? null;
  const state = activeRow?.state ?? null;
  const backendStatus = activeRow?.backendStatus ?? null;
  const neuralStatus = activeRow?.neuralStatus ?? null;

  function stageState(stageIdx: number): {
    status: "done" | "active" | "unavailable" | "idle";
    note: string;
  } {
    if (!activeRow) {
      if (stageIdx === 0) return { status: "idle", note: "Video / Audio / Image" };
      if (stageIdx === 1) return { status: "idle", note: "rea-video boundaries" };
      if (stageIdx === 2) return { status: "idle", note: "TRIBE v2 fsaverage5" };
      return { status: "idle", note: "Workspace /jobs/[id]" };
    }

    if (stageIdx === 0) {
      if (state === "uploading") {
        const pct =
          activeRow.total > 0
            ? Math.round((activeRow.loaded / activeRow.total) * 100)
            : 0;
        return { status: "active", note: `Sending ${pct}%` };
      }
      if (state === "failed" && !activeRow.jobId) {
        return { status: "unavailable", note: "Upload error" };
      }
      return {
        status: "done",
        note: kind === "image" ? "Converted still ready" : "Received",
      };
    }

    if (stageIdx === 1) {
      if (kind === "audio") {
        return { status: "unavailable", note: "Audio-only (no cuts)" };
      }
      if (state === "uploading" || state === "queued") {
        return { status: "idle", note: "Queued" };
      }
      if (state === "completed") {
        return {
          status: "done",
          note: kind === "image" ? "Converted still pass" : "Shots mapped",
        };
      }
      if (state === "failed") {
        return { status: "unavailable", note: "Stopped" };
      }
      return {
        status: "active",
        note:
          backendStatus === "validating"
            ? kind === "image"
              ? "ffmpeg converting still"
              : "Validating streams"
            : backendStatus === "analysing_shots"
              ? "Detecting shot cuts"
              : "Preparing media",
      };
    }

    if (stageIdx === 2) {
      if (kind === "audio") {
        return {
          status: "unavailable",
          note: "Unavailable for audio-only",
        };
      }
      if (neuralStatus === "completed") {
        return { status: "done", note: "TRIBE v2 imported" };
      }
      if (state === "completed") {
        return { status: "idle", note: "Import pending in Colab" };
      }
      return { status: "idle", note: "Separate Colab step" };
    }

    if (kind === "audio" && state === "completed") {
      return { status: "unavailable", note: "Needs video track" };
    }
    if (state === "completed" && activeRow.jobId) {
      return { status: "done", note: "Workspace ready" };
    }
    return { status: "idle", note: "Opens /jobs/[id]" };
  }

  const isRunning =
    activeRow !== null &&
    (activeRow.state === "uploading" || activeRow.state === "processing");

  return (
    <section
      aria-label="Processing stages rail"
      className="flex flex-col gap-3 border-t border-[var(--hairline)] pt-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="type-micro text-text-muted">Processing rail</span>
        <span className="text-[12px] text-text-secondary">
          {activeRow
            ? activeRow.kind === "audio"
              ? "Audio-only preview · neural predictions marked unavailable"
              : activeRow.kind === "image"
                ? "Image converted server-side via ffmpeg to a 2s silent still stimulus"
                : "Upload -> Shots -> Neural import path -> Workspace"
            : "Upload -> Shots -> Neural -> Experiments"}
        </span>
      </div>

      <div className="relative">
        <div
          aria-hidden="true"
          className="hidden sm:block absolute top-[9px] right-4 left-4 h-px bg-[var(--hairline)] overflow-hidden"
        >
          {isRunning ? <div className="cutwise-rail-pulse h-full w-24" /> : null}
        </div>

        <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {RAIL_STAGES.map((label, idx) => {
            const info = stageState(idx);
            const dotClass =
              info.status === "done"
                ? "bg-ok"
                : info.status === "active"
                  ? "bg-coral cutwise-dot-pulse"
                  : info.status === "unavailable"
                    ? "bg-amber"
                    : "bg-[var(--border)]";
            const labelClass =
              info.status === "active" || info.status === "done"
                ? "text-text font-semibold"
                : info.status === "unavailable"
                  ? "text-text-secondary font-medium"
                  : "text-text-muted";

            return (
              <li
                key={label}
                className="relative flex flex-col gap-1 pt-0.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`relative z-10 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-bg ${dotClass}`}
                  />
                  <span className={`text-[13px] ${labelClass}`}>{label}</span>
                  {idx < RAIL_STAGES.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="hidden sm:inline text-[11px] text-text-muted/60"
                    >
                      →
                    </span>
                  ) : null}
                </div>
                <span className="pl-[18px] text-[11.5px] leading-snug text-text-secondary">
                  {info.note}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

export function UploadPanel({
  onJobCompleted,
}: {
  onJobCompleted?: () => void;
}) {
  const router = useRouter();
  const dragDepthRef = useRef(0);
  const previewUrlsRef = useRef<string[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);

  const [dragging, setDragging] = useState(false);
  const [dragCount, setDragCount] = useState(1);
  const [dropPulseCount, setDropPulseCount] = useState(0);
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
            updateRow(rowId, {
              state: "completed",
              backendStatus: st.status,
              neuralStatus: st.neural_status ?? "unavailable",
              loaded: 100,
              total: 100,
            });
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
      setDropPulseCount((n) => n + 1);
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
    setDropPulseCount((n) => n + 1);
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

  const activeRow =
    queue.find((r) => r.id === activeId) ?? queue[0] ?? null;

  return (
    <section aria-labelledby="upload-heading" className="flex flex-col gap-5">
      <style>{`
        @keyframes cutwiseSynapseInward {
          0% {
            stroke-dashoffset: 36;
          }
          100% {
            stroke-dashoffset: 0;
          }
        }
        @keyframes cutwiseDropSpike {
          0% {
            stroke-dashoffset: 960;
            opacity: 0.95;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 0;
          }
        }
        @keyframes cutwiseFilmTicker {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-48px);
          }
        }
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
          from {
            stroke-dashoffset: 18;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
        @keyframes cutwiseRailPulse {
          0% {
            transform: translateX(-25%);
            opacity: 0;
          }
          25% {
            opacity: 0.95;
          }
          75% {
            opacity: 0.95;
          }
          100% {
            transform: translateX(480%);
            opacity: 0;
          }
        }
        @keyframes cutwiseWaveBar {
          0%, 100% {
            transform: scaleY(0.7);
          }
          50% {
            transform: scaleY(1.15);
          }
        }
        @keyframes cutwiseDotPulse {
          0%, 100% {
            box-shadow: 0 0 0 0 rgba(224, 72, 62, 0.36);
          }
          60% {
            box-shadow: 0 0 0 5px rgba(224, 72, 62, 0);
          }
        }
        .cutwise-synapse-path {
          stroke-dasharray: 4 32;
          animation: cutwiseSynapseInward 1.1s linear infinite;
        }
        .cutwise-drop-spike {
          stroke-dasharray: 180 960;
          animation: cutwiseDropSpike 850ms var(--ease-out) forwards;
        }
        .cutwise-film-ticker {
          background-image: repeating-linear-gradient(
            90deg,
            transparent 0 10px,
            var(--border) 10px 12px,
            transparent 12px 24px
          );
          animation: cutwiseFilmTicker 3.6s linear infinite;
        }
        .group:hover .cutwise-film-ticker,
        .group:focus-within .cutwise-film-ticker {
          animation-play-state: paused;
        }
        .cutwise-row-enter {
          animation: cutwiseRowEnter 220ms var(--ease-out) both;
        }
        .cutwise-upload-check {
          stroke-dasharray: 18;
          stroke-dashoffset: 0;
          animation: cutwiseCheckDraw 240ms var(--ease-out) both;
        }
        .cutwise-rail-pulse {
          background: linear-gradient(90deg, transparent, var(--coral), transparent);
          animation: cutwiseRailPulse 1.7s ease-in-out infinite;
        }
        .cutwise-wave-bar {
          transform-origin: center;
          animation: cutwiseWaveBar 650ms ease-in-out infinite;
        }
        .cutwise-dot-pulse {
          animation: cutwiseDotPulse 1.4s ease-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-synapse-path,
          .cutwise-drop-spike,
          .cutwise-film-ticker,
          .cutwise-row-enter,
          .cutwise-upload-check,
          .cutwise-rail-pulse,
          .cutwise-wave-bar,
          .cutwise-dot-pulse {
            animation: none !important;
          }
        }
      `}</style>

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="upload-heading" className="type-title text-text">
          Stimulus dropzone
        </h2>
        <span className="font-mono text-[12px] tabular-nums text-text-muted">
          Video / Audio / Image · max 200 MB · up to 300 s
        </span>
      </div>

      <label
        htmlFor="stimulus-file-input"
        data-dragging={dragging ? "true" : "false"}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`group relative block cursor-pointer overflow-hidden rounded-[18px] border transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[var(--ease-out)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-neg motion-reduce:transform-none ${
          dragging
            ? "-translate-y-0.5 border-coral bg-surface-2 shadow-[0_0_0_4px_var(--accent-ring)]"
            : "border-dashed border-[var(--border)] bg-surface-1 hover:border-text/45"
        }`}
      >
        <input
          id="stimulus-file-input"
          type="file"
          multiple
          accept={ALL_STIMULUS_EXTENSIONS.join(",")}
          onChange={onInputChange}
          className="sr-only"
        />

        {/* Cortical trace + synapse hairline convergence layer */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 200"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 top-0 h-[190px] w-full"
        >
          {/* Synapse paths from perimeter to center upload icon (400, 82) */}
          <g
            fill="none"
            stroke="var(--hairline)"
            strokeWidth="1"
            opacity={dragging ? 0.95 : 0.45}
          >
            <path d="M 40 36 Q 210 42 400 82" />
            <path d="M 760 36 Q 590 42 400 82" />
            <path d="M 24 140 Q 200 112 400 82" />
            <path d="M 776 140 Q 600 112 400 82" />
          </g>

          {dragging ? (
            <g fill="none" stroke="var(--coral)" strokeWidth="1.6" strokeLinecap="round">
              <path d="M 40 36 Q 210 42 400 82" className="cutwise-synapse-path" />
              <path d="M 760 36 Q 590 42 400 82" className="cutwise-synapse-path" />
              <path d="M 24 140 Q 200 112 400 82" className="cutwise-synapse-path" />
              <path d="M 776 140 Q 600 112 400 82" className="cutwise-synapse-path" />
            </g>
          ) : null}

          {/* Continuous fMRI-style cortical signal trace behind upload mark */}
          <g
            style={{
              transformOrigin: "400px 92px",
              transform: dragging ? "scaleY(1.42)" : "scaleY(0.75)",
              transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <path
              d="M 0 92 L 110 92 L 130 84 L 146 102 L 164 68 L 182 114 L 200 88 L 220 92 L 295 92 L 315 80 L 332 106 L 350 62 L 370 120 L 388 86 L 410 92 L 490 92 L 512 78 L 530 108 L 548 64 L 566 116 L 585 88 L 605 92 L 690 92 L 710 83 L 726 101 L 742 74 L 760 108 L 778 90 L 800 92"
              fill="none"
              stroke={dragging ? "var(--coral)" : "var(--border)"}
              strokeWidth={dragging ? 1.5 : 1}
              opacity={dragging ? 0.55 : 0.45}
            />
            {dropPulseCount > 0 ? (
              <path
                key={dropPulseCount}
                d="M 0 92 L 110 92 L 130 84 L 146 102 L 164 68 L 182 114 L 200 88 L 220 92 L 295 92 L 315 80 L 332 106 L 350 62 L 370 120 L 388 86 L 410 92 L 490 92 L 512 78 L 530 108 L 548 64 L 566 116 L 585 88 L 605 92 L 690 92 L 710 83 L 726 101 L 742 74 L 760 108 L 778 90 L 800 92"
                fill="none"
                stroke="var(--coral)"
                strokeWidth="2.2"
                className="cutwise-drop-spike"
              />
            ) : null}
          </g>
        </svg>

        {/* Primary drop & browse target */}
        <div className="relative z-10 flex min-h-[190px] flex-col items-center justify-center gap-3 px-6 py-9 text-center">
          <span
            aria-hidden="true"
            className={`flex h-12 w-12 items-center justify-center rounded-full border transition-all duration-200 ease-[var(--ease-spring)] motion-reduce:transform-none ${
              dragging
                ? "-translate-y-1.5 scale-105 border-coral bg-coral text-surface-1"
                : "border-[var(--border)] bg-surface-1 text-text group-hover:-translate-y-0.5 group-hover:border-text group-hover:bg-text group-hover:text-surface-1"
            }`}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 12.5V3.5" />
              <path d="M5.5 7 9 3.5 12.5 7" />
              <path d="M3 13.5v.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-.5" />
            </svg>
          </span>

          <div className="flex flex-col gap-1">
            <span className="text-[17px] font-semibold tracking-[-0.015em] text-text">
              {dragging
                ? `Release to add ${dragCount} ${dragCount === 1 ? "file" : "files"}`
                : "Drop a video, audio clip, or still image here — or browse"}
            </span>
            <span className="text-[13px] text-text-secondary">
              {dragging
                ? "Validates extension and size on drop before queuing"
                : "One dropzone across all three stimulus lanes · keyboard Tab + Enter supported"}
            </span>
          </div>
        </div>

        {/* Three stimulus lanes divided purely by hairlines */}
        <div className="relative z-10 grid grid-cols-1 divide-y divide-[var(--hairline)] border-t border-[var(--hairline)] bg-surface-1/85 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {STIMULUS_LANES.map((lane) => (
            <div key={lane.kind} className="flex flex-col gap-1 px-4 py-3 text-left">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-semibold text-text">
                  {lane.title}
                </span>
                <span className="font-mono text-[10.5px] text-text-muted">
                  {lane.kind === "video"
                    ? "full pipeline"
                    : lane.kind === "audio"
                      ? "preview only"
                      : "ffmpeg 2s still"}
                </span>
              </div>
              <span className="font-mono text-[11px] text-text-secondary">
                {lane.extensions.join(" ")}
              </span>
              <span className="text-[11.5px] leading-snug text-text-muted">
                {lane.processingNote}
              </span>
            </div>
          ))}
        </div>

        {/* Always-visible constraints footer + subtle bottom filmstrip ticker */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] bg-surface-2/45 px-4 py-2 text-[11.5px] text-text-secondary">
          <span>
            Constraints: max 200 MB per file · max 300 s stimulus · audio-only keeps neural predictions unavailable
          </span>
          <span className="font-mono text-[11px] text-text-muted">
            click or drop
          </span>
        </div>

        <div
          aria-hidden="true"
          className="relative z-10 h-2.5 w-full overflow-hidden border-t border-[var(--hairline)] bg-surface-2/60"
        >
          <div className="cutwise-film-ticker h-full w-[calc(100%+48px)] opacity-55" />
        </div>
      </label>

      {/* Staggered uploaded file queue rows with 2px progress hairline */}
      {queue.length > 0 ? (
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
                          : `${formatBytes(row.file.size)} · ${laneLabel(row)}`}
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

                {/* 2px progress hairline catching the row */}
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
      ) : null}

      <ProcessingStagesRail activeRow={activeRow} />
    </section>
  );
}
