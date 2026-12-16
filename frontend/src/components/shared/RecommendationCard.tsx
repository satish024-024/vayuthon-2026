"use client";

import { COPY } from "@/lib/copy";
import { fmtTime } from "@/lib/timeline";
import { seekTo } from "@/lib/playback";
import type { Recommendation } from "@/lib/types";
import { EvidenceList } from "./EvidenceList";

export function RecommendationCard({
  rec,
  index,
  onOpen,
}: {
  rec: Recommendation;
  index: number;
  onOpen?: (t: number) => void;
}) {
  const open = () => {
    seekTo(rec.start_time);
    onOpen?.(rec.start_time);
  };

  return (
    <article className="flex flex-col gap-2.5 rounded-[18px] border border-[var(--hairline)] bg-surface-1 p-3.5 text-[12.5px] shadow-xs">
      <header className="flex items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={open}
          className="ui-squash rounded-full bg-tint-peach px-2.5 py-0.5 font-mono text-[12px] font-medium tabular-nums text-amber-ink hover:bg-amber/25"
        >
          {fmtTime(rec.start_time)}–{fmtTime(rec.end_time)}
        </button>
        <span className="text-[11px] text-text-secondary">
          #{index + 1} · confidence{" "}
          <span className="font-mono font-medium tabular-nums text-text">
            {String(rec.confidence)}
          </span>
        </span>
      </header>

      <p className="leading-relaxed text-text">{rec.observation}</p>

      <EvidenceList
        kind="observed"
        items={[...rec.visual_evidence, ...rec.shot_evidence]}
      />
      <EvidenceList kind="model" items={rec.neural_signal_evidence} />
      <EvidenceList kind="hypothesis" items={[rec.possible_interpretation]} />

      <div className="flex flex-col gap-1 rounded-[12px] border-l-2 border-coral bg-tint-peach/55 px-3 py-2">
        <span className="text-[11px] font-semibold tracking-[0.04em] text-amber-ink uppercase">
          Experiment
        </span>
        <p className="text-text">{rec.suggested_edit}</p>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-medium text-text-secondary">
          Limitations
        </span>
        {rec.limitations.length === 0 ? (
          <p className="text-text-muted">None listed.</p>
        ) : (
          <ul className="flex list-disc flex-col gap-0.5 pl-4 text-[11.5px] text-text-secondary">
            {rec.limitations.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-[11px] text-text-muted">{COPY.experimentLine}</p>
    </article>
  );
}
