"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
import type { HoverVertexInfo } from "@/components/workspace/BrainCanvas";
import { SegmentedPill } from "@/components/workspace/SegmentedPill";
import { VertexStrip } from "@/components/workspace/VertexStrip";
import {
  SURFACE_LABELS,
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
import {
  MeshLoadError,
  loadCorticalMesh,
  loadSulcalDepth,
  type CorticalMesh,
  type CorticalSurfaceKind,
} from "@/lib/mesh";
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
    ctx.drawImage(offscreen, 0, 0, LUT_SIZE, 6);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={LUT_SIZE}
      height={6}
      className="block h-1.5 w-full rounded-full ring-1 ring-[var(--hairline)]"
      aria-label="Signed diverging colour scale from slate-blue negative to porcelain neutral to hot-metal positive predicted fMRI response"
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
    <div className="flex flex-col gap-1 pt-1 text-[12px] text-text-secondary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5 font-mono text-[12px] tabular-nums text-text">
          <span>
            {ts
              ? `t${ts.index} · ${fmtTime(ts.start_s)}–${fmtTime(ts.end_s)}`
              : "timestep unavailable"}
          </span>
          {timestepMatch.clamped ? (
            <span className="text-[11px] text-amber-ink">
              clamped ({timestepMatch.clamped})
            </span>
          ) : null}
        </div>

        <div className="flex flex-col items-stretch gap-0.5">
          <div className="relative flex items-center">
            <div className="w-44 sm:w-52">
              <ColorBarCanvas />
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-text/55"
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-text-secondary">
            <span className="text-neg">−{limitStr}</span>
            <span>0</span>
            <span className="text-coral">+{limitStr}</span>
          </div>
        </div>
      </div>

      <details className="group text-[11.5px] text-text-muted">
        <summary className="cursor-pointer list-none select-none hover:text-text">
          <span className="font-mono tabular-nums">
            Signed p98 (±{limitStr}) · TRIBE v2 units · 1 s interpolated
          </span>
          <span className="ml-2 font-medium text-text-secondary underline decoration-[var(--border)] underline-offset-2 group-open:hidden">
            Scale details
          </span>
          <span className="ml-2 hidden font-medium text-text-secondary underline decoration-[var(--border)] underline-offset-2 group-open:inline">
            Hide details
          </span>
        </summary>
        <div className="mt-1.5 space-y-1 border-l-2 border-[var(--hairline)] pl-3 py-0.5 text-[11.5px] leading-snug text-text-secondary">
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
  | {
      status: "ready";
      pialMesh: CorticalMesh;
      inflatedMesh: CorticalMesh | null;
      sulc: Float32Array | null;
    }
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
  const [surface, setSurface] = useState<CorticalSurfaceKind>("pial");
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

  // Load pial surface + sulcal depth + inflated morph target in parallel
  const neuralCompleted = analysis?.neural.status === "completed";
  useEffect(() => {
    if (!neuralCompleted) return;
    let cancelled = false;
    setMeshState({ status: "loading" });

    Promise.all([
      loadCorticalMesh("pial"),
      loadSulcalDepth().catch(() => null),
      loadCorticalMesh("inflated").catch(() => null),
    ])
      .then(([pialMesh, sulc, inflatedMesh]) => {
        if (!cancelled) {
          setMeshState({ status: "ready", pialMesh, inflatedMesh, sulc });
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

  function selectSurface(next: CorticalSurfaceKind) {
    setUserInteracted(true);
    setSurface(next);
  }

  const inflatedAvailable =
    meshState.status === "ready" && meshState.inflatedMesh !== null;

  return (
    <section
      aria-label="Predicted cortical response viewer"
      className="flex h-full flex-col justify-between gap-2 px-3 py-2.5 lg:px-5 lg:py-3"
    >
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-text">
            Predicted fMRI response
          </h1>
          <p className="text-[12px] leading-snug text-text-secondary">
            {COPY.brainAlwaysOnLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SegmentedPill
            ariaLabel="Cortical surface"
            size="sm"
            disabled={!inflatedAvailable}
            value={surface}
            onChange={selectSurface}
            options={(Object.keys(SURFACE_LABELS) as CorticalSurfaceKind[]).map(
              (kind) => ({
                value: kind,
                label: SURFACE_LABELS[kind],
              })
            )}
          />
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
                ? `${verticesState.reason} Video playback, timeline, and shot breakdown remain available.`
                : `${COPY.fallbackReasons.neuralUnavailable(analysis.neural.status)} Video playback, timeline, and shot breakdown remain available; open Shots or connect TRIBE GPU inference to populate vertex data.`
            }
          />
          {neuralStageErrors.map((se, idx) => (
            <p
              key={`${se.stage}-${idx}`}
              className="rounded-[10px] border border-[var(--hairline)] bg-surface-1 px-3 py-2 font-mono text-[12px] text-text-secondary"
            >
              {se.stage}: {se.error}
            </p>
          ))}
        </div>
      ) : verticesState.status !== "ready" || !scale ? (
        <div
          role="status"
          aria-busy="true"
          className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-3 rounded-[20px] border border-[var(--hairline)] px-4 py-8 text-[13px] text-text-secondary"
          style={{
            background:
              "radial-gradient(ellipse 68% 64% at 50% 48%, #FFFDF9 0%, #F5EFE5 72%, #EDE5D8 100%)",
          }}
        >
          <div
            aria-hidden="true"
            className="h-24 w-32 animate-pulse rounded-[52%_48%_46%_54%/56%_52%_48%_44%] border border-[#E4D8C8] motion-reduce:animate-none"
            style={{
              background:
                "radial-gradient(circle at 30% 34%, rgba(224,72,62,0.28) 0%, transparent 56%), radial-gradient(circle at 70% 66%, rgba(44,126,204,0.25) 0%, transparent 58%), linear-gradient(155deg, #F6D9CF 0%, #F2E4D4 52%, #E5EDF4 100%)",
            }}
          />
          <span>Loading vertex predictions...</span>
        </div>
      ) : meshState.status === "error" ||
        !webglSupported ||
        webglLostReason !== null ? (
        /* Tier B: vertices valid, 3D mesh or WebGL unavailable */
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="flex flex-col gap-3">
            <div
              role="status"
              className="rounded-[10px] border border-danger/35 bg-surface-1 px-3 py-2 text-[12px] text-danger"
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
        <div
          role="status"
          aria-busy="true"
          className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-3 rounded-[20px] border border-[var(--hairline)] px-4 py-8 text-[13px] text-text-secondary"
          style={{
            background:
              "radial-gradient(ellipse 68% 64% at 50% 48%, #FFFDF9 0%, #F5EFE5 72%, #EDE5D8 100%)",
          }}
        >
          <div
            aria-hidden="true"
            className="h-24 w-32 animate-pulse rounded-[52%_48%_46%_54%/56%_52%_48%_44%] border border-[#E4D8C8] motion-reduce:animate-none"
            style={{
              background:
                "radial-gradient(circle at 30% 34%, rgba(224,72,62,0.28) 0%, transparent 56%), radial-gradient(circle at 70% 66%, rgba(44,126,204,0.25) 0%, transparent 58%), linear-gradient(155deg, #F6D9CF 0%, #F2E4D4 52%, #E5EDF4 100%)",
            }}
          />
          <span>Loading fsaverage5 mesh...</span>
        </div>
      ) : (
        /* Tier A: Hero pial/inflated cortical surface on quiet warm studio stage */
        <>
          <div
            className="relative h-[280px] min-h-[280px] w-full flex-none overflow-hidden rounded-[20px] border border-[var(--hairline)] sm:h-[340px] sm:min-h-[340px] lg:h-auto lg:min-h-[250px] lg:flex-1"
            style={{
              background:
                "radial-gradient(ellipse 68% 64% at 50% 48%, #FFFDF9 0%, #F5EFE5 72%, #EDE5D8 100%)",
            }}
          >
            {/* Subtle warm studio ground ellipse beneath the cortex */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-4 left-1/2 h-7 w-56 -translate-x-1/2 rounded-full bg-[#1B1A1F]/[0.06] blur-md"
            />

            <BrainCanvas
              pialMesh={meshState.pialMesh}
              inflatedMesh={meshState.inflatedMesh}
              sulc={meshState.sulc}
              surface={surface}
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

            <div className="pointer-events-none absolute right-3 bottom-2.5 font-mono text-[11px] tabular-nums text-text-muted">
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
