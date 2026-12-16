"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { EmptyState } from "@/components/shared/EmptyState";
import { VertexStrip } from "@/components/workspace/VertexStrip";
import {
  COLOR_LUT_RGB,
  LUT_SIZE,
  VERTEX_COUNT,
  computeScale,
  fillColors,
  fillInterpolatedColors,
  srgbToLinear,
  type ColorScale,
} from "@/lib/colormap";
import { COPY } from "@/lib/copy";
import { useJob, useVertices } from "@/lib/job-context";
import {
  MeshLoadError,
  loadCorticalMesh,
  type CorticalMesh,
} from "@/lib/mesh";
import { getTime, subscribe } from "@/lib/playback";
import { fmtTime, timestepAt, type TimestepMatch } from "@/lib/timeline";
import type { Timestep } from "@/lib/types";

export type BrainViewPreset = "left" | "right" | "top" | "front";

const VIEW_LABELS: Record<BrainViewPreset, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  front: "Front",
};

const VIEW_POSITIONS: Record<BrainViewPreset, [number, number, number]> = {
  left: [-305, 0, 0],
  right: [305, 0, 0],
  top: [0, 305, 0.1],
  front: [0, 0, -305],
};

const SNAPSHOT_VIEW_POSITIONS: Record<BrainViewPreset, [number, number, number]> = {
  left: [-350, 0, 0],
  right: [350, 0, 0],
  top: [0, 350, 0.1],
  front: [0, 0, -350],
};

const MESH_ROTATION: [number, number, number] = [-Math.PI / 2, 0, 0];
const PRESET_TWEEN_MS = 320;

const scaleCache = new WeakMap<Float32Array, ColorScale>();

function getCachedScale(data: Float32Array): ColorScale {
  const existing = scaleCache.get(data);
  if (existing) return existing;
  const computed = computeScale(data);
  scaleCache.set(data, computed);
  return computed;
}

