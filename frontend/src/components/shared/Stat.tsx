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
    <div className="flex items-baseline justify-between gap-3 border-b border-border py-1 last:border-b-0">
      <dt className="text-[12px] text-text-muted">{label}</dt>
      <dd className="text-right font-mono text-[12px] tabular-nums text-text">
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
