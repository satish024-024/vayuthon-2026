"use client";

import type { ReactNode } from "react";
import { COPY } from "@/lib/copy";

export type BadgeTone =
  | "observed"
  | "model"
  | "hypothesis"
  | "neutral"
  | "ok"
  | "danger";

const TONE_CLASS: Record<BadgeTone, string> = {
  observed: "border-border text-text",
  model: "border-neg text-text",
  hypothesis: "border-dashed border-border text-text-muted",
  neutral: "border-border text-text-muted",
  ok: "border-ok text-ok",
  danger: "border-danger text-danger",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-[var(--radius)] border bg-surface-2 px-1.5 py-px text-[11px] leading-4 ${TONE_CLASS[tone]}`}
    >
      {children}
    </span>
  );
}

/** Fixed evidence-class badges (spec §3). Text comes from copy.ts. */
export function EvidenceBadge({
  kind,
}: {
  kind: "observed" | "model" | "hypothesis";
}) {
  return (
    <Badge tone={kind}>
      {kind === "observed"
        ? COPY.evidenceBadges.observed
        : kind === "model"
          ? COPY.evidenceBadges.model
          : COPY.evidenceBadges.hypothesis}
    </Badge>
  );
}