function detectWebGLSupport(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    if (!gl) return false;
    const ext = (gl as WebGLRenderingContext).getExtension(
      "WEBGL_lose_context"
    );
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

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

function formatScaleValue(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  return value.toFixed(3);
}

function normalizeViewPreset(view?: string): BrainViewPreset {
  const lower = view?.toLowerCase();
  if (
    lower === "left" ||
    lower === "right" ||
    lower === "top" ||
    lower === "front"
  ) {
    return lower;
  }
  return "left";
}

interface InterpolationWindow {
  indexA: number;
  indexB: number;
  alpha: number;
}

/**
 * Computes adjacent timestep indices and linear fraction between bin midpoints
 * so bin centers render exact model predictions and transitions interpolate smoothly.
 */
function interpolationAt(
  timesteps: readonly Timestep[],
  t: number,
  reducedMotion: boolean
): InterpolationWindow {
  if (timesteps.length === 0) {
    return { indexA: -1, indexB: -1, alpha: 0 };
  }
  if (reducedMotion || timesteps.length === 1 || !Number.isFinite(t)) {
    const idx = timestepAt(timesteps, t).index;
    return { indexA: idx, indexB: idx, alpha: 0 };
  }

  const firstMid = (timesteps[0].start_s + timesteps[0].end_s) / 2;
  if (t <= firstMid) {
    return { indexA: 0, indexB: 0, alpha: 0 };
  }

  const lastIdx = timesteps.length - 1;
  const lastMid = (timesteps[lastIdx].start_s + timesteps[lastIdx].end_s) / 2;
  if (t >= lastMid) {
    return { indexA: lastIdx, indexB: lastIdx, alpha: 0 };
  }

  for (let i = 0; i < lastIdx; i++) {
    const midA = (timesteps[i].start_s + timesteps[i].end_s) / 2;
    const midB = (timesteps[i + 1].start_s + timesteps[i + 1].end_s) / 2;
    if (t >= midA && t <= midB) {
      const span = midB - midA;
      const alpha = span > 0 ? (t - midA) / span : 0;
      return { indexA: i, indexB: i + 1, alpha };
    }
  }

  const fallback = timestepAt(timesteps, t).index;
  return { indexA: fallback, indexB: fallback, alpha: 0 };
}

interface HoverVertexInfo {
  vertexIndex: number;
  hemisphere: "LH" | "RH";
  value: number;
}

interface CorticalSurfaceProps {
  mesh: CorticalMesh;
  data: Float32Array;
  timesteps: readonly Timestep[];
  discreteTimestepIndex: number;
  scale: ColorScale;
  reducedMotion: boolean;
  onNanCount: (count: number) => void;
  onHoverChange: (info: HoverVertexInfo | null) => void;
}

function CorticalSurface({
  mesh,
  data,
  timesteps,
  discreteTimestepIndex,
  scale,
  reducedMotion,
  onNanCount,
  onHoverChange,
}: CorticalSurfaceProps) {
  const { invalidate } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const srgbScratchRef = useRef<Float32Array>(
    new Float32Array(VERTEX_COUNT * 3)
  );
  const localPointRef = useRef(new THREE.Vector3());
  const lastAppliedRef = useRef<{ a: number; b: number; alpha: number }>({
    a: -1,
    b: -1,
    alpha: -1,
  });
  const lastNanCountRef = useRef<number>(-1);
  const lastHoverIdxRef = useRef<number | null>(null);

  const { geometry, colorAttr, linearColors } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      "position",
      new THREE.BufferAttribute(mesh.positions, 3)
    );
    geom.setIndex(new THREE.BufferAttribute(mesh.faces, 1));
    geom.computeVertexNormals();

    const linear = new Float32Array(VERTEX_COUNT * 3);
    const attr = new THREE.BufferAttribute(linear, 3);
    geom.setAttribute("color", attr);

    return { geometry: geom, colorAttr: attr, linearColors: linear };
  }, [mesh]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const applyForTime = useCallback(
    (t: number, force = false) => {
      const win = interpolationAt(timesteps, t, reducedMotion);
      if (win.indexA < 0) return;

      const prev = lastAppliedRef.current;
      if (
        !force &&
        prev.a === win.indexA &&
        prev.b === win.indexB &&
        Math.abs(prev.alpha - win.alpha) < 1e-4
      ) {
        return;
      }

      lastAppliedRef.current = {
        a: win.indexA,
        b: win.indexB,
        alpha: win.alpha,
      };

      const stats = fillInterpolatedColors(
        data,
        win.indexA,
        win.indexB,
        win.alpha,
        scale,
        srgbScratchRef.current
      );
      srgbToLinear(srgbScratchRef.current, linearColors);
      colorAttr.needsUpdate = true;
      invalidate();

      if (lastNanCountRef.current !== stats.nanCount) {
        lastNanCountRef.current = stats.nanCount;
        onNanCount(stats.nanCount);
      }
    },
    [colorAttr, data, invalidate, linearColors, onNanCount, reducedMotion, scale, timesteps]
  );

  // Paint immediately when data/scale/timesteps/reducedMotion changes, and sync at 60fps via playback store
  useEffect(() => {
    applyForTime(getTime(), true);
    return subscribe(() => {
      applyForTime(getTime(), false);
    });
  }, [applyForTime]);

  const handlePointerMove = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (!e.face || !meshRef.current || discreteTimestepIndex < 0) return;
      e.stopPropagation();

      const localPt = localPointRef.current.copy(e.point);
      meshRef.current.worldToLocal(localPt);

      const candidates = [e.face.a, e.face.b, e.face.c];
      let bestVertex = candidates[0];
      let bestDistSq = Infinity;

      for (const vIdx of candidates) {
        const base = vIdx * 3;
        const dx = mesh.positions[base] - localPt.x;
        const dy = mesh.positions[base + 1] - localPt.y;
        const dz = mesh.positions[base + 2] - localPt.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestVertex = vIdx;
        }
      }

      if (lastHoverIdxRef.current === bestVertex) return;
      lastHoverIdxRef.current = bestVertex;

      const value = data[discreteTimestepIndex * VERTEX_COUNT + bestVertex];
      onHoverChange({
        vertexIndex: bestVertex,
        hemisphere: bestVertex < 10242 ? "LH" : "RH",
        value,
      });
    },
    [data, discreteTimestepIndex, mesh.positions, onHoverChange]
  );

  const handlePointerOut = useCallback(() => {
    if (lastHoverIdxRef.current !== null) {
      lastHoverIdxRef.current = null;
      onHoverChange(null);
    }
  }, [onHoverChange]);

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      rotation={MESH_ROTATION}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
    >
      <meshStandardMaterial
        vertexColors
        roughness={0.72}
        metalness={0.04}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

interface CameraControllerProps {
  preset: BrainViewPreset;
  presetNonce: number;
  reducedMotion: boolean;
}

