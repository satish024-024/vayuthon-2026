"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { SegmentedPill } from "./SegmentedPill";
import { keyframeUrl } from "../../lib/api";
import { COPY } from "../../lib/copy";
import { useJob } from "../../lib/job-context";
import {
  getPlayheadState,
  playInterval,
  seekTo,
  setHighlightInterval,
  setPlaying,
  usePlayhead,
} from "../../lib/playback";
import { fmtTime, shotAt, timestepAt, xScale } from "../../lib/timeline";
import type {
  Recommendation,
  Shot,
  SignalMetricKey,
  SignalPoint,
  Timestep,
} from "../../lib/types";

const METRIC_OPTIONS: {
  key: SignalMetricKey;
  label: string;
  shortLabel: string;
}[] = [
  { key: "mean_abs_response", label: "mean_abs_response", shortLabel: "mean_abs" },
  { key: "mean_response", label: "mean_response", shortLabel: "mean" },
  { key: "p90_abs_response", label: "p90_abs_response", shortLabel: "p90_abs" },
  { key: "vertex_std", label: "vertex_std", shortLabel: "std" },
];

const SVG_W = 960;
const SVG_H = 122;
const PAD_L = 52;
const PAD_R = 12;
const PLOT_W = SVG_W - PAD_L - PAD_R;

const SHOT_Y = 17;
const SHOT_H = 16;

const GRAPH_Y = 39;
const GRAPH_H = 54;

const REC_Y = 100;
const REC_H = 14;

const PLAYHEAD_Y1 = 12;
const PLAYHEAD_Y2 = 115;

function PlayheadLine({ duration }: { duration: number }) {
  const time = usePlayhead((s) => s.time);
  const x = xScale(time, duration, PAD_L, PLOT_W);
  return (
    <g pointerEvents="none">
      <line
        x1={x}
        x2={x}
        y1={PLAYHEAD_Y1}
        y2={PLAYHEAD_Y2}
        stroke="var(--coral)"
        strokeWidth={1.75}
      />
      <polygon
        points={`${x - 4.5},${PLAYHEAD_Y1 - 4.5} ${x + 4.5},${PLAYHEAD_Y1 - 4.5} ${x},${PLAYHEAD_Y1 + 1.5}`}
        fill="var(--coral)"
      />
    </g>
  );
}

