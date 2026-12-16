"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import Link from "next/link";
import "./HeroLanding.css";

const CAPTIONS = [
  "Your footage",
  "Predicted fMRI response",
  "Editing experiments",
] as const;

export function HeroLanding({
  sampleJobId,
  onUploadClick,
}: {
  sampleJobId: string | null;
  onUploadClick: () => void;
}) {
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hero = rootRef.current;
    if (!hero || typeof window === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;

    function paint() {
      frame = 0;
      if (!hero) return;
      const { top, height } = hero.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -top / Math.max(1, height * 0.72)));
      hero.style.setProperty("--cw-progress", String(p));
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function sync() {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      frame = 0;
      if (visible && !motion.matches) {
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        schedule();
      } else {
        hero?.style.removeProperty("--cw-progress");
      }
    }

    motion.addEventListener("change", sync);
    let observer: IntersectionObserver | undefined;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) hero.classList.add("cw-entered");
        sync();
      });
      observer.observe(hero);
    } else {
      visible = true;
      hero.classList.add("cw-entered");
      sync();
    }

    return () => {
      observer?.disconnect();
      motion.removeEventListener("change", sync);
      visible = false;
      sync();
    };
  }, []);

  function handleJump(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onUploadClick();
  }

  return (
    <section
      ref={rootRef}
      className="cw-hero cw-entered relative px-4 pt-5 pb-10 sm:px-8 sm:pb-14"
      aria-label="Video analysis"
    >
      <div className="cw-inner flex min-h-[calc(100svh-3rem)] flex-col justify-between">
        {/* Clean editorial top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-4 text-left">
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
              onClick={handleJump}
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

        {/* Owner-approved sprite artwork + staggered SVG paths + scroll brain rotation */}
        <div className="my-auto py-6 sm:py-8">
          <h1
            id="hero-headline"
            aria-label="See beyond the frame."
            className="cw-title"
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </h1>

          <div className="cw-story">
            <svg className="cw-wide" viewBox="0 0 1560 440" aria-hidden="true">
              <path pathLength={1} d="M6 282 Q45 230 95 220" />
              <path
                pathLength={1}
                d="M435 211 C522 205 550 130 507 155 S478 247 585 213"
              />
              <path
                pathLength={1}
                d="M964 216 C1052 152 1118 159 1088 207 C1064 240 1010 176 1125 189"
              />
              <path pathLength={1} d="M1442 300 Q1500 325 1554 251" />
            </svg>

            <svg
              className="cw-tall"
              viewBox="0 0 340 432"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                pathLength={1}
                d="M94 108 C136 164 189 129 173 114 S143 161 190 184"
              />
              <path
                pathLength={1}
                d="M241 261 C206 313 159 266 174 258 S188 301 138 325"
              />
            </svg>

            {CAPTIONS.map((label, i) => (
              <figure className={`cw-step cw-step-${i}`} key={label}>
                <div className="cw-art" aria-hidden="true" />
                <figcaption>{label}</figcaption>
              </figure>
            ))}
          </div>

          <p className="mx-auto mt-5 max-w-xl text-[13px] font-medium text-text-secondary">
            Model-predicted fMRI responses (TRIBE v2, average-subject fsaverage5). No live neural recording.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#upload"
              onClick={handleJump}
              className="ui-hover-lift inline-flex min-h-[48px] items-center gap-2 rounded-full bg-coral px-7 py-3 text-[15px] font-semibold text-surface-1 shadow-warm hover:bg-coral-hover"
            >
              <span>Analyze your video</span>
              <span aria-hidden="true">↓</span>
            </a>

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

        {/* Clean scroll transition cue */}
        <div className="border-t border-[var(--hairline)] pt-4 text-[12px] text-text-muted">
          Scroll to upload your footage · or click Analyze your video
        </div>
      </div>
    </section>
  );
}
