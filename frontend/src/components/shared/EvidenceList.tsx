"use client";

import { EvidenceBadge } from "./Badge";

/**
 * A list of evidence strings from the API, rendered as plain text.
 * The badge states which evidence class the items belong to.
 */
export function EvidenceList({
  kind,
  items,
}: {
  kind: "observed" | "model" | "hypothesis";
  items: string[];
}) {
  return (
    <div className="flex flex-col gap-1">
      <EvidenceBadge kind={kind} />
      {items.length === 0 ? (
        <p className="text-[12px] text-text-muted">None listed.</p>
      ) : (
        <ul className="flex list-disc flex-col gap-0.5 pl-4 text-[12px] text-text">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
