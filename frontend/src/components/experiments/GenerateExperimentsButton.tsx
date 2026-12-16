"use client";

export type GeneratePhase = "idle" | "generating" | "done";

export function GenerateExperimentsButton({
  phase,
  hasExisting,
  generatedCount = 0,
  disabled = false,
  onGenerate,
}: {
  phase: GeneratePhase;
  hasExisting: boolean;
  generatedCount?: number;
  disabled?: boolean;
  onGenerate: () => void;
}) {
  const isGenerating = phase === "generating";
  const isDone = phase === "done";

  const label = isGenerating
    ? "Generating via Gemini 2.5 Flash..."
    : isDone
      ? `Generated ${generatedCount} ${generatedCount === 1 ? "experiment" : "experiments"}`
      : hasExisting
        ? "Regenerate experiments"
        : "Generate experiments";

  const toneClass = isGenerating
    ? "min-w-[254px] sm:min-w-[280px] cursor-wait border-[var(--border)] bg-surface-1 text-text px-5 shadow-warm"
    : isDone
      ? "min-w-[216px] border-teal/45 bg-tint-mint text-teal-ink px-5"
      : "min-w-[186px] border-transparent bg-coral text-surface-1 hover:bg-[#EB4C51] px-5 shadow-sm active:scale-[0.96]";

  return (
    <button
      type="button"
      onClick={onGenerate}
      disabled={disabled || isGenerating}
      aria-busy={isGenerating}
      aria-live="polite"
      className={`relative inline-flex h-10 items-center justify-center gap-2 overflow-hidden rounded-full border text-[13px] font-semibold whitespace-nowrap transition-[min-width,padding,background-color,border-color,color,transform] duration-[280ms] ease-[cubic-bezier(0.34,1.35,0.64,1)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none motion-reduce:transition-none ${toneClass}`}
    >
      {isGenerating ? (
        <span
          aria-hidden="true"
          className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"
        >
          <span className="absolute inset-0 animate-ping rounded-full bg-coral/55 motion-reduce:animate-none" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-coral" />
        </span>
      ) : isDone ? (
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0"
        >
          <path d="M2.5 7.5 5.5 10.5 11.5 3.5" />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0"
        >
          <path d="M7 1.75v2.5M7 9.75v2.5M1.75 7h2.5M9.75 7h2.5M3.3 3.3l1.75 1.75M8.95 8.95l1.75 1.75M10.7 3.3 8.95 5.05M5.05 8.95 3.3 10.7" />
        </svg>
      )}

      <span>{label}</span>

      {isGenerating ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] overflow-hidden bg-surface-2"
        >
          <span className="block h-full w-2/5 animate-[cutwiseSweep_1.15s_ease-in-out_infinite] rounded-full bg-coral motion-reduce:w-full motion-reduce:animate-none" />
        </span>
      ) : null}

      <style jsx>{`
        @keyframes cutwiseSweep {
          0% {
            transform: translateX(-110%);
          }
          100% {
            transform: translateX(260%);
          }
        }
      `}</style>
    </button>
  );
}
