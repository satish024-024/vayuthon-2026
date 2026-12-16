"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { Badge, EvidenceBadge } from "@/components/shared/Badge";
import { COPY } from "@/lib/copy";
import { fmtTime } from "@/lib/timeline";
import type { Recommendation } from "@/lib/types";

function EvidenceBlock({
  kind,
  items,
  emptyText = "None listed.",
}: {
  kind: "observed" | "model" | "hypothesis";
  items: string[];
  emptyText?: string;
}) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <EvidenceBadge kind={kind} />
      {items.length === 0 ? (
        <p className="text-[12.5px] text-text-muted">{emptyText}</p>
      ) : (
        <ul className="flex list-disc flex-col gap-1 pl-4 text-[13px] leading-relaxed text-text">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ExperimentCard({
  rec,
  index,
  workspaceBase,
}: {
  rec: Recommendation;
  index: number;
  workspaceBase: string;
}) {
  const observedItems = [...rec.visual_evidence, ...rec.shot_evidence];

  return (
    <li
      style={{ "--stagger-delay": `${Math.min(index, 8) * 45}ms` } as CSSProperties}
      className="cutwise-stagger-item grid grid-cols-1 gap-6 border-t border-[var(--hairline)] py-8 first:border-t-0 first:pt-2 md:grid-cols-[210px_minmax(0,1fr)] md:gap-10"
    >
      <div className="flex flex-col items-start gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-text-secondary uppercase">
            Experiment {String(index + 1).padStart(2, "0")}
          </span>
          <Badge tone="neutral">confidence {String(rec.confidence)}</Badge>
        </div>

        <Link
          href={`${workspaceBase}?t=${rec.start_time}&end=${rec.end_time}`}
          className="font-mono text-[22px] font-semibold tracking-tight tabular-nums text-text transition-colors duration-120 hover:text-coral"
        >
          {fmtTime(rec.start_time)}–{fmtTime(rec.end_time)}
        </Link>

        <Link
          href={`${workspaceBase}?t=${rec.start_time}&end=${rec.end_time}`}
          className="group ui-squash inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-surface-2 px-3.5 py-1.5 text-[12px] font-semibold text-text hover:border-coral hover:bg-surface-warn hover:text-coral"
        >
          <span>Inspect {fmtTime(rec.start_time)}–{fmtTime(rec.end_time)}</span>
          <span
            aria-hidden="true"
            className="inline-block transition-transform duration-120 group-hover:translate-x-0.5 motion-reduce:transform-none"
          >
            →
          </span>
        </Link>
      </div>

      <article className="flex max-w-2xl flex-col gap-4">
        <p className="text-[15.5px] leading-[1.6] text-text">
          {rec.observation}
        </p>

        <div className="flex flex-col gap-1.5 border-l-2 border-coral pl-4">
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-amber-ink uppercase">
            Suggested edit
          </span>
          <p className="text-[14.5px] leading-[1.55] text-text">
            {rec.suggested_edit}
          </p>
          <p className="text-[11.5px] text-text-secondary">
            {COPY.experimentLine}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[var(--hairline)] pt-4 sm:grid-cols-2">
          <EvidenceBlock kind="observed" items={observedItems} />
          <EvidenceBlock kind="model" items={rec.neural_signal_evidence} />
        </div>

        <div className="border-t border-[var(--hairline)] pt-4">
          <EvidenceBlock
            kind="hypothesis"
            items={[rec.possible_interpretation]}
          />
        </div>

        <div className="flex flex-col gap-1 border-t border-[var(--hairline)] pt-3.5">
          <span className="font-mono text-[11px] font-semibold tracking-[0.06em] text-text-secondary uppercase">
            Limitations
          </span>
          {rec.limitations.length === 0 ? (
            <p className="text-[12.5px] text-text-muted">None listed.</p>
          ) : (
            <ul className="flex list-disc flex-col gap-0.5 pl-4 text-[12.5px] leading-relaxed text-text-secondary">
              {rec.limitations.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </article>
    </li>
  );
}
