"use client";

export function BrainViewer() {
  return (
    <div className="flex h-full min-h-[260px] items-center justify-center rounded-[var(--radius)] border border-border bg-surface-1 p-4 text-text-muted">
      stub: BrainViewer
    </div>
  );
}

export function BrainSnapshot({
  index,
  view,
  size,
}: {
  index: number;
  view?: string;
  size?: number;
}) {
  return (
    <div className="flex items-center justify-center rounded-[var(--radius)] border border-border bg-surface-1 p-3 text-xs text-text-muted">
      stub: BrainSnapshot (index={index}, view={view ?? "default"}, size={size ?? 240})
    </div>
  );
}