function CameraController({
  preset,
  presetNonce,
  reducedMotion,
}: CameraControllerProps) {
  const { camera, invalidate } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const mountedRef = useRef(false);
  const tweenRef = useRef<{
    active: boolean;
    startMs: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
  }>({
    active: false,
    startMs: 0,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
  });

  const scratchDirA = useRef(new THREE.Vector3());
  const scratchDirB = useRef(new THREE.Vector3());

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const cancelTween = () => {
      tweenRef.current.active = false;
    };
    controls.addEventListener("start", cancelTween);
    return () => {
      controls.removeEventListener("start", cancelTween);
    };
  }, []);

  useEffect(() => {
    const pos = VIEW_POSITIONS[preset];
    const target = new THREE.Vector3(pos[0], pos[1], pos[2]);

    if (!mountedRef.current || reducedMotion) {
      mountedRef.current = true;
      tweenRef.current.active = false;
      camera.position.copy(target);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      }
      invalidate();
      return;
    }

    tweenRef.current = {
      active: true,
      startMs: performance.now(),
      from: camera.position.clone(),
      to: target,
    };
    invalidate();
  }, [camera, invalidate, preset, presetNonce, reducedMotion]);

  useFrame(() => {
    const tw = tweenRef.current;
    if (!tw.active) return;

    const elapsed = performance.now() - tw.startMs;
    const u = Math.min(1, elapsed / PRESET_TWEEN_MS);
    const ease = 1 - Math.pow(1 - u, 3);

    const fromLen = tw.from.length() || 1;
    const toLen = tw.to.length() || 1;
    const radius = fromLen + (toLen - fromLen) * ease;

    const dir = scratchDirA.current
      .copy(tw.from)
      .normalize()
      .lerp(scratchDirB.current.copy(tw.to).normalize(), ease);

    if (dir.lengthSq() < 1e-6) {
      dir.copy(tw.to).normalize();
    } else {
      dir.normalize();
    }

    camera.position.copy(dir.multiplyScalar(radius));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }

    if (u >= 1) {
      tw.active = false;
    }
    invalidate();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      autoRotate={false}
      enablePan={false}
      minDistance={150}
      maxDistance={640}
    />
  );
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
      className="block h-2 w-full rounded-full"
      aria-label="Diverging colour scale from negative to positive predicted fMRI response"
    />
  );
}

interface CorticalLegendProps {
  scale: ColorScale;
  timestepMatch: TimestepMatch;
  timesteps: readonly Timestep[];
  nanCount: number;
}

