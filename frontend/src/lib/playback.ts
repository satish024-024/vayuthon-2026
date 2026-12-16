"use client";

import { useSyncExternalStore } from "react";

export interface HighlightInterval {
  start: number;
  end: number;
  label?: string;
  stopAtEnd?: boolean;
}

export interface PlayheadState {
  time: number;
  playing: boolean;
  seeking: boolean;
  muted: boolean;
  highlightedInterval: HighlightInterval | null;
}

const INITIAL_STATE: PlayheadState = {
  time: 0,
  playing: false,
  seeking: false,
  muted: false,
  highlightedInterval: null,
};

let state: PlayheadState = { ...INITIAL_STATE };
let videoEl: HTMLVideoElement | null = null;
let rafId: number | null = null;
let vfcId: number | null = null;

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  for (const fn of listeners) {
    fn();
  }
}

function sameInterval(
  a: HighlightInterval | null,
  b: HighlightInterval | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.start === b.start &&
    a.end === b.end &&
    a.label === b.label &&
    Boolean(a.stopAtEnd) === Boolean(b.stopAtEnd)
  );
}

function updateState(partial: Partial<PlayheadState>) {
  const nextTime = partial.time ?? state.time;
  const nextPlaying = partial.playing ?? state.playing;
  const nextSeeking = partial.seeking ?? state.seeking;
  const nextMuted = partial.muted ?? state.muted;
  const nextInterval =
    "highlightedInterval" in partial
      ? (partial.highlightedInterval ?? null)
      : state.highlightedInterval;

  if (
    nextTime === state.time &&
    nextPlaying === state.playing &&
    nextSeeking === state.seeking &&
    nextMuted === state.muted &&
    sameInterval(nextInterval, state.highlightedInterval)
  ) {
    return;
  }
  state = {
    time: nextTime,
    playing: nextPlaying,
    seeking: nextSeeking,
    muted: nextMuted,
    highlightedInterval: nextInterval,
  };
  emit();
}

type VideoWithVFC = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    cb: (now: number, metadata: unknown) => void
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

function stopFrameLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (vfcId !== null && videoEl) {
    const v = videoEl as VideoWithVFC;
    v.cancelVideoFrameCallback?.(vfcId);
    vfcId = null;
  }
}

function checkIntervalBoundary(currentTime: number): boolean {
  const hi = state.highlightedInterval;
  if (!hi || !hi.stopAtEnd || !videoEl) return false;
  if (currentTime >= hi.end - 0.02) {
    stopFrameLoop();
    videoEl.pause();
    videoEl.currentTime = hi.end;
    updateState({
      playing: false,
      time: hi.end,
      highlightedInterval: { ...hi, stopAtEnd: false },
    });
    return true;
  }
  return false;
}

