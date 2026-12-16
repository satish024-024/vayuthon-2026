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

  // Newest job with is_demo_precomputed and neural_status === "completed".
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
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8 sm:px-8 sm:py-12">
        <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hairline)] pb-5">
          <span className="font-mono text-[13px] font-semibold tracking-[0.14em] text-text">
            CUTWISE
          </span>
          <span className="type-mono text-text-muted">{COPY.licenceLine}</span>
        </header>

        <section
          aria-labelledby="hero-heading"
          className="grid grid-cols-1 gap-8 border-b border-[var(--hairline)] pb-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-end"
        >
          <div className="flex flex-col gap-4">
            <h1
              id="hero-heading"
              className="max-w-xl text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-text sm:text-[34px]"
            >
              Shot structure alongside predicted fMRI response
            </h1>
            <p className="max-w-xl type-body text-text-muted">
              Inspect shot boundaries from{" "}
              <span className="font-mono text-[13px] text-text">rea-video</span>{" "}
              synchronized with{" "}
              <span className="font-mono text-[13px] text-text">TRIBE v2</span>{" "}
              cortical predictions on the fsaverage5 surface, then design
              timestamped editing experiments.
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t border-[var(--hairline)] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-medium text-text">
                Precomputed sample
              </span>
              {sampleJob ? (
                <span className="type-mono text-text-muted">
                  {sampleJob.job_id}
                </span>
              ) : null}
            </div>

            {sampleJob ? (
              <>
                <p className="type-caption">
                  {sampleJob.duration_s.toFixed(1)} s video, {sampleJob.shots}{" "}
                  shots, TRIBE v2 cortical predictions imported.
                </p>
                <Link
                  href={`/jobs/${encodeURIComponent(sampleJob.job_id)}`}
                  className="ui-press inline-flex items-center justify-center rounded-[var(--radius)] bg-accent px-4 py-2.5 text-[13px] font-medium text-bg transition-colors duration-150 hover:bg-accent/90 motion-reduce:transition-none"
                >
                  Open sample workspace
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  className="inline-flex cursor-not-allowed items-center justify-center rounded-[var(--radius)] bg-surface-2 px-4 py-2.5 text-[13px] font-medium text-text-muted opacity-60"
                >
                  Open sample workspace
                </button>
                <p className="type-caption">
                  {loading
                    ? "Checking backend for precomputed sample…"
                    : "No precomputed sample available"}
                </p>
              </>
            )}
          </div>
        </section>

        <main className="grid grid-cols-1 gap-10 md:grid-cols-[1.05fr_0.95fr]">
          <UploadPanel />
          <JobList jobs={jobs} loading={loading} error={error} />
        </main>

        <footer className="border-t border-[var(--hairline)] pt-5 text-[12px] leading-relaxed text-text-muted">
          {COPY.notLiveScan}
        </footer>
      </div>
    </div>
  );
}
