"use client";

import Link from "next/link";
import { COPY } from "@/lib/copy";
import type { JobListItem } from "@/lib/types";

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0.0s";
  return `${seconds.toFixed(1)}s`;
}

function statusTone(status: JobListItem["status"]): string {
  if (status === "completed") return "text-ok border-ok";
  if (status === "failed") return "text-danger border-danger";
  return "text-accent border-accent";
}

function neuralTone(neural: JobListItem["neural_status"]): string {
  if (neural === "completed") return "text-ok";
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
    <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface-1 p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-text">Recent jobs</h2>
        <span className="font-mono text-xs text-text-muted tabular-nums">
          {jobs.length}
        </span>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-text-muted">
          Loading jobs…
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-[var(--radius)] border border-danger bg-surface-2 px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-border bg-surface-2 px-3 py-6 text-center text-xs text-text-muted">
          No jobs found on this backend yet.
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-[var(--radius)] border border-border bg-surface-2">
          {jobs.map((job) => (
            <li key={job.job_id}>
              <Link
                href={`/jobs/${encodeURIComponent(job.job_id)}`}
                className="flex flex-col gap-1.5 px-3 py-2.5 transition-colors hover:bg-surface-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-text">
                    {job.job_id}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {job.is_demo_precomputed && (
                      <span className="rounded-[var(--radius)] border border-accent bg-accent-dim px-1.5 py-0.5 text-[11px] text-accent">
                        {COPY.demoBadge}
                      </span>
                    )}
                    <span
                      className={`rounded-[var(--radius)] border px-1.5 py-0.5 font-mono text-[11px] ${statusTone(
                        job.status
                      )}`}
                    >
                      {job.status}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-text-muted tabular-nums">
                  <span>
                    neural:{" "}
                    <span className={neuralTone(job.neural_status)}>
                      {job.neural_status}
                    </span>
                  </span>
                  <span>duration: {formatDuration(job.duration_s)}</span>
                  <span>shots: {job.shots}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
