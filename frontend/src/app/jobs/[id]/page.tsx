"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { ProgressView } from "@/components/progress/ProgressView";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { BrainViewer } from "@/components/workspace/BrainViewer";
import { MomentPanel } from "@/components/workspace/MomentPanel";
import { Timeline } from "@/components/workspace/Timeline";
import { VideoPanel } from "@/components/workspace/VideoPanel";
import { WorkspaceSkeleton } from "@/components/workspace/WorkspaceSkeleton";
import { useJob } from "@/lib/job-context";
import {
  getPlayheadState,
  getTime,
  seekTo,
  setPlaying,
  usePlayhead,
} from "@/lib/playback";
import { fmtTime, shotAt, timestepAt } from "@/lib/timeline";

function DebugOverlay() {
  const { analysis } = useJob();
  const time = usePlayhead((s) => s.time);

  if (!analysis) return null;
  const ts = timestepAt(analysis.neural.timesteps, time);
  const seg =
    ts.index >= 0 ? analysis.neural.timesteps[ts.index] : undefined;
  const shot = shotAt(analysis.shots, time);

  return (
    <div
      data-testid="debug-overlay"
      className="fixed top-14 right-3 z-50 rounded-[12px] border border-coral bg-surface-1 p-2.5 font-mono text-[11px] text-text tabular-nums shadow-popover"
    >
      <div>t: {fmtTime(time)} ({time.toFixed(3)}s)</div>
      <div>
        timestep: {ts.index}{" "}
        {seg ? `[${seg.start_s.toFixed(2)}, ${seg.end_s.toFixed(2)})` : "none"}
      </div>
      <div>clamp: {ts.clamped ?? "none"}</div>
      <div>shot: {shot ? shot.id : "none"}</div>
    </div>
  );
}

function WorkspaceContent() {
  const { analysis } = useJob();
  const searchParams = useSearchParams();
  const deepLinkedRef = useRef(false);

  const showDebug = searchParams.get("debug") === "1";

  useEffect(() => {
    if (deepLinkedRef.current) return;
    const tParam = searchParams.get("t");
    if (tParam !== null) {
      const parsed = Number(tParam);
      if (Number.isFinite(parsed) && parsed >= 0) {
        seekTo(parsed);
      }
      deepLinkedRef.current = true;
    }
  }, [searchParams]);

  useEffect(() => {
    if (!analysis || analysis.status !== "completed") return;
    const currentAnalysis = analysis;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        const { playing } = getPlayheadState();
        setPlaying(!playing);
        return;
      }

      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const current = getTime();
        if (e.shiftKey && currentAnalysis.neural.timesteps.length > 0) {
          const { index } = timestepAt(
            currentAnalysis.neural.timesteps,
            current
          );
          const nextIdx = Math.max(
            0,
            Math.min(currentAnalysis.neural.timesteps.length - 1, index + dir)
          );
          seekTo(currentAnalysis.neural.timesteps[nextIdx].start_s);
        } else {
          seekTo(current + dir * 1);
        }
        return;
      }

      if (e.key === "[" || e.key === "]") {
        if (currentAnalysis.shots.length === 0) return;
        e.preventDefault();
        const current = getTime();
        const curShot = shotAt(currentAnalysis.shots, current);
        const curIdx = curShot
          ? currentAnalysis.shots.findIndex((s) => s.id === curShot.id)
          : 0;
        const nextIdx =
          e.key === "]"
            ? Math.min(currentAnalysis.shots.length - 1, curIdx + 1)
            : Math.max(0, curIdx - 1);
        seekTo(currentAnalysis.shots[nextIdx].start_s);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [analysis]);

  if (!analysis) return null;

  if (analysis.status !== "completed") {
    return (
      <div className="p-3 lg:p-6">
        <ProgressView />
      </div>
    );
  }

  return (
    <div className="cutwise-workspace-enter flex flex-1 flex-col">
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(232px,21fr)_minmax(0,58fr)_minmax(244px,21fr)] lg:divide-x lg:divide-[var(--hairline)]">
        <div className="order-2 min-w-0 border-t border-[var(--hairline)] bg-surface-1/50 p-3 lg:order-1 lg:max-h-[calc(100vh-272px)] lg:overflow-y-auto lg:border-t-0 lg:p-4">
          <ErrorBoundary
            label="Video panel"
            fallbackNote="Cortical predictions, shots, and timeline remain available."
          >
            <VideoPanel />
          </ErrorBoundary>
        </div>
        <div className="order-1 min-w-0 bg-bg lg:order-2 lg:h-[calc(100vh-272px)] lg:min-h-[420px] lg:overflow-hidden">
          <ErrorBoundary
            label="Cortical viewer"
            fallbackNote="Video playback, shots, and timeline remain available."
          >
            <BrainViewer />
          </ErrorBoundary>
        </div>
        <div className="order-3 min-w-0 border-t border-[var(--hairline)] bg-surface-1/60 p-3 lg:order-3 lg:max-h-[calc(100vh-272px)] lg:overflow-y-auto lg:border-t-0 lg:p-4">
          <ErrorBoundary
            label="Moment panel"
            fallbackNote="Video playback and cortical viewer remain available."
          >
            <MomentPanel />
          </ErrorBoundary>
        </div>
      </div>

      <div className="border-t border-[var(--hairline)] bg-surface-1 px-3 py-2 lg:sticky lg:bottom-0 lg:z-30 lg:px-5 lg:shadow-[0_-6px_20px_-10px_rgba(27,26,31,0.07)]">
        <ErrorBoundary
          label="Timeline"
          fallbackNote="Use Shots or Experiments tabs if timeline rendering fails."
        >
          <Timeline />
        </ErrorBoundary>
      </div>

      {showDebug && <DebugOverlay />}
    </div>
  );
}

export default function JobWorkspacePage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <WorkspaceContent />
    </Suspense>
  );
}
