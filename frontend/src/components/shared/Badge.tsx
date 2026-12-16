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

const DOT_CLASS: Record<BadgeTone, string> = {
  observed: "bg-ok",
  model: "bg-neg",
  hypothesis: "bg-amber-ink",
  neutral: "bg-text-muted",
  ok: "bg-ok",
  danger: "bg-danger",
};

const TEXT_CLASS: Record<BadgeTone, string> = {
  observed: "text-text-secondary",
  model: "text-text-secondary",
  hypothesis: "text-text-secondary",
  neutral: "text-text-secondary",
  ok: "text-ok",
  danger: "text-danger",
};

/** Plain editorial label with a quiet indicator dot — no candy pill backgrounds. */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11.5px] font-medium leading-4 ${TEXT_CLASS[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[tone]}`}
      />
      <span>{children}</span>
    </span>
  );
}

/** Fixed evidence-class label (spec §3). Text comes from copy.ts. */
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