function startFrameLoop() {
  stopFrameLoop();
  if (!videoEl || videoEl.paused || videoEl.ended) return;

  const v = videoEl as VideoWithVFC;
  if (typeof v.requestVideoFrameCallback === "function") {
    const tick = () => {
      if (!videoEl || videoEl.paused || videoEl.ended) {
        vfcId = null;
        return;
      }
      const cur = videoEl.currentTime;
      if (checkIntervalBoundary(cur)) return;
      updateState({ time: cur });
      vfcId = v.requestVideoFrameCallback!(tick);
    };
    vfcId = v.requestVideoFrameCallback(tick);
  } else {
    const tick = () => {
      if (!videoEl || videoEl.paused || videoEl.ended) {
        rafId = null;
        return;
      }
      const cur = videoEl.currentTime;
      if (checkIntervalBoundary(cur)) return;
      updateState({ time: cur });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }
}

function onPlay() {
  updateState({ playing: true });
  startFrameLoop();
}

function onPause() {
  stopFrameLoop();
  updateState({
    playing: false,
    time: videoEl ? videoEl.currentTime : state.time,
  });
}

function onSeeking() {
  updateState({
    seeking: true,
    time: videoEl ? videoEl.currentTime : state.time,
  });
}

function onSeeked() {
  updateState({
    seeking: false,
    time: videoEl ? videoEl.currentTime : state.time,
  });
}

function onTimeUpdate() {
  if (!videoEl || videoEl.seeking) return;
  const cur = videoEl.currentTime;
  if (checkIntervalBoundary(cur)) return;
  updateState({ time: cur });
}

function onVolumeChange() {
  if (!videoEl) return;
  updateState({ muted: videoEl.muted });
}

export function registerVideo(el: HTMLVideoElement | null): () => void {
  if (videoEl) {
    stopFrameLoop();
    videoEl.removeEventListener("play", onPlay);
    videoEl.removeEventListener("pause", onPause);
    videoEl.removeEventListener("ended", onPause);
    videoEl.removeEventListener("seeking", onSeeking);
    videoEl.removeEventListener("seeked", onSeeked);
    videoEl.removeEventListener("timeupdate", onTimeUpdate);
    videoEl.removeEventListener("volumechange", onVolumeChange);
  }

  videoEl = el;
  if (!el) {
    return () => {};
  }

  el.addEventListener("play", onPlay);
  el.addEventListener("pause", onPause);
  el.addEventListener("ended", onPause);
  el.addEventListener("seeking", onSeeking);
  el.addEventListener("seeked", onSeeked);
  el.addEventListener("timeupdate", onTimeUpdate);
  el.addEventListener("volumechange", onVolumeChange);

  el.muted = state.muted;
  updateState({
    time: el.currentTime || state.time || 0,
    playing: !el.paused && !el.ended,
    seeking: el.seeking,
    muted: el.muted,
  });

  if (state.time > 0 && Math.abs((el.currentTime || 0) - state.time) > 0.05) {
    const syncPendingTime = () => {
      if (!videoEl || videoEl !== el) return;
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Infinity;
      el.currentTime = Math.min(state.time, dur);
    };
    if (el.readyState >= 1) {
      syncPendingTime();
    } else {
      el.addEventListener("loadedmetadata", syncPendingTime, { once: true });
    }
  }

  if (!el.paused && !el.ended) {
    startFrameLoop();
  }

  return () => {
    if (videoEl === el) {
      registerVideo(null);
    }
  };
}

export function getTime(): number {
  return state.time;
}

export function getPlayheadState(): PlayheadState {
  return state;
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function usePlayhead<T>(selector: (s: PlayheadState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(INITIAL_STATE)
  );
}

export function seekTo(t: number): void {
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  const duration =
    videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0
      ? videoEl.duration
      : Infinity;
  const clamped = Math.min(safeT, duration);

  if (videoEl) {
    videoEl.currentTime = clamped;
  }
  updateState({ time: clamped });
}

export function setPlaying(playing: boolean): void {
  if (!videoEl) {
    updateState({ playing });
    return;
  }
  if (playing) {
    void videoEl.play().catch(() => {
      updateState({ playing: false });
    });
  } else {
    videoEl.pause();
  }
}

export function setMuted(muted: boolean): void {
  if (videoEl) {
    videoEl.muted = muted;
  }
  updateState({ muted });
}

export function toggleMute(): void {
  setMuted(!state.muted);
}

export function toggleFullscreen(): void {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement) {
    void document.exitFullscreen?.().catch(() => undefined);
    return;
  }
  if (videoEl?.requestFullscreen) {
    void videoEl.requestFullscreen().catch(() => undefined);
  }
}

export function setHighlightInterval(interval: HighlightInterval | null): void {
  updateState({ highlightedInterval: interval });
}

export function playInterval(start: number, end: number, label?: string): void {
  const safeStart = Math.max(0, Number.isFinite(start) ? start : 0);
  const safeEnd = Math.max(safeStart + 0.1, Number.isFinite(end) ? end : safeStart + 1);
  updateState({
    highlightedInterval: {
      start: safeStart,
      end: safeEnd,
      label,
      stopAtEnd: true,
    },
  });
  seekTo(safeStart);
  setPlaying(true);
}
