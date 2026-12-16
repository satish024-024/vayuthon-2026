"use client";

import { useSyncExternalStore } from "react";

export interface PlayheadState {
  time: number;
  playing: boolean;
  seeking: boolean;
}

const INITIAL_STATE: PlayheadState = {
  time: 0,
  playing: false,
  seeking: false,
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

function updateState(partial: Partial<PlayheadState>) {
  const nextTime = partial.time ?? state.time;
  const nextPlaying = partial.playing ?? state.playing;
  const nextSeeking = partial.seeking ?? state.seeking;
  if (
    nextTime === state.time &&
    nextPlaying === state.playing &&
    nextSeeking === state.seeking
  ) {
    return;
  }
  state = {
    time: nextTime,
    playing: nextPlaying,
    seeking: nextSeeking,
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
      updateState({ time: videoEl.currentTime });
      vfcId = v.requestVideoFrameCallback!(tick);
    };
    vfcId = v.requestVideoFrameCallback(tick);
  } else {
    const tick = () => {
      if (!videoEl || videoEl.paused || videoEl.ended) {
        rafId = null;
        return;
      }
      updateState({ time: videoEl.currentTime });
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
  if (!videoEl) return;
  updateState({ time: videoEl.currentTime });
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

  updateState({
    time: el.currentTime || 0,
    playing: !el.paused && !el.ended,
    seeking: el.seeking,
  });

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
