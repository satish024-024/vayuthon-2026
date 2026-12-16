"use client";

import { useState, type ReactNode } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import { RecommendationCard } from "@/components/shared/RecommendationCard";
import { ScienceNote } from "@/components/shared/ScienceNote";
import { Stat } from "@/components/shared/Stat";
import { Badge } from "@/components/shared/Badge";
import { COPY } from "@/lib/copy";
import { keyframeUrl } from "@/lib/api";
import { useJob } from "@/lib/job-context";
import { usePlayhead } from "@/lib/playback";
import {
  fmtTime,
  recsAt,
  shotAt,
  timestepAt,
} from "@/lib/timeline";
import type { Shot, SignalPoint, SignalMetricKey } from "@/lib/types";

const SIGNAL_FIELDS: { key: SignalMetricKey; label: string }[] = [
  { key: "mean_response", label: "mean_response" },
  { key: "mean_abs_response", label: "mean_abs_response" },
  { key: "p90_abs_response", label: "p90_abs_response" },
  { key: "vertex_std", label: "vertex_std" },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 border-t border-border py-3 first:border-t-0 first:pt-0">
      <h3 className="text-[11px] uppercase tracking-wide text-text-muted">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Keyframe image. A load failure shows a label and keeps the shot visible. */
function Keyframe({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-[var(--radius)] border border-dashed border-border bg-surface-2 text-[12px] text-text-muted">
        keyframe unavailable
      </div>
    );
  }
  return (
    // Plain img: the keyframe URL is a runtime backend URL, not a Next image source.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="aspect-video w-full rounded-[var(--radius)] border border-border bg-surface-2 object-cover"
    />
  );
}

function ShotSection({ shot, jobId }: { shot: Shot | null; jobId: string }) {
  if (!shot) {
    return (
      <EmptyState reason="No shot covers this time. The analysis has no shots, or the time is outside the video." />
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <Keyframe
        key={shot.id}
        src={keyframeUrl(jobId, shot.keyframe)}
        alt={`Keyframe for ${shot.id}`}
      />
      <dl className="flex flex-col">
        <Stat label="Shot" value={shot.id} />
        <Stat
          label="Range"
          value={`${fmtTime(shot.start_s)}–${fmtTime(shot.end_s)}`}
        />
        <Stat
          label="Production label"
          value={shot.production_label ?? "no label"}
        />
        {shot.production_label !== null ? (
          <Stat
            label="Label confidence"
            value={shot.label_confidence.toFixed(2)}
          />
        ) : null}
      </dl>
      <div className="flex items-center gap-2 text-[12px] text-text-muted">
        <span>Source</span>
        <Badge tone="neutral">{shot.source}</Badge>
      </div>
    </div>
  );
}

function SignalSection({
  neuralStatus,
  hasSignal,
  point,
  timestepIndex,
}: {
  neuralStatus: string;
  hasSignal: boolean;
  point: SignalPoint | null;
  timestepIndex: number;
}) {
  if (neuralStatus !== "completed") {
    return (
      <EmptyState reason={COPY.fallbackReasons.neuralUnavailable(neuralStatus)} />
    );
  }
  if (!hasSignal) {
    return (
      <EmptyState reason="No signal summary file is available for this job." />
    );
  }
  if (!point) {
    return (
      <EmptyState
        reason={`The signal summary has no value for timestep ${timestepIndex}.`}
      />
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Badge tone="model">{COPY.evidenceBadges.model}</Badge>
      <dl className="flex flex-col">
        {SIGNAL_FIELDS.map((f) => (
          <Stat
            key={f.key}
            label={f.label}
            value={point[f.key].toPrecision(4)}
            unit="model units"
          />
        ))}
      </dl>
      <ScienceNote>{COPY.unitText}</ScienceNote>
    </div>
  );
}

export function MomentPanel() {
  const { jobId, analysis, signal, recommendations, loading, error } = useJob();
  const time = usePlayhead((s) => s.time);

  if (loading && !analysis) {
    return (
      <div className="rounded-[var(--radius)] border border-border bg-surface-1 p-3">
        <EmptyState reason="Loading analysis." />
      </div>
    );
  }
  if (!analysis) {
    return (
      <div className="rounded-[var(--radius)] border border-border bg-surface-1 p-3">
        <EmptyState reason={error?.message ?? "Analysis is not available."} />
      </div>
    );
  }

  const timesteps = analysis.neural.timesteps;
  const ts = timestepAt(timesteps, time);
  const segment = ts.index >= 0 ? timesteps[ts.index] : undefined;
  const shot = shotAt(analysis.shots, time);
  const point =
    segment !== undefined
      ? (signal?.series.find((p) => p.index === segment.index) ?? null)
      : null;
  const activeRecs = new Set(recsAt(recommendations, time));
  const overlapping = recommendations
    .map((rec, index) => ({ rec, index }))
    .filter(({ rec }) => activeRecs.has(rec));

  let recsBody: ReactNode;
  if (analysis.status !== "completed") {
    recsBody = (
      <EmptyState reason="Recommendations are generated when the analysis completes." />
    );
  } else if (recommendations.length === 0) {
    recsBody = <EmptyState reason="No recommendations generated" />;
  } else if (overlapping.length === 0) {
    recsBody = (
      <EmptyState reason="No recommendation covers this time." />
    );
  } else {
    recsBody = (
      <div className="flex flex-col gap-3">
        {overlapping.map(({ rec, index }) => (
          <RecommendationCard key={index} rec={rec} index={index} />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col rounded-[var(--radius)] border border-border bg-surface-1 p-3 text-[13px]">
      <Section title="Time">
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-[15px] tabular-nums text-text">
            {fmtTime(time)}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-text-muted">
            {time.toFixed(2)} s
          </span>
        </div>
        {segment !== undefined ? (
          <p className="font-mono text-[12px] tabular-nums text-text-muted">
            Timestep {segment.index} [{segment.start_s.toFixed(2)},{" "}
            {segment.end_s.toFixed(2)})
          </p>
        ) : (
          <p className="text-[12px] text-text-muted">
            No timestep: the predicted neural response is not available for
            this job.
          </p>
        )}
        {ts.clamped !== null ? (
          <p className="text-[12px] text-text-muted">
            Clamped to the {ts.clamped === "start" ? "first" : "last"} timestep.
            Time is outside the timestep range.
          </p>
        ) : null}
      </Section>

      <Section title="Shot">
        <ShotSection shot={shot} jobId={jobId} />
      </Section>

      <Section title="Signal summary">
        <SignalSection
          neuralStatus={analysis.neural.status}
          hasSignal={signal !== null}
          point={point}
          timestepIndex={ts.index}
        />
      </Section>

      <Section title="Recommendations at this time">{recsBody}</Section>

      <Section title="Limitations">
        {analysis.limitations.length === 0 ? (
          <p className="text-[12px] text-text-muted">
            The analysis lists no limitations.
          </p>
        ) : (
          <ul className="flex list-disc flex-col gap-1 pl-4 text-[12px] text-text-muted">
            {analysis.limitations.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
        <ScienceNote>{COPY.licenceLine}</ScienceNote>
      </Section>
    </div>
  );
}
