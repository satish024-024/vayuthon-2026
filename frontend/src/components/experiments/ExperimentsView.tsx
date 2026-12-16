"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import { generateRecommendations } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { useJob } from "@/lib/job-context";
import type { Recommendation } from "@/lib/types";
import { ExperimentCard } from "./ExperimentCard";
import {
  GenerateExperimentsButton,
  type GeneratePhase,
} from "./GenerateExperimentsButton";

type GeneratorOutcome =
  | { kind: "none" }
  | { kind: "no_key"; message: string }
  | { kind: "failed"; message: string; validationErrors?: string[] };

export function ExperimentsView() {
  const { jobId, analysis, recommendations, loading, isOfflineDemo, reload } = useJob();
  const [phase, setPhase] = useState<GeneratePhase>("idle");
  const [generatedCount, setGeneratedCount] = useState(0);
  const [localRecs, setLocalRecs] = useState<{
    jobId: string;
    items: Recommendation[];
  } | null>(null);
  const [outcome, setOutcome] = useState<GeneratorOutcome>({ kind: "none" });
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    };
  }, []);

  const activeRecommendations = useMemo(() => {
    if (localRecs && localRecs.jobId === jobId) {
      return localRecs.items;
    }
    return recommendations;
  }, [jobId, localRecs, recommendations]);

  const sorted = useMemo(
    () => [...activeRecommendations].sort((a, b) => a.start_time - b.start_time),
    [activeRecommendations]
  );

  const stageRecommendationErrors = (analysis?.stage_errors ?? []).filter(
    (e) => /recommend/i.test(e.stage) || /recommend/i.test(e.error)
  );

  const persistedBanner = useMemo<GeneratorOutcome>(() => {
    if (outcome.kind !== "none") return outcome;
    const genErr = stageRecommendationErrors.find(
      (e) => e.stage === "generating_recommendations"
    );
    if (!genErr) return { kind: "none" };
    if (genErr.error.startsWith("no_key:")) {
      return {
        kind: "no_key",
        message: genErr.error.replace(/^no_key:\s*/, ""),
      };
    }
    return {
      kind: "failed",
      message: genErr.error.replace(/^failed:\s*/, ""),
    };
  }, [outcome, stageRecommendationErrors]);

  const otherRecommendationErrors = stageRecommendationErrors.filter(
    (e) => e.stage !== "generating_recommendations"
  );

  const base = `/jobs/${encodeURIComponent(jobId)}`;
  const status = analysis?.status ?? "unknown";
  const isAudioOnly = analysis?.stimulus?.kind === "audio";
  const canGenerate = status === "completed" && !isAudioOnly && !isOfflineDemo;

  async function handleGenerate() {
    if (!canGenerate || phase === "generating") return;
    if (doneTimerRef.current) {
      clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    setPhase("generating");
    setOutcome({ kind: "none" });

    try {
      const res = await generateRecommendations(jobId);
      if (res.status === "completed") {
        setLocalRecs({ jobId, items: res.recommendations });
        setGeneratedCount(res.recommendations.length);
        setPhase("done");
        reload();
        doneTimerRef.current = setTimeout(() => {
          setPhase("idle");
        }, 2200);
        return;
      }

      if (res.status === "no_key") {
        setOutcome({
          kind: "no_key",
          message:
            res.error ||
            "GEMINI_API_KEY is not configured on the backend; no experiments were generated.",
        });
        setPhase("idle");
        reload();
        return;
      }

      setOutcome({
        kind: "failed",
        message: res.error || "Recommendation generation failed.",
        validationErrors: res.validation_errors,
      });
      setPhase("idle");
      reload();
    } catch (err) {
      setOutcome({
        kind: "failed",
        message:
          err instanceof Error
            ? err.message
            : "Network error while requesting recommendation generation.",
      });
      setPhase("idle");
    }
  }

  if (loading && !analysis) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading experiments"
        className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-4"
      >
        <div className="space-y-2 border-b border-[var(--hairline)] pb-5">
          <div className="h-7 w-52 rounded-full bg-[#EAD9C4]" />
          <div className="h-3.5 w-80 max-w-full rounded-full bg-[#F0E2D0]" />
        </div>
        <div className="divide-y divide-[var(--hairline)]">
          {[0, 1].map((idx) => (
            <div key={idx} className="grid grid-cols-1 gap-6 py-7 md:grid-cols-[210px_minmax(0,1fr)]">
              <div className="space-y-2.5">
                <div className="h-3 w-24 rounded-full bg-[#F0E2D0]" />
                <div className="h-6 w-32 rounded-full bg-[#EAD9C4]" />
              </div>
              <div className="space-y-2.5">
                <div className="h-4 w-5/6 rounded-full bg-[#EAD9C4]" />
                <div className="h-3.5 w-2/3 rounded-full bg-[#F0E2D0]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="cutwise-workspace-enter mx-auto flex w-full max-w-5xl flex-col gap-6 py-2">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline gap-3">
            <h1 className="type-display text-text">Editing experiments</h1>
            <span className="font-mono text-[12px] tabular-nums text-text-muted">
              {sorted.length}{" "}
              {sorted.length === 1 ? "experiment" : "experiments"}
            </span>
          </div>
          <p className="max-w-2xl type-body text-text-secondary">
            {COPY.experimentLine}
          </p>
        </div>

        {canGenerate ? (
          <GenerateExperimentsButton
            phase={phase}
            hasExisting={sorted.length > 0}
            generatedCount={generatedCount}
            onGenerate={() => {
              void handleGenerate();
            }}
          />
        ) : isOfflineDemo ? (
          <span className="text-[12px] text-text-muted">
            {COPY.offlineDemoBadge} · live generation requires backend
          </span>
        ) : null}
      </header>

      {persistedBanner.kind === "no_key" ? (
        <div
          role="status"
          className="flex flex-col gap-1.5 border-l-2 border-[var(--border)] pl-4 text-[13px]"
        >
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-amber-ink uppercase">
              Gemini API key unavailable (no_key)
            </span>
          </div>
          <p className="text-text">{persistedBanner.message}</p>
          <p className="text-[12.5px] text-text-secondary">
            What remains: shot breakdown, timeline, and brain predictions stay intact and no experiments were fabricated. Next: set{" "}
            <code className="font-mono text-text">
              GEMINI_API_KEY
            </code>{" "}
            in the backend environment and click{" "}
            <span className="font-medium text-text">Generate experiments</span>{" "}
            to query{" "}
            <code className="font-mono text-text">
              gemini-2.5-flash
            </code>
            .
          </p>
        </div>
      ) : null}

      {persistedBanner.kind === "failed" ? (
        <div
          role="alert"
          className="flex flex-col gap-1.5 border-l-2 border-danger/60 pl-4 text-[13px]"
        >
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-danger uppercase">
            Generation failed
          </span>
          <p className="text-text">{persistedBanner.message}</p>
          {persistedBanner.validationErrors &&
          persistedBanner.validationErrors.length > 0 ? (
            <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4 font-mono text-[11.5px] text-text-secondary">
              {persistedBanner.validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          ) : null}
          <p className="text-[12.5px] text-text-secondary">
            What remains: no invalid recommendations were stored and shots, timeline, and brain predictions stay intact. Next: inspect backend logs and retry generation.
          </p>
        </div>
      ) : null}

      {otherRecommendationErrors.length > 0 ? (
        <ul className="flex flex-col gap-1.5 text-[12.5px]">
          {otherRecommendationErrors.map((e, i) => (
            <li
              key={`${e.stage}-${i}`}
              className="border-l-2 border-danger/60 pl-4"
            >
              <span className="font-mono text-[11px] font-semibold text-danger">
                {e.stage}
              </span>
              <p className="mt-0.5 text-text">{e.error}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {sorted.length === 0 ? (
        <EmptyState
          title={isAudioOnly ? "Unavailable for audio-only" : "Ready to design experiments"}
          reason={
            isAudioOnly
              ? "Audio-only uploads do not include visual shots or predicted fMRI responses; editing experiments require a video timeline."
              : !canGenerate
                ? `Job status is ${status}. Experiments can be generated once the job completes.`
                : persistedBanner.kind !== "none"
                  ? "No experiments saved for this job."
                  : "No recommendations generated for this job yet. Use Generate experiments above to run gemini-2.5-flash on this job's shots and signal summary."
          }
        />
      ) : (
        <ol className="flex flex-col">
          {sorted.map((rec, i) => (
            <ExperimentCard
              key={`${rec.start_time}-${rec.end_time}-${i}`}
              rec={rec}
              index={i}
              workspaceBase={base}
            />
          ))}
        </ol>
      )}
    </div>
  );
}
