"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import type { HoverVertexInfo } from "@/components/workspace/BrainCanvas";
import { SegmentedPill } from "@/components/workspace/SegmentedPill";
import { VertexStrip } from "@/components/workspace/VertexStrip";
import {
  VIEW_LABELS,
  detectWebGLSupport,
  formatScaleValue,
  type BrainViewPreset,
} from "@/lib/brain-geometry";
import {
  COLOR_LUT_RGB,
  LUT_SIZE,
  getCachedScale,
  type ColorScale,
} from "@/lib/colormap";
import { COPY } from "@/lib/copy";
import { useJob, useVertices } from "@/lib/job-context";
import { MeshLoadError, loadCorticalMesh, type CorticalMesh } from "@/lib/mesh";
import { getTime, subscribe, usePlayhead } from "@/lib/playback";
import { fmtTime, timestepAt, type TimestepMatch } from "@/lib/timeline";
import type { Timestep } from "@/lib/types";

const BrainCanvas = dynamic(
  () => import("@/components/workspace/BrainCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-[13px] text-text-secondary">
        Preparing cortical renderer…
      </div>
    ),
  }
);

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

function ColorBarCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(LUT_SIZE, 1);
    for (let i = 0; i < LUT_SIZE; i++) {
      const src = i * 3;
      const dst = i * 4;
      img.data[dst] = COLOR_LUT_RGB[src];
      img.data[dst + 1] = COLOR_LUT_RGB[src + 1];
      img.data[dst + 2] = COLOR_LUT_RGB[src + 2];
      img.data[dst + 3] = 255;
    }

    const offscreen = document.createElement("canvas");
    offscreen.width = LUT_SIZE;
    offscreen.height = 1;
    const offCtx = offscreen.getContext("2d");
    if (!offCtx) return;
    offCtx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offscreen, 0, 0, LUT_SIZE, 8);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={LUT_SIZE}
      height={8}
      className="block h-2 w-full rounded-full ring-1 ring-[var(--hairline)]"
      aria-label="Signed diverging colour scale from teal-blue negative to porcelain neutral to hot-metal positive predicted fMRI response"
    />
  );
}

function CorticalLegend({
  scale,
  timestepMatch,
  timesteps,
  nanCount,
}: {
  scale: ColorScale;
  timestepMatch: TimestepMatch;
  timesteps: readonly Timestep[];
  nanCount: number;
}) {
  const ts =
    timestepMatch.index >= 0 && timestepMatch.index < timesteps.length
      ? timesteps[timestepMatch.index]
      : null;

  const limitStr = formatScaleValue(scale.limit);

  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--hairline)] pt-2.5 text-[12px] text-text-secondary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-tint-sky px-2.5 py-0.5 text-[12px] font-medium text-text">
            {ts
              ? `t${ts.index} · [${fmtTime(ts.start_s)}, ${fmtTime(ts.end_s)})`
              : "timestep unavailable"}
          </span>
          {timestepMatch.clamped ? (
            <span className="rounded-full bg-tint-peach px-2 py-0.5 text-[11px] font-medium text-amber-ink">
              clamped ({timestepMatch.clamped})
            </span>
          ) : null}
        </div>

        <div className="flex flex-col items-stretch gap-1">
          <div className="relative flex items-center">
            <div className="w-48 sm:w-56">
              <ColorBarCanvas />
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-text/65"
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] text-text-secondary tabular-nums">
            <span className="text-teal-ink">−{limitStr}</span>
            <span>0</span>
            <span className="text-coral">+{limitStr}</span>
          </div>
        </div>
      </div>

      <details className="group text-[12px] text-text-muted">
        <summary className="cursor-pointer list-none select-none hover:text-text">
          <span className="font-mono text-[11px] tabular-nums">
            Signed p98 (±{limitStr}) · TRIBE v2 units · 1 s interpolated
          </span>
          <span className="ml-2 text-[11px] font-medium text-sky-ink underline decoration-dotted underline-offset-2 group-open:hidden">
            Notes
          </span>
          <span className="ml-2 hidden text-[11px] font-medium text-sky-ink underline decoration-dotted underline-offset-2 group-open:inline">
            Hide notes
          </span>
        </summary>
        <div className="mt-1.5 space-y-1 rounded-[12px] bg-surface-2/70 p-2.5 text-[12px] leading-snug text-text-secondary">
          <p>
            Interpolated between 1 s model timesteps (exact at bin centers) ·{" "}
            {COPY.unitText}
          </p>
          <p className="font-mono text-[11px] tabular-nums">
            Scale: {scale.method}
            {nanCount > 0 ? ` · ${nanCount} non-finite → neutral` : ""}
          </p>
          <p>{COPY.vertexOrderAssumption}</p>
        </div>
      </details>
    </div>
  );
}

