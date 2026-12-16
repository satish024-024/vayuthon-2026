"use client";

import type { ReactNode } from "react";

/** Small muted note for limitations and licence text. */
export function ScienceNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-[12px] leading-relaxed text-text-secondary">
      {children}
    </p>
  );
}
