"use client";

import { useEffect, useMemo, useState } from "react";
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

  const sampleJob = useMemo(
    () =>
      jobs.find(
        (j) => j.is_demo_precomputed && j.neural_status === "completed"
      ) ?? null,
    [jobs]
  );

  return (
    <div className="min-h-screen bg-bg text-text">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8 sm:px-8 sm:py-12">
        <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hairline)] pb-5">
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

        <section
          aria-labelledby="hero-heading"
          className="grid grid-cols-1 gap-8 border-b border-[var(--hairline)] pb-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center"
        >
          <div className="flex flex-col gap-4">
            <h1
              id="hero-heading"
              className="type-display max-w-xl text-text"
            >
              Shot structure alongside predicted fMRI response
            </h1>
            <p className="max-w-xl text-[15.5px] leading-[1.6] text-text-secondary">
              Inspect shot boundaries from{" "}
              <span className="font-medium text-text">rea-video</span>{" "}
              synchronized with{" "}
              <span className="font-medium text-text">TRIBE v2</span>{" "}
              cortical predictions on the fsaverage5 surface, then design
              timestamped editing experiments.
            </p>
          </div>

          <div className="flex flex-col gap-3.5 border-t border-[var(--hairline)] pt-6 lg:border-t-0 lg:pt-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold text-text">
                Precomputed sample
              </span>
              {sampleJob ? (
                <span className="font-mono text-[11.5px] tabular-nums text-text-muted">
                  {sampleJob.job_id}
                </span>
              ) : null}
            </div>

            {sampleJob ? (
              <>
                <p className="text-[13.5px] leading-relaxed text-text-secondary">
                  {sampleJob.duration_s.toFixed(1)} s video · {sampleJob.shots}{" "}
                  shots · TRIBE v2 cortical predictions imported.
                </p>
                <MagneticLink
                  href={`/jobs/${encodeURIComponent(sampleJob.job_id)}`}
                  className="rounded-full bg-coral px-5 py-3 text-[13.5px] font-semibold text-surface-1 shadow-xs hover:bg-coral-hover"
                >
                  Open sample workspace
                </MagneticLink>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  className="inline-flex cursor-not-allowed items-center justify-center rounded-full bg-surface-2 px-5 py-3 text-[13.5px] font-medium text-text-muted opacity-70"
                >
                  Open sample workspace
                </button>
                <p className="text-[12.5px] text-text-secondary">
                  {loading
                    ? "Checking backend for precomputed sample…"
                    : "No precomputed sample available"}
                </p>
              </>
            )}
          </div>
        </section>

        <main className="grid grid-cols-1 gap-8 md:grid-cols-[1.05fr_0.95fr]">
          <UploadPanel />
          <div className="border-t border-[var(--hairline)] pt-6 md:border-t-0 md:pt-0">
            <JobList jobs={jobs} loading={loading} error={error} />
          </div>
        </main>

        <footer className="border-t border-[var(--hairline)] pt-5 text-[12.5px] leading-relaxed text-text-secondary">
          {COPY.notLiveScan}
        </footer>
      </div>
    </div>
  );
}
