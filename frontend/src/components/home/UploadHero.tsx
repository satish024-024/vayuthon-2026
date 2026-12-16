"use client";

import { COPY } from "@/lib/copy";

export interface RailStageInfo {
  label: "Upload" | "Shots" | "Neural" | "Experiments";
  status: "active" | "done" | "pending" | "unavailable";
  note?: string;
}

const DEFAULT_RAIL_STAGES: readonly RailStageInfo[] = [
  { label: "Upload", status: "active" },
  { label: "Shots", status: "pending" },
  { label: "Neural", status: "pending" },
  { label: "Experiments", status: "pending" },
];

const AUDIO_WAVE_HEIGHTS = [20, 32, 24, 52, 74, 42, 86, 62, 46, 80, 56, 30, 42, 22] as const;

export function UploadHeroHeader() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="mx-auto flex max-w-3xl flex-col items-center px-2 pt-2 text-center sm:pt-4"
    >
      <h1
        id="hero-heading"
        className="text-[34px] leading-[1.12] font-bold tracking-[-0.028em] text-text sm:text-[50px]"
      >
        Every frame{" "}
        <span className="relative inline-block font-[family-name:var(--font-script)] text-[44px] leading-[0.95] font-semibold tracking-normal text-coral sm:text-[62px]">
          tells a story.
          <svg
            aria-hidden="true"
            viewBox="0 0 220 18"
            fill="none"
            className="pointer-events-none absolute -bottom-2 left-[2%] h-[13px] w-[96%] overflow-visible text-coral"
          >
            <path
              d="M 4 11 Q 98 2 214 9"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.78"
            />
          </svg>
        </span>
      </h1>
      <p className="mt-4 max-w-xl text-[15px] leading-[1.55] text-text-secondary sm:mt-5 sm:text-[17px]">
        Explore shot structure and predicted fMRI responses.
      </p>
    </section>
  );
}

