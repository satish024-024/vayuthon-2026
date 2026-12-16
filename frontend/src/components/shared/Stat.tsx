"use client";

export function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--hairline)] py-1.5 last:border-b-0">
      <dt className="text-[12.5px] text-text-secondary">{label}</dt>
      <dd className="text-right font-mono text-[12.5px] tabular-nums text-text">
        {value}
        {unit ? (
          <span className="ml-1 font-sans text-[11px] text-text-muted">
            {unit}
          </span>
        ) : null}
      </dd>
    </div>
  );
}
