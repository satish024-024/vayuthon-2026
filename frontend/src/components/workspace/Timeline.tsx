"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { COPY } from "../../lib/copy";
import { useJob } from "../../lib/job-context";
import { seekTo, usePlayhead } from "../../lib/playback";
import { fmtTime, shotAt, timestepAt, xScale } from "../../lib/timeline";
import type {
  Recommendation,
  Shot,
  SignalMetricKey,
  SignalPoint,
  Timestep,
} from "../../lib/types";

const METRIC_OPTIONS: { key: SignalMetricKey; label: string }[] = [
  { key: "mean_abs_response", label: "mean_abs_response" },
  { key: "mean_response", label: "mean_response" },
  { key: "p90_abs_response", label: "p90_abs_response" },
  { key: "vertex_std", label: "vertex_std" },
];

const SVG_W = 960;
const SVG_H = 232;
const PAD_L = 56;
const PAD_R = 16;
const PLOT_W = SVG_W - PAD_L - PAD_R;

const SHOT_Y = 24;
const SHOT_H = 26;

const GRAPH_Y = 64;
const GRAPH_H = 112;

const REC_Y = 190;
const REC_H = 22;

const PLAYHEAD_Y1 = 16;
const PLAYHEAD_Y2 = 218;

function PlayheadLine({ duration }: { duration: number }) {
  const time = usePlayhead((s) => s.time);
  const x = xScale(time, duration, PAD_L, PLOT_W);
  return (
    <line
      x1={x}
      x2={x}
      y1={PLAYHEAD_Y1}
      y2={PLAYHEAD_Y2}
      stroke="var(--accent)"
      strokeWidth={1.5}
      pointerEvents="none"
    />
  );
}

function ActiveShotOutline({
  shots,
  duration,
}: {
  shots: readonly Shot[];
  duration: number;
}) {
  const time = usePlayhead((s) => s.time);
  const current = shotAt(shots, time);
  if (!current) return null;
  const x1 = xScale(current.start_s, duration, PAD_L, PLOT_W);
  const x2 = xScale(current.end_s, duration, PAD_L, PLOT_W);
  const w = Math.max(2, x2 - x1);
  return (
    <rect
      x={x1}
      y={SHOT_Y}
      width={w}
      height={SHOT_H}
      fill="none"
      stroke="var(--accent)"
      strokeWidth={1.5}
      pointerEvents="none"
    />
  );
}

function ActiveTimestepDot({
  timesteps,
  series,
  metric,
  duration,
  yMin,
  yMax,
}: {
  timesteps: readonly Timestep[];
  series: readonly SignalPoint[];
  metric: SignalMetricKey;
  duration: number;
  yMin: number;
  yMax: number;
}) {
  const time = usePlayhead((s) => s.time);
  const match = timestepAt(timesteps, time);
  if (match.index < 0 || match.index >= series.length) return null;
  const pt = series[match.index];
  const val = pt[metric];
  const x = xScale(pt.start_s, duration, PAD_L, PLOT_W);
  const span = yMax - yMin || 1;
  const y = GRAPH_Y + GRAPH_H - ((val - yMin) / span) * GRAPH_H;
  return (
    <circle
      cx={x}
      cy={y}
      r={3.5}
      fill="var(--accent)"
      stroke="var(--bg)"
      strokeWidth={1}
      pointerEvents="none"
    />
  );
}

