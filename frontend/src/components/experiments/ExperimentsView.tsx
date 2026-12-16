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
    <div className="flex flex-col gap-3">
      <header className="flex flex-col gap-1 border-b border-border pb-2">
        <h1 className="text-[13px] font-medium text-text">Experiments</h1>
        <p className="text-[12px] text-text-muted">{COPY.experimentLine}</p>
      </header>

      {sorted.length === 0 ? (
        <div className="flex flex-col gap-2">
          <EmptyState
            reason={
              status === "completed"
                ? "No recommendations generated for this job"
                : `Job status is ${status}. Recommendations are available once the job completes.`
            }
          />
          {recommendationErrors.length > 0 ? (
            <ul className="flex flex-col gap-1 text-[12px]">
              {recommendationErrors.map((e, i) => (
                <li
                  key={`${e.stage}-${i}`}
                  className="rounded-[var(--radius)] border border-danger bg-surface-2 px-2.5 py-2"
                >
                  <span className="font-mono text-[11px] text-danger">
                    {e.stage}
                  </span>
                  <p className="text-text">{e.error}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <ol className="flex flex-col gap-3">
          {sorted.map((rec, i) => (
            <li
              key={`${rec.start_time}-${rec.end_time}-${i}`}
              className="flex flex-col gap-2 rounded-[var(--radius)] border border-border bg-surface-1 p-3"
            >
              <RecommendationCard rec={rec} index={i} />
              <Link
                href={`${base}?t=${rec.start_time}`}
                className="self-start rounded-[var(--radius)] border border-border bg-surface-2 px-2.5 py-1 text-[12px] text-text hover:border-accent"
              >
                Open at timestamp{" "}
                <span className="font-mono tabular-nums">
                  {fmtTime(rec.start_time)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
