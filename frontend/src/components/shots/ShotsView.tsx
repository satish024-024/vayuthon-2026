"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { keyframeUrl } from "@/lib/api";
import { useJob } from "@/lib/job-context";
import type { Shot, SignalPoint } from "@/lib/types";
import { ShotsStrip } from "./ShotsStrip";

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
  if (!src || failed) {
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
  const { jobId, analysis, signal, loading, error, isOfflineDemo } = useJob();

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
      <section
        role="status"
        aria-busy="true"
        aria-label="Loading shot breakdown"
        className="mx-auto flex w-full max-w-6xl flex-col gap-5 py-4"
      >
        <div className="space-y-2 border-b border-[var(--hairline)] pb-5">
          <div className="h-7 w-48 rounded-full bg-[#EAD9C4]" />
          <div className="h-3.5 w-72 max-w-full rounded-full bg-[#F0E2D0]" />
        </div>
        <div className="divide-y divide-[var(--hairline)]">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              style={{ "--stagger-delay": `${idx * 55}ms` } as CSSProperties}
              className="cutwise-stagger-item flex items-center gap-4 py-3.5"
            >
              <div className="h-14 w-24 shrink-0 rounded-[10px] bg-[#EAD9C4]" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-3.5 w-36 rounded-full bg-[#EAD9C4]" />
                <div className="h-3 w-52 max-w-full rounded-full bg-[#F0E2D0]" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error || !analysis) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-3 py-8">
        <p className="type-title text-text">Shot breakdown unavailable</p>
        <p className="type-body text-text-secondary">
          {error?.message ?? "Analysis data could not be loaded for this job."}
        </p>
        <p className="text-[12.5px] text-text-muted">
          What remains: saved jobs remain intact on the backend. Next: retry the page or return to the upload screen.
        </p>
        <Link
          href="/"
          className="ui-press rounded-full border border-[var(--border)] bg-surface-2 px-4 py-1.5 text-[12px] font-medium text-text hover:border-coral hover:text-coral"
        >
          Back to upload
        </Link>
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
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-3 py-8">
        <p className="type-title text-text">No shots recorded</p>
        <p className="type-body text-text-secondary">
          {sourceSummary}. This job contains 0 shots.
        </p>
        <Link
          href={`/jobs/${encodeURIComponent(jobId)}`}
          className="ui-press rounded-full border border-[var(--border)] bg-surface-2 px-4 py-1.5 text-[12px] font-medium text-text hover:border-coral hover:text-coral"
        >
          Open workspace
        </Link>
      </div>
    );
  }

  const encodedId = encodeURIComponent(jobId);

  return (
    <section className="cutwise-workspace-enter mx-auto flex w-full max-w-6xl flex-col gap-6 py-2">
      <header className="flex flex-col gap-3 border-b border-[var(--hairline)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-3">
            <h1 className="type-display text-text">Shot breakdown</h1>
            <span className="font-mono text-[12px] tabular-nums text-text-muted">
              {shots.length} {shots.length === 1 ? "shot" : "shots"}
            </span>
          </div>
          <p className="type-body text-text-secondary">
            {sourceSummary}. Select any shot to open the workspace at its start
            time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {sources.map((src) => (
            <span
              key={src}
              className={`font-mono text-[12px] ${
                src === "ffmpeg-fallback" ? "text-danger" : "text-text-secondary"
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
          className="border-l-2 border-danger/60 pl-4 text-[12.5px]"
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

      {/* Smooth horizontal keyframe slider above editorial rows */}
      <ShotsStrip
        shots={shots}
        jobId={jobId}
        shotMeans={shotMeans}
        offlineDemo={isOfflineDemo}
      />

      {/* Desktop editorial table */}
      <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--hairline)] text-[12px] text-text-secondary">
                <th className="py-3 pr-4 font-semibold"># / ID</th>
                <th className="py-3 pr-4 font-semibold">Keyframe</th>
                <th className="py-3 pr-4 font-semibold">Start – End</th>
                <th className="py-3 pr-4 font-semibold">Duration</th>
                <th className="py-3 pr-4 font-semibold">Production label</th>
                <th className="py-3 pr-4 font-semibold">Source</th>
                {hasSignal && (
                  <th className="py-3 text-right font-semibold">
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
                    className="group transition-colors duration-120 hover:bg-surface-2/50 motion-reduce:transition-none"
                  >
                    <td className="py-3 pr-4 align-middle font-mono tabular-nums">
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
                          src={shot.keyframe ? keyframeUrl(jobId, shot.id, isOfflineDemo) : ""}
                          alt={`Shot ${shot.index} keyframe`}
                          className="aspect-video w-28 rounded-[10px] bg-surface-2 object-cover ring-1 ring-[var(--hairline)] transition-all duration-120 group-hover:scale-[1.03] group-hover:ring-coral/70 motion-reduce:transform-none"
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
                            <span className="text-[12.5px] font-medium text-text">
                              {shot.production_label}
                            </span>
                            <span className="font-mono text-[11.5px] tabular-nums text-text-muted">
                              {typeof shot.label_confidence === "number"
                                ? shot.label_confidence.toFixed(2)
                                : "—"}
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
                          className={`font-mono text-[12px] ${
                            shot.source === "ffmpeg-fallback"
                              ? "text-danger"
                              : "text-text-secondary"
                          }`}
                        >
                          {shot.source}
                        </span>
                      </Link>
                    </td>
                    {hasSignal && (
                      <td className="py-3 text-right align-middle font-mono text-[12px] font-medium tabular-nums text-text">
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
      <ul className="divide-y divide-[var(--hairline)] md:hidden">
        {shots.map((shot, idx) => {
          const meanVal = shotMeans.get(shot.id) ?? null;
          const href = `/jobs/${encodedId}?t=${shot.start_s}`;
          return (
            <li
              key={shot.id}
              style={{ "--stagger-delay": `${Math.min(idx, 10) * 30}ms` } as CSSProperties}
              className="cutwise-stagger-item"
            >
              <Link
                href={href}
                className="ui-press flex flex-col gap-2.5 py-4 transition-colors hover:bg-surface-2/40"
              >
                <div className="flex items-start gap-3">
                  <ShotKeyframeThumb
                    src={shot.keyframe ? keyframeUrl(jobId, shot.id, isOfflineDemo) : ""}
                    alt={`Shot ${shot.index} keyframe`}
                    className="aspect-video w-24 shrink-0 rounded-[8px] bg-surface-2 object-cover ring-1 ring-[var(--hairline)]"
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
                        className={`font-mono text-[11px] ${
                          shot.source === "ffmpeg-fallback"
                            ? "text-danger"
                            : "text-text-muted"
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
                          <span className="font-medium text-text">
                            {shot.production_label}
                          </span>{" "}
                          <span className="font-mono tabular-nums text-text-muted">
                            (
                            {typeof shot.label_confidence === "number"
                              ? shot.label_confidence.toFixed(2)
                              : "—"}
                            )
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