function PlayheadReadout({ duration }: { duration: number }) {
  const time = usePlayhead((s) => s.time);
  return (
    <span className="font-mono text-[12px] tabular-nums text-text">
      <span className="font-semibold text-coral">{fmtTime(time)}</span>
      <span className="text-text-muted"> / {fmtTime(duration)}</span>
    </span>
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
      rx={3}
      fill="var(--accent-dim)"
      stroke="var(--coral)"
      strokeWidth={1.35}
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
      r={3.75}
      fill="var(--coral)"
      stroke="var(--surface-1)"
      strokeWidth={1.5}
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
  const { jobId, analysis, signal, recommendations, isOfflineDemo } = useJob();
  const [metric, setMetric] = useState<SignalMetricKey>("mean_abs_response");
  const [hoveredShotId, setHoveredShotId] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    t: number;
    index: number | null;
    value: number | null;
    shot: Shot | null;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const wasPlayingBeforeDragRef = useRef(false);
  const highlightedInterval = usePlayhead((s) => s.highlightedInterval);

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

  const { polylinePoints, areaPoints } = useMemo(() => {
    if (series.length === 0 || duration <= 0) {
      return { polylinePoints: "", areaPoints: "" };
    }
    const pts = series.map((pt) => ({
      x: xScale(pt.start_s, duration, PAD_L, PLOT_W),
      y: yToPx(pt[metric]),
    }));
    const line = pts
      .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
      .join(" ");
    const baseY = (GRAPH_Y + GRAPH_H).toFixed(2);
    const area = `${pts[0].x.toFixed(2)},${baseY} ${line} ${pts[pts.length - 1].x.toFixed(2)},${baseY}`;
    return { polylinePoints: line, areaPoints: area };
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
    wasPlayingBeforeDragRef.current = getPlayheadState().playing;
    if (wasPlayingBeforeDragRef.current) {
      setPlaying(false);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    seekTo(t);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const t = clientXToTime(e.clientX);
    if (t === null) return;
    if (draggingRef.current) {
      seekTo(t);
    }
    const hoveredShot = shotAt(shots, t);
    let stepIndex: number | null = null;
    let stepValue: number | null = null;
    if (series.length > 0 && timesteps.length > 0) {
      const match = timestepAt(timesteps, t);
      if (match.index >= 0 && match.index < series.length) {
        const pt = series[match.index];
        stepIndex = pt.index;
        stepValue = pt[metric];
      }
    }
    setHoverInfo({
      x: xScale(t, duration, PAD_L, PLOT_W),
      t,
      index: stepIndex,
      value: stepValue,
      shot: hoveredShot,
    });
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (draggingRef.current) {
      draggingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (wasPlayingBeforeDragRef.current) {
        wasPlayingBeforeDragRef.current = false;
        setPlaying(true);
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
      <div className="flex min-h-[120px] items-center justify-center text-[13px] text-text-muted">
        Loading timeline...
      </div>
    );
  }

  const hasSignal = series.length > 0;
  const zeroY = metric === "mean_response" ? yToPx(0) : null;
  const offsetNote = COPY.offsetNotes[analysis.neural.offset_applied_by];

  return (
    <section aria-label="Timeline" className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-semibold text-text">Timeline</span>
          <PlayheadReadout duration={duration} />
          {highlightedInterval ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-ink/35 bg-surface-warn px-2.5 py-0.5 text-[11px]">
              <span className="font-mono tabular-nums text-amber-ink">
                {fmtTime(highlightedInterval.start)}–{fmtTime(highlightedInterval.end)}
              </span>
              <button
                type="button"
                onClick={() =>
                  playInterval(
                    highlightedInterval.start,
                    highlightedInterval.end,
                    highlightedInterval.label
                  )
                }
                className="font-semibold text-coral hover:text-coral-hover"
              >
                Play interval
              </button>
              <button
                type="button"
                aria-label="Clear highlighted interval"
                onClick={() => setHighlightInterval(null)}
                className="text-text-muted hover:text-text"
              >
                ×
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-[12px] text-text-secondary">
          <span className="hidden sm:inline">Series</span>
          <SegmentedPill
            ariaLabel="Series"
            size="sm"
            mono
            disabled={!hasSignal}
            value={metric}
            onChange={setMetric}
            options={METRIC_OPTIONS.map((opt) => ({
              value: opt.key,
              label: opt.shortLabel,
              title: opt.label,
              ariaLabel: opt.label,
            }))}
          />
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <div className="relative min-w-[480px]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full touch-none select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              setHoverInfo(null);
              setHoveredShotId(null);
            }}
          >
            <defs>
              <linearGradient id="cutwise-signal-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--text)" stopOpacity="0.11" />
                <stop offset="100%" stopColor="var(--text)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Top time axis */}
            <g className="fill-text-muted font-mono text-[9.5px]">
              {timeTicks.map((t, idx) => {
                const x = xScale(t, duration, PAD_L, PLOT_W);
                return (
                  <g key={idx}>
                    <line
                      x1={x}
                      x2={x}
                      y1={11}
                      y2={15}
                      stroke="var(--border)"
                      strokeWidth={1}
                    />
                    <text
                      x={x}
                      y={9}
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
              className="fill-text-secondary text-[9.5px] font-medium"
            >
              Shots
            </text>
            <g>
              {shots.map((shot, idx) => {
                const x1 = xScale(shot.start_s, duration, PAD_L, PLOT_W);
                const x2 = xScale(shot.end_s, duration, PAD_L, PLOT_W);
                const w = Math.max(1.5, x2 - x1);
                const hovered = hoveredShotId === shot.id;
                return (
                  <g
                    key={shot.id}
                    className="cursor-pointer"
                    onPointerEnter={() => setHoveredShotId(shot.id)}
                    onPointerLeave={() =>
                      setHoveredShotId((prev) => (prev === shot.id ? null : prev))
                    }
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      seekTo(shot.start_s);
                    }}
                  >
                    <rect
                      x={x1}
                      y={hovered ? SHOT_Y - 1.5 : SHOT_Y}
                      width={w}
                      height={hovered ? SHOT_H + 1.5 : SHOT_H}
                      rx={3}
                      fill={
                        hovered
                          ? "var(--surface-1)"
                          : idx % 2 === 0
                            ? "var(--surface-2)"
                            : "#EAE2D5"
                      }
                      stroke="var(--surface-1)"
                      strokeWidth={0.9}
                    />
                    {w >= 26 && (
                      <text
                        x={x1 + 4}
                        y={SHOT_Y + SHOT_H / 2 + 3}
                        className="pointer-events-none fill-text-secondary font-mono text-[9.5px]"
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
              fill="var(--surface-1)"
              rx={6}
            />
            <line
              x1={PAD_L}
              x2={PAD_L + PLOT_W}
              y1={GRAPH_Y + GRAPH_H}
              y2={GRAPH_Y + GRAPH_H}
              stroke="var(--hairline)"
              strokeWidth={1}
            />

            {hasSignal ? (
              <g>
                <text
                  x={PAD_L - 6}
                  y={GRAPH_Y + 8}
                  textAnchor="end"
                  className="fill-text-muted font-mono text-[9px]"
                >
                  {yMax.toFixed(2)}
                </text>
                <text
                  x={PAD_L - 6}
                  y={GRAPH_Y + GRAPH_H - 1}
                  textAnchor="end"
                  className="fill-text-muted font-mono text-[9px]"
                >
                  {yMin.toFixed(2)}
                </text>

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

                <polygon
                  fill="url(#cutwise-signal-fill)"
                  points={areaPoints}
                />

                <polyline
                  fill="none"
                  stroke="var(--text)"
                  strokeOpacity={0.78}
                  strokeWidth={1.6}
                  strokeLinejoin="round"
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
                className="fill-text-muted text-[11px]"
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
              className="fill-text-secondary text-[9.5px] font-medium"
            >
              Recs
            </text>
            <g>
              {recommendations.map((rec: Recommendation, idx: number) => {
                const x1 = xScale(rec.start_time, duration, PAD_L, PLOT_W);
                const x2 = xScale(rec.end_time, duration, PAD_L, PLOT_W);
                const w = Math.max(4, x2 - x1);
                return (
                  <g
                    key={`${rec.start_time}-${idx}`}
                    className="cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setHighlightInterval({
                        start: rec.start_time,
                        end: rec.end_time,
                        stopAtEnd: false,
                      });
                      seekTo(rec.start_time);
                    }}
                  >
                    <rect
                      x={x1}
                      y={REC_Y + 4}
                      width={w}
                      height={6}
                      rx={3}
                      fill="var(--amber)"
                      fillOpacity={0.35}
                      stroke="var(--amber-ink)"
                      strokeWidth={1}
                    />
                    <circle
                      cx={x1}
                      cy={REC_Y + 7}
                      r={3.25}
                      fill="var(--amber)"
                      stroke="var(--amber-ink)"
                      strokeWidth={0.8}
                    />
                  </g>
                );
              })}
            </g>

            {/* Evidence interval highlight band */}
            {highlightedInterval && duration > 0 ? (() => {
              const hx1 = xScale(highlightedInterval.start, duration, PAD_L, PLOT_W);
              const hx2 = xScale(highlightedInterval.end, duration, PAD_L, PLOT_W);
              const hw = Math.max(4, hx2 - hx1);
              return (
                <g pointerEvents="none">
                  <rect
                    x={hx1}
                    y={PLAYHEAD_Y1}
                    width={hw}
                    height={PLAYHEAD_Y2 - PLAYHEAD_Y1}
                    rx={4}
                    fill="var(--amber)"
                    fillOpacity={0.14}
                    stroke="var(--amber-ink)"
                    strokeDasharray="3 2"
                    strokeWidth={1.1}
                  />
                </g>
              );
            })() : null}

            {/* Full-height hover scrub preview line */}
            {hoverInfo && (
              <line
                x1={hoverInfo.x}
                x2={hoverInfo.x}
                y1={PLAYHEAD_Y1}
                y2={PLAYHEAD_Y2}
                stroke="var(--text-muted)"
                strokeDasharray="2 2"
                strokeWidth={1}
                pointerEvents="none"
              />
            )}

            {/* Playhead spanning all rows */}
            <PlayheadLine duration={duration} />
          </svg>

          {/* Hover scrub tooltip with timestamp, shot keyframe preview, & step value */}
          {hoverInfo ? (
            <div
              className="pointer-events-none absolute top-2 z-20 flex items-center gap-2 rounded-[10px] border border-[var(--border)] bg-surface-1 px-2 py-1 font-mono text-[11px] text-text tabular-nums shadow-sm"
              style={{
                left: `${Math.min(72, Math.max(6, (hoverInfo.x / SVG_W) * 100))}%`,
              }}
            >
              {hoverInfo.shot?.keyframe ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={keyframeUrl(jobId, hoverInfo.shot.id, isOfflineDemo)}
                  alt=""
                  className="h-6 w-10 shrink-0 rounded-[4px] border border-[var(--hairline)] object-cover"
                />
              ) : null}
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span>{fmtTime(hoverInfo.t)}</span>
                {hoverInfo.shot ? (
                  <span className="text-text-secondary">#{hoverInfo.shot.index}</span>
                ) : null}
                {hoverInfo.index !== null && hoverInfo.value !== null ? (
                  <span className="font-medium text-coral">
                    t{hoverInfo.index} · {hoverInfo.value.toFixed(4)}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {hasSignal && (
        <p className="text-[11px] leading-snug text-text-secondary">
          {offsetNote}
        </p>
      )}
    </section>
  );
}
