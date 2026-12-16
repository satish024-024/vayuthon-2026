"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { SegmentedPill } from "./SegmentedPill";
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
  "ui-squash h-8 min-w-8 rounded-full border border-[var(--hairline)] bg-surface-2 px-3 font-mono text-[12px] tabular-nums text-text hover:border-[var(--border)] hover:bg-surface-1 disabled:text-text-muted";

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
      <div className="py-4 text-[13px] text-text-secondary">
        Analysis is not loaded. Video cannot be shown.
      </div>
    );
  }

  return (
    <section aria-label="Source video" className="flex flex-col gap-4">
      {activeFailure ? (
        <div
          role="alert"
          className="flex min-h-[180px] flex-col justify-center gap-2 rounded-[18px] border border-danger/40 bg-tint-peach p-4 text-[13px]"
        >
          <p className="font-semibold text-danger">Video could not be loaded.</p>
          <p className="font-mono text-[12px] tabular-nums text-text">
            {activeFailure.status !== null
              ? `HTTP ${activeFailure.status}`
              : "HTTP status unavailable"}
          </p>
          <p className="text-[12px] text-text-secondary">
            {activeFailure.message}
          </p>
        </div>
      ) : null}

      <div
        className={`${
          activeFailure ? "hidden" : "block"
        } overflow-hidden rounded-[18px] border border-[var(--hairline)] bg-[#1E1B2E] shadow-warm`}
      >
        <video
          ref={videoRef}
          key={jobId}
          src={videoUrl(jobId)}
          preload="metadata"
          playsInline
          aria-label="Source video player"
          className="block h-auto w-full"
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = rate;
            e.currentTarget.muted = muted;
          }}
          onError={(e) => {
            void handleMediaError(e.currentTarget);
          }}
        />
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className={`ui-squash h-8 rounded-full px-3.5 font-mono text-[12px] font-semibold tabular-nums ${
                playing
                  ? "border border-coral bg-coral text-surface-1"
                  : "border border-text bg-text text-surface-1 hover:bg-text/90"
              }`}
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
              -{SKIP_SECONDS}s
            </button>
            <button
              type="button"
              className={CONTROL_CLASS}
              aria-label={`Forward ${SKIP_SECONDS} second`}
              onClick={afterClick(() => seekTo(getTime() + SKIP_SECONDS))}
            >
              +{SKIP_SECONDS}s
            </button>
          </div>

          <span className="font-mono text-[12px] tabular-nums text-text">
            {fmtTime(time)}
            <span className="text-text-muted"> / {fmtTime(duration)}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-text-secondary">Rate</span>
            <SegmentedPill
              ariaLabel="Playback rate"
              size="sm"
              mono
              blurOnSelect
              value={String(rate)}
              onChange={(next) => applyRate(Number(next), videoRef.current)}
              options={RATES.map((r) => ({
                value: String(r),
                label: `${r}x`,
              }))}
            />
          </div>

          <button
            type="button"
            aria-pressed={muted}
            className={`ui-squash h-8 rounded-full border px-3 font-mono text-[12px] tabular-nums ${
              muted
                ? "border-coral/60 bg-tint-peach font-medium text-coral"
                : "border-[var(--hairline)] bg-surface-2 text-text-secondary hover:border-[var(--border)] hover:text-text"
            }`}
            onClick={afterClick(() => applyMuted(!muted, videoRef.current))}
          >
            {muted ? "Unmute" : "Mute"}
          </button>
        </div>
      </div>

      <dl className="divide-y divide-[var(--hairline)] rounded-[18px] border border-[var(--hairline)] bg-surface-1 px-3.5 py-1 text-[12px]">
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-text-secondary">Resolution</dt>
          <dd className="font-mono tabular-nums text-text">
            {video.width > 0 && video.height > 0
              ? `${video.width} × ${video.height}`
              : "unknown"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-text-secondary">Frame rate</dt>
          <dd className="font-mono tabular-nums text-text">
            {video.fps > 0 ? `${Number(video.fps.toFixed(3))} fps` : "unknown"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-text-secondary">Duration</dt>
          <dd className="font-mono tabular-nums text-text">
            {video.duration_s.toFixed(2)} s
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-text-secondary">Audio</dt>
          <dd className="text-text">
            {video.has_audio ? "Audio track present" : "No audio track"}
          </dd>
        </div>
      </dl>

      {!video.has_audio ? (
        <p className="rounded-[12px] bg-tint-peach px-3 py-2 text-[12px] leading-relaxed text-amber-ink">
          {COPY.noAudioTribeNote}
        </p>
      ) : null}

      {video.is_demo_precomputed ? (
        <div className="inline-flex items-center gap-2 self-start rounded-full bg-tint-mint px-3 py-1 font-mono text-[11px] font-medium text-teal-ink">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal" />
          {COPY.demoBadge}
        </div>
      ) : null}
    </section>
  );
}
