"use client";

export function WorkspaceSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading workspace"
      className="flex min-h-screen flex-col bg-bg text-text"
    >
      <style>{`
        @keyframes cutwiseSkeletonSweep {
          0% { background-position: 180% 0; }
          100% { background-position: -80% 0; }
        }
        @keyframes cutwiseSkeletonQuiet {
          0%, 100% { opacity: 0.65; }
          50% { opacity: 0.95; }
        }
        .cutwise-skel-block {
          background: linear-gradient(
            90deg,
            var(--surface-2) 20%,
            var(--surface-1) 50%,
            var(--surface-2) 80%
          );
          background-size: 260% 100%;
          animation: cutwiseSkeletonSweep 1.6s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-skel-block {
            background: var(--surface-2);
            animation: cutwiseSkeletonQuiet 2.6s ease-in-out infinite;
          }
        }
      `}</style>

      {/* Top header skeleton matching JobShell height (h-12) */}
      <div className="border-b border-[var(--hairline)] bg-bg px-3 lg:px-5">
        <div className="mx-auto flex h-12 max-w-[1680px] items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="cutwise-skel-block h-3.5 w-20 rounded-full" />
            <span className="cutwise-skel-block h-7 w-56 rounded-full" />
          </div>
          <span className="cutwise-skel-block hidden h-3.5 w-36 rounded-full sm:block" />
        </div>
      </div>

      {/* 3-column hairline workspace skeleton (21fr | 58fr | 21fr) */}
      <div className="mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-1 lg:grid-cols-[minmax(232px,21fr)_minmax(0,58fr)_minmax(244px,21fr)] lg:divide-x lg:divide-[var(--hairline)]">
        {/* Left video panel */}
        <div className="order-2 flex flex-col gap-3 border-t border-[var(--hairline)] p-4 lg:order-1 lg:border-t-0">
          <div className="cutwise-skel-block aspect-video w-full rounded-[12px]" />
          <div className="flex gap-2">
            <div className="cutwise-skel-block h-8 w-14 rounded-full" />
            <div className="cutwise-skel-block h-8 w-10 rounded-full" />
            <div className="cutwise-skel-block h-8 w-10 rounded-full" />
          </div>
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            <div className="flex justify-between py-2.5">
              <div className="cutwise-skel-block h-3 w-16 rounded-full" />
              <div className="cutwise-skel-block h-3 w-20 rounded-full" />
            </div>
            <div className="flex justify-between py-2.5">
              <div className="cutwise-skel-block h-3 w-14 rounded-full" />
              <div className="cutwise-skel-block h-3 w-16 rounded-full" />
            </div>
          </div>
        </div>

        {/* Center cortical brain hero */}
        <div className="order-1 flex min-h-[260px] flex-col justify-between bg-bg p-4 lg:order-2 lg:h-[calc(100vh-272px)] lg:min-h-[420px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1.5">
              <div className="cutwise-skel-block h-4 w-40 rounded-full" />
              <div className="cutwise-skel-block h-3 w-64 rounded-full" />
            </div>
            <div className="flex gap-2">
              <div className="cutwise-skel-block h-7 w-28 rounded-full" />
              <div className="cutwise-skel-block h-7 w-44 rounded-full" />
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center py-8">
            <div className="cutwise-skel-block h-44 w-56 rounded-full" />
          </div>
          <div className="flex items-center justify-between border-t border-[var(--hairline)] pt-2">
            <div className="cutwise-skel-block h-3 w-36 rounded-full" />
            <div className="cutwise-skel-block h-3 w-28 rounded-full" />
          </div>
        </div>

        {/* Right moment panel */}
        <div className="order-3 flex flex-col gap-3 border-t border-[var(--hairline)] p-4 lg:order-3 lg:border-t-0">
          <div className="cutwise-skel-block h-7 w-24 rounded-full" />
          <div className="cutwise-skel-block aspect-video w-full rounded-[10px]" />
          <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            <div className="flex justify-between py-2.5">
              <div className="cutwise-skel-block h-3 w-16 rounded-full" />
              <div className="cutwise-skel-block h-3 w-24 rounded-full" />
            </div>
            <div className="flex justify-between py-2.5">
              <div className="cutwise-skel-block h-3 w-20 rounded-full" />
              <div className="cutwise-skel-block h-3 w-16 rounded-full" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom timeline bar skeleton */}
      <div className="border-t border-[var(--hairline)] bg-surface-1 px-4 py-4">
        <div className="mx-auto flex max-w-[1680px] flex-col gap-2">
          <div className="flex justify-between">
            <div className="cutwise-skel-block h-3.5 w-32 rounded-full" />
            <div className="cutwise-skel-block h-6 w-48 rounded-full" />
          </div>
          <div className="cutwise-skel-block h-16 w-full rounded-[10px]" />
        </div>
      </div>
    </div>
  );
}
