"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { keyframeUrl } from "@/lib/api";
import { useJob } from "@/lib/job-context";
import type { Shot, SignalPoint } from "@/lib/types";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(2).padStart(5, "0")}`;
}

function formatDuration(startS: number, endS: number): string {
  const dur = Math.max(0, endS - startS);
  return `${dur.toFixed(2)}s`;
}

function computeShotMeanAbsResponse(
  shot: Shot,
  series: SignalPoint[]
): number | null {
  const matching = series.filter(
    (pt) => pt.start_s >= shot.start_s && pt.start_s < shot.end_s
  );
  if (matching.length === 0) return null;
  const sum = matching.reduce((acc, pt) => acc + pt.mean_abs_response, 0);
  return sum / matching.length;
}

function ShotKeyframeThumb({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-[12px] border border-dashed border-[var(--border)] bg-surface-2 text-[10px] text-text-muted ${className}`}
      >
        no frame
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ShotsView() {
  const { jobId, analysis, signal, loading, error } = useJob();

  const hasSignal = Boolean(signal && signal.series.length > 0);

  const shotMeans = useMemo(() => {
    if (!analysis || !signal || signal.series.length === 0) {
      return new Map<string, number | null>();
    }
    const map = new Map<string, number | null>();
    for (const shot of analysis.shots) {
      map.set(shot.id, computeShotMeanAbsResponse(shot, signal.series));
    }
    return map;
  }, [analysis, signal]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl py-8 text-[14px] text-text-secondary">
        Loading shot breakdown…
      </div>
    );
  }

  if (error || !analysis) {
    return (
      <div className="mx-auto w-full max-w-6xl py-8">
        <p className="type-title text-text">Shot breakdown unavailable</p>
        <p className="mt-1 type-body text-text-secondary">
          {error?.message ?? "Analysis data could not be loaded for this job."}
        </p>
      </div>
    );
  }

  const shots = analysis.shots;
  const sources = Array.from(new Set(shots.map((s) => s.source)));
  const isFallback = sources.includes("ffmpeg-fallback");
  const fallbackErrors = analysis.stage_errors.filter(
    (e) =>
      e.stage === "analysing_shots" ||
      e.error.toLowerCase().includes("rea-video") ||
      e.error.toLowerCase().includes("fallback")
  );

  const sourceSummary =
    sources.length === 0
      ? "No shot source recorded"
      : sources.length === 1
        ? `Shots parsed from ${sources[0]}`
        : `Shots parsed from ${sources.join(", ")}`;

  if (shots.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl py-8">
        <p className="type-title text-text">No shots recorded</p>
        <p className="mt-1 type-body text-text-secondary">
          {sourceSummary}. This job contains 0 shots.
        </p>
      </div>
    );
  }

  const encodedId = encodeURIComponent(jobId);

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 py-2">
      <header className="flex flex-col gap-3 border-b border-[var(--hairline)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-3">
            <h1 className="type-display text-text">
              Shot{" "}
              <span className="font-script text-[44px] font-bold text-teal-ink">
                breakdown
              </span>
            </h1>
            <span className="type-mono rounded-full bg-tint-mint px-2.5 py-0.5 text-teal-ink">
              {shots.length} {shots.length === 1 ? "shot" : "shots"}
            </span>
          </div>
          <p className="type-body text-text-secondary">
            {sourceSummary}. Select any shot to open the workspace at its start
            time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sources.map((src) => (
            <span
              key={src}
              className={`inline-flex items-center rounded-full px-3 py-0.5 font-mono text-[11px] font-medium ${
                src === "ffmpeg-fallback"
                  ? "border border-danger/40 bg-tint-peach text-danger"
                  : "bg-tint-mint text-teal-ink"
              }`}
            >
              {src}
            </span>
          ))}
        </div>
      </header>

      {isFallback && fallbackErrors.length > 0 && (
        <div
          role="status"
          className="rounded-[18px] border border-danger/40 bg-tint-peach p-4 text-[12.5px]"
        >
          <p className="font-semibold text-danger">
            Shot detection fell back to ffmpeg-fallback
          </p>
          <ul className="mt-1.5 space-y-1 text-text-secondary">
            {fallbackErrors.map((err, idx) => (
              <li key={`${err.stage}-${idx}`} className="font-mono">
                [{err.stage}] {err.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Desktop editorial table inside luminous card */}
      <div className="hidden overflow-hidden rounded-[24px] border border-[var(--hairline)] bg-surface-1 shadow-warm md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--hairline)] bg-surface-2/55 text-[12px] text-text-secondary">
                <th className="py-3 pr-4 pl-5 font-semibold"># / ID</th>
                <th className="py-3 pr-4 font-semibold">Keyframe</th>
                <th className="py-3 pr-4 font-semibold">Start – End</th>
                <th className="py-3 pr-4 font-semibold">Duration</th>
                <th className="py-3 pr-4 font-semibold">Production label</th>
                <th className="py-3 pr-4 font-semibold">Source</th>
                {hasSignal && (
                  <th className="py-3 pr-5 text-right font-semibold">
                    Mean |response| (model units)
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {shots.map((shot) => {
                const meanVal = shotMeans.get(shot.id) ?? null;
                const href = `/jobs/${encodedId}?t=${shot.start_s}`;
                return (
                  <tr
                    key={shot.id}
                    className="group transition-colors duration-150 hover:bg-tint-sky/30 motion-reduce:transition-none"
                  >
                    <td className="py-3 pr-4 pl-5 align-middle font-mono tabular-nums">
                      <Link
                        href={href}
                        className="block text-text transition-colors group-hover:text-coral"
                      >
                        <span className="font-semibold">
                          {String(shot.index).padStart(2, "0")}
                        </span>
                        <span className="ml-2 text-[12px] text-text-muted">
                          {shot.id}
                        </span>
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4 align-middle">
                      <Link href={href} className="block w-28">
                        <ShotKeyframeThumb
                          src={keyframeUrl(jobId, shot.id)}
                          alt={`Shot ${shot.index} keyframe`}
                          className="aspect-video w-28 rounded-[10px] bg-surface-2 object-cover ring-1 ring-[var(--hairline)] transition-all duration-150 group-hover:ring-coral/70"
                        />
                      </Link>
                    </td>
                    <td className="py-3 pr-4 align-middle font-mono text-[12px] tabular-nums text-text">
                      <Link href={href} className="block">
                        {formatTime(shot.start_s)} – {formatTime(shot.end_s)}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 align-middle font-mono text-[12px] tabular-nums text-text-secondary">
                      <Link href={href} className="block">
                        {formatDuration(shot.start_s, shot.end_s)}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 align-middle">
                      <Link href={href} className="block">
                        {shot.production_label ? (
                          <div className="flex items-baseline gap-2">
                            <span className="rounded-full bg-tint-lavender px-2.5 py-0.5 text-[12px] font-medium text-violet">
                              {shot.production_label}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-text-secondary">
                              {shot.label_confidence.toFixed(2)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[12px] text-text-muted">
                            no label
                          </span>
                        )}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 align-middle">
                      <Link href={href} className="block">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                            shot.source === "ffmpeg-fallback"
                              ? "border border-danger/40 bg-tint-peach text-danger"
                              : "bg-tint-mint text-teal-ink"
                          }`}
                        >
                          {shot.source}
                        </span>
                      </Link>
                    </td>
                    {hasSignal && (
                      <td className="py-3 pr-5 text-right align-middle font-mono text-[12px] font-medium tabular-nums text-text">
                        <Link href={href} className="block">
                          {meanVal !== null ? meanVal.toFixed(4) : "—"}
                        </Link>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile editorial list (390px) */}
      <ul className="divide-y divide-[var(--hairline)] overflow-hidden rounded-[24px] border border-[var(--hairline)] bg-surface-1 px-4 shadow-warm md:hidden">
        {shots.map((shot) => {
          const meanVal = shotMeans.get(shot.id) ?? null;
          const href = `/jobs/${encodedId}?t=${shot.start_s}`;
          return (
            <li key={shot.id}>
              <Link
                href={href}
                className="ui-press flex flex-col gap-2.5 py-4 transition-colors hover:bg-tint-sky/25"
              >
                <div className="flex items-start gap-3">
                  <ShotKeyframeThumb
                    src={keyframeUrl(jobId, shot.id)}
                    alt={`Shot ${shot.index} keyframe`}
                    className="aspect-video w-24 shrink-0 rounded-[10px] bg-surface-2 object-cover ring-1 ring-[var(--hairline)]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-semibold tabular-nums text-text">
                        #{String(shot.index).padStart(2, "0")}{" "}
                        <span className="font-normal text-text-muted">
                          {shot.id}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10.5px] font-medium ${
                          shot.source === "ffmpeg-fallback"
                            ? "border border-danger/40 bg-tint-peach text-danger"
                            : "bg-tint-mint text-teal-ink"
                        }`}
                      >
                        {shot.source}
                      </span>
                    </div>

                    <div className="font-mono text-[12px] tabular-nums text-text-secondary">
                      {formatTime(shot.start_s)} – {formatTime(shot.end_s)} (
                      {formatDuration(shot.start_s, shot.end_s)})
                    </div>

                    <div className="text-[12px]">
                      {shot.production_label ? (
                        <span className="text-text">
                          <span className="rounded-full bg-tint-lavender px-2 py-0.5 text-[11px] font-medium text-violet">
                            {shot.production_label}
                          </span>{" "}
                          <span className="font-mono tabular-nums text-text-secondary">
                            ({shot.label_confidence.toFixed(2)})
                          </span>
                        </span>
                      ) : (
                        <span className="text-text-muted">no label</span>
                      )}
                    </div>
                  </div>
                </div>

                {hasSignal && meanVal !== null && (
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-text-secondary">
                      Mean |response| (model units)
                    </span>
                    <span className="font-mono font-medium tabular-nums text-text">
                      {meanVal.toFixed(4)}
                    </span>
                  </div>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
