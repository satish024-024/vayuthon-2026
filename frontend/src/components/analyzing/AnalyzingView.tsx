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
import { loadCorticalMesh, loadSulcalDepth } from "@/lib/mesh";
import type { JobStatus, JobStatusResponse, StimulusKind } from "@/lib/types";

function useReducedMotionPreferred(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function RollingPercent({
  value,
  reducedMotion,
}: {
  value: number;
  reducedMotion: boolean;
}) {
  const [displayed, setDisplayed] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    if (reducedMotion || currentRef.current === value) {
      currentRef.current = value;
      setDisplayed(value);
      return;
    }

    const from = currentRef.current;
    const delta = value - from;
    const startMs = performance.now();
    const durationMs = 340;
    let raf = 0;

    function step(now: number) {
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + delta * eased);
      currentRef.current = next;
      setDisplayed(next);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setDisplayed(value);
      }
    }

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, value]);

  return <>{displayed}%</>;
}

function DoneCheckMark() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-ok"
    >
      <path
        d="M2.5 7.4 5.5 10.4 11.5 3.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="cutwise-done-check"
      />
    </svg>
  );
}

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
            className="cutwise-node-check"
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
  const reducedMotion = useReducedMotionPreferred();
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

  const hasLiveStatusRef = useRef(false);
  useEffect(() => {
    hasLiveStatusRef.current = liveStatus !== null;
  }, [liveStatus]);

  // Preload cortical geometry in background during analyzing so Workspace renders without WebGL delay
  useEffect(() => {
    void loadCorticalMesh("pial").catch(() => undefined);
    void loadSulcalDepth().catch(() => undefined);
    void loadCorticalMesh("inflated").catch(() => undefined);
  }, []);

  // Poll GET /jobs/{id} every 700ms until completed or failed (StepLoader controlled model)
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
    } else if (!hasLiveStatusRef.current) {
      void fetchLatestStatus();
    }

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fetchLatestStatus, jobId, reload, status]);

  // Brief hold at 100% so done check draws cleanly before navigating to workspace
  useEffect(() => {
    if (status !== "completed" || redirectedRef.current) return;
    redirectedRef.current = true;
    const t = setTimeout(() => {
      router.replace(`/jobs/${encodeURIComponent(jobId)}`);
    }, 1050);
    return () => clearTimeout(t);
  }, [jobId, router, status]);

  const isFailed = status === "failed" || Boolean(jobError);
  const isCompleted = status === "completed";
  const isActive = !isFailed && !isCompleted;

  // GooseUI gliding marker index for active node
  const activeIdx = presentation.nodes.findIndex((n) => n.state === "active");
  let doneSpanIntervals = 0;
  for (let i = 0; i < presentation.nodes.length - 1; i++) {
    if (presentation.nodes[i].state === "done") {
      doneSpanIntervals = i + 1;
    }
  }
  const connectorFillRatio = Math.max(0, Math.min(1, doneSpanIntervals / 3));
  const barScale = Math.max(0, Math.min(1, presentation.percent / 100));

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
            opacity: 0.42;
          }
          50% {
            transform: rotate(-10deg) scale(1.018);
            opacity: 0.72;
          }
        }
        @keyframes cutwiseOrbitSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes cutwiseNodePulse {
          0% {
            transform: scale(0.95);
            opacity: 0.8;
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
          0% { transform: translateX(-110%); }
          100% { transform: translateX(300%); }
        }
        @keyframes cutwiseCheckDraw {
          from { stroke-dashoffset: 18; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes cutwiseTextFade {
          from {
            opacity: 0;
            transform: translateY(2px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes cutwiseReducedPulse {
          0%, 100% { opacity: 0.7; }
          50% { opacity: 1; }
        }
        .cutwise-orbit-ring {
          animation: cutwiseOrbitPulse 4.6s ease-in-out infinite;
        }
        .cutwise-orbit-spin {
          animation: cutwiseOrbitSpin 6.4s linear infinite;
        }
        .cutwise-node-pulse {
          animation: cutwiseNodePulse 1.7s ease-out infinite;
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
        .cutwise-done-check,
        .cutwise-node-check {
          stroke-dasharray: 18;
          stroke-dashoffset: 0;
          animation: cutwiseCheckDraw 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cutwise-text-fade {
          animation: cutwiseTextFade 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-orbit-ring,
          .cutwise-orbit-spin,
          .cutwise-done-check,
          .cutwise-node-check,
          .cutwise-text-fade {
            animation: none !important;
          }
          .cutwise-node-pulse,
          .cutwise-bar-shimmer {
            animation: cutwiseReducedPulse 2.8s ease-in-out infinite !important;
          }
        }
      `}</style>

      {/* Full-width 16:9 mockup stage — dims & dissolves artwork smoothly on 100% handoff */}
      <div className="w-full bg-[#FCF6F2]">
        <div
          role="region"
          aria-label="NeuroScene AI analyzing pipeline stage"
          className={`relative mx-auto aspect-[1672/941] w-full max-w-[1440px] bg-cover bg-center bg-no-repeat transition-opacity duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isCompleted ? "opacity-80" : "opacity-100"
          }`}
          style={{ backgroundImage: "url('/analyzing-bg.png')" }}
        >
          {/* Wordmark home link covering baked CUTWISE text with NeuroScene AI */}
          <Link
            href="/"
            aria-label="Back to NeuroScene AI upload screen"
            style={{ left: "1.4%", top: "1.2%", width: "11.4%", height: "4.8%" }}
            className="absolute z-20 flex items-center gap-1 rounded-full bg-[#FEF9F7] px-1 shadow-[0_0_6px_4px_#FEF9F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neg"
          >
            <span aria-hidden="true" className="h-1 w-1 shrink-0 rounded-full bg-coral sm:h-1.5 sm:w-1.5" />
            <span className="whitespace-nowrap text-[clamp(5.2px,0.88vw,12.5px)] font-semibold tracking-[0.01em] text-text">
              NeuroScene AI
            </span>
          </Link>

          {/* Nav pills: decorative while analyzing, navigable once completed */}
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

          {/* Top-right dynamic status overlay with crossfade */}
          <div
            style={{
              left: "70.5%",
              top: "1.2%",
              width: "28.0%",
              height: "4.6%",
            }}
            className="absolute z-10 flex items-center justify-end gap-2 bg-[#FEF9F7] pr-1 shadow-[0_0_8px_6px_#FEF9F7]"
          >
            <span
              key={presentation.topStageText}
              className="cutwise-text-fade hidden items-center gap-2 text-[11px] text-text-secondary sm:inline-flex md:text-[13px]"
            >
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

          {/* Brain orbit ring + orbiting dot + trail aligned to tilted cortex ellipse */}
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
                  strokeOpacity="0.18"
                  strokeWidth="1.1"
                  className="cutwise-orbit-ring"
                  style={{ transformOrigin: "180px 110px" }}
                />
                {/* Squashed & tilted orbital coordinates so uniform rotation tracks the exact ellipse */}
                <g transform="translate(180 110) rotate(-12) scale(1 0.436)">
                  <g className="cutwise-orbit-spin">
                    <path
                      d="M 110 -110 A 156 156 0 0 1 156 0"
                      fill="none"
                      stroke="#E0483E"
                      strokeOpacity="0.45"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <circle cx="156" cy="0" r="6.5" fill="#E0483E" opacity="0.22" />
                    <circle cx="156" cy="0" r="3.8" fill="#E0483E" />
                  </g>
                </g>
              </svg>
            </div>
          ) : null}

          {/* Dynamic 4-stage rail cream patch with gliding GooseUI marker + connector */}
          <div
            style={{
              left: "13.5%",
              top: "64.2%",
              width: "73.5%",
              height: "11.2%",
            }}
            className="absolute z-10 flex flex-col justify-center bg-[#FEF7F5] px-2 shadow-[0_0_12px_10px_#FEF7F5]"
          >
            <div
              role="progressbar"
              aria-label={`Analysis stage rail: ${presentation.topStageText}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={presentation.percent}
              className="relative hidden sm:block"
            >
              {/* Connector track + transform-scaled fill */}
              <div
                aria-hidden="true"
                className="absolute top-[9px] right-[12.5%] left-[12.5%] h-[1.5px] overflow-hidden bg-[#E2D6CC]"
              >
                <div
                  className="h-full w-full origin-left bg-coral transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                  style={{ transform: `scaleX(${connectorFillRatio})` }}
                />
              </div>

              {/* Gliding GooseUI marker dot moving smoothly to active stage */}
              {activeIdx >= 0 ? (
                <span
                  aria-hidden="true"
                  style={{
                    left: `${12.5 + activeIdx * 25}%`,
                    transform: "translateX(-50%)",
                  }}
                  className="pointer-events-none absolute top-0 z-20 flex h-[20px] w-[20px] items-center justify-center rounded-full border-2 border-coral bg-[#FEF6F4] transition-[left] duration-500 ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
                >
                  <span className="cutwise-node-pulse absolute inset-[-4px] rounded-full border border-coral/40" />
                  <span className="h-2 w-2 rounded-full bg-coral" />
                </span>
              ) : null}

              <ol className="relative z-10 grid grid-cols-4 items-start">
                {presentation.nodes.map((node) => {
                  const isActiveNode = node.state === "active";
                  const isDoneNode = node.state === "done";
                  const isFailNode = node.state === "failed";
                  const isUnavailNode = node.state === "unavailable";

                  return (
                    <li
                      key={node.key}
                      aria-current={isActiveNode ? "step" : undefined}
                      aria-label={`${node.label}: ${node.state}`}
                      className="flex flex-col items-center gap-2 text-center"
                    >
                      {isActiveNode && activeIdx >= 0 ? (
                        <span
                          aria-hidden="true"
                          className="flex h-[20px] w-[20px] items-center justify-center"
                        >
                          <span className="h-[15px] w-[15px] rounded-full border-[1.5px] border-[#C9BCB2] bg-[#FEF7F5]" />
                        </span>
                      ) : (
                        <RailNodeBadge node={node} />
                      )}
                      <span
                        className={`px-1 text-[11px] leading-tight transition-colors duration-120 md:text-[13px] ${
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

          {/* Real spring scaleX progress bar + rolling percent + completion check */}
          <div
            style={{
              left: "28.5%",
              top: "76.6%",
              width: "44.5%",
              height: "4.6%",
            }}
            className="absolute z-10 flex items-center bg-[#FDF6F4] px-2 shadow-[0_0_10px_8px_#FDF6F4]"
          >
            <div className="hidden w-full items-center gap-3.5 sm:flex">
              <div
                role="progressbar"
                aria-label="Backend analysis stage progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={presentation.percent}
                className="relative h-3.5 flex-1 overflow-hidden rounded-full bg-[#F2E7DF] md:h-4"
              >
                <div
                  className="relative h-full w-full origin-left overflow-hidden rounded-full transition-transform duration-500 ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
                  style={{
                    transform: `scaleX(${barScale})`,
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

              <span className="inline-flex min-w-[4.6ch] items-center gap-1.5 font-mono text-[13px] font-medium tabular-nums text-text md:text-[15px]">
                {isCompleted ? <DoneCheckMark /> : null}
                <RollingPercent
                  value={presentation.percent}
                  reducedMotion={reducedMotion}
                />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Responsive mobile rail & bar (<640px) + failure/completion controls */}
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 sm:py-4">
        <div className="flex flex-col gap-3.5 sm:hidden">
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="cutwise-text-fade font-medium text-text" key={presentation.topStageText}>
              {presentation.topStageText}
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-text">
              {isCompleted ? <DoneCheckMark /> : null}
              <RollingPercent
                value={presentation.percent}
                reducedMotion={reducedMotion}
              />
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
              className="h-full w-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
              style={{
                transform: `scaleX(${barScale})`,
                background: isFailed
                  ? "#C93535"
                  : "linear-gradient(90deg, #FFA285 0%, #E0483E 100%)",
              }}
            />
          </div>

          <ol
            aria-label="Mobile analysis stages"
            className="flex flex-col gap-3 border-t border-[var(--hairline)] pt-3.5"
          >
            {presentation.nodes.map((node) => (
              <li
                key={node.key}
                aria-current={node.state === "active" ? "step" : undefined}
                className="flex items-center gap-3 text-[13px]"
              >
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
                  className="font-medium text-coral underline focus-visible:outline-2 focus-visible:outline-neg hover:text-coral-hover"
                >
                  Back to upload
                </Link>
              </div>
              <p className="text-[12.5px] text-text-secondary">
                What remains: uploaded file stays saved in this job directory. Next: inspect error details below, retry status, or upload another clip.
              </p>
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
                className="rounded-full border border-[var(--border)] bg-surface-1 px-4 py-1.5 text-[12.5px] font-medium text-text focus-visible:outline-2 focus-visible:outline-neg hover:border-text/45"
              >
                Retry status
              </button>
              <Link
                href="/"
                className="rounded-full bg-coral px-4 py-1.5 text-[12.5px] font-semibold text-surface-1 focus-visible:outline-2 focus-visible:outline-neg hover:bg-coral-hover"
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
          <div className="cutwise-text-fade flex items-center justify-center gap-4 text-[13px] text-text-secondary">
            <span>Workspace ready — opening automatically…</span>
            <Link
              href={`/jobs/${encodeURIComponent(jobId)}`}
              className="font-medium text-coral underline focus-visible:outline-2 focus-visible:outline-neg hover:text-coral-hover"
            >
              Open workspace now
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
