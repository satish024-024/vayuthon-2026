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

const STAGE_NOTES: Partial<Record<JobStatus, string>> = {
  queued: "Waiting in local job queue",
  validating: "Checking container, streams, and size/duration limits",
  preparing_video: "Extracting technical metadata and preparing media",
  analysing_shots: "Detecting shot boundaries and keyframes",
  running_tribe: "Awaiting or importing TRIBE v2 cortical predictions",
  processing_signals: "Computing per-timestep signal summaries",
  generating_recommendations: "Drafting timestamped editing experiments",
  completed: "Analysis artifacts ready",
};

function StageNode({
  state,
}: {
  state: "done" | "active" | "pending" | "failed";
}) {
  if (state === "done") {
    return (
      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-teal/50 bg-tint-mint text-teal-ink">
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.5 6.2 5 8.7 9.5 3.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="cutwise-check-draw"
          />
        </svg>
      </span>
    );
  }

  if (state === "active") {
    return (
      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className="cutwise-pulse-ring absolute inset-0 rounded-full bg-coral/30"
        />
        <span className="relative h-2.5 w-2.5 rounded-full bg-coral ring-4 ring-tint-peach" />
      </span>
    );
  }

  if (state === "failed") {
    return (
      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-danger bg-tint-peach text-danger">
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.5 2.5 7.5 7.5M7.5 2.5 2.5 7.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
      <span className="h-2 w-2 rounded-full border border-[var(--border)] bg-surface-2" />
    </span>
  );
}

function WorkspaceSkeleton() {
  return (
    <section
      aria-label="Workspace preview loading"
      className="flex flex-col gap-3 border-t border-[var(--hairline)] pt-6"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13.5px] font-semibold text-text">
          Workspace layout preview
        </span>
        <span className="type-caption">
          Opens automatically when the job completes
        </span>
      </div>

      <div className="overflow-hidden rounded-[24px] border border-[var(--hairline)] bg-surface-1 shadow-warm">
        <div className="grid grid-cols-1 divide-y divide-[var(--hairline)] lg:grid-cols-[24fr_52fr_24fr] lg:divide-x lg:divide-y-0">
          <div className="flex flex-col gap-3 p-4">
            <div className="cutwise-shimmer aspect-video w-full rounded-[12px] bg-surface-2" />
            <div className="flex gap-2">
              <div className="cutwise-shimmer h-7 w-14 rounded-full bg-surface-2" />
              <div className="cutwise-shimmer h-7 w-10 rounded-full bg-surface-2" />
              <div className="cutwise-shimmer h-7 w-10 rounded-full bg-surface-2" />
            </div>
            <div className="cutwise-shimmer h-3 w-3/4 rounded-full bg-surface-2" />
          </div>

          <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 bg-tint-sky/25 p-6">
            <div className="cutwise-shimmer h-28 w-36 rounded-full bg-surface-2" />
            <div className="cutwise-shimmer h-3 w-44 rounded-full bg-surface-2" />
          </div>

          <div className="flex flex-col gap-3 p-4">
            <div className="cutwise-shimmer h-5 w-20 rounded-full bg-surface-2" />
            <div className="cutwise-shimmer aspect-video w-full rounded-[12px] bg-surface-2" />
            <div className="cutwise-shimmer h-3 w-full rounded-full bg-surface-2" />
            <div className="cutwise-shimmer h-3 w-2/3 rounded-full bg-surface-2" />
          </div>
        </div>

        <div className="border-t border-[var(--hairline)] bg-surface-2/40 p-3">
          <div className="cutwise-shimmer h-8 w-full rounded-[12px] bg-surface-2" />
        </div>
      </div>
    </section>
  );
}

