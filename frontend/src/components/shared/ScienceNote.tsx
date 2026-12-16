"use client";

import type { ReactNode } from "react";

/** Small muted note for limitations and licence text. */
export function ScienceNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] leading-4 text-text-muted">{children}</p>
  );
}
