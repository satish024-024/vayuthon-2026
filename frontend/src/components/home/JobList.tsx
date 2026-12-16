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
  return "bg-accent";
}

function statusTextClass(status: JobListItem["status"]): string {
  if (status === "completed") return "text-ok";
  if (status === "failed") return "text-danger";
  return "text-accent";
}

function neuralTextClass(neural: JobListItem["neural_status"]): string {
  if (neural === "completed") return "text-text";
  if (neural === "failed") return "text-danger";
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
    <section aria-labelledby="recent-jobs-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="recent-jobs-heading" className="type-title text-text">
          Recent jobs
        </h2>
        <span className="type-mono text-text-muted">
          {loading ? "…" : `${jobs.length} total`}
        </span>
      </div>

      {loading ? (
        <div
          aria-label="Loading recent jobs"
          className="flex flex-col divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]"
        >
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex flex-col gap-2 py-3.5">
              <div className="h-3.5 w-32 animate-pulse rounded-[var(--radius)] bg-surface-2 motion-reduce:animate-none" />
              <div className="h-3 w-48 animate-pulse rounded-[var(--radius)] bg-surface-1 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-[var(--radius)] border border-danger/50 bg-danger/10 px-3.5 py-3 text-[12px] text-danger"
        >
          {error}
        </div>
      ) : jobs.length === 0 ? (
        <div className="border-y border-[var(--hairline)] py-8 text-center text-[13px] text-text-muted">
          No jobs recorded on this backend yet.
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
          {jobs.map((job) => (
            <li key={job.job_id}>
              <Link
                href={`/jobs/${encodeURIComponent(job.job_id)}`}
                className="ui-press group flex flex-col gap-1.5 px-2 py-3 transition-colors duration-150 hover:bg-surface-1/80 motion-reduce:transition-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass(job.status)}`}
                    />
                    <span className="type-mono font-medium text-text transition-colors group-hover:text-accent">
                      {job.job_id}
                    </span>
                    {job.is_demo_precomputed && (
                      <span className="rounded-[var(--radius)] bg-accent-dim px-1.5 py-0.5 text-[11px] font-medium text-accent">
                        {COPY.demoBadge}
                      </span>
                    )}
                  </div>

                  <span
                    className={`type-mono shrink-0 text-[11px] ${statusTextClass(job.status)}`}
                  >
                    {job.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pl-4 type-mono text-[11px] text-text-muted">
                  <span>
                    neural{" "}
                    <span className={neuralTextClass(job.neural_status)}>
                      {job.neural_status}
                    </span>
                  </span>
                  <span>duration {formatDuration(job.duration_s)}</span>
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
