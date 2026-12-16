"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  COLOR_LUT_RGB,
  NEUTRAL_LUT_INDEX,
  VERTEX_COUNT,
  computeScale,
  valueToLutIndex,
  type ColorScale,
} from "@/lib/colormap";
import { COPY } from "@/lib/copy";
import { useJob, useVertices } from "@/lib/job-context";
import { usePlayhead } from "@/lib/playback";
import { timestepAt } from "@/lib/timeline";

const STRIP_BINS = 512;
const STRIP_HEIGHT = 48;

export interface VertexStripProps {
  data?: Float32Array;
  timestepIndex?: number;
  scale?: ColorScale;
  reason?: string;
}

interface BinHoverInfo {
  bin: number;
  startV: number;
  endV: number;
  hemisphere: "LH" | "RH";
  mean: number | null;
}

export function VertexStrip({
  data: propData,
  timestepIndex: propIndex,
  scale: propScale,
  reason,
}: VertexStripProps) {
  const { analysis } = useJob();
  const verticesState = useVertices();
  const time = usePlayhead((s) => s.time);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<BinHoverInfo | null>(null);

  const activeData =
    propData ?? (verticesState.status === "ready" ? verticesState.data : null);

  const activeScale = useMemo(() => {
    if (propScale) return propScale;
    if (!activeData) return null;
    return computeScale(activeData);
  }, [propScale, activeData]);

  const activeIndex = useMemo(() => {
    if (typeof propIndex === "number") return propIndex;
    if (!analysis) return -1;
    return timestepAt(analysis.neural.timesteps, time).index;
  }, [propIndex, analysis, time]);

  const binMeans = useMemo(() => {
    if (!activeData || activeIndex < 0) return null;
    const rowStart = activeIndex * VERTEX_COUNT;
    if (activeData.length < rowStart + VERTEX_COUNT) return null;

    const means = new Float32Array(STRIP_BINS);
    let nanCount = 0;

    for (let b = 0; b < STRIP_BINS; b++) {
      const startV = Math.floor((b * VERTEX_COUNT) / STRIP_BINS);
      const endV = Math.floor(((b + 1) * VERTEX_COUNT) / STRIP_BINS);
      let sum = 0;
      let count = 0;
      for (let v = startV; v < endV; v++) {
        const val = activeData[rowStart + v];
        if (Number.isFinite(val)) {
          sum += val;
          count++;
        } else {
          nanCount++;
        }
      }
      means[b] = count > 0 ? sum / count : Number.NaN;
    }

    return { means, nanCount };
  }, [activeData, activeIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !binMeans || !activeScale) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(STRIP_BINS, 1);
    const pixels = img.data;
    const { means } = binMeans;

    for (let b = 0; b < STRIP_BINS; b++) {
      const val = means[b];
      const lutIdx = Number.isFinite(val)
        ? valueToLutIndex(val, activeScale.limit)
        : NEUTRAL_LUT_INDEX;
      const src = lutIdx * 3;
      const dst = b * 4;
      pixels[dst] = COLOR_LUT_RGB[src];
      pixels[dst + 1] = COLOR_LUT_RGB[src + 1];
      pixels[dst + 2] = COLOR_LUT_RGB[src + 2];
      pixels[dst + 3] = 255;
    }

    // Draw 1px row into offscreen ImageData and stretch vertically across height
    const offscreen = document.createElement("canvas");
    offscreen.width = STRIP_BINS;
    offscreen.height = 1;
    const offCtx = offscreen.getContext("2d");
    if (!offCtx) return;
    offCtx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, STRIP_BINS, STRIP_HEIGHT);
    ctx.drawImage(offscreen, 0, 0, STRIP_BINS, STRIP_HEIGHT);
  }, [binMeans, activeScale]);

  if (!activeData || !activeScale || activeIndex < 0) {
    const fallbackReason =
      reason ??
      (verticesState.status === "unavailable"
        ? verticesState.reason
        : "Vertex predictions are not yet available.");
    return <EmptyState title="Vertex strip unavailable" reason={fallbackReason} />;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!binMeans) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width));
    const bin = Math.floor(ratio * STRIP_BINS);
    const startV = Math.floor((bin * VERTEX_COUNT) / STRIP_BINS);
    const endV = Math.floor(((bin + 1) * VERTEX_COUNT) / STRIP_BINS) - 1;
    const rawMean = binMeans.means[bin];
    setHoverInfo({
      bin,
      startV,
      endV,
      hemisphere: startV < 10242 ? "LH" : "RH",
      mean: Number.isFinite(rawMean) ? rawMean : null,
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {reason ? (
        <div className="rounded-[var(--radius)] border border-danger/50 bg-surface-2 px-2.5 py-2 text-[12px] text-text">
          {reason}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
        <span className="text-text">{COPY.vertexStripLabel}</span>
        <span className="font-mono tabular-nums">
          512 bins · 20,484 vertices
        </span>
      </div>

      <div className="relative w-full overflow-hidden rounded-[var(--radius)] border border-border bg-surface-2">
        <canvas
          ref={canvasRef}
          width={STRIP_BINS}
          height={STRIP_HEIGHT}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverInfo(null)}
          className="block h-14 w-full cursor-crosshair"
          aria-label={COPY.vertexStripLabel}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-text/30"
        />
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] text-text-muted tabular-nums">
        <span>LH (0–10241)</span>
        <span>RH (10242–20483)</span>
      </div>
      <p className="font-mono text-[11px] text-text-muted tabular-nums">
        {hoverInfo
          ? `${hoverInfo.hemisphere} v${hoverInfo.startV}–${hoverInfo.endV} · mean ${
              hoverInfo.mean !== null ? hoverInfo.mean.toFixed(3) : "NaN"
            }`
          : "Hover strip to inspect bin mean"}
      </p>

      {binMeans && binMeans.nanCount > 0 ? (
        <p className="font-mono text-[11px] text-text-muted tabular-nums">
          {binMeans.nanCount} non-finite vertices mapped to neutral
        </p>
      ) : null}
    </div>
  );
}
