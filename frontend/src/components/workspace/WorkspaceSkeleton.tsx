"use client";

import type { CSSProperties } from "react";

const SHOT_SEGMENTS = [
  { width: "13%", tone: "bg-[#EAD9C4]", delay: "40ms" },
  { width: "18%", tone: "bg-[#F0E2D0]", delay: "100ms" },
  { width: "11%", tone: "bg-[#F6D9CF]", delay: "160ms" },
  { width: "22%", tone: "bg-[#EAD9C4]", delay: "220ms" },
  { width: "15%", tone: "bg-[#F0E2D0]", delay: "280ms" },
  { width: "21%", tone: "bg-[#EAD9C4]", delay: "340ms" },
];

const MOMENT_ROWS = [
  { left: "w-20", right: "w-16", tone: "bg-[#EAD9C4]", accent: false, delay: "80ms" },
  { left: "w-24", right: "w-14", tone: "bg-[#F0E2D0]", accent: true, delay: "150ms" },
  { left: "w-16", right: "w-20", tone: "bg-[#EAD9C4]", accent: false, delay: "220ms" },
  { left: "w-28", right: "w-12", tone: "bg-[#F0E2D0]", accent: false, delay: "290ms" },
];

function delayStyle(ms: number): CSSProperties {
  return { "--skel-delay": `${ms}ms` } as CSSProperties;
}

