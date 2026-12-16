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
    <div className="rounded-[18px] border border-dashed border-[var(--border)] bg-surface-2/65 px-4 py-3 text-[13px]">
      {title ? (
        <p className="mb-0.5 font-medium text-text">
          <span className="font-script mr-1.5 text-[18px] font-bold text-violet">
            Note:
          </span>
          {title}
        </p>
      ) : null}
      <p className="text-[12.5px] leading-relaxed text-text-secondary">
        {reason}
      </p>
    </div>
  );
}
