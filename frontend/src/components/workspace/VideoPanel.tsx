"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { videoUrl } from "../../lib/api";
import { COPY } from "../../lib/copy";
import { useJob } from "../../lib/job-context";
import {
  getPlayheadState,
  getTime,
  registerVideo,
  seekTo,
  setPlaying,
  usePlayhead,
} from "../../lib/playback";
import { fmtTime } from "../../lib/timeline";

const RATES = [0.5, 1, 1.5] as const;
const SKIP_SECONDS = 1;

// TODO(copy.ts): no existing key covers the missing-audio wording. Move this
// string into lib/copy.ts once that file is owned by the writer of this panel.
const NO_AUDIO_TRIBE_NOTE =
  "No audio track in the source video. The TRIBE v2 audio modality input is absent for this job.";

interface LoadFailure {
  jobId: string;
  status: number | null;
  message: string;
}

// Buttons drop focus after activation so a later Space press reaches the
// workspace shortcut handler instead of re-clicking the focused button.
function afterClick(action: () => void) {
  return (e: MouseEvent<HTMLButtonElement>) => {
    action();
    e.currentTarget.blur();
  };
}

const CONTROL_CLASS =
  "h-8 min-w-8 rounded-[var(--radius)] border border-border bg-surface-2 px-2 font-mono text-[12px] tabular-nums text-text disabled:text-text-muted";

export function VideoPanel() {
  const { jobId, analysis } = useJob();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = useState<number>(1);
  const [muted, setMuted] = useState(false);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  const time = usePlayhead((s) => s.time);
  const playing = usePlayhead((s) => s.playing);

  useEffect(() => {
    return registerVideo(videoRef.current);
  }, [jobId]);

  const video = analysis?.video ?? null;
  const duration = video?.duration_s ?? 0;
  const activeFailure = failure && failure.jobId === jobId ? failure : null;

  async function handleMediaError(el: HTMLVideoElement) {
    const target = jobId;
    const mediaCode = el.error?.code ?? null;
    try {
      const res = await fetch(videoUrl(target), {
        headers: { Range: "bytes=0-0" },
      });
      void res.body?.cancel();
      const message = res.ok
        ? `The browser could not play the video response${
            mediaCode !== null ? ` (media error code ${mediaCode})` : ""
          }.`
        : res.statusText || "The server returned an error for the video.";
      setFailure({ jobId: target, status: res.status, message });
    } catch (err) {
      setFailure({
        jobId: target,
        status: null,
        message:
          err instanceof Error
            ? `No HTTP response: ${err.message}`
            : "No HTTP response: request failed.",
      });
    }
  }

  function applyRate(next: number, el: HTMLVideoElement | null) {
    setRate(next);
    if (el) el.playbackRate = next;
  }

  function applyMuted(next: boolean, el: HTMLVideoElement | null) {
    setMuted(next);
    if (el) el.muted = next;
  }

  if (!analysis || !video) {
    return (
      <div className="rounded-[var(--radius)] border border-border bg-surface-1 p-4 text-text-muted">
        Analysis is not loaded. Video cannot be shown.
      </div>
    );
  }

  return (
    <section
      aria-label="Source video"
      className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface-1 p-3"
    >
      {activeFailure ? (
        <div
          role="alert"
          className="flex min-h-[180px] flex-col justify-center gap-2 rounded-[var(--radius)] border border-border bg-surface-2 p-4"
        >
          <p className="text-danger">Video could not be loaded.</p>
          <p className="font-mono tabular-nums text-text">
            {activeFailure.status !== null
              ? `HTTP ${activeFailure.status}`
              : "HTTP status unavailable"}
          </p>
          <p className="text-text-muted">{activeFailure.message}</p>
        </div>
      ) : null}

      <video
        ref={videoRef}
        key={jobId}
        src={videoUrl(jobId)}
        preload="metadata"
        playsInline
        aria-label="Source video player"
        className={`${
          activeFailure ? "hidden" : "block"
        } h-auto w-full rounded-[var(--radius)] bg-bg`}
        onLoadedMetadata={(e) => {
          e.currentTarget.playbackRate = rate;
          e.currentTarget.muted = muted;
        }}
        onError={(e) => {
          void handleMediaError(e.currentTarget);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={CONTROL_CLASS}
          aria-label={playing ? "Pause" : "Play"}
          onClick={afterClick(() => setPlaying(!getPlayheadState().playing))}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className={CONTROL_CLASS}
          aria-label={`Back ${SKIP_SECONDS} second`}
          onClick={afterClick(() => seekTo(getTime() - SKIP_SECONDS))}
        >
          -{SKIP_SECONDS} s
        </button>
        <button
          type="button"
          className={CONTROL_CLASS}
          aria-label={`Forward ${SKIP_SECONDS} second`}
          onClick={afterClick(() => seekTo(getTime() + SKIP_SECONDS))}
        >
          +{SKIP_SECONDS} s
        </button>
        <span className="font-mono text-[12px] tabular-nums text-text">
          {fmtTime(time)}
          <span className="text-text-muted"> / {fmtTime(duration)}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-text-muted">Rate</span>
        {RATES.map((r) => {
          const selected = rate === r;
          return (
            <button
              key={r}
              type="button"
              aria-pressed={selected}
              className={`${CONTROL_CLASS} ${
                selected ? "border-accent text-accent" : ""
              }`}
              onClick={afterClick(() => applyRate(r, videoRef.current))}
            >
              {r}x
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={muted}
          className={`${CONTROL_CLASS} ${muted ? "border-accent text-accent" : ""}`}
          onClick={afterClick(() => applyMuted(!muted, videoRef.current))}
        >
          {muted ? "Unmute" : "Mute"}
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
        <dt className="text-text-muted">Resolution</dt>
        <dd className="font-mono tabular-nums text-text">
          {video.width > 0 && video.height > 0
            ? `${video.width} x ${video.height}`
            : "unknown"}
        </dd>
        <dt className="text-text-muted">Frame rate</dt>
        <dd className="font-mono tabular-nums text-text">
          {video.fps > 0 ? `${Number(video.fps.toFixed(3))} fps` : "unknown"}
        </dd>
        <dt className="text-text-muted">Duration</dt>
        <dd className="font-mono tabular-nums text-text">
          {video.duration_s.toFixed(2)} s
        </dd>
        <dt className="text-text-muted">Audio</dt>
        <dd className="text-text">
          {video.has_audio ? "Audio track present" : "No audio track"}
        </dd>
      </dl>

      {!video.has_audio ? (
        <p className="text-[12px] text-text-muted">{NO_AUDIO_TRIBE_NOTE}</p>
      ) : null}

      {video.is_demo_precomputed ? (
        <p className="font-mono text-[11px] uppercase tracking-wide text-text-muted">
          {COPY.demoBadge}
        </p>
      ) : null}
    </section>
  );
}