type MeshLoadState =
  | { status: "loading" }
  | { status: "ready"; mesh: CorticalMesh }
  | { status: "error"; reason: string };

export function BrainViewer() {
  const { analysis } = useJob();
  const verticesState = useVertices();
  const playing = usePlayhead((s) => s.playing);
  const reducedMotion = usePrefersReducedMotion();

  const [meshState, setMeshState] = useState<MeshLoadState>({
    status: "loading",
  });
  const [webglSupported, setWebglSupported] = useState<boolean>(true);
  const [webglLostReason, setWebglLostReason] = useState<string | null>(null);
  const [viewPreset, setViewPreset] = useState<BrainViewPreset>("left");
  const [presetNonce, setPresetNonce] = useState(0);
  const [userInteracted, setUserInteracted] = useState(false);
  const [nanCount, setNanCount] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<HoverVertexInfo | null>(null);

  const autoOrbit = !playing && !reducedMotion && !userInteracted;

  const timesteps = useMemo(
    () => analysis?.neural.timesteps ?? [],
    [analysis]
  );

  const [timestepMatch, setTimestepMatch] = useState<TimestepMatch>(() =>
    timestepAt(timesteps, getTime())
  );

  useEffect(() => {
    setTimestepMatch(timestepAt(timesteps, getTime()));
    return subscribe(() => {
      const next = timestepAt(timesteps, getTime());
      setTimestepMatch((prev) =>
        prev.index === next.index && prev.clamped === next.clamped ? prev : next
      );
    });
  }, [timesteps]);

  useEffect(() => {
    setWebglSupported(detectWebGLSupport());
  }, []);

  // Load cortical mesh immediately when neural analysis is completed (in parallel with vertices)
  const neuralCompleted = analysis?.neural.status === "completed";
  useEffect(() => {
    if (!neuralCompleted) return;
    let cancelled = false;
    setMeshState({ status: "loading" });

    loadCorticalMesh()
      .then((mesh) => {
        if (!cancelled) {
          setMeshState({ status: "ready", mesh });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const reason =
          err instanceof MeshLoadError
            ? err.reason
            : err instanceof Error
              ? err.message
              : "Unknown mesh error";
        setMeshState({ status: "error", reason });
      });

    return () => {
      cancelled = true;
    };
  }, [neuralCompleted]);

  const scale = useMemo(() => {
    if (verticesState.status !== "ready") return null;
    return getCachedScale(verticesState.data);
  }, [verticesState]);

  const handleContextLost = useCallback(() => {
    setWebglLostReason(COPY.fallbackReasons.webglUnavailable);
  }, []);

  const neuralStageErrors = useMemo(() => {
    if (!analysis) return [];
    return analysis.stage_errors.filter(
      (e) =>
        e.stage.includes("tribe") ||
        e.stage.includes("neural") ||
        e.stage.includes("signal")
    );
  }, [analysis]);

  const handleUserInteract = useCallback(() => {
    setUserInteracted(true);
  }, []);

  function selectPreset(preset: BrainViewPreset) {
    setUserInteracted(true);
    setViewPreset(preset);
    setPresetNonce((n) => n + 1);
  }

  return (
    <section
      aria-label="Predicted cortical response viewer"
      className="flex h-full flex-col justify-between gap-2.5 px-3 py-3 lg:px-5 lg:py-4"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h1 className="type-title text-text">
              Predicted{" "}
              <span className="font-script text-[24px] font-bold text-coral">
                fMRI
              </span>{" "}
              response
            </h1>
            <span className="rounded-full bg-tint-lavender px-2 py-0.5 font-mono text-[11px] font-medium text-violet">
              fsaverage5
            </span>
          </div>
          <p className="mt-0.5 text-[12px] leading-snug text-text-secondary">
            {COPY.brainAlwaysOnLabel}
          </p>
        </div>

        <div className="shrink-0">
          <SegmentedPill
            ariaLabel="View presets"
            size="sm"
            value={viewPreset}
            onChange={selectPreset}
            options={(Object.keys(VIEW_LABELS) as BrainViewPreset[]).map(
              (preset) => ({
                value: preset,
                label: VIEW_LABELS[preset],
              })
            )}
          />
        </div>
      </div>

      {/* Tier C: neural unavailable/failed or vertices unavailable/mismatch */}
      {analysis &&
      (analysis.neural.status !== "completed" ||
        verticesState.status === "unavailable") ? (
        <div className="flex flex-1 flex-col justify-center gap-2 py-8">
          <EmptyState
            title="Cortical predictions unavailable"
            reason={
              verticesState.status === "unavailable"
                ? verticesState.reason
                : COPY.fallbackReasons.neuralUnavailable(analysis.neural.status)
            }
          />
          {neuralStageErrors.map((se, idx) => (
            <p
              key={`${se.stage}-${idx}`}
              className="rounded-[12px] border border-[var(--hairline)] bg-surface-1 px-3 py-2 font-mono text-[12px] text-text-secondary"
            >
              {se.stage}: {se.error}
            </p>
          ))}
        </div>
      ) : verticesState.status !== "ready" || !scale ? (
        <div className="flex min-h-[300px] flex-1 items-center justify-center rounded-[24px] border border-[var(--hairline)] bg-surface-1 px-4 py-8 text-[13px] text-text-secondary shadow-warm">
          Loading vertex predictions...
        </div>
      ) : meshState.status === "error" ||
        !webglSupported ||
        webglLostReason !== null ? (
        /* Tier B: vertices valid, 3D mesh or WebGL unavailable */
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="flex flex-col gap-3">
            <div
              role="status"
              className="rounded-[12px] border border-danger/40 bg-tint-peach px-3 py-2 text-[12px] text-danger"
            >
              {meshState.status === "error"
                ? COPY.fallbackReasons.meshLoadFailed(meshState.reason)
                : webglLostReason ?? COPY.fallbackReasons.webglUnavailable}
            </div>

            <VertexStrip
              data={verticesState.data}
              timestepIndex={timestepMatch.index}
              scale={scale}
            />
          </div>

          <CorticalLegend
            scale={scale}
            timestepMatch={timestepMatch}
            timesteps={timesteps}
            nanCount={nanCount}
          />
        </div>
      ) : meshState.status === "loading" ? (
        <div className="flex min-h-[300px] flex-1 items-center justify-center rounded-[24px] border border-[var(--hairline)] bg-surface-1 px-4 py-8 text-[13px] text-text-secondary shadow-warm">
          Loading fsaverage5 mesh...
        </div>
      ) : (
        /* Tier A: Porcelain 3D cortical surface on warm light stage */
        <>
          <div
            className="relative h-[260px] min-h-[260px] w-full flex-none overflow-hidden rounded-[24px] border border-[var(--hairline)] shadow-warm sm:h-[320px] sm:min-h-[320px] lg:h-auto lg:min-h-[210px] lg:flex-1"
            style={{
              background:
                "radial-gradient(ellipse 72% 68% at 50% 46%, #FFFDF9 0%, #F6F0E6 68%, #ECE4D7 100%)",
            }}
          >
            {/* Subtle warm studio ground ellipse beneath the cortex */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 left-1/2 h-8 w-52 -translate-x-1/2 rounded-full bg-[#1E1B2E]/[0.06] blur-md"
            />

            <BrainCanvas
              mesh={meshState.mesh}
              data={verticesState.data}
              timesteps={timesteps}
              discreteTimestepIndex={timestepMatch.index}
              scale={scale}
              viewPreset={viewPreset}
              presetNonce={presetNonce}
              reducedMotion={reducedMotion}
              autoOrbit={autoOrbit}
              onNanCount={setNanCount}
              onHoverChange={setHoverInfo}
              onUserInteract={handleUserInteract}
              onContextLost={handleContextLost}
            />

            <div className="pointer-events-none absolute right-3 bottom-3 rounded-full border border-[var(--hairline)] bg-surface-1/95 px-3 py-1 font-mono text-[11px] text-text-secondary tabular-nums shadow-sm">
              {hoverInfo
                ? `${hoverInfo.hemisphere} · v${hoverInfo.vertexIndex} · ${
                    Number.isFinite(hoverInfo.value)
                      ? (hoverInfo.value >= 0 ? "+" : "") +
                        hoverInfo.value.toFixed(3)
                      : "NaN"
                  }`
                : autoOrbit
                  ? "Auto-orbit · Drag to inspect"
                  : "Drag to orbit · Scroll to zoom"}
            </div>
          </div>

          <CorticalLegend
            scale={scale}
            timestepMatch={timestepMatch}
            timesteps={timesteps}
            nanCount={nanCount}
          />
        </>
      )}
    </section>
  );
}
