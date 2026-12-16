"use client";

import Link from "next/link";
import { useMemo } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import { RecommendationCard } from "@/components/shared/RecommendationCard";
import { COPY } from "@/lib/copy";
import { fmtTime } from "@/lib/timeline";
import { useJob } from "@/lib/job-context";

export function ExperimentsView() {
  const { jobId, analysis, recommendations } = useJob();

  const sorted = useMemo(
    () => [...recommendations].sort((a, b) => a.start_time - b.start_time),
    [recommendations]
  );

  const recommendationErrors = (analysis?.stage_errors ?? []).filter(
    (e) => /recommend/i.test(e.stage) || /recommend/i.test(e.error)
  );

  const base = `/jobs/${encodeURIComponent(jobId)}`;
  const status = analysis?.status ?? "unknown";

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-2">
      <header className="flex flex-col gap-2 border-b border-[var(--hairline)] pb-5">
        <div className="flex items-baseline gap-3">
          <h1 className="type-display text-text">Editing experiments</h1>
          <span className="type-mono text-text-muted">
            {sorted.length}{" "}
            {sorted.length === 1 ? "experiment" : "experiments"}
          </span>
        </div>
        <p className="max-w-2xl type-body text-text-muted">
          {COPY.experimentLine}
        </p>
      </header>

      {sorted.length === 0 ? (
        <div className="flex flex-col gap-3">
          <EmptyState
            reason={
              status === "completed"
                ? "No recommendations generated for this job"
                : `Job status is ${status}. Recommendations are available once the job completes.`
            }
          />
          {recommendationErrors.length > 0 ? (
            <ul className="flex flex-col gap-1.5 text-[12px]">
              {recommendationErrors.map((e, i) => (
                <li
                  key={`${e.stage}-${i}`}
                  className="rounded-[var(--radius)] border border-danger/50 bg-danger/10 px-3 py-2.5"
                >
                  <span className="font-mono text-[11px] text-danger">
                    {e.stage}
                  </span>
                  <p className="mt-0.5 text-text">{e.error}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <ol className="divide-y divide-[var(--hairline)] border-b border-[var(--hairline)]">
          {sorted.map((rec, i) => (
            <li
              key={`${rec.start_time}-${rec.end_time}-${i}`}
              className="grid grid-cols-1 gap-4 py-6 first:pt-2 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8"
            >
              <div className="flex flex-col items-start gap-2.5">
                <span className="type-mono text-text-muted">
                  Experiment {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-mono text-[18px] font-semibold tracking-tight tabular-nums text-text">
                  {fmtTime(rec.start_time)}–{fmtTime(rec.end_time)}
                </span>
                <Link
                  href={`${base}?t=${rec.start_time}`}
                  className="ui-press inline-flex items-center rounded-[var(--radius)] border border-border bg-surface-2 px-3 py-1.5 text-[12px] font-medium text-text hover:border-accent hover:text-accent"
                >
                  Open at {fmtTime(rec.start_time)}
                </Link>
              </div>

              <div className="max-w-2xl">
                <RecommendationCard rec={rec} index={i} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
