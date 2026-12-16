"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
import {
  AUTO_ORBIT_SPEED,
  MESH_ROTATION,
  OPEN_HEMI_OFFSET,
  PRESET_TWEEN_MS,
  VIEW_POSITIONS,
  buildHemisphereGeometries,
  type BrainViewPreset,
} from "@/lib/brain-geometry";
import {
  VERTEX_COUNT,
  fillInterpolatedColors,
  srgbToLinear,
  type ColorScale,
} from "@/lib/colormap";
import type { CorticalMesh } from "@/lib/mesh";
import { getTime, subscribe } from "@/lib/playback";
import { timestepAt } from "@/lib/timeline";
import type { Timestep } from "@/lib/types";

export interface HoverVertexInfo {
  vertexIndex: number;
  hemisphere: "LH" | "RH";
  value: number;
}

interface InterpolationWindow {
  indexA: number;
  indexB: number;
  alpha: number;
}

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
}: {
  mesh: CorticalMesh;
  data: Float32Array;
  timesteps: readonly Timestep[];
  discreteTimestepIndex: number;
  scale: ColorScale;
  openHemispheres: boolean;
  reducedMotion: boolean;
  onNanCount: (count: number) => void;
  onHoverChange: (info: HoverVertexInfo | null) => void;
}) {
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

  const applyHemisphereOffset = useCallback((offset: number) => {
    hemiTweenRef.current.current = offset;
    if (lhMeshRef.current) lhMeshRef.current.position.x = -offset;
    if (rhMeshRef.current) rhMeshRef.current.position.x = offset;
  }, []);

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
          roughness={0.62}
          metalness={0.02}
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
          roughness={0.62}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function CameraController({
  preset,
  presetNonce,
  reducedMotion,
  autoOrbit,
  onUserInteract,
}: {
  preset: BrainViewPreset;
  presetNonce: number;
  reducedMotion: boolean;
  autoOrbit: boolean;
  onUserInteract: () => void;
}) {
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

export interface BrainCanvasProps {
  mesh: CorticalMesh;
  data: Float32Array;
  timesteps: readonly Timestep[];
  discreteTimestepIndex: number;
  scale: ColorScale;
  viewPreset: BrainViewPreset;
  presetNonce: number;
  reducedMotion: boolean;
  autoOrbit: boolean;
  onNanCount: (count: number) => void;
  onHoverChange: (info: HoverVertexInfo | null) => void;
  onUserInteract: () => void;
  onContextLost: () => void;
}

export default function BrainCanvas({
  mesh,
  data,
  timesteps,
  discreteTimestepIndex,
  scale,
  viewPreset,
  presetNonce,
  reducedMotion,
  autoOrbit,
  onNanCount,
  onHoverChange,
  onUserInteract,
  onContextLost,
}: BrainCanvasProps) {
  const handleCanvasCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      const domEl = gl.domElement;
      if (gl.getContext().isContextLost()) {
        onContextLost();
        return;
      }
      const onLost = (event: Event) => {
        event.preventDefault();
        onContextLost();
      };
      domEl.addEventListener("webglcontextlost", onLost, false);
    },
    [onContextLost]
  );

  return (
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
      {/* Porcelain cortex studio lighting tuned for warm paper light stage */}
      <ambientLight intensity={0.48} color="#fffdf9" />
      <hemisphereLight args={["#ffffff", "#8f88a3", 0.92]} />
      <directionalLight
        position={[150, 220, 190]}
        intensity={1.38}
        color="#fffdf9"
      />
      <directionalLight
        position={[-170, -40, -140]}
        intensity={0.72}
        color="#dce9f8"
      />
      <directionalLight
        position={[0, 40, 240]}
        intensity={0.38}
        color="#ffffff"
      />
      <CorticalSurface
        mesh={mesh}
        data={data}
        timesteps={timesteps}
        discreteTimestepIndex={discreteTimestepIndex}
        scale={scale}
        openHemispheres={viewPreset === "open"}
        reducedMotion={reducedMotion}
        onNanCount={onNanCount}
        onHoverChange={onHoverChange}
      />
      <CameraController
        preset={viewPreset}
        presetNonce={presetNonce}
        reducedMotion={reducedMotion}
        autoOrbit={autoOrbit}
        onUserInteract={onUserInteract}
      />
    </Canvas>
  );
}
