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
  observed: "border-teal/30 bg-tint-mint text-teal-ink",
  model: "border-sky/30 bg-tint-sky text-sky-ink",
  hypothesis: "border-dashed border-violet/40 bg-tint-lavender text-violet",
  neutral: "border-[var(--hairline)] bg-surface-2 text-text-secondary",
  ok: "border-teal/35 bg-tint-mint text-teal-ink",
  danger: "border-danger/35 bg-tint-peach text-danger",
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
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ${TONE_CLASS[tone]}`}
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
