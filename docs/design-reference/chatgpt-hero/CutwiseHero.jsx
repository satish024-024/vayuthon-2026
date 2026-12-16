"use client";

import React, { useEffect, useRef } from "react";
import "./CutwiseHero.css";

const captions = ["Your footage", "Predicted fMRI response", "Editing experiments"];

function jump(event) {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById("upload");
  if (!target) return;
  event.preventDefault();
  if (location.hash !== "#upload") history.pushState(history.state, "", "#upload");
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", behavior: "instant" });
}

export default function CutwiseHero() {
  const root = useRef(null);
  useEffect(() => {
    const hero = root.current;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;
    function paint() {
      frame = 0;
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
      } else hero.style.removeProperty("--cw-progress");
    }
    motion.addEventListener("change", sync);
    let observer;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) hero.classList.add("cw-entered");
        sync();
      });
      observer.observe(hero);
    } else {
      visible = true;
      sync();
    }
    return () => {
      observer?.disconnect();
      motion.removeEventListener("change", sync);
      visible = false;
      sync();
    };
  }, []);

  return (
    <section className="cw-hero" ref={root} aria-label="Video analysis">
      <div className="cw-inner">
        <h1 aria-label="See beyond the frame.">
          <span aria-hidden="true" /><span aria-hidden="true" />
        </h1>
        <div className="cw-story">
          <svg className="cw-wide" viewBox="0 0 1560 440" aria-hidden="true">
            <path pathLength="1" d="M6 282 Q45 230 95 220"/>
            <path pathLength="1" d="M435 211 C522 205 550 130 507 155 S478 247 585 213"/>
            <path pathLength="1" d="M964 216 C1052 152 1118 159 1088 207 C1064 240 1010 176 1125 189"/>
            <path pathLength="1" d="M1442 300 Q1500 325 1554 251"/>
          </svg>
          <svg className="cw-tall" viewBox="0 0 340 432" preserveAspectRatio="none" aria-hidden="true">
            <path pathLength="1" d="M94 108 C136 164 189 129 173 114 S143 161 190 184"/>
            <path pathLength="1" d="M241 261 C206 313 159 266 174 258 S188 301 138 325"/>
          </svg>
          {captions.map((label, i) => (
            <figure className={'cw-step cw-step-' + i} key={label}>
              <div className="cw-art" aria-hidden="true" />
              <figcaption>{label}</figcaption>
            </figure>
          ))}
        </div>
        <a href="#upload" onClick={jump}>Analyze your video <span aria-hidden="true">↓</span></a>
      </div>
    </section>
  );
}
