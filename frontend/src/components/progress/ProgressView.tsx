"use client";

import Link from "next/link";
import { useJob } from "@/lib/job-context";
import { CONTRACT_STAGES, type JobStatus } from "@/lib/types";

const STAGE_LABELS: Record<JobStatus, string> = {
  queued: "Queued",
  validating: "Validating video",
  preparing_video: "Preparing video",
  analysing_shots: "Analysing shots",
  running_tribe: "Running TRIBE v2",
  processing_signals: "Processing signals",
  generating_recommendations: "Generating recommendations",
  completed: "Completed",
  failed: "Failed",
};

const ALL_CONTRACT_STATES: readonly JobStatus[] = [
  ...CONTRACT_STAGES,
  "failed",
] as const;

export function ProgressView() {
  const { analysis, jobId } = useJob();

  if (!analysis) {
    return (
      <div className="rounded-[var(--radius)] border border-border bg-surface-1 p-6 text-xs text-text-muted">
        Loading job {jobId}…
      </div>
    );
  }

  const currentStatus = analysis.status;
  const isFailed = currentStatus === "failed";
  const currentPipelineIdx = CONTRACT_STAGES.indexOf(currentStatus);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-1 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-sm font-medium text-text">Analysis progress</h1>
          <span className="font-mono text-xs text-text-muted">
            {analysis.job_id}
          </span>
        </div>
        <p className="text-xs text-text-muted">
          TRIBE v2 inference is a separate Colab import, so completed with neural
          unavailable is a normal end state.
        </p>
      </div>

      {isFailed && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[var(--radius)] border border-danger bg-surface-1 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-danger">
              Job failed
            </span>
            <Link
              href="/"
              className="rounded-[var(--radius)] border border-border bg-surface-2 px-2.5 py-1 text-xs text-text hover:border-text-muted"
            >
              Back to home
            </Link>
          </div>
          {analysis.stage_errors.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {analysis.stage_errors.map((err, idx) => (
                <li
                  key={`${err.stage}-${idx}`}
                  className="rounded-[var(--radius)] border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-danger"
                >
                  <span className="font-semibold">{err.stage}:</span>{" "}
                  {err.error}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-text-muted">
              No stage error details were recorded.
            </p>
          )}
        </div>
      )}

      <ol className="flex flex-col divide-y divide-border rounded-[var(--radius)] border border-border bg-surface-1">
        {ALL_CONTRACT_STATES.map((stage, idx) => {
          const isCurrent = stage === currentStatus;
          const isDone =
            !isFailed &&
            stage !== "failed" &&
            currentPipelineIdx > CONTRACT_STAGES.indexOf(stage);

          return (
            <li
              key={stage}
              className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
                isCurrent ? "bg-surface-2" : ""
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isCurrent
                      ? stage === "failed"
                        ? "text-danger"
                        : "text-accent"
                      : isDone
                        ? "text-ok"
                        : "text-text-muted"
                  }`}
                >
                  {isDone ? "✓" : String(idx + 1).padStart(2, "0")}
                </span>
                <span
                  className={`text-xs ${
                    isCurrent
                      ? "font-medium text-text"
                      : isDone
                        ? "text-text"
                        : "text-text-muted"
                  }`}
                >
                  {STAGE_LABELS[stage]}
                </span>
              </div>

              <span className="font-mono text-[11px] text-text-muted">
                {stage}
              </span>
            </li>
          );
        })}
      </ol>

      {!isFailed && analysis.stage_errors.length > 0 && (
        <div className="flex flex-col gap-2 rounded-[var(--radius)] border border-border bg-surface-1 p-4">
          <h2 className="text-xs font-medium text-text">Stage notices</h2>
          <ul className="flex flex-col gap-1.5">
            {analysis.stage_errors.map((err, idx) => (
              <li
                key={`${err.stage}-${idx}`}
                className="rounded-[var(--radius)] border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-danger"
              >
                <span className="font-semibold">{err.stage}:</span> {err.error}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
