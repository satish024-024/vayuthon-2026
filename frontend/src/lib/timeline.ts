import type { Recommendation, Shot, Timestep } from "./types";

export type ClampEdge = null | "start" | "end";

export interface TimestepMatch {
  index: number;
  clamped: ClampEdge;
}

/**
 * Returns the shot whose [start_s, end_s) contains t.
 * If t >= last shot end_s, returns the last shot; if t < first start_s, returns null.
 */
export function shotAt(shots: readonly Shot[], t: number): Shot | null {
  if (shots.length === 0 || !Number.isFinite(t)) return null;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (t >= s.start_s && t < s.end_s) {
      return s;
    }
  }
  const last = shots[shots.length - 1];
  if (t >= last.end_s) {
    return last;
  }
  return null;
}

/**
 * Maps time t (seconds) to a TRIBE timestep index.
 * - If t < first.start_s -> index 0, clamped: "start"
 * - If t >= last.end_s -> index last, clamped: "end"
 * - Else timestep whose [start_s, end_s) contains t
 * - Else nearest timestep by midpoint
 */
export function timestepAt(
  timesteps: readonly Timestep[],
  t: number
): TimestepMatch {
  if (timesteps.length === 0) {
    return { index: -1, clamped: null };
  }
  if (!Number.isFinite(t) || t < timesteps[0].start_s) {
    return { index: 0, clamped: "start" };
  }
  const lastIdx = timesteps.length - 1;
  if (t >= timesteps[lastIdx].end_s) {
    return { index: lastIdx, clamped: "end" };
  }

  for (let i = 0; i < timesteps.length; i++) {
    const ts = timesteps[i];
    if (t >= ts.start_s && t < ts.end_s) {
      return { index: i, clamped: null };
    }
  }

  // Fallback for gaps between non-contiguous timesteps: nearest midpoint
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < timesteps.length; i++) {
    const mid = (timesteps[i].start_s + timesteps[i].end_s) / 2;
    const dist = Math.abs(t - mid);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return { index: bestIdx, clamped: null };
}

/**
 * Returns recommendations whose [start_time, end_time] range covers t.
 */
export function recsAt(
  recs: readonly Recommendation[],
  t: number
): Recommendation[] {
  if (!Number.isFinite(t)) return [];
  return recs.filter((r) => t >= r.start_time && t <= r.end_time);
}

/**
 * Formats seconds as M:SS.s (e.g., 0:04.2, 1:12.0).
 */
export function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  const whole = Math.floor(secs);
  const tenths = Math.floor((secs - whole) * 10 + 1e-6);
  const ss = String(whole).padStart(2, "0");
  return `${mins}:${ss}.${tenths}`;
}

/**
 * Maps time t in [0, duration] to pixel x in [padL, padL + plotW].
 */
export function xScale(
  t: number,
  duration: number,
  padL: number,
  plotW: number
): number {
  if (!Number.isFinite(duration) || duration <= 0) return padL;
  const clamped = Math.max(0, Math.min(duration, t));
  return padL + (clamped / duration) * plotW;
}
