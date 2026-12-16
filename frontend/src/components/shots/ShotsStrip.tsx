"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { keyframeUrl } from "@/lib/api";
import type { Shot } from "@/lib/types";

function fmtRange(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(1).padStart(4, "0")}`;
}

/**
 * Horizontal keyframe filmstrip slider with damped pointer-drag inertia,
 * wheel horizontal scroll, nearest-card snap, and drag-safe click navigation.
 */
export function ShotsStrip({
  shots,
  jobId,
  shotMeans,
  offlineDemo = false,
}: {
  shots: Shot[];
  jobId: string;
  shotMeans: Map<string, number | null>;
  offlineDemo?: boolean;
}) {
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    startScrollLeft: number;
    velocity: number;
    travelPx: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    startScrollLeft: 0,
    velocity: 0,
    travelPx: 0,
  });
  const inertiaRafRef = useRef<number | null>(null);
  const encodedId = encodeURIComponent(jobId);

  const stopInertia = useCallback(() => {
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
  }, []);

  useEffect(() => stopInertia, [stopInertia]);

  const prefersReduced = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const snapNearest = useCallback(() => {
    const track = trackRef.current;
    if (!track || prefersReduced()) return;
    const cards = Array.from(
      track.querySelectorAll<HTMLElement>("[data-shot-card]")
    );
    if (cards.length === 0) return;
    const curLeft = track.scrollLeft;
    let bestEl = cards[0];
    let bestDist = Infinity;
    for (const c of cards) {
      const dist = Math.abs(c.offsetLeft - curLeft);
      if (dist < bestDist) {
        bestDist = dist;
        bestEl = c;
      }
    }
    track.scrollTo({ left: bestEl.offsetLeft, behavior: "smooth" });
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    stopInertia();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      startScrollLeft: track.scrollLeft,
      velocity: 0,
      travelPx: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const track = trackRef.current;
    if (!d.active || !track) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastTime);
    const dx = e.clientX - d.lastX;
    d.travelPx += Math.abs(dx);
    d.velocity = (dx / dt) * 16;
    d.lastX = e.clientX;
    d.lastTime = now;
    track.scrollLeft = d.startScrollLeft - (e.clientX - d.startX);
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const track = trackRef.current;
    if (!d.active) return;
    d.active = false;
    if (e.currentTarget.hasPointerCapture(d.pointerId)) {
      e.currentTarget.releasePointerCapture(d.pointerId);
    }
    if (!track || prefersReduced() || Math.abs(d.velocity) < 0.8) {
      if (d.travelPx > 6) snapNearest();
      return;
    }

    let vel = d.velocity;
    const step = () => {
      const el = trackRef.current;
      if (!el || Math.abs(vel) < 0.35) {
        inertiaRafRef.current = null;
        snapNearest();
        return;
      }
      el.scrollLeft -= vel;
      vel *= 0.91;
      inertiaRafRef.current = requestAnimationFrame(step);
    };
    inertiaRafRef.current = requestAnimationFrame(step);
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
      track.scrollLeft += e.deltaY;
    }
  };

  const scrollByStep = (dir: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    stopInertia();
    track.scrollBy({
      left: dir * Math.max(220, Math.round(track.clientWidth * 0.65)),
      behavior: prefersReduced() ? "auto" : "smooth",
    });
  };

  return (
    <div className="flex flex-col gap-2.5 border-b border-[var(--hairline)] pb-5">
      <div className="flex items-center justify-between gap-3">
        <span className="type-micro text-text-secondary">
          Keyframe strip · drag or click any shot
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous shots"
            onClick={() => scrollByStep(-1)}
            className="ui-press flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-surface-2 text-[13px] text-text hover:border-coral hover:text-coral"
          >
            ←
          </button>
          <button
            type="button"
            aria-label="Next shots"
            onClick={() => scrollByStep(1)}
            className="ui-press flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-surface-2 text-[13px] text-text hover:border-coral hover:text-coral"
          >
            →
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        role="region"
        aria-label="Horizontal shot keyframe slider"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={handleWheel}
        className="flex cursor-grab gap-3 overflow-x-auto pb-2 select-none active:cursor-grabbing [scrollbar-width:thin]"
      >
        {shots.map((shot) => {
          const mean = shotMeans.get(shot.id) ?? null;
          return (
            <button
              key={shot.id}
              type="button"
              data-shot-card
              onClick={() => {
                if (dragRef.current.travelPx > 6) return;
                router.push(`/jobs/${encodedId}?t=${shot.start_s}`);
              }}
              className="group ui-press flex w-44 shrink-0 flex-col gap-1.5 rounded-[12px] border border-[var(--hairline)] bg-surface-1 p-2 text-left hover:border-coral/70"
            >
              <div className="aspect-video w-full overflow-hidden rounded-[8px] bg-surface-2">
                {shot.keyframe ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={keyframeUrl(jobId, shot.id, offlineDemo)}
                    alt={`Shot ${shot.index} keyframe`}
                    draggable={false}
                    className="h-full w-full object-cover transition-transform duration-120 group-hover:scale-[1.03] motion-reduce:transform-none"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-text-muted">
                    no frame
                  </div>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
                <span className="font-semibold text-text group-hover:text-coral">
                  #{String(shot.index).padStart(2, "0")}
                </span>
                <span className="text-text-secondary">
                  {fmtRange(shot.start_s)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
                <span className="truncate">
                  {shot.production_label ?? "no label"}
                </span>
                {mean !== null ? (
                  <span className="font-mono tabular-nums text-text-secondary">
                    {mean.toFixed(3)}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
