"use client";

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

export function JobList({
  jobs,
  loading,
  error,
}: {
  jobs: JobListItem[];
  loading: boolean;
  error: string | null;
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
          aria-label="Loading recent jobs"
          className="flex flex-col divide-y divide-[var(--hairline)] overflow-hidden rounded-[18px] border border-[var(--hairline)] bg-surface-1 px-4 shadow-warm"
        >
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex flex-col gap-2 py-4">
              <div className="h-3.5 w-32 animate-pulse rounded-full bg-surface-2 motion-reduce:animate-none" />
              <div className="h-3 w-48 animate-pulse rounded-full bg-surface-2/70 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-[18px] border border-danger/40 bg-surface-warn px-4 py-3 text-[12.5px] text-danger"
        >
          {error}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-[18px] border border-[var(--hairline)] bg-surface-1 px-4 py-8 text-center text-[13.5px] text-text-secondary shadow-warm">
          No jobs recorded on this backend yet.
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--hairline)] overflow-hidden rounded-[18px] border border-[var(--hairline)] bg-surface-1 shadow-warm">
          {jobs.map((job) => (
            <li key={job.job_id}>
              <Link
                href={`/jobs/${encodeURIComponent(job.job_id)}`}
                className="ui-press group flex flex-col gap-1.5 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-2/55 motion-reduce:transition-none"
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