function computeYRange(
  series: readonly SignalPoint[],
  metric: SignalMetricKey
): { yMin: number; yMax: number } {
  if (series.length === 0) return { yMin: 0, yMax: 1 };
  let min = Infinity;
  let max = -Infinity;
  for (const pt of series) {
    const v = pt[metric];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (metric === "mean_response") {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) {
    return { yMin: min - 0.5, yMax: max + 0.5 };
  }
  const pad = (max - min) * 0.08;
  return { yMin: min - pad, yMax: max + pad };
}

export function Timeline() {
  const { analysis, signal, recommendations } = useJob();
  const [metric, setMetric] = useState<SignalMetricKey>("mean_abs_response");
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    t: number;
    index: number;
    value: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const duration = analysis?.video.duration_s ?? 0;
  const shots = useMemo(() => analysis?.shots ?? [], [analysis?.shots]);
  const timesteps = useMemo(
    () => analysis?.neural.timesteps ?? [],
    [analysis?.neural.timesteps]
  );
  const series = useMemo(() => signal?.series ?? [], [signal?.series]);

  const { yMin, yMax } = useMemo(
    () => computeYRange(series, metric),
    [series, metric]
  );

  const yToPx = useCallback(
    (v: number) => {
      const span = yMax - yMin || 1;
      return GRAPH_Y + GRAPH_H - ((v - yMin) / span) * GRAPH_H;
    },
    [yMin, yMax]
  );

  const polylinePoints = useMemo(() => {
    if (series.length === 0 || duration <= 0) return "";
    return series
      .map((pt) => {
        const x = xScale(pt.start_s, duration, PAD_L, PLOT_W);
        const y = yToPx(pt[metric]);
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(" ");
  }, [series, duration, metric, yToPx]);

  const clientXToTime = useCallback(
    (clientX: number): number | null => {
      const svg = svgRef.current;
      if (!svg || duration <= 0) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
      const rel = Math.max(0, Math.min(1, (svgX - PAD_L) / PLOT_W));
      return rel * duration;
    },
    [duration]
  );

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const t = clientXToTime(e.clientX);
    if (t === null) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekTo(t);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const t = clientXToTime(e.clientX);
    if (t === null) return;
    if (draggingRef.current) {
      seekTo(t);
    }
    if (series.length > 0 && timesteps.length > 0) {
      const match = timestepAt(timesteps, t);
      if (match.index >= 0 && match.index < series.length) {
        const pt = series[match.index];
        setHoverInfo({
          x: xScale(t, duration, PAD_L, PLOT_W),
          t,
          index: pt.index,
          value: pt[metric],
        });
      }
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (draggingRef.current) {
      draggingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const timeTicks = useMemo(() => {
    if (duration <= 0) return [0];
    const count = 6;
    const ticks: number[] = [];
    for (let i = 0; i <= count; i++) {
      ticks.push((duration * i) / count);
    }
    return ticks;
  }, [duration]);

  if (!analysis) {
    return (
      <div className="flex min-h-[180px] items-center justify-center rounded-[var(--radius)] border border-border bg-surface-1 p-4 text-xs text-text-muted">
        Loading timeline…
      </div>
    );
  }

  const hasSignal = series.length > 0;
  const zeroY = metric === "mean_response" ? yToPx(0) : null;
  const offsetNote = COPY.offsetNotes[analysis.neural.offset_applied_by];

  return (
    <section
      aria-label="Timeline"
      className="flex flex-col gap-2 rounded-[var(--radius)] border border-border bg-surface-1 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <span className="font-medium text-text">Timeline</span>
          <span className="font-mono tabular-nums">
            {fmtTime(duration)} s
          </span>
        </div>

        <label className="flex items-center gap-2 text-xs text-text-muted">
          <span>Series:</span>
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as SignalMetricKey)}
            disabled={!hasSignal}
            className="rounded-[var(--radius)] border border-border bg-surface-2 px-2 py-1 font-mono text-xs text-text focus:border-accent focus:outline-none disabled:opacity-50"
          >
            {METRIC_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="w-full overflow-x-auto">
        <div className="relative min-w-[640px]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full touch-none select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => setHoverInfo(null)}
          >
            {/* Top time axis */}
            <g className="font-mono text-[10px] fill-text-muted">
              {timeTicks.map((t, idx) => {
                const x = xScale(t, duration, PAD_L, PLOT_W);
                return (
                  <g key={idx}>
                    <line
                      x1={x}
                      x2={x}
                      y1={12}
                      y2={18}
                      stroke="var(--border)"
                      strokeWidth={1}
                    />
                    <text
                      x={x}
                      y={10}
                      textAnchor={
                        idx === 0
                          ? "start"
                          : idx === timeTicks.length - 1
                            ? "end"
                            : "middle"
                      }
                    >
                      {t.toFixed(1)}s
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Row 1: Shot strip */}
            <text
              x={PAD_L - 6}
              y={SHOT_Y + SHOT_H / 2 + 3}
              textAnchor="end"
              className="fill-text-muted text-[10px]"
            >
              Shots
            </text>
            <g>
              {shots.map((shot, idx) => {
                const x1 = xScale(shot.start_s, duration, PAD_L, PLOT_W);
                const x2 = xScale(shot.end_s, duration, PAD_L, PLOT_W);
                const w = Math.max(1, x2 - x1);
                return (
                  <g
                    key={shot.id}
                    className="cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      seekTo(shot.start_s);
                    }}
                  >
                    <rect
                      x={x1}
                      y={SHOT_Y}
                      width={w}
                      height={SHOT_H}
                      fill={
                        idx % 2 === 0 ? "var(--surface-2)" : "var(--surface-1)"
                      }
                      stroke="var(--border)"
                      strokeWidth={0.75}
                    />
                    {w >= 26 && (
                      <text
                        x={x1 + 4}
                        y={SHOT_Y + SHOT_H / 2 + 3}
                        className="pointer-events-none fill-text-muted font-mono text-[10px]"
                      >
                        #{shot.index}
                      </text>
                    )}
                  </g>
                );
              })}
              <ActiveShotOutline shots={shots} duration={duration} />
            </g>

            {/* Row 2: Neural graph */}
            <rect
              x={PAD_L}
              y={GRAPH_Y}
              width={PLOT_W}
              height={GRAPH_H}
              fill="var(--bg)"
              stroke="var(--border)"
              strokeWidth={1}
            />

            {/* Y-axis label */}
            <text
              x={12}
              y={GRAPH_Y + GRAPH_H / 2}
              textAnchor="middle"
              transform={`rotate(-90 12 ${GRAPH_Y + GRAPH_H / 2})`}
              className="fill-text-muted text-[9px]"
            >
              {metric} (model units)
            </text>

            {hasSignal ? (
              <g>
                {/* Y-axis min/max ticks */}
                <text
                  x={PAD_L - 6}
                  y={GRAPH_Y + 9}
                  textAnchor="end"
                  className="fill-text-muted font-mono text-[9px]"
                >
                  {yMax.toFixed(2)}
                </text>
                <text
                  x={PAD_L - 6}
                  y={GRAPH_Y + GRAPH_H - 2}
                  textAnchor="end"
                  className="fill-text-muted font-mono text-[9px]"
                >
                  {yMin.toFixed(2)}
                </text>

                {/* Zero line for signed mean_response */}
                {zeroY !== null && (
                  <line
                    x1={PAD_L}
                    x2={PAD_L + PLOT_W}
                    y1={zeroY}
                    y2={zeroY}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                )}

                {/* Signal polyline */}
                <polyline
                  fill="none"
                  stroke="var(--text)"
                  strokeWidth={1.5}
                  points={polylinePoints}
                />

                <ActiveTimestepDot
                  timesteps={timesteps}
                  series={series}
                  metric={metric}
                  duration={duration}
                  yMin={yMin}
                  yMax={yMax}
                />
              </g>
            ) : (
              <text
                x={PAD_L + PLOT_W / 2}
                y={GRAPH_Y + GRAPH_H / 2 + 4}
                textAnchor="middle"
                className="fill-text-muted text-xs"
              >
                {COPY.fallbackReasons.neuralUnavailable(
                  analysis.neural.status
                )}
              </text>
            )}

            {/* Row 3: Recommendation markers */}
            <text
              x={PAD_L - 6}
              y={REC_Y + REC_H / 2 + 3}
              textAnchor="end"
              className="fill-text-muted text-[10px]"
            >
              Recs
            </text>
            <g>
              {recommendations.map((rec: Recommendation, idx: number) => {
                const x1 = xScale(rec.start_time, duration, PAD_L, PLOT_W);
                const x2 = xScale(rec.end_time, duration, PAD_L, PLOT_W);
                const w = Math.max(3, x2 - x1);
                return (
                  <g
                    key={`${rec.start_time}-${idx}`}
                    className="cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      seekTo(rec.start_time);
                    }}
                  >
                    <rect
                      x={x1}
                      y={REC_Y + 8}
                      width={w}
                      height={6}
                      rx={2}
                      fill="var(--accent)"
                      fillOpacity={0.35}
                      stroke="var(--accent)"
                      strokeWidth={1}
                    />
                    <circle
                      cx={x1}
                      cy={REC_Y + 11}
                      r={3.5}
                      fill="var(--accent)"
                    />
                  </g>
                );
              })}
            </g>

            {/* Hover crosshair */}
            {hoverInfo && (
              <line
                x1={hoverInfo.x}
                x2={hoverInfo.x}
                y1={GRAPH_Y}
                y2={GRAPH_Y + GRAPH_H}
                stroke="var(--text-muted)"
                strokeDasharray="2 2"
                strokeWidth={1}
                pointerEvents="none"
              />
            )}

            {/* Playhead spanning all rows */}
            <PlayheadLine duration={duration} />
          </svg>

          {/* Hover tooltip */}
          {hoverInfo && hasSignal && (
            <div
              className="pointer-events-none absolute top-14 z-10 rounded-[var(--radius)] border border-border bg-surface-2 px-2 py-1 font-mono text-[11px] text-text tabular-nums"
              style={{
                left: `${Math.min(82, Math.max(8, (hoverInfo.x / SVG_W) * 100))}%`,
              }}
            >
              <div>
                t={fmtTime(hoverInfo.t)}s · step #{hoverInfo.index}
              </div>
              <div className="text-text-muted">
                {metric}: {hoverInfo.value.toFixed(4)}
              </div>
            </div>
          )}
        </div>
      </div>

      {hasSignal && (
        <p className="text-[11px] leading-relaxed text-text-muted">
          {offsetNote}
        </p>
      )}
    </section>
  );
}