export function WorkspaceSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Preparing workspace"
      className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#FBF5EC] text-text"
    >
      <style>{`
        @keyframes cutwiseSkelSheen {
          0% { transform: translateX(-120%) skewX(-14deg); }
          55%, 100% { transform: translateX(220%) skewX(-14deg); }
        }
        @keyframes cutwiseSkelCorticalPulse {
          0%, 100% {
            transform: scale(1);
            opacity: 0.86;
          }
          50% {
            transform: scale(1.035);
            opacity: 1;
          }
        }
        @keyframes cutwiseSkelOrbitSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes cutwiseSkelPlayheadSweep {
          0% {
            transform: translateX(6%);
            opacity: 0.85;
          }
          50% {
            transform: translateX(74%);
            opacity: 1;
          }
          100% {
            transform: translateX(6%);
            opacity: 0.85;
          }
        }
        @keyframes cutwiseSkelCurveDraw {
          0% {
            stroke-dashoffset: 680;
            opacity: 0.35;
          }
          50% {
            stroke-dashoffset: 0;
            opacity: 0.95;
          }
          85% {
            stroke-dashoffset: 0;
            opacity: 0.95;
          }
          100% {
            stroke-dashoffset: -680;
            opacity: 0.35;
          }
        }
        @keyframes cutwiseSkelDot {
          0%, 20% { opacity: 0.25; }
          45%, 70% { opacity: 1; }
          100% { opacity: 0.25; }
        }
        .cutwise-skel-block {
          position: relative;
          overflow: hidden;
        }
        .cutwise-skel-block::after {
          content: "";
          position: absolute;
          inset: 0;
          width: 65%;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 250, 244, 0.72) 50%,
            transparent 100%
          );
          transform: translateX(-120%) skewX(-14deg);
          animation: cutwiseSkelSheen 1.9s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          animation-delay: var(--skel-delay, 0ms);
          pointer-events: none;
        }
        .cutwise-skel-cortex {
          animation: cutwiseSkelCorticalPulse 3.6s ease-in-out infinite;
        }
        .cutwise-skel-orbit {
          animation: cutwiseSkelOrbitSpin 7.2s linear infinite;
        }
        .cutwise-skel-playhead {
          animation: cutwiseSkelPlayheadSweep 5.4s ease-in-out infinite;
        }
        .cutwise-skel-curve {
          stroke-dasharray: 680;
          stroke-dashoffset: 0;
          animation: cutwiseSkelCurveDraw 4.2s ease-in-out infinite;
        }
        .cutwise-skel-dot-1 { animation: cutwiseSkelDot 1.4s ease-in-out infinite 0ms; }
        .cutwise-skel-dot-2 { animation: cutwiseSkelDot 1.4s ease-in-out infinite 220ms; }
        .cutwise-skel-dot-3 { animation: cutwiseSkelDot 1.4s ease-in-out infinite 440ms; }
        @media (prefers-reduced-motion: reduce) {
          .cutwise-skel-block::after {
            animation: none;
            opacity: 0;
          }
          .cutwise-skel-cortex,
          .cutwise-skel-orbit,
          .cutwise-skel-curve,
          .cutwise-skel-dot-1,
          .cutwise-skel-dot-2,
          .cutwise-skel-dot-3 {
            animation: none;
            stroke-dashoffset: 0;
            opacity: 1;
          }
          .cutwise-skel-playhead {
            animation: none;
            transform: translateX(34%);
            opacity: 0.9;
          }
        }
      `}</style>

      {/* Bottom warm rose/peach wave gradient echoing analyzing artwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-44 overflow-hidden opacity-85"
      >
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="cutwiseSkelWave1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F6D9CF" stopOpacity="0.62" />
              <stop offset="50%" stopColor="#F5CBBF" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#F6D9CF" stopOpacity="0.58" />
            </linearGradient>
            <linearGradient id="cutwiseSkelWave2" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FCE9DF" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#F6D9CF" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#F5DDD2" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          <path
            d="M0,120 C240,60 480,175 760,115 C1040,55 1260,150 1440,96 L1440,200 L0,200 Z"
            fill="url(#cutwiseSkelWave1)"
          />
          <path
            d="M0,145 C310,185 620,82 940,140 C1160,180 1320,120 1440,148 L1440,200 L0,200 Z"
            fill="url(#cutwiseSkelWave2)"
          />
        </svg>
      </div>

      {/* Top header skeleton matching JobShell height (h-12) */}
      <header className="relative z-10 border-b border-[#E4D8C8] bg-[#FBF5EC] px-3 lg:px-5">
        <div className="mx-auto flex h-12 max-w-[1680px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <div className="flex items-center gap-2">
              <span
                className="cutwise-skel-block h-2 w-2 shrink-0 rounded-full bg-[#E0483E]/70"
                style={delayStyle(0)}
              />
              <span
                className="cutwise-skel-block h-3.5 w-16 rounded-full bg-[#EAD9C4]"
                style={delayStyle(40)}
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-full border border-[#E4D8C8] bg-[#F6EDE0] p-1">
              <span
                className="cutwise-skel-block h-6 w-16 rounded-full bg-[#F6D9CF] sm:w-20"
                style={delayStyle(80)}
              />
              <span
                className="cutwise-skel-block h-6 w-11 rounded-full bg-[#EAD9C4] sm:w-14"
                style={delayStyle(130)}
              />
              <span
                className="cutwise-skel-block h-6 w-16 rounded-full bg-[#F0E2D0] sm:w-20"
                style={delayStyle(180)}
              />
              <span
                className="cutwise-skel-block h-6 w-12 rounded-full bg-[#EAD9C4] sm:w-14"
                style={delayStyle(230)}
              />
            </div>
          </div>

          <div className="hidden items-center gap-2.5 sm:flex">
            <span
              className="cutwise-skel-block h-3.5 w-24 rounded-full bg-[#EAD9C4]"
              style={delayStyle(160)}
            />
            <span
              className="cutwise-skel-block h-3.5 w-16 rounded-full bg-[#F0E2D0]"
              style={delayStyle(220)}
            />
            <span
              className="cutwise-skel-block h-7 w-20 rounded-full border border-[#E4D8C8] bg-[#F0E2D0]"
              style={delayStyle(280)}
            />
          </div>
        </div>
      </header>

      {/* 3-column hairline workspace skeleton (21fr | 58fr | 21fr) matching real layout */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-1 lg:grid-cols-[minmax(232px,21fr)_minmax(0,58fr)_minmax(244px,21fr)] lg:divide-x lg:divide-[#E4D8C8]">
        {/* Left video panel placeholder */}
        <section
          aria-hidden="true"
          className="order-2 flex min-w-0 flex-col gap-3.5 border-t border-[#E4D8C8] bg-[#F8F0E4]/70 p-3 lg:order-1 lg:max-h-[calc(100vh-272px)] lg:border-t-0 lg:p-4"
        >
          <div
            className="cutwise-skel-block relative flex aspect-video w-full items-center justify-center rounded-[12px] border border-[#E4D8C8]"
            style={{
              ...delayStyle(60),
              background:
                "linear-gradient(135deg, #F6D9CF 0%, #F0E2D0 54%, #EAD9C4 100%)",
            }}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D88473]/55 bg-[#FBF5EC]/75">
              <svg
                viewBox="0 0 24 24"
                className="ml-0.5 h-5 w-5"
                fill="none"
                stroke="#C95948"
                strokeWidth="1.75"
                strokeLinejoin="round"
              >
                <polygon points="7,5 19,12 7,19" />
              </svg>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className="cutwise-skel-block h-7 w-14 rounded-full bg-[#F6D9CF]"
                style={delayStyle(120)}
              />
              <span
                className="cutwise-skel-block h-7 w-10 rounded-full bg-[#EAD9C4]"
                style={delayStyle(170)}
              />
              <span
                className="cutwise-skel-block h-7 w-10 rounded-full bg-[#F0E2D0]"
                style={delayStyle(220)}
              />
            </div>
            <span
              className="cutwise-skel-block h-3.5 w-16 rounded-full bg-[#EAD9C4]"
              style={delayStyle(260)}
            />
          </div>

          <div className="divide-y divide-[#E4D8C8] border-t border-[#E4D8C8]">
            <div className="flex items-center justify-between py-2.5">
              <span
                className="cutwise-skel-block h-3 w-14 rounded-full bg-[#F0E2D0]"
                style={delayStyle(140)}
              />
              <span
                className="cutwise-skel-block h-3 w-20 rounded-full bg-[#EAD9C4]"
                style={delayStyle(200)}
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span
                className="cutwise-skel-block h-3 w-20 rounded-full bg-[#EAD9C4]"
                style={delayStyle(240)}
              />
              <span
                className="cutwise-skel-block h-3 w-12 rounded-full bg-[#F6D9CF]"
                style={delayStyle(300)}
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span
                className="cutwise-skel-block h-3 w-16 rounded-full bg-[#F0E2D0]"
                style={delayStyle(340)}
              />
              <span
                className="cutwise-skel-block h-3 w-24 rounded-full bg-[#EAD9C4]"
                style={delayStyle(390)}
              />
            </div>
          </div>
        </section>

        {/* Center cortical viewer placeholder */}
        <section className="relative order-1 flex min-h-[290px] min-w-0 flex-col justify-between overflow-hidden bg-[#FBF5EC]/68 p-3 lg:order-2 lg:h-[calc(100vh-272px)] lg:min-h-[420px] lg:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-2">
              <div
                className="cutwise-skel-block h-4 w-36 rounded-full bg-[#EAD9C4]"
                style={delayStyle(50)}
              />
              <div
                className="cutwise-skel-block h-3 w-56 max-w-full rounded-full bg-[#F0E2D0]"
                style={delayStyle(110)}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-full border border-[#E4D8C8] bg-[#F6EDE0] p-0.5">
                <span
                  className="cutwise-skel-block h-6 w-12 rounded-full bg-[#F6D9CF]"
                  style={delayStyle(150)}
                />
                <span
                  className="cutwise-skel-block h-6 w-12 rounded-full bg-[#F0E2D0]"
                  style={delayStyle(200)}
                />
              </div>
              <div className="inline-flex items-center gap-1 rounded-full border border-[#E4D8C8] bg-[#F6EDE0] p-0.5">
                <span
                  className="cutwise-skel-block h-6 w-14 rounded-full bg-[#EAD9C4]"
                  style={delayStyle(240)}
                />
                <span
                  className="cutwise-skel-block h-6 w-14 rounded-full bg-[#F0E2D0]"
                  style={delayStyle(290)}
                />
              </div>
            </div>
          </div>

          {/* Centre brain silhouette + cortical red-blue wash + tilted orbit dot + honest label */}
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-6">
            <div className="relative flex h-44 w-64 items-center justify-center sm:h-52 sm:w-72">
              {/* Tilted orbit ring + travelling coral dot echoing analyzing screen */}
              <svg
                aria-hidden="true"
                viewBox="0 0 320 200"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              >
                <ellipse
                  cx="160"
                  cy="100"
                  rx="136"
                  ry="58"
                  transform="rotate(-11 160 100)"
                  fill="none"
                  stroke="#E0483E"
                  strokeOpacity="0.28"
                  strokeWidth="1.25"
                />
                <g transform="translate(160 100) rotate(-11) scale(1 0.426)">
                  <g className="cutwise-skel-orbit">
                    <path
                      d="M 96 -96 A 136 136 0 0 1 136 0"
                      fill="none"
                      stroke="#E0483E"
                      strokeOpacity="0.45"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle cx="136" cy="0" r="7" fill="#E0483E" opacity="0.2" />
                    <circle cx="136" cy="0" r="3.6" fill="#E0483E" />
                  </g>
                </g>
              </svg>

              {/* Soft cortical brain silhouette with red-blue fMRI-palette wash */}
              <div
                aria-hidden="true"
                className="cutwise-skel-cortex relative flex h-32 w-44 items-center justify-center rounded-[52%_48%_46%_54%/56%_52%_48%_44%] border border-[#E4D8C8] shadow-[0_12px_32px_-16px_rgba(160,96,76,0.28)] sm:h-36 sm:w-48"
                style={{
                  background:
                    "radial-gradient(circle at 30% 34%, rgba(224,72,62,0.34) 0%, transparent 56%), radial-gradient(circle at 70% 66%, rgba(44,126,204,0.30) 0%, transparent 58%), linear-gradient(155deg, #F6D9CF 0%, #F2E4D4 52%, #E5EDF4 100%)",
                }}
              >
                <div className="h-24 w-36 rounded-[50%_50%_45%_48%/54%_50%_48%_46%] bg-[#FBF5EC]/30 blur-[6px]" />
                <div className="pointer-events-none absolute inset-x-7 top-1/2 h-[1px] -translate-y-1/2 bg-[#D7C4B0]/55" />
              </div>
            </div>

            <p className="text-[12px] font-medium tracking-[0.01em] text-[#6E655E]">
              Preparing workspace
              <span aria-hidden="true" className="inline-flex w-4 justify-start pl-0.5">
                <span className="cutwise-skel-dot-1">.</span>
                <span className="cutwise-skel-dot-2">.</span>
                <span className="cutwise-skel-dot-3">.</span>
              </span>
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[#E4D8C8] pt-2.5">
            <div className="flex items-center gap-2">
              <span
                className="cutwise-skel-block h-2.5 w-24 rounded-full"
                style={{
                  ...delayStyle(180),
                  background:
                    "linear-gradient(90deg, #5B9BD5 0%, #EAD9C4 50%, #E0483E 100%)",
                }}
              />
              <span
                className="cutwise-skel-block h-2.5 w-16 rounded-full bg-[#F0E2D0]"
                style={delayStyle(240)}
              />
            </div>
            <span
              className="cutwise-skel-block h-2.5 w-28 rounded-full bg-[#EAD9C4]"
              style={delayStyle(300)}
            />
          </div>
        </section>

        {/* Right moment & shot inspection panel placeholder */}
        <aside
          aria-hidden="true"
          className="order-3 flex min-w-0 flex-col gap-3.5 border-t border-[#E4D8C8] bg-[#F8F0E4]/80 p-3 lg:order-3 lg:max-h-[calc(100vh-272px)] lg:border-t-0 lg:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="cutwise-skel-block h-7 w-24 rounded-full border border-[#E4D8C8] bg-[#F6D9CF]"
              style={delayStyle(100)}
            />
            <span
              className="cutwise-skel-block h-3 w-12 rounded-full bg-[#EAD9C4]"
              style={delayStyle(150)}
            />
          </div>

          <div
            className="cutwise-skel-block aspect-video w-full rounded-[10px] border border-[#E4D8C8]"
            style={{
              ...delayStyle(180),
              background:
                "linear-gradient(140deg, #F0E2D0 0%, #F6D9CF 55%, #EAD9C4 100%)",
            }}
          />

          <div className="divide-y divide-[#E4D8C8] border-t border-[#E4D8C8]">
            {MOMENT_ROWS.map((row, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  {row.accent ? (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#E0483E]/65" />
                  ) : null}
                  <span
                    className={`cutwise-skel-block h-3 ${row.left} rounded-full ${row.tone}`}
                    style={{ "--skel-delay": row.delay } as CSSProperties}
                  />
                </div>
                <span
                  className={`cutwise-skel-block h-3 ${row.right} rounded-full bg-[#EAD9C4]`}
                  style={{ "--skel-delay": row.delay } as CSSProperties}
                />
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* Bottom timeline placeholder with shot segments, signal curve draw, & coral playhead */}
      <footer
        aria-hidden="true"
        className="relative z-10 border-t border-[#E4D8C8] bg-[#F7EFE4]/82 px-3 py-3 backdrop-blur-[2px] lg:sticky lg:bottom-0 lg:z-30 lg:px-5"
      >
        <div className="mx-auto flex max-w-[1680px] flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className="cutwise-skel-block h-3.5 w-24 rounded-full bg-[#EAD9C4]"
                style={delayStyle(90)}
              />
              <span
                className="cutwise-skel-block h-3 w-20 rounded-full bg-[#F6D9CF]"
                style={delayStyle(150)}
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-full border border-[#E4D8C8] bg-[#FBF5EC] p-0.5">
              <span
                className="cutwise-skel-block h-5 w-14 rounded-full bg-[#F6D9CF]"
                style={delayStyle(190)}
              />
              <span
                className="cutwise-skel-block h-5 w-12 rounded-full bg-[#F0E2D0]"
                style={delayStyle(240)}
              />
              <span
                className="cutwise-skel-block h-5 w-14 rounded-full bg-[#EAD9C4]"
                style={delayStyle(290)}
              />
            </div>
          </div>

          <div className="relative h-[108px] w-full overflow-hidden rounded-[10px] border border-[#E4D8C8] bg-[#FBF5EC] px-3 py-2.5">
            {/* Shot segment bars */}
            <div className="flex h-4 w-full items-center gap-1">
              {SHOT_SEGMENTS.map((seg, i) => (
                <div
                  key={i}
                  style={{
                    width: seg.width,
                    "--skel-delay": seg.delay,
                  } as CSSProperties}
                  className={`cutwise-skel-block h-full rounded-[4px] border border-[#E4D8C8] ${seg.tone}`}
                />
              ))}
            </div>

            {/* Predicted neural curve placeholder with SVG stroke-dashoffset draw */}
            <div className="relative mt-2.5 h-12 w-full border-t border-b border-[#E4D8C8]/75">
              <svg
                viewBox="0 0 900 56"
                preserveAspectRatio="none"
                className="h-full w-full"
              >
                <line
                  x1="0"
                  y1="28"
                  x2="900"
                  y2="28"
                  stroke="#E4D8C8"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <path
                  d="M 0 36 C 55 18, 95 44, 150 24 C 210 8, 255 42, 315 26 C 375 10, 420 46, 485 20 C 545 4, 600 38, 665 26 C 725 14, 795 44, 900 18"
                  fill="none"
                  stroke="#D95B4D"
                  strokeOpacity="0.72"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="cutwise-skel-curve"
                />
              </svg>
            </div>

            {/* Coral playhead sweeping horizontally via transform only */}
            <div className="cutwise-skel-playhead pointer-events-none absolute inset-y-1.5 left-0 w-full">
              <div className="relative h-full w-0.5 bg-[#E0483E]">
                <span className="absolute -top-0.5 -left-[4px] h-0 w-0 border-x-[4.5px] border-t-[6px] border-x-transparent border-t-[#E0483E]" />
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
