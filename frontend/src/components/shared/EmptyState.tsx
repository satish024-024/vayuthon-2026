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
    <div className="rounded-[14px] border border-[var(--hairline)] bg-surface-1 px-4 py-3 text-[13px]">
      {title ? (
        <p className="mb-0.5 font-semibold text-text">{title}</p>
      ) : null}
      <p className="text-[12.5px] leading-relaxed text-text-secondary">
        {reason}
      </p>
    </div>
  );
}
