"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { listJobs, ApiError } from "@/lib/api";
import { COPY } from "@/lib/copy";
import type { JobListItem } from "@/lib/types";
import { UploadPanel } from "@/components/home/UploadPanel";
import { JobList } from "@/components/home/JobList";

export default function HomePage() {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const items = await listJobs();
        if (!cancelled) {
          setJobs(items);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Could not reach backend to list jobs."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Newest job with is_demo_precomputed and neural_status === "completed"
  // listJobs() returns newest first.
  const sampleJob = useMemo(
    () =>
      jobs.find(
        (j) => j.is_demo_precomputed && j.neural_status === "completed"
      ) ?? null,
    [jobs]
  );

  return (
    <div className="min-h-screen bg-bg text-text">
      <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2 border-b border-border pb-5">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="font-mono text-base font-semibold tracking-tight text-text">
              CUTWISE
            </h1>
            <span className="font-mono text-xs text-text-muted">
              {COPY.licenceLine}
            </span>
          </div>
          <p className="max-w-2xl text-sm text-text-muted">
            {COPY.brainAlwaysOnLabel}
          </p>
        </header>

        <main className="grid grid-cols-1 gap-6 md:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col gap-6">
            <UploadPanel />

            <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-surface-1 p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-text">
                  Precomputed sample
                </h2>
                {sampleJob && (
                  <span className="font-mono text-xs text-text-muted tabular-nums">
                    {sampleJob.job_id}
                  </span>
                )}
              </div>

              {sampleJob ? (
                <Link
                  href={`/jobs/${encodeURIComponent(sampleJob.job_id)}`}
                  className="inline-flex items-center justify-center rounded-[var(--radius)] border border-accent bg-accent-dim px-4 py-2 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-bg"
                >
                  Open sample
                </Link>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled
                    className="inline-flex cursor-not-allowed items-center justify-center rounded-[var(--radius)] border border-border bg-surface-2 px-4 py-2 text-xs font-medium text-text-muted opacity-60"
                  >
                    Open sample
                  </button>
                  <p className="text-xs text-text-muted">
                    No precomputed sample available
                  </p>
                </div>
              )}
            </section>
          </div>

          <JobList jobs={jobs} loading={loading} error={error} />
        </main>

        <footer className="rounded-[var(--radius)] border border-border bg-surface-1 px-4 py-3 text-xs text-text-muted">
          {COPY.notLiveScan}
        </footer>
      </div>
    </div>
  );
}
