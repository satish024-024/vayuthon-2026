"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { listJobs, ApiError } from "@/lib/api";
import { COPY } from "@/lib/copy";
import type { JobListItem } from "@/lib/types";
import { JobList } from "@/components/home/JobList";
import { UploadPanel } from "@/components/home/UploadPanel";
import { MagneticLink } from "@/components/shared/MagneticLink";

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
      <div className="mx-auto flex max-w-5xl flex-col gap-9 px-4 py-7 sm:px-8 sm:py-10">
        <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hairline)] pb-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-coral"
            />
            <span className="text-[13px] font-semibold tracking-[0.16em] text-text">
              CUTWISE
            </span>
          </div>
          <span className="text-[12px] text-text-secondary">
            {COPY.licenceLine}
          </span>
        </header>

        <section aria-labelledby="hero-heading" className="flex flex-col gap-3">
          <h1
            id="hero-heading"
            className="type-display max-w-3xl text-text"
          >
            Upload a stimulus for shot &amp; cortical analysis
          </h1>
          <p className="max-w-2xl text-[15px] leading-[1.6] text-text-secondary">
            Pair <span className="font-medium text-text">rea-video</span> shot
            structure with{" "}
            <span className="font-medium text-text">TRIBE v2</span> predicted
            fMRI responses on the fsaverage5 surface, then explore timestamped
            editing experiments.
          </p>
        </section>

        <main className="flex flex-col gap-10">
          <UploadPanel onJobCompleted={() => void loadJobs()} />

          <section
            aria-label="Precomputed sample and recent jobs"
            className="flex flex-col gap-8 border-t border-[var(--hairline)] pt-8"
          >
            <div className="flex flex-col justify-between gap-4 border-b border-[var(--hairline)] pb-7 sm:flex-row sm:items-center">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-[14px] font-semibold text-text">
                    Precomputed sample
                  </span>
                  {sampleJob ? (
                    <span className="font-mono text-[11.5px] tabular-nums text-text-muted">
                      {sampleJob.job_id}
                    </span>
                  ) : null}
                </div>
                <p className="text-[13px] text-text-secondary">
                  {sampleJob
                    ? `${sampleJob.duration_s.toFixed(1)} s video · ${sampleJob.shots} shots · TRIBE v2 cortical predictions imported.`
                    : loading
                      ? "Checking backend for precomputed sample…"
                      : "No precomputed sample available"}
                </p>
              </div>

              {sampleJob ? (
                <MagneticLink
                  href={`/jobs/${encodeURIComponent(sampleJob.job_id)}`}
                  className="shrink-0 rounded-full bg-coral px-5 py-2.5 text-[13px] font-semibold text-surface-1 shadow-xs hover:bg-coral-hover"
                >
                  Open sample workspace
                </MagneticLink>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex shrink-0 cursor-not-allowed items-center justify-center rounded-full bg-surface-2 px-5 py-2.5 text-[13px] font-medium text-text-muted opacity-70"
                >
                  Open sample workspace
                </button>
              )}
            </div>

            <JobList jobs={jobs} loading={loading} error={error} />
          </section>
        </main>

        <footer className="border-t border-[var(--hairline)] pt-5 text-[12.5px] leading-relaxed text-text-secondary">
          {COPY.notLiveScan}
        </footer>
      </div>
    </div>
  );
}
