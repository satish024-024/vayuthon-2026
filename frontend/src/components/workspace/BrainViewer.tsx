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
import { getTime, subscribe, usePlayhead } from "@/lib/playback";
import { fmtTime, timestepAt, type TimestepMatch } from "@/lib/timeline";
import type { Timestep } from "@/lib/types";

export type BrainViewPreset = "left" | "right" | "top" | "front" | "open";

const VIEW_LABELS: Record<BrainViewPreset, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  front: "Front",
  open: "Open",
};

const VIEW_POSITIONS: Record<BrainViewPreset, [number, number, number]> = {
  left: [-275, 0, 0],
  right: [275, 0, 0],
  top: [0, 275, 0.1],
  front: [0, 0, -275],
  open: [0, 270, -254],
};

const SNAPSHOT_VIEW_POSITIONS: Record<BrainViewPreset, [number, number, number]> = {
  left: [-335, 0, 0],
  right: [335, 0, 0],
  top: [0, 335, 0.1],
  front: [0, 0, -335],
  open: [0, 295, -280],
};

const MESH_ROTATION: [number, number, number] = [-Math.PI / 2, 0, 0];
const OPEN_HEMI_OFFSET = 52;
const PRESET_TWEEN_MS = 320;
const AUTO_ORBIT_SPEED = 0.65;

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
    lower === "front" ||
    lower === "open"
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
  openHemispheres: boolean;
  reducedMotion: boolean;
  onNanCount: (count: number) => void;
  onHoverChange: (info: HoverVertexInfo | null) => void;
}

function buildHemisphereGeometries(mesh: CorticalMesh) {
  const lhCount = mesh.metadata.lh_count;
  const rhCount = mesh.metadata.rh_count;
  const halfFaces = Math.floor(mesh.metadata.faces / 2);
  const faceSplit = halfFaces * 3;

  const lhPositions = mesh.positions.subarray(0, lhCount * 3);
  const rhPositions = mesh.positions.subarray(lhCount * 3);
  const lhFaces = mesh.faces.subarray(0, faceSplit);

  const rhFaces = new Uint16Array(mesh.faces.length - faceSplit);
  for (let i = 0; i < rhFaces.length; i++) {
    rhFaces[i] = mesh.faces[faceSplit + i] - lhCount;
  }

  const linearColors = new Float32Array(VERTEX_COUNT * 3);
  const lhColorAttr = new THREE.BufferAttribute(
    linearColors.subarray(0, lhCount * 3),
    3
  );
  const rhColorAttr = new THREE.BufferAttribute(
    linearColors.subarray(lhCount * 3, (lhCount + rhCount) * 3),
    3
  );

  const lhGeometry = new THREE.BufferGeometry();
  lhGeometry.setAttribute("position", new THREE.BufferAttribute(lhPositions, 3));
  lhGeometry.setIndex(new THREE.BufferAttribute(lhFaces, 1));
  lhGeometry.computeVertexNormals();
  lhGeometry.setAttribute("color", lhColorAttr);

  const rhGeometry = new THREE.BufferGeometry();
  rhGeometry.setAttribute("position", new THREE.BufferAttribute(rhPositions, 3));
  rhGeometry.setIndex(new THREE.BufferAttribute(rhFaces, 1));
  rhGeometry.computeVertexNormals();
  rhGeometry.setAttribute("color", rhColorAttr);

  return {
    lhCount,
    lhPositions,
    rhPositions,
    lhGeometry,
    rhGeometry,
    lhColorAttr,
    rhColorAttr,
    linearColors,
  };
}

