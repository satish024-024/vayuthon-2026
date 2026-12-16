"use client";

import Link from "next/link";
import { COPY } from "@/lib/copy";
import type { JobListItem } from "@/lib/types";

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0.0 s";
  return `${seconds.toFixed(1)} s`;
}

function statusDotClass(status: JobListItem["status"]): string {
  if (status === "completed") return "bg-teal";
  if (status === "failed") return "bg-danger";
  return "bg-amber";
}

function statusPillClass(status: JobListItem["status"]): string {
  if (status === "completed") return "bg-tint-mint text-teal-ink";
  if (status === "failed") return "bg-tint-peach text-danger";
  return "bg-tint-peach text-amber-ink";
}

function neuralTextClass(neural: JobListItem["neural_status"]): string {
  if (neural === "completed") return "font-medium text-teal-ink";
  if (neural === "failed") return "font-medium text-danger";
  return "text-text-secondary";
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
        <span className="type-mono rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] text-text-secondary">
          {loading ? "…" : `${jobs.length} total`}
        </span>
      </div>

      {loading ? (
        <div
          aria-label="Loading recent jobs"
          className="flex flex-col divide-y divide-[var(--hairline)] overflow-hidden rounded-[24px] border border-[var(--hairline)] bg-surface-1 px-4 shadow-warm"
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
          className="rounded-[24px] border border-danger/40 bg-tint-peach px-4 py-3 text-[12.5px] text-danger"
        >
          {error}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--hairline)] bg-surface-1 px-4 py-8 text-center text-[13.5px] text-text-secondary shadow-warm">
          <span className="font-script mr-1.5 text-[20px] font-bold text-violet">
            Quiet stage —
          </span>
          no jobs recorded on this backend yet.
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--hairline)] overflow-hidden rounded-[24px] border border-[var(--hairline)] bg-surface-1 shadow-warm">
          {jobs.map((job) => (
            <li key={job.job_id}>
              <Link
                href={`/jobs/${encodeURIComponent(job.job_id)}`}
                className="ui-press group flex flex-col gap-1.5 px-4 py-3.5 transition-colors duration-150 hover:bg-tint-sky/35 motion-reduce:transition-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(job.status)}`}
                    />
                    <span className="type-mono font-semibold text-text transition-colors group-hover:text-coral">
                      {job.job_id}
                    </span>
                    {job.is_demo_precomputed && (
                      <span className="rounded-full bg-tint-lavender px-2 py-0.5 text-[11px] font-medium text-violet">
                        {COPY.demoBadge}
                      </span>
                    )}
                  </div>

                  <span
                    className={`type-mono shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusPillClass(job.status)}`}
                  >
                    {job.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pl-4.5 type-mono text-[11px] text-text-secondary">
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