function CorticalLegend({
  scale,
  timestepMatch,
  timesteps,
  nanCount,
}: CorticalLegendProps) {
  const ts =
    timestepMatch.index >= 0 && timestepMatch.index < timesteps.length
      ? timesteps[timestepMatch.index]
      : null;

  const limitStr = formatScaleValue(scale.limit);

  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--hairline)] pt-2 text-[12px] text-text-muted">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] text-text tabular-nums">
            {ts
              ? `timestep ${ts.index} · [${fmtTime(ts.start_s)}, ${fmtTime(ts.end_s)})`
              : "timestep unavailable"}
          </span>
          {timestepMatch.clamped ? (
            <span className="rounded-[var(--radius)] bg-accent-dim px-1.5 py-0.5 font-mono text-[11px] text-accent">
              clamped ({timestepMatch.clamped})
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-text tabular-nums">
          <span className="text-text-muted">−{limitStr}</span>
          <div className="w-36 sm:w-44">
            <ColorBarCanvas />
          </div>
          <span className="text-text-muted">+{limitStr}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-[11px] leading-snug text-text-muted">
        <span>
          Interpolated between 1s model timesteps (exact at bin centers) ·{" "}
          {COPY.unitText}
        </span>
        <span className="font-mono tabular-nums">
          Scale: {scale.method}
          {nanCount > 0 ? ` · ${nanCount} non-finite → neutral` : ""}
        </span>
      </div>

      <p className="text-[11px] leading-snug text-text-muted/80">
        {COPY.vertexOrderAssumption}
      </p>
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
  const reducedMotion = usePrefersReducedMotion();

  const [meshState, setMeshState] = useState<MeshLoadState>({
    status: "loading",
  });
  const [webglSupported, setWebglSupported] = useState<boolean>(true);
  const [webglLostReason, setWebglLostReason] = useState<string | null>(null);
  const [viewPreset, setViewPreset] = useState<BrainViewPreset>("left");
  const [presetNonce, setPresetNonce] = useState(0);
  const [nanCount, setNanCount] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<HoverVertexInfo | null>(null);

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

  useEffect(() => {
    if (verticesState.status !== "ready") return;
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
  }, [verticesState.status]);

  const scale = useMemo(() => {
    if (verticesState.status !== "ready") return null;
    return getCachedScale(verticesState.data);
  }, [verticesState]);

  const handleCanvasCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      const domEl = gl.domElement;
      if (gl.getContext().isContextLost()) {
        setWebglLostReason(COPY.fallbackReasons.webglUnavailable);
        return;
      }
      const onLost = (event: Event) => {
        event.preventDefault();
        setWebglLostReason(COPY.fallbackReasons.webglUnavailable);
      };
      domEl.addEventListener("webglcontextlost", onLost, false);
    },
    []
  );

  const neuralStageErrors = useMemo(() => {
    if (!analysis) return [];
    return analysis.stage_errors.filter(
      (e) =>
        e.stage.includes("tribe") ||
        e.stage.includes("neural") ||
        e.stage.includes("signal")
    );
  }, [analysis]);

  function selectPreset(preset: BrainViewPreset) {
    setViewPreset(preset);
    setPresetNonce((n) => n + 1);
  }

  return (
    <section
      aria-label="Predicted cortical response viewer"
      className="flex h-full flex-col justify-between gap-2 px-3 py-2.5 lg:px-5 lg:py-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-xl">
          <h1 className="type-title text-text">Predicted fMRI response</h1>
          <p className="type-caption mt-0.5">{COPY.brainAlwaysOnLabel}</p>
        </div>

        <div
          className="inline-flex items-center gap-0.5 rounded-[var(--radius)] bg-surface-1 p-0.5"
          role="group"
          aria-label="View presets"
        >
          {(Object.keys(VIEW_LABELS) as BrainViewPreset[]).map((preset) => {
            const active = viewPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => selectPreset(preset)}
                className={`ui-press rounded-[4px] px-2.5 py-1 text-[12px] font-medium ${
                  active
                    ? "bg-surface-2 text-text shadow-xs"
                    : "text-text-muted hover:text-text"
                }`}
              >
                {VIEW_LABELS[preset]}
              </button>
            );
          })}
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
              className="rounded-[var(--radius)] bg-surface-1 px-3 py-2 font-mono text-[12px] text-text-muted"
            >
              {se.stage}: {se.error}
            </p>
          ))}
        </div>
      ) : verticesState.status !== "ready" || !scale ? (
        <div className="flex min-h-[300px] flex-1 items-center justify-center rounded-[var(--radius)] bg-surface-1/40 px-4 py-8 text-[12px] text-text-muted">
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
              className="rounded-[var(--radius)] border border-danger/50 bg-surface-1 px-3 py-2 text-[12px] text-text"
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
        <div className="flex min-h-[300px] flex-1 items-center justify-center rounded-[var(--radius)] bg-surface-1/40 px-4 py-8 text-[12px] text-text-muted">
          Loading fsaverage5 mesh...
        </div>
      ) : (
        /* Tier A: 3D cortical surface hero */
        <>
          <div
            className="relative h-[260px] w-full flex-1 sm:h-[340px] lg:h-[calc(100vh-430px)] lg:min-h-[280px] lg:max-h-[430px]"
            style={{
              background:
                "radial-gradient(ellipse 68% 64% at 50% 48%, rgba(82, 148, 192, 0.06), rgba(232, 163, 61, 0.03) 42%, transparent 74%)",
            }}
          >
            <Canvas
              frameloop="demand"
              dpr={[1, 2]}
              gl={{
                antialias: true,
                alpha: true,
                toneMapping: THREE.NoToneMapping,
              }}
              camera={{
                fov: 38,
                near: 1,
                far: 2000,
                position: VIEW_POSITIONS.left,
              }}
              onCreated={handleCanvasCreated}
            >
              <ambientLight intensity={0.65} />
              <directionalLight position={[160, 240, 180]} intensity={0.95} />
              <directionalLight position={[-180, -80, -140]} intensity={0.34} />
              <CorticalSurface
                mesh={meshState.mesh}
                data={verticesState.data}
                timesteps={timesteps}
                discreteTimestepIndex={timestepMatch.index}
                scale={scale}
                reducedMotion={reducedMotion}
                onNanCount={setNanCount}
                onHoverChange={setHoverInfo}
              />
              <CameraController
                preset={viewPreset}
                presetNonce={presetNonce}
                reducedMotion={reducedMotion}
              />
            </Canvas>

            <div className="pointer-events-none absolute bottom-1 right-1 rounded-[var(--radius)] bg-bg/80 px-2 py-0.5 font-mono text-[11px] text-text-muted tabular-nums backdrop-blur-xs">
              {hoverInfo
                ? `${hoverInfo.hemisphere} · v${hoverInfo.vertexIndex} · ${
                    Number.isFinite(hoverInfo.value)
                      ? (hoverInfo.value >= 0 ? "+" : "") +
                        hoverInfo.value.toFixed(3)
                      : "NaN"
                  }`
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

// Serialized queue so at most one offscreen WebGL context exists during snapshot generation
let snapshotQueue: Promise<void> = Promise.resolve();

function enqueueSnapshotRender<T>(task: () => Promise<T> | T): Promise<T> {
  const run = snapshotQueue.then(() => task());
  snapshotQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function renderSnapshotToDataUrl(
  mesh: CorticalMesh,
  data: Float32Array,
  timestepIndex: number,
  scale: ColorScale,
  view: BrainViewPreset,
  size: number
): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(size, size, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 2000);
  const pos = SNAPSHOT_VIEW_POSITIONS[view];
  camera.position.set(pos[0], pos[1], pos[2]);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);

  const ambient = new THREE.AmbientLight(0xffffff, 0.65);
  const directional = new THREE.DirectionalLight(0xffffff, 0.95);
  directional.position.set(160, 240, 180);
  const fill = new THREE.DirectionalLight(0xffffff, 0.34);
  fill.position.set(-180, -80, -140);
  scene.add(ambient, directional, fill);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
  geom.setIndex(new THREE.BufferAttribute(mesh.faces, 1));
  geom.computeVertexNormals();

  const srgb = new Float32Array(VERTEX_COUNT * 3);
  fillColors(data, timestepIndex, scale, srgb);
  const linear = new Float32Array(VERTEX_COUNT * 3);
  srgbToLinear(srgb, linear);
  geom.setAttribute("color", new THREE.BufferAttribute(linear, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const surface = new THREE.Mesh(geom, mat);
  surface.rotation.set(MESH_ROTATION[0], MESH_ROTATION[1], MESH_ROTATION[2]);
  scene.add(surface);

  try {
    renderer.render(scene, camera);
    return canvas.toDataURL("image/png");
  } finally {
    geom.dispose();
    mat.dispose();
    renderer.dispose();
    const gl = renderer.getContext();
    const ext = gl?.getExtension("WEBGL_lose_context");
    ext?.loseContext();
  }
}

export function BrainSnapshot({
  index,
  view,
  size = 240,
}: {
  index: number;
  view?: string;
  size?: number;
}) {
  const { analysis } = useJob();
  const verticesState = useVertices();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [errorReason, setErrorReason] = useState<string | null>(null);

  const normalizedView = normalizeViewPreset(view);
  const timesteps = analysis?.neural.timesteps ?? [];
  const validIndex =
    Number.isInteger(index) && index >= 0 && index < timesteps.length;

  useEffect(() => {
    setDataUrl(null);
    setErrorReason(null);

    if (!analysis) return;
    if (analysis.neural.status !== "completed") {
      setErrorReason(
        COPY.fallbackReasons.neuralUnavailable(analysis.neural.status)
      );
      return;
    }
    if (verticesState.status === "unavailable") {
      setErrorReason(verticesState.reason);
      return;
    }
    if (verticesState.status !== "ready") return;
    if (!validIndex) {
      setErrorReason(`Timestep index ${index} is out of range.`);
      return;
    }
    if (!detectWebGLSupport()) {
      setErrorReason(COPY.fallbackReasons.webglUnavailable);
      return;
    }

    let cancelled = false;
    const scale = getCachedScale(verticesState.data);

    enqueueSnapshotRender(async () => {
      const mesh = await loadCorticalMesh();
      if (cancelled) return;
      const url = renderSnapshotToDataUrl(
        mesh,
        verticesState.data,
        index,
        scale,
        normalizedView,
        size
      );
      if (!cancelled) {
        setDataUrl(url);
      }
    }).catch((err) => {
      if (cancelled) return;
      const reason =
        err instanceof MeshLoadError
          ? COPY.fallbackReasons.meshLoadFailed(err.reason)
          : err instanceof Error
            ? err.message
            : "Snapshot render failed";
      setErrorReason(reason);
    });

    return () => {
      cancelled = true;
    };
  }, [
    analysis,
    index,
    normalizedView,
    size,
    validIndex,
    verticesState,
  ]);

  if (errorReason) {
    return <EmptyState title="Snapshot unavailable" reason={errorReason} />;
  }

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-[var(--radius)] bg-surface-1 text-[11px] text-text-muted"
      >
        Rendering snapshot...
      </div>
    );
  }

  const ts = validIndex ? timesteps[index] : null;
  const alt = ts
    ? `Predicted fMRI response at timestep ${ts.index} (${fmtTime(ts.start_s)}–${fmtTime(ts.end_s)}), ${normalizedView} view`
    : `Predicted fMRI response at timestep ${index}, ${normalizedView} view`;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className="block rounded-[var(--radius)] bg-bg"
    />
  );
}
