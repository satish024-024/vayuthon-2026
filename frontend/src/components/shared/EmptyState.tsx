"use client";

/** Explicit empty or unavailable state. Always states the real reason. */
export function EmptyState({
  title,
  reason,
}: {
  title?: string;
  reason: string;
}) {
  return (
    <div className="rounded-[var(--radius)] border border-dashed border-border bg-surface-2 px-2.5 py-2 text-[12px]">
      {title ? <p className="text-text">{title}</p> : null}
      <p className="text-text-muted">{reason}</p>
    </div>
  );
}
