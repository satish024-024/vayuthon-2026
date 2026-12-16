"use client";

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
        <p className="text-[12px] text-text-muted">{emptyText}</p>
      ) : (
        <ul className="flex list-disc flex-col gap-1 pl-4 text-[12px] leading-relaxed text-text">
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
    <li className="grid grid-cols-1 gap-5 py-7 first:pt-4 md:grid-cols-[210px_minmax(0,1fr)] md:gap-10">
      <div className="flex flex-col items-start gap-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] tracking-[0.08em] text-text-muted uppercase">
            Experiment {String(index + 1).padStart(2, "0")}
          </span>
          <Badge tone="neutral">confidence {String(rec.confidence)}</Badge>
        </div>

        <span className="font-mono text-[20px] font-semibold tracking-tight tabular-nums text-text">
          {fmtTime(rec.start_time)}–{fmtTime(rec.end_time)}
        </span>

        <Link
          href={`${workspaceBase}?t=${rec.start_time}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 text-[12px] font-medium text-text transition-[transform,border-color,color] duration-[220ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:border-[#f5a623] hover:text-[#f5a623] active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
        >
          <span>Open at {fmtTime(rec.start_time)}</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      <article className="flex max-w-2xl flex-col gap-4">
        <p className="text-[15px] leading-[1.55] text-text">
          {rec.observation}
        </p>

        <div className="flex flex-col gap-1 border-l-2 border-[#f5a623]/75 pl-3.5">
          <span className="font-mono text-[11px] tracking-[0.08em] text-text-muted uppercase">
            Suggested edit
          </span>
          <p className="text-[14px] leading-[1.5] text-text">
            {rec.suggested_edit}
          </p>
          <p className="text-[11px] text-text-muted">{COPY.experimentLine}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[var(--hairline)] pt-3.5 sm:grid-cols-2">
          <EvidenceBlock kind="observed" items={observedItems} />
          <EvidenceBlock kind="model" items={rec.neural_signal_evidence} />
        </div>

        <div className="border-t border-[var(--hairline)] pt-3.5">
          <EvidenceBlock
            kind="hypothesis"
            items={[rec.possible_interpretation]}
          />
        </div>

        <div className="flex flex-col gap-1 border-t border-[var(--hairline)] pt-3">
          <span className="font-mono text-[11px] tracking-[0.06em] text-text-muted uppercase">
            Limitations
          </span>
          {rec.limitations.length === 0 ? (
            <p className="text-[12px] text-text-muted">None listed.</p>
          ) : (
            <ul className="flex list-disc flex-col gap-0.5 pl-4 text-[12px] leading-relaxed text-text-muted">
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