function CorticalSurface({
  mesh,
  data,
  timesteps,
  discreteTimestepIndex,
  scale,
  openHemispheres,
  reducedMotion,
  onNanCount,
  onHoverChange,
}: CorticalSurfaceProps) {
  const { invalidate } = useThree();
  const lhMeshRef = useRef<THREE.Mesh>(null);
  const rhMeshRef = useRef<THREE.Mesh>(null);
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
  const hemiTweenRef = useRef<{
    active: boolean;
    startMs: number;
    from: number;
    to: number;
    current: number;
  }>({
    active: false,
    startMs: 0,
    from: 0,
    to: 0,
    current: 0,
  });

  const {
    lhCount,
    lhPositions,
    rhPositions,
    lhGeometry,
    rhGeometry,
    lhColorAttr,
    rhColorAttr,
    linearColors,
  } = useMemo(() => buildHemisphereGeometries(mesh), [mesh]);

  useEffect(() => {
    return () => {
      lhGeometry.dispose();
      rhGeometry.dispose();
    };
  }, [lhGeometry, rhGeometry]);

  const applyHemisphereOffset = useCallback(
    (offset: number) => {
      hemiTweenRef.current.current = offset;
      if (lhMeshRef.current) lhMeshRef.current.position.x = -offset;
      if (rhMeshRef.current) rhMeshRef.current.position.x = offset;
    },
    []
  );

  useEffect(() => {
    const target = openHemispheres ? OPEN_HEMI_OFFSET : 0;
    const tw = hemiTweenRef.current;

    if (reducedMotion) {
      tw.active = false;
      applyHemisphereOffset(target);
      invalidate();
      return;
    }

    if (Math.abs(tw.current - target) < 1e-3 && !tw.active) {
      return;
    }

    tw.active = true;
    tw.startMs = performance.now();
    tw.from = tw.current;
    tw.to = target;
    invalidate();
  }, [applyHemisphereOffset, invalidate, openHemispheres, reducedMotion]);

  useFrame(() => {
    const tw = hemiTweenRef.current;
    if (!tw.active) return;

    const elapsed = performance.now() - tw.startMs;
    const u = Math.min(1, elapsed / PRESET_TWEEN_MS);
    const ease = 1 - Math.pow(1 - u, 3);
    const offset = tw.from + (tw.to - tw.from) * ease;
    applyHemisphereOffset(offset);

    if (u >= 1) {
      tw.active = false;
    }
    invalidate();
  });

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
      lhColorAttr.needsUpdate = true;
      rhColorAttr.needsUpdate = true;
      invalidate();

      if (lastNanCountRef.current !== stats.nanCount) {
        lastNanCountRef.current = stats.nanCount;
        onNanCount(stats.nanCount);
      }
    },
    [
      data,
      invalidate,
      lhColorAttr,
      linearColors,
      onNanCount,
      reducedMotion,
      rhColorAttr,
      scale,
      timesteps,
    ]
  );

  // Paint immediately when data/scale/timesteps/reducedMotion changes, and sync at 60fps via playback store
  useEffect(() => {
    applyForTime(getTime(), true);
    return subscribe(() => {
      applyForTime(getTime(), false);
    });
  }, [applyForTime]);

  const handleHemiPointerMove = useCallback(
    (
      e: ThreeEvent<PointerEvent>,
      meshObj: THREE.Mesh | null,
      hemiPositions: Float32Array,
      vertexOffset: number,
      hemisphere: "LH" | "RH"
    ) => {
      if (!e.face || !meshObj || discreteTimestepIndex < 0) return;
      e.stopPropagation();

      const localPt = localPointRef.current.copy(e.point);
      meshObj.worldToLocal(localPt);

      const candidates = [e.face.a, e.face.b, e.face.c];
      let bestVertex = candidates[0];
      let bestDistSq = Infinity;

      for (const vIdx of candidates) {
        const base = vIdx * 3;
        const dx = hemiPositions[base] - localPt.x;
        const dy = hemiPositions[base + 1] - localPt.y;
        const dz = hemiPositions[base + 2] - localPt.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestVertex = vIdx;
        }
      }

      const globalVertex = bestVertex + vertexOffset;
      if (lastHoverIdxRef.current === globalVertex) return;
      lastHoverIdxRef.current = globalVertex;

      const value = data[discreteTimestepIndex * VERTEX_COUNT + globalVertex];
      onHoverChange({
        vertexIndex: globalVertex,
        hemisphere,
        value,
      });
    },
    [data, discreteTimestepIndex, onHoverChange]
  );

  const handlePointerOut = useCallback(() => {
    if (lastHoverIdxRef.current !== null) {
      lastHoverIdxRef.current = null;
      onHoverChange(null);
    }
  }, [onHoverChange]);

  return (
    <group rotation={MESH_ROTATION}>
      <mesh
        ref={lhMeshRef}
        geometry={lhGeometry}
        onPointerMove={(e) =>
          handleHemiPointerMove(e, lhMeshRef.current, lhPositions, 0, "LH")
        }
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          vertexColors
          roughness={0.65}
          metalness={0.03}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        ref={rhMeshRef}
        geometry={rhGeometry}
        onPointerMove={(e) =>
          handleHemiPointerMove(
            e,
            rhMeshRef.current,
            rhPositions,
            lhCount,
            "RH"
          )
        }
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          vertexColors
          roughness={0.65}
          metalness={0.03}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

interface CameraControllerProps {
  preset: BrainViewPreset;
  presetNonce: number;
  reducedMotion: boolean;
  autoOrbit: boolean;
  onUserInteract: () => void;
}

function CameraController({
  preset,
  presetNonce,
  reducedMotion,
  autoOrbit,
  onUserInteract,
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
    const handleStart = () => {
      tweenRef.current.active = false;
      onUserInteract();
    };
    controls.addEventListener("start", handleStart);
    return () => {
      controls.removeEventListener("start", handleStart);
    };
  }, [onUserInteract]);

  useEffect(() => {
    if (autoOrbit) {
      invalidate();
    }
  }, [autoOrbit, invalidate]);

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
    if (tw.active) {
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
      return;
    }

    if (autoOrbit) {
      invalidate();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      autoRotate={autoOrbit}
      autoRotateSpeed={AUTO_ORBIT_SPEED}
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
      className="block h-1.5 w-full rounded-full"
      aria-label="Signed diverging colour scale from cool negative to porcelain neutral to hot-metal positive predicted fMRI response"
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
    <div className="flex flex-col gap-1 border-t border-[var(--hairline)] pt-2 text-[11px] text-text-muted">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span className="text-[12px] text-text">
            {ts
              ? `t${ts.index} · [${fmtTime(ts.start_s)}, ${fmtTime(ts.end_s)})`
              : "timestep unavailable"}
          </span>
          {timestepMatch.clamped ? (
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] text-text">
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
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-black/50"
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[10px] text-text-muted tabular-nums">
            <span>−{limitStr}</span>
            <span>0</span>
            <span>+{limitStr}</span>
          </div>
        </div>
      </div>

      <details className="group text-[11px] text-text-muted/80">
        <summary className="cursor-pointer list-none select-none hover:text-text-muted">
          <span className="font-mono tabular-nums">
            Signed p98 (±{limitStr}) · TRIBE v2 units · 1 s interpolated
          </span>
          <span className="ml-1.5 text-text-muted/60 underline decoration-dotted underline-offset-2 group-open:hidden">
            Notes
          </span>
          <span className="ml-1.5 hidden text-text-muted/60 underline decoration-dotted underline-offset-2 group-open:inline">
            Hide notes
          </span>
        </summary>
        <div className="mt-1 space-y-0.5 leading-snug text-text-muted/80">
          <p>
            Interpolated between 1 s model timesteps (exact at bin centers) ·{" "}
            {COPY.unitText}
          </p>
          <p className="font-mono tabular-nums">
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
      className="flex h-full flex-col justify-between gap-2 px-3 py-2.5 lg:px-5 lg:py-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-xl">
          <h1 className="type-title text-text">Predicted fMRI response</h1>
          <p className="type-caption mt-0.5">{COPY.brainAlwaysOnLabel}</p>
        </div>

        <div
          className="inline-flex items-center gap-0.5 rounded-full border border-[var(--hairline)] bg-surface-1 p-0.5"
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
                className={`ui-press rounded-full px-3 py-1 text-[12px] font-medium ${
                  active
                    ? "bg-text text-bg"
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
            className="relative h-[260px] min-h-[260px] w-full flex-none overflow-hidden rounded-[10px] bg-[#040405] sm:h-[340px] sm:min-h-[340px] lg:h-[calc(100vh-355px)] lg:min-h-[320px] lg:max-h-[520px] lg:flex-1"
            style={{
              background:
                "radial-gradient(ellipse 64% 62% at 50% 48%, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.01) 46%, rgba(0, 0, 0, 0.52) 100%)",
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
              <ambientLight intensity={0.35} />
              <hemisphereLight args={["#ffffff", "#2c3038", 0.75]} />
              <directionalLight
                position={[150, 220, 190]}
                intensity={1.65}
                color="#fffdf9"
              />
              <directionalLight
                position={[-170, -40, -140]}
                intensity={0.85}
                color="#dce6f2"
              />
              <directionalLight
                position={[0, 40, 240]}
                intensity={0.45}
                color="#ffffff"
              />
              <CorticalSurface
                mesh={meshState.mesh}
                data={verticesState.data}
                timesteps={timesteps}
                discreteTimestepIndex={timestepMatch.index}
                scale={scale}
                openHemispheres={viewPreset === "open"}
                reducedMotion={reducedMotion}
                onNanCount={setNanCount}
                onHoverChange={setHoverInfo}
              />
              <CameraController
                preset={viewPreset}
                presetNonce={presetNonce}
                reducedMotion={reducedMotion}
                autoOrbit={autoOrbit}
                onUserInteract={handleUserInteract}
              />
            </Canvas>

            <div className="pointer-events-none absolute right-2 bottom-2 rounded-full border border-[var(--hairline)] bg-bg/85 px-2.5 py-0.5 font-mono text-[11px] text-text-muted tabular-nums backdrop-blur-xs">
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

  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x2c3038, 0.75);
  const directional = new THREE.DirectionalLight(0xfffdf9, 1.65);
  directional.position.set(150, 220, 190);
  const fill = new THREE.DirectionalLight(0xdce6f2, 0.85);
  fill.position.set(-170, -40, -140);
  const frontFill = new THREE.DirectionalLight(0xffffff, 0.45);
  frontFill.position.set(0, 40, 240);
  scene.add(ambient, hemi, directional, fill, frontFill);

  const srgb = new Float32Array(VERTEX_COUNT * 3);
  fillColors(data, timestepIndex, scale, srgb);
  const { lhGeometry, rhGeometry, linearColors } = buildHemisphereGeometries(mesh);
  srgbToLinear(srgb, linearColors);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.65,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  const group = new THREE.Group();
  group.rotation.set(MESH_ROTATION[0], MESH_ROTATION[1], MESH_ROTATION[2]);
  const hemiOffset = view === "open" ? OPEN_HEMI_OFFSET : 0;
  const lhMesh = new THREE.Mesh(lhGeometry, mat);
  lhMesh.position.x = -hemiOffset;
  const rhMesh = new THREE.Mesh(rhGeometry, mat);
  rhMesh.position.x = hemiOffset;
  group.add(lhMesh, rhMesh);
  scene.add(group);

  try {
    renderer.render(scene, camera);
    return canvas.toDataURL("image/png");
  } finally {
    lhGeometry.dispose();
    rhGeometry.dispose();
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
