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
    <article className="flex flex-col gap-2.5 border-t border-[var(--hairline)] py-4 text-[12.5px] first:border-t-0 first:pt-1">
      <header className="flex items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={open}
          className="ui-squash font-mono text-[12px] font-semibold tabular-nums text-text underline decoration-[var(--border)] underline-offset-4 hover:text-coral"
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

      <div className="flex flex-col gap-1 border-l-2 border-coral pl-3 py-0.5">
        <span className="type-micro text-text-secondary">Experiment</span>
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
