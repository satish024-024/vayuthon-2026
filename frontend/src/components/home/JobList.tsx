"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { COPY } from "@/lib/copy";
import type { JobListItem } from "@/lib/types";

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0.0 s";
  return `${seconds.toFixed(1)} s`;
}

function statusDotClass(status: JobListItem["status"]): string {
  if (status === "completed") return "bg-ok";
  if (status === "failed") return "bg-danger";
  return "bg-amber";
}

function statusTextClass(status: JobListItem["status"]): string {
  if (status === "completed") return "text-text-secondary";
  if (status === "failed") return "text-danger";
  return "text-amber-ink";
}

function neuralTextClass(neural: JobListItem["neural_status"]): string {
  if (neural === "completed") return "font-medium text-text";
  if (neural === "failed") return "font-medium text-danger";
  return "text-text-muted";
}

function jobTargetHref(job: JobListItem): string {
  const encoded = encodeURIComponent(job.job_id);
  if (job.status !== "completed" && job.status !== "failed") {
    return `/jobs/${encoded}/analyzing`;
  }
  return `/jobs/${encoded}`;
}

export function JobList({
  jobs,
  loading,
  error,
  onRetry,
}: {
  jobs: JobListItem[];
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}) {
  return (
    <section aria-labelledby="recent-jobs-heading" className="flex flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="recent-jobs-heading" className="type-title text-text">
          Recent jobs
        </h2>
        <span className="text-[12px] tabular-nums text-text-muted">
          {loading ? "…" : `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}`}
        </span>
      </div>

      {loading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading recent jobs"
          className="flex flex-col divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              style={{ "--stagger-delay": `${idx * 60}ms` } as CSSProperties}
              className="cutwise-stagger-item flex flex-col gap-2 py-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="h-3.5 w-32 rounded-full bg-[#EAD9C4]" />
                <div className="h-3 w-16 rounded-full bg-[#F0E2D0]" />
              </div>
              <div className="h-3 w-48 rounded-full bg-[#F0E2D0]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-danger/60 pl-4 text-[12.5px]"
        >
          <div className="flex flex-col gap-0.5">
            <span className="font-medium text-danger">{error}</span>
            <span className="text-[12px] text-text-secondary">
              What remains: saved local analyses stay on disk. Next: ensure backend is running on port 8000 and click Retry.
            </span>
          </div>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="ui-press rounded-full border border-[var(--border)] bg-surface-1 px-3 py-1 text-[11.5px] font-medium text-text hover:border-coral hover:text-coral"
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : jobs.length === 0 ? (
        <div className="border-t border-[var(--hairline)] py-8 text-[13.5px] text-text-secondary">
          No jobs recorded on this backend yet.
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
          {jobs.map((job, idx) => (
            <li
              key={job.job_id}
              style={{ "--stagger-delay": `${Math.min(idx, 10) * 35}ms` } as CSSProperties}
              className="cutwise-stagger-item"
            >
              <Link
                href={jobTargetHref(job)}
                className="ui-press group flex flex-col gap-1.5 py-3.5 transition-colors duration-150 hover:bg-surface-2/55 motion-reduce:transition-none"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-[12.5px] font-semibold text-text transition-colors group-hover:text-coral">
                      {job.job_id}
                    </span>
                    {job.is_demo_precomputed && (
                      <span className="text-[11.5px] text-text-muted">
                        · {COPY.demoBadge}
                      </span>
                    )}
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 text-[12px] ${statusTextClass(job.status)}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${statusDotClass(job.status)}`}
                    />
                    {job.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11.5px] tabular-nums text-text-secondary">
                  <span>
                    neural{" "}
                    <span className={neuralTextClass(job.neural_status)}>
                      {job.neural_status}
                    </span>
                  </span>
                  <span>{formatDuration(job.duration_s)}</span>
                  <span>
                    {job.shots} {job.shots === 1 ? "shot" : "shots"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