export function ProgressView() {
  const { analysis, jobId } = useJob();

  if (!analysis) {
    return (
      <div className="mx-auto max-w-3xl py-8 text-[14px] text-text-secondary">
        Loading job <span className="type-mono text-text">{jobId}</span>…
      </div>
    );
  }

  const currentStatus = analysis.status;
  const isFailed = currentStatus === "failed";
  const currentPipelineIdx = CONTRACT_STAGES.indexOf(currentStatus);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-4">
      <style>{`
        @keyframes cutwiseCheckDraw {
          from {
            stroke-dashoffset: 18;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
        @keyframes cutwisePulseRing {
          0% {
            transform: scale(0.8);
            opacity: 0.75;
          }
          70% {
            transform: scale(1.4);
            opacity: 0;
          }
          100% {
            transform: scale(1.4);
            opacity: 0;
          }
        }
        @keyframes cutwiseShimmer {
          0% {
            opacity: 0.48;
          }
          50% {
            opacity: 0.88;
          }
          100% {
            opacity: 0.48;
          }
        }
        .cutwise-check-draw {
          stroke-dasharray: 18;
          stroke-dashoffset: 0;
          animation: cutwiseCheckDraw 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cutwise-pulse-ring {
          animation: cutwisePulseRing 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .cutwise-shimmer {
          animation: cutwiseShimmer 1.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-check-draw,
          .cutwise-pulse-ring,
          .cutwise-shimmer {
            animation: none !important;
          }
        }
      `}</style>

      <header className="flex flex-col gap-2 border-b border-[var(--hairline)] pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="type-display text-text">
            Analysis{" "}
            <span className="font-script text-[44px] font-bold text-coral">
              progress
            </span>
          </h1>
          <span className="type-mono rounded-full bg-surface-2 px-3 py-0.5 text-text-secondary">
            {analysis.job_id}
          </span>
        </div>
        <p className="max-w-2xl type-body text-text-secondary">
          Real stage status from the backend. TRIBE v2 inference is a separate
          Colab import, so completed with neural unavailable is a normal end
          state.
        </p>
      </header>

      {isFailed && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[24px] border border-danger/40 bg-tint-peach p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[14px] font-semibold text-danger">
              Job failed
            </span>
            <Link
              href="/"
              className="ui-press rounded-full border border-[var(--border)] bg-surface-1 px-3.5 py-1.5 text-[12px] font-medium text-text hover:border-text/40"
            >
              Back to home
            </Link>
          </div>
          {analysis.stage_errors.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {analysis.stage_errors.map((err, idx) => (
                <li
                  key={`${err.stage}-${idx}`}
                  className="rounded-[12px] bg-surface-1 px-3 py-2 font-mono text-[12px] text-danger"
                >
                  <span className="font-semibold">{err.stage}:</span>{" "}
                  {err.error}
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-caption">No stage error details were recorded.</p>
          )}
        </div>
      )}

      <ol
        aria-label="Processing pipeline stages"
        className="flex flex-col rounded-[24px] border border-[var(--hairline)] bg-surface-1 p-5 shadow-warm"
      >
        {CONTRACT_STAGES.map((stage, idx) => {
          const isCurrent = !isFailed && stage === currentStatus;
          const isDone =
            !isFailed && currentPipelineIdx > CONTRACT_STAGES.indexOf(stage);
          const isLast = idx === CONTRACT_STAGES.length - 1 && !isFailed;
          const nodeState = isDone ? "done" : isCurrent ? "active" : "pending";

          return (
            <li key={stage} className="relative flex gap-4 pb-5 last:pb-0">
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-6 bottom-0 left-[11px] w-px ${
                    isDone ? "bg-teal/55" : "bg-[var(--hairline)]"
                  }`}
                />
              ) : null}

              <StageNode state={nodeState} />

              <div
                className={`flex min-w-0 flex-1 items-baseline justify-between gap-4 rounded-[12px] px-3 py-1.5 transition-colors duration-200 motion-reduce:transition-none ${
                  isCurrent ? "bg-tint-peach/65" : ""
                }`}
              >
                <div className="flex flex-col gap-0.5">
                  <span
                    className={`text-[14px] ${
                      isCurrent
                        ? "font-semibold text-text"
                        : isDone
                          ? "font-medium text-text"
                          : "text-text-muted"
                    }`}
                  >
                    {STAGE_LABELS[stage]}
                  </span>
                  {isCurrent && STAGE_NOTES[stage] ? (
                    <span className="type-caption">{STAGE_NOTES[stage]}</span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="type-mono text-[11px] text-text-secondary">
                    {stage}
                  </span>
                </div>
              </div>
            </li>
          );
        })}

        {isFailed ? (
          <li className="relative flex gap-4 pt-1">
            <StageNode state="failed" />
            <div className="flex min-w-0 flex-1 items-baseline justify-between gap-4 rounded-[12px] bg-tint-peach px-3 py-1.5">
              <span className="text-[14px] font-semibold text-danger">
                {STAGE_LABELS.failed}
              </span>
              <span className="type-mono text-[11px] text-danger">failed</span>
            </div>
          </li>
        ) : null}
      </ol>

      {!isFailed && analysis.stage_errors.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-[var(--hairline)] pt-4">
          <h2 className="text-[13px] font-semibold text-text">Stage notices</h2>
          <ul className="flex flex-col gap-1.5">
            {analysis.stage_errors.map((err, idx) => (
              <li
                key={`${err.stage}-${idx}`}
                className="rounded-[12px] bg-tint-peach px-3 py-2 font-mono text-[12px] text-danger"
              >
                <span className="font-semibold">{err.stage}:</span> {err.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isFailed && <WorkspaceSkeleton />}
    </div>
  );
}
