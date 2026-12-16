"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { listJobs, ApiError } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { STATIC_DEMO_JOB_ITEM } from "@/lib/static-demo";
import type { JobListItem } from "@/lib/types";
import { HeroLanding } from "@/components/home/HeroLanding";
import { JobList } from "@/components/home/JobList";
import { UploadPanel } from "@/components/home/UploadPanel";

export default function HomePage() {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const uploadStageRef = useRef<HTMLDivElement | null>(null);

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

  const liveSample = useMemo(
    () =>
      jobs.find(
        (j) => j.is_demo_precomputed && j.neural_status === "completed"
      ) ?? null,
    [jobs]
  );

  const isOfflineSample = Boolean(error && !liveSample);
  const sampleJob = liveSample ?? (isOfflineSample ? STATIC_DEMO_JOB_ITEM : null);

  const jumpToUpload = useCallback(() => {
    const el = uploadStageRef.current;
    if (!el) return;
    if (typeof window !== "undefined") {
      if (window.location.hash !== "#upload") {
        window.history.replaceState(null, "", "#upload");
      }
    }
    el.scrollIntoView({ behavior: "auto", block: "start" });
    const focusTarget =
      el.querySelector<HTMLElement>('button[aria-label="Browse files"]') ??
      el.querySelector<HTMLElement>("#stimulus-file-input") ??
      el;
    focusTarget.focus({ preventScroll: true });
  }, []);

  return (
    <div className="min-h-screen bg-[#FBF5EC] text-text">
      <main className="flex flex-col">
        <HeroLanding
          sampleJobId={sampleJob?.job_id ?? null}
          onUploadClick={jumpToUpload}
        />

        <div
          id="upload"
          ref={uploadStageRef}
          tabIndex={-1}
          className="scroll-mt-2 border-t border-[var(--hairline)] outline-none"
        >
          <UploadPanel
            sampleJobId={sampleJob?.job_id ?? null}
            onJobCompleted={() => void loadJobs()}
          />
        </div>

        {/* Below-the-fold hairline rows for precomputed analysis + recent jobs */}
        <section
          aria-label="Recent jobs and precomputed analysis"
          className="cutwise-workspace-enter mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-8 pb-8 sm:px-8"
        >
          {sampleJob ? (
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] pb-5">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-[14px] font-semibold text-text">
                    {isOfflineSample ? COPY.offlineDemoBadge : COPY.demoBadge}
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
                className="group inline-flex items-center gap-1 text-[13px] font-medium text-coral transition-colors hover:text-coral-hover"
              >
                <span>Open workspace</span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-120 group-hover:translate-x-0.5 motion-reduce:transform-none"
                >
                  →
                </span>
              </Link>
            </div>
          ) : null}

          <JobList
            jobs={jobs}
            loading={loading}
            error={error}
            onRetry={() => void loadJobs()}
          />

          <footer className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--hairline)] pt-5 text-[12px] text-text-muted">
            <span>{COPY.licenceLine}</span>
            <span>{COPY.notLiveScan}</span>
          </footer>
        </section>
      </main>
    </div>
  );
}
