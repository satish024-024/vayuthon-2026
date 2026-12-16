"use client";

import type { Recommendation } from "@/lib/types";

export function RecommendationCard({
  rec,
  index,
  onOpen,
}: {
  rec: Recommendation;
  index: number;
  onOpen?: (t: number) => void;
}) {
  return (
    <div
      className="rounded-[var(--radius)] border border-border bg-surface-1 p-3 text-text-muted"
      onClick={() => onOpen?.(rec.start_time)}
    >
      stub: RecommendationCard #{index + 1}
    </div>
  );
}