export function UploadIllustration({ active = false }: { active?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto aspect-[520/365] w-full max-w-[495px] select-none"
    >
      <style>{`
        @keyframes uhFloatSlow {
          0%, 100% { translate: 0 0; }
          50% { translate: 0 -7px; }
        }
        @keyframes uhTrailFlow {
          0% { stroke-dashoffset: 64; opacity: 0.35; }
          50% { opacity: 0.85; }
          100% { stroke-dashoffset: 0; opacity: 0.35; }
        }
        .uh-bob-a {
          animation: uhFloatSlow 6s ease-in-out infinite;
        }
        .uh-bob-b {
          animation: uhFloatSlow 7s ease-in-out -2.1s infinite;
        }
        .uh-bob-c {
          animation: uhFloatSlow 5.6s ease-in-out -3.6s infinite;
        }
        .uh-trail-active {
          stroke-dasharray: 8 24;
          animation: uhTrailFlow 1.2s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .uh-bob-a,
          .uh-bob-b,
          .uh-bob-c,
          .uh-trail-active {
            animation: none !important;
          }
        }
      `}</style>

      {/* Arcing warm light trails into the cream upload tray + left spark ribbons */}
      <svg
        viewBox="0 0 520 365"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <radialGradient id="uhTrayGlow" cx="50%" cy="68%" r="42%">
            <stop offset="0%" stopColor="#F5C49E" stopOpacity={active ? "0.75" : "0.52"} />
            <stop offset="55%" stopColor="#F8DFCC" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FAF7F2" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="uhTrailGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#F6D5BE" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#E0483E" stopOpacity={active ? "0.42" : "0.24"} />
          </linearGradient>
        </defs>

        <ellipse cx="260" cy="260" rx="135" ry="72" fill="url(#uhTrayGlow)" />

        {/* Subtle coral motion arcs behind left film strip */}
        <path
          d="M 38 198 Q 60 232 108 242"
          stroke="#E0483E"
          strokeOpacity="0.24"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M 28 214 Q 54 246 96 254"
          stroke="#E0483E"
          strokeOpacity="0.16"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Ribbons converging from media cards into the tray center */}
        <path
          d="M 145 198 Q 198 225 236 268"
          stroke="url(#uhTrailGrad)"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.45"
        />
        <path
          d="M 262 128 Q 254 190 258 266"
          stroke="url(#uhTrailGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.45"
        />
        <path
          d="M 378 210 Q 326 228 286 268"
          stroke="url(#uhTrailGrad)"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.45"
        />

        {active ? (
          <g stroke="#E0483E" strokeWidth="1.7" strokeLinecap="round">
            <path d="M 145 198 Q 198 225 236 268" className="uh-trail-active" />
            <path d="M 262 128 Q 254 190 258 266" className="uh-trail-active" />
            <path d="M 378 210 Q 326 228 286 268" className="uh-trail-active" />
          </g>
        ) : null}

        {/* Three red spark ticks near top-left of film strip */}
        <g stroke="#E0483E" strokeWidth="2.1" strokeLinecap="round">
          <line x1="72" y1="68" x2="62" y2="54" />
          <line x1="87" y1="60" x2="86" y2="44" />
          <line x1="101" y1="63" x2="109" y2="51" />
        </g>
      </svg>

      {/* 1. Film-strip frame (left, tilted, sprocket holes + sunset + play circle) */}
      <div
        className="uh-bob-a absolute left-[5%] top-[23%] w-[38.5%] aspect-[1.42] -rotate-[8deg] rounded-[11px] bg-[#2D2522] p-[2.6%] shadow-[0_18px_32px_-12px_rgba(33,29,26,0.28)]"
      >
        <div className="mb-[3%] flex justify-between px-[3%]">
          {Array.from({ length: 6 }).map((_, i) => (
            <span
              key={i}
              className="h-[6px] w-[10%] rounded-[1.5px] bg-[#FAF7F2] sm:h-[7px]"
            />
          ))}
        </div>

        <div className="relative h-[74%] w-full overflow-hidden rounded-[4px] bg-gradient-to-b from-[#FBC878] via-[#F2825B] to-[#C6635E]">
          {/* Sunset glow, warm water reflection, hills + silhouette */}
          <svg
            viewBox="0 0 180 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <circle cx="98" cy="46" r="18" fill="#FFF3CE" opacity="0.88" />
            <ellipse cx="98" cy="72" rx="46" ry="8" fill="#FFD39B" opacity="0.32" />
            <path d="M0 72 Q52 56 108 69 T180 65 L180 100 L0 100 Z" fill="#8C483F" opacity="0.55" />
            <path d="M0 84 Q70 76 180 86 L180 100 L0 100 Z" fill="#462624" opacity="0.82" />
            {/* Silhouette viewer figure */}
            <circle cx="96" cy="70" r="6" fill="#3B201E" />
            <path d="M84 96 C85 82 107 82 108 96 Z" fill="#3B201E" />
          </svg>

          <span className="absolute top-1/2 left-1/2 flex h-[34%] aspect-square -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-[0_6px_14px_rgba(0,0,0,0.22)]">
            <svg viewBox="0 0 14 14" className="ml-[8%] h-[42%] w-[42%] fill-[#8C483F]">
              <path d="M3 1.8 12 7 3 12.2V1.8Z" />
            </svg>
          </span>
        </div>

        <div className="mt-[3%] flex justify-between px-[3%]">
          {Array.from({ length: 6 }).map((_, i) => (
            <span
              key={i}
              className="h-[6px] w-[10%] rounded-[1.5px] bg-[#FAF7F2] sm:h-[7px]"
            />
          ))}
        </div>
      </div>

      {/* 2. Audio waveform card (top center, slight right tilt, folded corner, red bars) */}
      <div
        className="uh-bob-b absolute left-[40%] top-[6%] w-[26.5%] aspect-[1.15] rotate-[3deg] rounded-[13px] border border-[#EAE0D0] bg-gradient-to-b from-[#FFFDF8] to-[#F7ECDD] p-[3.2%] shadow-[0_16px_30px_-12px_rgba(33,29,26,0.16)]"
        style={{
          clipPath: "polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 0 100%)",
        }}
      >
        <span
          className="absolute top-0 right-0 h-[16px] w-[16px] rounded-bl-[4px] bg-gradient-to-bl from-[#E5D6C3] to-[#F8EEE1] shadow-[-1px_1px_3px_rgba(33,29,26,0.12)]"
        />
        <div className="flex h-full w-full items-center justify-between gap-[2.5%] px-[4%]">
          {AUDIO_WAVE_HEIGHTS.map((pct, i) => (
            <span
              key={i}
              style={{ height: `${pct}%` }}
              className="w-[3.5%] rounded-full bg-coral/90"
            />
          ))}
        </div>
      </div>

      {/* 3. Landscape image card (right, folded dog-ear corner, sunlit rolling meadow) */}
      <div
        className="uh-bob-c absolute right-[4.5%] top-[27%] w-[31.5%] aspect-[1.24] rotate-[6deg] rounded-[10px] bg-white p-[2%] shadow-[0_18px_32px_-12px_rgba(33,29,26,0.18)]"
        style={{
          clipPath: "polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)",
        }}
      >
        <span
          className="absolute top-0 right-0 z-10 h-[22px] w-[22px] rounded-bl-[5px] bg-gradient-to-bl from-[#E2D5C2] to-[#FAF4EA] shadow-[-2px_2px_4px_rgba(33,29,26,0.14)]"
        />
        <div className="relative h-full w-full overflow-hidden rounded-[5px] bg-gradient-to-b from-[#AED9ED] via-[#E5F2EE] to-[#F6EBC9]">
          <svg
            viewBox="0 0 160 110"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <circle cx="112" cy="30" r="14" fill="#FFF7DE" opacity="0.85" />
            <path d="M0 72 Q42 42 86 64 T160 56 L160 110 L0 110 Z" fill="#B5D09D" opacity="0.72" />
            <path d="M0 84 Q56 62 114 78 T160 72 L160 110 L0 110 Z" fill="#82AC69" opacity="0.85" />
            <path d="M0 95 Q76 80 160 92 L160 110 L0 110 Z" fill="#5D874B" opacity="0.9" />
          </svg>
        </div>
      </div>

      {/* 4. Cream 3D upload tray at bottom center */}
      <div className="absolute bottom-[5%] left-[25.5%] h-[23%] w-[49%]">
        {/* Ambient floor shadow */}
        <div
          className="absolute -bottom-[12%] left-[4%] right-[4%] h-[28%] rounded-full bg-[#211D1A]/10 blur-[6px]"
        />
        {/* Recessed back rim / glowing inner tray floor */}
        <div className="absolute -top-[16%] left-[4%] right-[4%] h-[42%] rounded-t-[14px] border border-[#E5D3BE] bg-gradient-to-b from-[#F5D3BA] via-[#FCE8D8] to-[#FFFDF9]" />
        {/* Front porcelain face */}
        <div className="relative flex h-full w-full items-center justify-center rounded-[18px] border border-[#E6D6C3] bg-gradient-to-b from-[#FFFDF9] to-[#F7E7D8] shadow-[0_14px_26px_-12px_rgba(33,29,26,0.16)]">
          <svg
            viewBox="0 0 32 32"
            fill="none"
            stroke="#E0483E"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-[44%] w-[44%] transition-transform duration-200 motion-reduce:transform-none ${
              active ? "-translate-y-1 scale-105" : ""
            }`}
          >
            <path d="M16 19V7" />
            <path d="M10.5 12.5 16 7l5.5 5.5" />
            <path d="M7 20v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export function UploadProcessingRail({
  stages = DEFAULT_RAIL_STAGES,
  isRunning = false,
  note,
}: {
  stages?: readonly RailStageInfo[];
  isRunning?: boolean;
  note?: string;
}) {
  return (
    <section
      aria-label="Processing stages rail"
      className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3 pt-1"
    >
      <style>{`
        @keyframes uhRailSweep {
          0% { transform: translateX(-30%); opacity: 0; }
          20% { opacity: 0.9; }
          80% { opacity: 0.9; }
          100% { transform: translateX(480%); opacity: 0; }
        }
        .uh-rail-sweep {
          background: linear-gradient(90deg, transparent, var(--coral), transparent);
          animation: uhRailSweep 1.6s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .uh-rail-sweep { animation: none !important; }
        }
      `}</style>

      <div className="flex w-full flex-col items-center gap-4 sm:flex-row sm:items-start sm:justify-center sm:gap-7">
        <span className="shrink-0 pt-0.5 text-[11px] font-semibold tracking-[0.14em] uppercase text-text-secondary sm:pt-1">
          PROCESSING RAIL
        </span>

        <div className="relative w-full max-w-[540px]">
          <div
            aria-hidden="true"
            className="absolute top-[9px] right-[12%] left-[12%] h-px overflow-hidden bg-[var(--border)]"
          >
            {isRunning ? <div className="uh-rail-sweep h-full w-20" /> : null}
          </div>

          <ol className="grid grid-cols-4 items-start">
            {stages.map((stage) => {
              const isActive = stage.status === "active";
              const isDone = stage.status === "done";
              const isUnavail = stage.status === "unavailable";

              return (
                <li
                  key={stage.label}
                  className="relative z-10 flex flex-col items-center gap-2 text-center"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 bg-bg ${
                      isActive
                        ? "border-coral"
                        : isDone
                          ? "border-ok"
                          : isUnavail
                            ? "border-amber"
                            : "border-[#B9AEA0]"
                    }`}
                  >
                    {isActive ? (
                      <span className="h-2 w-2 rounded-full bg-coral" />
                    ) : isDone ? (
                      <span className="h-2 w-2 rounded-full bg-ok" />
                    ) : isUnavail ? (
                      <span className="h-2 w-2 rounded-full bg-amber" />
                    ) : null}
                  </span>

                  <span
                    className={`text-[12.5px] sm:text-[13.5px] ${
                      isActive || isDone
                        ? "font-semibold text-text"
                        : "font-normal text-text-secondary"
                    }`}
                  >
                    {stage.label}
                  </span>

                  {stage.note ? (
                    <span className="px-1 text-[11px] leading-tight text-text-muted">
                      {stage.note}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {note ? (
        <p className="text-center text-[12px] text-text-secondary">{note}</p>
      ) : null}
    </section>
  );
}

export function UploadHonestyFooter() {
  return (
    <div className="mx-auto flex w-full max-w-4xl items-center gap-4 pt-2">
      <span aria-hidden="true" className="h-px flex-1 bg-[var(--hairline)]" />
      <p className="text-center text-[13px] italic text-text-secondary sm:text-[14px]">
        {COPY.uploadHonestyLine}
      </p>
      <span aria-hidden="true" className="h-px flex-1 bg-[var(--hairline)]" />
    </div>
  );
}
