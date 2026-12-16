"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { listJobs, ApiError } from "@/lib/api";
import { COPY } from "@/lib/copy";
import type { JobListItem } from "@/lib/types";
import { JobList } from "@/components/home/JobList";
import {
  UploadHeroHeader,
  UploadHonestyFooter,
} from "@/components/home/UploadHero";
import { UploadPanel } from "@/components/home/UploadPanel";

export default function HomePage() {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setError(null);
    try {
      const items = await listJobs();
      setJobs(items);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not reach backend to list jobs."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const sampleJob = useMemo(
    () =>
      jobs.find(
        (j) => j.is_demo_precomputed && j.neural_status === "completed"
      ) ?? null,
    [jobs]
  );

  return (
    <div className="min-h-screen bg-bg text-text">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-8 px-4 py-5 sm:px-8 sm:py-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-coral"
            />
            <span className="text-[13px] font-semibold tracking-[0.2em] text-text">
              CUTWISE
            </span>
          </div>

          {sampleJob ? (
            <Link
              href={`/jobs/${encodeURIComponent(sampleJob.job_id)}`}
              className="ui-press inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-surface-1 px-4 py-1.5 text-[13px] font-medium text-text transition-colors hover:border-text/50 sm:px-5 sm:py-2 sm:text-[13.5px]"
            >
              <span>Open sample workspace</span>
              <span aria-hidden="true" className="text-coral">
                →
              </span>
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-[var(--hairline)] bg-surface-2/60 px-4 py-1.5 text-[13px] font-medium text-text-muted sm:px-5 sm:py-2 sm:text-[13.5px]"
            >
              <span>Open sample workspace</span>
              <span aria-hidden="true">→</span>
            </span>
          )}
        </header>

        <main className="flex flex-col gap-7 sm:gap-8">
          <UploadHeroHeader />

          <UploadPanel onJobCompleted={() => void loadJobs()} />

          <UploadHonestyFooter />

          {/* Below-the-fold recent jobs and precomputed sample as clean hairline rows */}
          <section
            aria-label="Recent jobs and precomputed sample"
            className="mt-6 flex flex-col gap-6 border-t border-[var(--hairline)] pt-8"
          >
            {sampleJob ? (
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] pb-5">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-[14px] font-semibold text-text">
                      Precomputed sample
                    </span>
                    <span className="font-mono text-[11.5px] tabular-nums text-text-muted">
                      {sampleJob.job_id}
                    </span>
                  </div>
                  <p className="text-[13px] text-text-secondary">
                    {sampleJob.duration_s.toFixed(1)} s video · {sampleJob.shots}{" "}
                    shots · TRIBE v2 cortical predictions imported.
                  </p>
                </div>

                <Link
                  href={`/jobs/${encodeURIComponent(sampleJob.job_id)}`}
                  className="text-[13px] font-medium text-coral hover:text-coral-hover"
                >
                  Open workspace →
                </Link>
              </div>
            ) : null}

            <JobList jobs={jobs} loading={loading} error={error} />
          </section>
        </main>

        <footer className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--hairline)] pt-5 text-[12px] text-text-muted">
          <span>{COPY.licenceLine}</span>
          <span>{COPY.notLiveScan}</span>
        </footer>
      </div>
    </div>
  );
}
