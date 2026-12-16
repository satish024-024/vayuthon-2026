"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

interface StoryChapter {
  num: string;
  tag: string;
  title: string;
  body: string;
}

const CHAPTERS: readonly StoryChapter[] = [
  {
    num: "01",
    tag: "Footage & shots",
    title: "Every cut anchored in time",
    body: "Upload video, still images, or audio. Shot boundaries and keyframes extract cleanly to exact video timestamps.",
  },
  {
    num: "02",
    tag: "Predicted fMRI response",
    title: "Surface patterns on fsaverage5",
    body: "Inspect TRIBE v2 average-subject model predictions across gyri and sulci. Not a live scan of any person.",
  },
  {
    num: "03",
    tag: "Editing experiments",
    title: "Evidence-linked intervals",
    body: "Jump from any editing hypothesis straight to its timeline interval, covering shot keyframe, and cortical moment.",
  },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function chapterOpacity(progress: number, idx: number): number {
  if (idx === 0) {
    if (progress < 0.28) return 1;
    return clamp01(1 - (progress - 0.28) / 0.12);
  }
  if (idx === 1) {
    if (progress < 0.24) return 0;
    if (progress < 0.36) return clamp01((progress - 0.24) / 0.12);
    if (progress < 0.64) return 1;
    return clamp01(1 - (progress - 0.64) / 0.12);
  }
  if (progress < 0.6) return 0;
  return clamp01((progress - 0.6) / 0.12);
}

function activeChapterIndex(progress: number): number {
  if (progress < 0.34) return 0;
  if (progress < 0.68) return 1;
  return 2;
}

export function HeroLanding({
  sampleJobId,
  onUploadClick,
}: {
  sampleJobId: string | null;
  onUploadClick: () => void;
}) {
  const storyRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setProgress(0);
      return;
    }

    let rafId = 0;
    const measure = () => {
      rafId = 0;
      const el = storyRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = clamp01(-rect.top / scrollable);
      setProgress(raw);
    };

    const onScroll = () => {
      if (rafId === 0) {
        rafId = requestAnimationFrame(measure);
      }
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== 0) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const activeIdx = activeChapterIndex(progress);
  // Parley grow-box + zoom-out reveal
  const boxScale = reducedMotion ? 1 : 0.91 + progress * 0.09;
  const innerZoom = reducedMotion ? 1 : 1.11 - progress * 0.11;
  const lineDrawOffset = reducedMotion ? 0 : Math.round((1 - clamp01(progress * 1.25)) * 260);

  return (
    <div className="relative overflow-x-clip bg-[#FBF5EC] text-text">
      {/* Subtle warm rose/peach wave matching upload & analyzing artwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[100svh] overflow-hidden opacity-75"
      >
        <svg
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-40 w-full"
        >
          <path
            d="M0,120 C280,60 540,170 840,115 C1100,68 1280,140 1440,95 L1440,220 L0,220 Z"
            fill="#F6D9CF"
            fillOpacity="0.45"
          />
          <path
            d="M0,152 C340,192 680,92 1020,148 C1220,180 1350,126 1440,146 L1440,220 L0,220 Z"
            fill="#FCE9DF"
            fillOpacity="0.55"
          />
        </svg>
      </div>

      {/* Full-viewport opening hero */}
      <section
        aria-labelledby="hero-headline"
        className="relative z-10 mx-auto flex min-h-[100svh] w-full max-w-6xl flex-col justify-between px-4 pt-5 pb-8 sm:px-8"
      >
        {/* Clean editorial top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-coral"
            />
            <span className="text-[14px] font-semibold tracking-[0.14em] text-text uppercase">
              CUTWISE
            </span>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#upload"
              onClick={(e) => {
                e.preventDefault();
                onUploadClick();
              }}
              className="ui-press rounded-full px-3 py-1.5 text-[12.5px] font-medium text-text-secondary hover:text-text"
            >
              Upload
            </a>
            {sampleJobId ? (
              <Link
                href={`/jobs/${encodeURIComponent(sampleJobId)}`}
                className="ui-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-surface-1 px-4 py-1.5 text-[12.5px] font-medium text-text hover:border-coral hover:text-coral"
              >
                <span>Explore real sample</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : null}
          </div>
        </header>

        {/* Centered editorial headline + cursive flourish + CTA */}
        <div className="mx-auto flex max-w-3xl flex-col items-center py-10 text-center">
          <p className="type-micro mb-4 text-text-muted">
            Video structure · Predicted cortical response
          </p>

          <h1
            id="hero-headline"
            className="text-[clamp(36px,6vw,64px)] leading-[1.05] font-semibold tracking-[-0.03em] text-text"
          >
            See beyond{" "}
            <span
              style={{ fontFamily: "var(--font-caveat), cursive" }}
              className="relative inline-block px-1 text-[1.16em] font-bold tracking-normal text-coral"
            >
              the frame.
              <svg
                aria-hidden="true"
                viewBox="0 0 220 14"
                preserveAspectRatio="none"
                className="pointer-events-none absolute -bottom-1 left-0 h-2.5 w-full"
              >
                <path
                  d="M4,10 Q110,2 216,8"
                  fill="none"
                  stroke="#E0483E"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeOpacity="0.65"
                />
              </svg>
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-[15px] leading-[1.6] text-text-secondary sm:text-[17px]">
            Inspect shot boundaries, model-predicted fMRI responses (TRIBE v2,
            fsaverage5), and timestamped editing experiments.
          </p>

          <p className="mt-2.5 text-[12.5px] font-medium text-text-muted">
            Model-predicted fMRI responses. No live neural recording.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onUploadClick}
              className="ui-hover-lift inline-flex min-h-[48px] items-center gap-2 rounded-full bg-coral px-7 py-3 text-[14.5px] font-semibold text-surface-1 shadow-warm hover:bg-coral-hover"
            >
              <span>Upload your footage</span>
              <span aria-hidden="true">↓</span>
            </button>
            {sampleJobId ? (
              <Link
                href={`/jobs/${encodeURIComponent(sampleJobId)}`}
                className="ui-press inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[var(--border)] bg-surface-1 px-6 py-3 text-[14px] font-medium text-text hover:border-coral hover:text-coral"
              >
                <span>Explore real sample</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Scroll hint */}
        <div className="flex flex-col items-center gap-2 border-t border-[var(--hairline)] pt-5">
          <span className="text-[12px] text-text-muted">
            Scroll to preview the 3-step pipeline · or jump straight to upload
          </span>
        </div>
      </section>

      {/* Pinned 3-chapter scroll story (desktop 165svh sticky; stacked clean on <lg or reduced-motion) */}
      <section
        ref={storyRef}
        aria-label="How CUTWISE works"
        className="relative z-10 border-t border-[var(--hairline)] bg-[#FBF5EC] lg:h-[165svh]"
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14 sm:px-8 lg:sticky lg:top-0 lg:grid lg:h-[100svh] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-12 lg:py-0">
          {/* Left: 3 chapters (crossfade on desktop scroll; clean stacked list on mobile/reduced-motion) */}
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-3">
              <span className="type-micro text-text-muted">
                Pipeline overview
              </span>
              <span className="hidden font-mono text-[11.5px] tabular-nums text-text-secondary lg:inline">
                0{activeIdx + 1} / 03
              </span>
            </div>

            {/* Desktop crossfading sticky stage */}
            <div className="relative hidden min-h-[210px] lg:block">
              {CHAPTERS.map((ch, idx) => {
                const op = reducedMotion
                  ? idx === activeIdx
                    ? 1
                    : 0.35
                  : chapterOpacity(progress, idx);
                const dy = reducedMotion ? 0 : (1 - op) * 14;
                return (
                  <article
                    key={ch.num}
                    style={{
                      opacity: op,
                      transform: `translate3d(0, ${dy}px, 0)`,
                    }}
                    className="pointer-events-none absolute inset-0 flex flex-col justify-center gap-3"
                  >
                    <span className="font-mono text-[11.5px] font-semibold tracking-[0.08em] text-coral uppercase">
                      {ch.num} · {ch.tag}
                    </span>
                    <h2 className="type-h2 text-text">{ch.title}</h2>
                    <p className="max-w-md text-[15px] leading-[1.6] text-text-secondary">
                      {ch.body}
                    </p>
                  </article>
                );
              })}
            </div>

            {/* Mobile (390px) & static readable chapter list */}
            <ol className="flex flex-col divide-y divide-[var(--hairline)] lg:hidden">
              {CHAPTERS.map((ch) => (
                <li key={ch.num} className="flex flex-col gap-1.5 py-4 first:pt-1">
                  <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-coral uppercase">
                    {ch.num} · {ch.tag}
                  </span>
                  <h2 className="type-title text-text">{ch.title}</h2>
                  <p className="text-[14px] leading-relaxed text-text-secondary">
                    {ch.body}
                  </p>
                </li>
              ))}
            </ol>

            {/* Chapter indicator bars on desktop */}
            <div className="hidden items-center gap-2 lg:flex" aria-hidden="true">
              {CHAPTERS.map((ch, idx) => (
                <span
                  key={ch.num}
                  className={`h-1 rounded-full transition-all duration-200 ${
                    idx === activeIdx
                      ? "w-10 bg-coral"
                      : "w-4 bg-[#E4D8C8]"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Right: Grow-box + zoom-out visual illustration */}
          <div className="flex items-center justify-center">
            <div
              style={{ transform: `scale(${boxScale})` }}
              className="relative aspect-[16/11] w-full overflow-hidden rounded-[20px] border border-[#E4D8C8] bg-[#FFFDF9] shadow-warm"
            >
              <div
                style={{ transform: `scale(${innerZoom})` }}
                className="relative flex h-full w-full items-center justify-center p-6 sm:p-8"
              >
                {/* Chapter 1 visual: Sunset filmstrip + cut marker */}
                <div
                  style={{
                    opacity: reducedMotion ? 0 : chapterOpacity(progress, 0),
                  }}
                  className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-24 w-36 -rotate-3 rounded-[10px] border border-[#E4D8C8] bg-gradient-to-br from-[#F6D9CF] via-[#F0E2D0] to-[#EAD9C4] p-2 shadow-xs">
                      <div className="flex h-full w-full items-center justify-center rounded-[6px] border border-[#D4C9B8]/60">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-1/85 text-coral">
                          ▶
                        </span>
                      </div>
                    </div>
                    <div className="h-24 w-28 rotate-2 rounded-[10px] border border-[#E4D8C8] bg-[#F2ECE2] p-2.5">
                      <div className="h-full w-full rounded-[6px] border border-dashed border-[#D4C9B8]" />
                    </div>
                  </div>
                  <div className="w-64 space-y-1.5">
                    <div className="flex gap-1">
                      <span className="h-2.5 w-16 rounded-full bg-[#EAD9C4]" />
                      <span className="h-2.5 w-24 rounded-full bg-[#F6D9CF]" />
                      <span className="h-2.5 flex-1 rounded-full bg-[#EAD9C4]" />
                    </div>
                  </div>
                </div>

                {/* Chapter 2 visual: Red-blue cortical wash + orbit motif (always primary in reduced-motion) */}
                <div
                  style={{
                    opacity: reducedMotion ? 1 : chapterOpacity(progress, 1),
                  }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 340 210"
                    className="pointer-events-none absolute h-56 w-72 overflow-visible"
                  >
                    <ellipse
                      cx="170"
                      cy="105"
                      rx="142"
                      ry="60"
                      transform="rotate(-11 170 105)"
                      fill="none"
                      stroke="#E0483E"
                      strokeOpacity="0.34"
                      strokeWidth="1.25"
                    />
                    <circle cx="298" cy="79" r="4" fill="#E0483E" />
                  </svg>
                  <div
                    className="relative flex h-36 w-48 items-center justify-center rounded-[52%_48%_46%_54%/56%_52%_48%_44%] border border-[#E4D8C8]"
                    style={{
                      background:
                        "radial-gradient(circle at 30% 34%, rgba(224,72,62,0.40) 0%, transparent 56%), radial-gradient(circle at 70% 66%, rgba(29,111,165,0.34) 0%, transparent 58%), linear-gradient(155deg, #F6D9CF 0%, #F2E4D4 52%, #E5EDF4 100%)",
                    }}
                  >
                    <div className="h-24 w-36 rounded-[50%_50%_45%_48%/54%_50%_48%_46%] bg-[#FBF5EC]/30 blur-[6px]" />
                  </div>
                </div>

                {/* Chapter 3 visual: Self-drawing response trace + interval highlight */}
                <div
                  style={{
                    opacity: reducedMotion ? 0 : chapterOpacity(progress, 2),
                  }}
                  className="absolute inset-0 flex flex-col justify-center gap-4 px-8"
                >
                  <div className="flex items-center gap-2 border-l-2 border-coral pl-3">
                    <span className="h-2.5 w-32 rounded-full bg-[#EAD9C4]" />
                    <span className="h-2.5 w-16 rounded-full bg-[#F6D9CF]" />
                  </div>
                  <div className="relative h-24 w-full rounded-[10px] border border-[#E4D8C8] bg-[#FBF5EC] p-3">
                    <div className="absolute inset-y-2 left-[34%] w-[24%] rounded-[4px] border border-dashed border-amber-ink/60 bg-amber/15" />
                    <svg viewBox="0 0 260 60" className="h-full w-full">
                      <path
                        d="M 4 42 C 42 18, 72 48, 112 22 C 148 4, 186 44, 256 16"
                        fill="none"
                        stroke="#E0483E"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeDasharray="260"
                        strokeDashoffset={lineDrawOffset}
                      />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
