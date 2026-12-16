"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, getJobStatus } from "@/lib/api";
import {
  deriveAnalyzingPresentation,
  type AnalyzingRailNode,
} from "@/lib/analyzing-progress";
import { useJob } from "@/lib/job-context";
import type { JobStatus, JobStatusResponse, StimulusKind } from "@/lib/types";

function RailNodeBadge({ node }: { node: AnalyzingRailNode }) {
  if (node.state === "done") {
    return (
      <span
        aria-hidden="true"
        className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-[#FCE3DD] text-coral"
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
          <path
            d="M2.5 6.3 5 8.8 9.5 3.6"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (node.state === "active") {
    return (
      <span
        aria-hidden="true"
        className="relative flex h-[20px] w-[20px] items-center justify-center rounded-full border-2 border-coral bg-[#FEF6F4]"
      >
        <span className="cutwise-node-pulse absolute inset-[-4px] rounded-full border border-coral/40" />
        <span className="h-2 w-2 rounded-full bg-coral" />
      </span>
    );
  }

  if (node.state === "failed") {
    return (
      <span
        aria-hidden="true"
        className="flex h-[20px] w-[20px] items-center justify-center rounded-full border-2 border-danger bg-[#FCE3DD] text-danger"
      >
        <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
          <path
            d="M2.5 2.5 7.5 7.5M7.5 2.5 2.5 7.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  if (node.state === "unavailable") {
    return (
      <span
        aria-hidden="true"
        className="flex h-[20px] w-[20px] items-center justify-center rounded-full border-[1.8px] border-[#C5BBB2] bg-[#F5EFEA]"
      >
        <span className="h-[1.5px] w-2 rounded-full bg-[#9D938B]" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="h-[20px] w-[20px] rounded-full border-[1.8px] border-[#C5BBB2] bg-[#FEF6F4]"
    />
  );
}

export function AnalyzingView() {
  const { jobId, analysis, error: jobError, reload } = useJob();
  const router = useRouter();
  const [liveStatus, setLiveStatus] = useState<JobStatusResponse | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [maxReachedPercent, setMaxReachedPercent] = useState<number>(20);
  const redirectedRef = useRef(false);

  const fetchLatestStatus = useCallback(async () => {
    try {
      const next = await getJobStatus(jobId);
      setLiveStatus(next);
      setPollError(null);
      return next;
    } catch (err) {
      setPollError(
        err instanceof ApiError
          ? err.message
          : "Could not reach backend for live status."
      );
      return null;
    }
  }, [jobId]);

  const status: JobStatus =
    liveStatus?.status ?? analysis?.status ?? "queued";
  const neuralStatus =
    liveStatus?.neural_status ?? analysis?.neural.status ?? "unavailable";
  const neuralConfigured = liveStatus?.neural_configured ?? false;
  const stimulusKind: StimulusKind =
    liveStatus?.stimulus_kind ?? analysis?.stimulus?.kind ?? "video";
  const stageErrors =
    liveStatus?.stage_errors ?? analysis?.stage_errors ?? [];

  const presentation = useMemo(
    () =>
      deriveAnalyzingPresentation({
        status,
        neuralStatus,
        neuralConfigured,
        stimulusKind,
        lastReachedPercent: maxReachedPercent,
      }),
    [status, neuralStatus, neuralConfigured, stimulusKind, maxReachedPercent]
  );

  useEffect(() => {
    if (status !== "failed" && presentation.percent > maxReachedPercent) {
      setMaxReachedPercent(presentation.percent);
    }
  }, [presentation.percent, maxReachedPercent, status]);

  // Poll GET /jobs/{id} until completed or failed
  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function loop() {
      const st = await fetchLatestStatus();
      if (cancelled) return;
      if (st && (st.status === "completed" || st.status === "failed")) {
        reload();
        return;
      }
      timer = setTimeout(loop, 700);
    }

    if (status !== "completed" && status !== "failed") {
      void loop();
    } else if (!liveStatus) {
      void fetchLatestStatus();
    }

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fetchLatestStatus, jobId, liveStatus, reload, status]);

  // Redirect once job is completed so the user sees 100% completion state briefly
  useEffect(() => {
    if (status !== "completed" || redirectedRef.current) return;
    redirectedRef.current = true;
    const t = setTimeout(() => {
      router.replace(`/jobs/${encodeURIComponent(jobId)}`);
    }, 1000);
    return () => clearTimeout(t);
  }, [jobId, router, status]);

  const isFailed = status === "failed" || Boolean(jobError);
  const isCompleted = status === "completed";
  const isActive = !isFailed && !isCompleted;

  // Compute done span fraction across the 4-node rail (0..3 intervals)
  let doneSpanIntervals = 0;
  for (let i = 0; i < presentation.nodes.length - 1; i++) {
    if (presentation.nodes[i].state === "done") {
      doneSpanIntervals = i + 1;
    }
  }
  const connectorFillPct = (doneSpanIntervals / 3) * 100;

  const base = `/jobs/${encodeURIComponent(jobId)}`;
  const navOverlayItems = [
    { label: "Workspace", href: base, w: "28%" },
    { label: "Shots", href: `${base}/shots`, w: "21%" },
    { label: "Experiments", href: `${base}/experiments`, w: "29%" },
    { label: "Report", href: `${base}/report`, w: "22%" },
  ];

  return (
    <div className="min-h-screen bg-[#FCF6F2] text-text">
      <style>{`
        @keyframes cutwiseOrbitPulse {
          0%, 100% {
            transform: rotate(-12deg) scale(1);
            opacity: 0.48;
          }
          50% {
            transform: rotate(-8deg) scale(1.03);
            opacity: 0.82;
          }
        }
        @keyframes cutwiseNodePulse {
          0% {
            transform: scale(0.95);
            opacity: 0.85;
          }
          70% {
            transform: scale(1.45);
            opacity: 0;
          }
          100% {
            transform: scale(1.45);
            opacity: 0;
          }
        }
        @keyframes cutwiseBarShimmer {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(260%);
          }
        }
        .cutwise-orbit-ring {
          animation: cutwiseOrbitPulse 3.6s ease-in-out infinite;
        }
        .cutwise-node-pulse {
          animation: cutwiseNodePulse 1.6s ease-out infinite;
        }
        .cutwise-bar-shimmer {
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.36),
            transparent
          );
          animation: cutwiseBarShimmer 1.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-orbit-ring,
          .cutwise-node-pulse,
          .cutwise-bar-shimmer {
            animation: none !important;
          }
        }
      `}</style>

      {/* Full-width 16:9 mockup stage */}
      <div className="w-full bg-[#FCF6F2]">
        <div
          role="region"
          aria-label="CUTWISE analyzing pipeline stage"
          className="relative mx-auto aspect-[1672/941] w-full max-w-[1440px] bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/analyzing-bg.png')" }}
        >
          {/* Decorative logo return link */}
          <Link
            href="/"
            aria-label="Back to CUTWISE upload screen"
            style={{ left: "1.6%", top: "1.5%", width: "9.8%", height: "4.6%" }}
            className="absolute z-20 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neg"
          >
            <span className="sr-only">CUTWISE upload screen</span>
          </Link>

          {/* Header nav pills: decorative while analyzing, navigable once completed */}
          <div
            style={{
              left: "13.3%",
              top: "1.45%",
              width: "26.4%",
              height: "4.6%",
            }}
            className="absolute z-20 flex"
          >
            {navOverlayItems.map((item) =>
              isCompleted ? (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-label={item.label}
                  style={{ width: item.w }}
                  className="h-full rounded-full focus-visible:outline-2 focus-visible:outline-neg"
                />
              ) : (
                <span
                  key={item.label}
                  aria-disabled="true"
                  style={{ width: item.w }}
                  className="pointer-events-none h-full"
                />
              )
            )}
          </div>

          {/* Top-right dynamic status overlay covering baked text */}
          <div
            style={{
              left: "70.5%",
              top: "1.2%",
              width: "28.0%",
              height: "4.8%",
            }}
            className="absolute z-10 flex items-center justify-end gap-2 bg-[#FDF7F5] pr-1"
          >
            <span className="hidden items-center gap-2 text-[11px] text-text-secondary sm:inline-flex md:text-[13px]">
              <span className="font-medium text-text">
                {presentation.topStageText}
              </span>
              {presentation.showNeuralActiveDot ? (
                <span className="inline-flex items-center gap-1.5 text-text-secondary">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-ok"
                  />
                  <span>neural analysis</span>
                </span>
              ) : null}
            </span>
          </div>

          {/* Subtle elliptical orbit ring pulse over central brain illustration */}
          {isActive ? (
            <div
              aria-hidden="true"
              style={{
                left: "32%",
                top: "25%",
                width: "36%",
                height: "41%",
              }}
              className="pointer-events-none absolute z-10 flex items-center justify-center"
            >
              <svg viewBox="0 0 360 220" className="h-full w-full overflow-visible">
                <ellipse
                  cx="180"
                  cy="110"
                  rx="156"
                  ry="68"
                  fill="none"
                  stroke="#E0483E"
                  strokeWidth="1.25"
                  strokeDasharray="6 10"
                  className="cutwise-orbit-ring"
                  style={{ transformOrigin: "180px 110px" }}
                />
              </svg>
            </div>
          ) : null}

          {/* Dynamic 4-stage rail cream patch over baked nodes/labels */}
          <div
            style={{
              left: "13.5%",
              top: "64.2%",
              width: "73.5%",
              height: "11.2%",
            }}
            className="absolute z-10 flex flex-col justify-center bg-[#FEF6F4] px-2"
          >
            <div className="relative hidden sm:block">
              <div
                aria-hidden="true"
                className="absolute top-[9px] right-[12.5%] left-[12.5%] h-[1.5px] bg-[#E2D6CC]"
              >
                <div
                  className="h-full bg-coral transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: `${connectorFillPct}%` }}
                />
              </div>

              <ol
                aria-label="Analysis stage rail"
                className="relative z-10 grid grid-cols-4 items-start"
              >
                {presentation.nodes.map((node) => {
                  const isActiveNode = node.state === "active";
                  const isDoneNode = node.state === "done";
                  const isFailNode = node.state === "failed";
                  const isUnavailNode = node.state === "unavailable";

                  return (
                    <li
                      key={node.key}
                      className="flex flex-col items-center gap-2 text-center"
                    >
                      <RailNodeBadge node={node} />
                      <span
                        className={`px-1 text-[11px] leading-tight md:text-[13px] ${
                          isActiveNode
                            ? "font-semibold text-text"
                            : isDoneNode
                              ? "font-medium text-text"
                              : isFailNode
                                ? "font-semibold text-danger"
                                : isUnavailNode
                                  ? "text-text-muted"
                                  : "text-text-secondary"
                        }`}
                      >
                        {node.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Real progress bar + numeric percentage cream patch covering baked 67% bar */}
          <div
            style={{
              left: "28.5%",
              top: "76.6%",
              width: "44.5%",
              height: "4.6%",
            }}
            className="absolute z-10 flex items-center bg-[#FDF7F5] px-2"
          >
            <div className="hidden w-full items-center gap-4 sm:flex">
              <div
                role="progressbar"
                aria-label="Backend analysis stage progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={presentation.percent}
                className="relative h-3.5 flex-1 overflow-hidden rounded-full bg-[#F2E7DF] md:h-4"
              >
                <div
                  className="relative h-full overflow-hidden rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{
                    width: `${presentation.percent}%`,
                    background: isFailed
                      ? "#C93535"
                      : "linear-gradient(90deg, #FFA285 0%, #E0483E 100%)",
                  }}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="cutwise-bar-shimmer absolute inset-y-0 left-0 w-1/3"
                    />
                  ) : null}
                </div>
              </div>
              <span className="min-w-[3.2ch] font-mono text-[13px] font-medium tabular-nums text-text md:text-[15px]">
                {presentation.percent}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Readable mobile rail & progress (<640px) + error / completion fallback actions */}
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 sm:py-4">
        <div className="flex flex-col gap-4 sm:hidden">
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="font-medium text-text">
              {presentation.topStageText}
            </span>
            <span className="font-mono font-semibold tabular-nums text-text">
              {presentation.percent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Mobile analysis stage progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={presentation.percent}
            className="h-3 w-full overflow-hidden rounded-full bg-[#F2E7DF]"
          >
            <div
              className="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{
                width: `${presentation.percent}%`,
                background: isFailed
                  ? "#C93535"
                  : "linear-gradient(90deg, #FFA285 0%, #E0483E 100%)",
              }}
            />
          </div>

          <ol
            aria-label="Mobile analysis stages"
            className="flex flex-col gap-2.5 border-t border-[var(--hairline)] pt-3"
          >
            {presentation.nodes.map((node) => (
              <li key={node.key} className="flex items-center gap-3 text-[13px]">
                <RailNodeBadge node={node} />
                <span
                  className={
                    node.state === "active"
                      ? "font-semibold text-text"
                      : node.state === "failed"
                        ? "font-semibold text-danger"
                        : node.state === "unavailable"
                          ? "text-text-muted"
                          : "text-text-secondary"
                  }
                >
                  {node.label}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {isFailed ? (
          <div
            role="alert"
            className="flex flex-col gap-3 border-l-2 border-danger pl-4 text-[13.5px]"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold text-danger">
                Analysis failed for job {jobId}
              </span>
              <Link
                href="/"
                className="font-medium text-coral underline hover:text-coral-hover"
              >
                Back to upload
              </Link>
            </div>
            {jobError ? (
              <p className="font-mono text-[12px] text-danger">
                {jobError.message}
              </p>
            ) : null}
            {stageErrors.length > 0 ? (
              <ul className="flex flex-col gap-1 font-mono text-[12px] text-danger">
                {stageErrors.map((e, idx) => (
                  <li key={`${e.stage}-${idx}`}>
                    {e.stage}: {e.error}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void fetchLatestStatus()}
                className="rounded-full border border-[var(--border)] bg-surface-1 px-4 py-1.5 text-[12.5px] font-medium text-text hover:border-text/45"
              >
                Retry status
              </button>
              <Link
                href="/"
                className="rounded-full bg-coral px-4 py-1.5 text-[12.5px] font-semibold text-surface-1 hover:bg-coral-hover"
              >
                Try another file
              </Link>
            </div>
          </div>
        ) : null}

        {pollError && !isFailed ? (
          <p role="status" className="text-center font-mono text-[12px] text-amber-ink">
            {pollError}
          </p>
        ) : null}

        {isCompleted ? (
          <div className="flex items-center justify-center gap-4 text-[13px] text-text-secondary">
            <span>Workspace ready — opening automatically…</span>
            <Link
              href={`/jobs/${encodeURIComponent(jobId)}`}
              className="font-medium text-coral underline hover:text-coral-hover"
            >
              Open workspace now
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
