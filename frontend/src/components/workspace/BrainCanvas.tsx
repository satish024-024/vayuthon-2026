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
  PRESET_TWEEN_MS,
  SURFACE_MORPH_MS,
  buildMorphableHemisphereGeometries,
  getOpenHemiOffset,
  getOrComputeMeshBuffers,
  getViewPosition,
  type BrainViewPreset,
} from "@/lib/brain-geometry";
import {
  VERTEX_COUNT,
  applySulcalShading,
  fillInterpolatedColors,
  srgbToLinear,
  type ColorScale,
} from "@/lib/colormap";
import type { CorticalMesh, CorticalSurfaceKind } from "@/lib/mesh";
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

function blendVertexArrays(
  aPos: Float32Array,
  bPos: Float32Array,
  outPos: Float32Array,
  aNorm: Float32Array,
  bNorm: Float32Array,
  outNorm: Float32Array,
  t: number
) {
  const inv = 1 - t;
  const len = outPos.length;
  for (let i = 0; i < len; i += 3) {
    outPos[i] = aPos[i] * inv + bPos[i] * t;
    outPos[i + 1] = aPos[i + 1] * inv + bPos[i + 1] * t;
    outPos[i + 2] = aPos[i + 2] * inv + bPos[i + 2] * t;

    const nx = aNorm[i] * inv + bNorm[i] * t;
    const ny = aNorm[i + 1] * inv + bNorm[i + 1] * t;
    const nz = aNorm[i + 2] * inv + bNorm[i + 2] * t;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    outNorm[i] = nx / nLen;
    outNorm[i + 1] = ny / nLen;
    outNorm[i + 2] = nz / nLen;
  }
}

function CorticalSurface({
  pialMesh,
  inflatedMesh,
  sulc,
  surface,
  data,
  timesteps,
  discreteTimestepIndex,
  scale,
  openHemispheres,
  reducedMotion,
  onNanCount,
  onHoverChange,
}: {
  pialMesh: CorticalMesh;
  inflatedMesh: CorticalMesh | null;
  sulc: Float32Array | null;
  surface: CorticalSurfaceKind;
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
  const morphTweenRef = useRef<{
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
    pialBuf,
    lhPos,
    rhPos,
    lhNorm,
    rhNorm,
    lhPosAttr,
    rhPosAttr,
    lhNormAttr,
    rhNormAttr,
    lhGeometry,
    rhGeometry,
    lhColorAttr,
    rhColorAttr,
    linearColors,
  } = useMemo(() => buildMorphableHemisphereGeometries(pialMesh), [pialMesh]);

  const inflatedBuf = useMemo(
    () => (inflatedMesh ? getOrComputeMeshBuffers(inflatedMesh) : null),
    [inflatedMesh]
  );

  useEffect(() => {
    return () => {
      lhGeometry.dispose();
      rhGeometry.dispose();
    };
  }, [lhGeometry, rhGeometry]);

  const applyMorph = useCallback(
    (morphFactor: number) => {
      morphTweenRef.current.current = morphFactor;
      if (!inflatedBuf || morphFactor <= 0.0001) {
        lhPos.set(pialBuf.lhPositions);
        rhPos.set(pialBuf.rhPositions);
        lhNorm.set(pialBuf.lhNormals);
        rhNorm.set(pialBuf.rhNormals);
      } else if (morphFactor >= 0.9999) {
        lhPos.set(inflatedBuf.lhPositions);
        rhPos.set(inflatedBuf.rhPositions);
        lhNorm.set(inflatedBuf.lhNormals);
        rhNorm.set(inflatedBuf.rhNormals);
      } else {
        blendVertexArrays(
          pialBuf.lhPositions,
          inflatedBuf.lhPositions,
          lhPos,
          pialBuf.lhNormals,
          inflatedBuf.lhNormals,
          lhNorm,
          morphFactor
        );
        blendVertexArrays(
          pialBuf.rhPositions,
          inflatedBuf.rhPositions,
          rhPos,
          pialBuf.rhNormals,
          inflatedBuf.rhNormals,
          rhNorm,
          morphFactor
        );
      }
      lhPosAttr.needsUpdate = true;
      rhPosAttr.needsUpdate = true;
      lhNormAttr.needsUpdate = true;
      rhNormAttr.needsUpdate = true;
    },
    [
      inflatedBuf,
      lhNorm,
      lhNormAttr,
      lhPos,
      lhPosAttr,
      pialBuf,
      rhNorm,
      rhNormAttr,
      rhPos,
      rhPosAttr,
    ]
  );

  useEffect(() => {
    const target = surface === "inflated" && inflatedBuf ? 1 : 0;
    const tw = morphTweenRef.current;

    if (reducedMotion) {
      tw.active = false;
      applyMorph(target);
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
  }, [applyMorph, inflatedBuf, invalidate, reducedMotion, surface]);

  const applyHemisphereOffset = useCallback((offset: number) => {
    hemiTweenRef.current.current = offset;
    if (lhMeshRef.current) lhMeshRef.current.position.x = -offset;
    if (rhMeshRef.current) rhMeshRef.current.position.x = offset;
  }, []);

  useEffect(() => {
    const target = openHemispheres ? getOpenHemiOffset(surface) : 0;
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
  }, [applyHemisphereOffset, invalidate, openHemispheres, reducedMotion, surface]);

  useFrame(() => {
    let anyActive = false;

    const hemiTw = hemiTweenRef.current;
    if (hemiTw.active) {
      const elapsed = performance.now() - hemiTw.startMs;
      const u = Math.min(1, elapsed / PRESET_TWEEN_MS);
      const ease = 1 - Math.pow(1 - u, 3);
      applyHemisphereOffset(hemiTw.from + (hemiTw.to - hemiTw.from) * ease);
      if (u >= 1) hemiTw.active = false;
      anyActive = true;
    }

    const morphTw = morphTweenRef.current;
    if (morphTw.active) {
      const elapsed = performance.now() - morphTw.startMs;
      const u = Math.min(1, elapsed / SURFACE_MORPH_MS);
      const ease = 1 - Math.pow(1 - u, 3);
      applyMorph(morphTw.from + (morphTw.to - morphTw.from) * ease);
      if (u >= 1) morphTw.active = false;
      anyActive = true;
    }

    if (anyActive) {
      invalidate();
    }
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
      if (sulc) {
        applySulcalShading(srgbScratchRef.current, sulc);
      }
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
      sulc,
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
        frustumCulled={false}
        onPointerMove={(e) =>
          handleHemiPointerMove(e, lhMeshRef.current, lhPos, 0, "LH")
        }
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          vertexColors
          roughness={0.42}
          metalness={0.06}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        ref={rhMeshRef}
        geometry={rhGeometry}
        frustumCulled={false}
        onPointerMove={(e) =>
          handleHemiPointerMove(e, rhMeshRef.current, rhPos, lhCount, "RH")
        }
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          vertexColors
          roughness={0.42}
          metalness={0.06}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function CameraController({
  preset,
  surface,
  presetNonce,
  reducedMotion,
  autoOrbit,
  onUserInteract,
}: {
  preset: BrainViewPreset;
  surface: CorticalSurfaceKind;
  presetNonce: number;
  reducedMotion: boolean;
  autoOrbit: boolean;
  onUserInteract: () => void;
}) {
  const { camera, invalidate } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const mountedRef = useRef(false);
  const orbitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFrameMsRef = useRef<number>(0);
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
      lastFrameMsRef.current = performance.now();
      invalidate();
    }
    return () => {
      if (orbitTimerRef.current !== null) {
        clearTimeout(orbitTimerRef.current);
        orbitTimerRef.current = null;
      }
    };
  }, [autoOrbit, invalidate]);

  useEffect(() => {
    const pos = getViewPosition(preset, surface);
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
  }, [camera, invalidate, preset, presetNonce, reducedMotion, surface]);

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
      const now = performance.now();
      const dt = now - lastFrameMsRef.current;
      lastFrameMsRef.current = now;
      // Full 60fps on hardware GPUs; yield briefly on slow/software renderers so UI stays responsive
      if (dt > 34) {
        if (orbitTimerRef.current === null) {
          orbitTimerRef.current = setTimeout(() => {
            orbitTimerRef.current = null;
            invalidate();
          }, 28);
        }
      } else {
        invalidate();
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      autoRotate={autoOrbit}
      autoRotateSpeed={AUTO_ORBIT_SPEED}
      enablePan={false}
      minDistance={125}
      maxDistance={560}
    />
  );
}

export interface BrainCanvasProps {
  pialMesh: CorticalMesh;
  inflatedMesh: CorticalMesh | null;
  sulc: Float32Array | null;
  surface: CorticalSurfaceKind;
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

function CanvasLifecycle({
  onContextLost,
}: {
  onContextLost: () => void;
}) {
  const { gl } = useThree();
  useEffect(() => {
    const domEl = gl.domElement;
    if (gl.getContext().isContextLost()) {
      onContextLost();
    }
    const onLost = (event: Event) => {
      event.preventDefault();
      onContextLost();
    };
    domEl.addEventListener("webglcontextlost", onLost, false);
    return () => {
      domEl.removeEventListener("webglcontextlost", onLost, false);
      gl.dispose();
    };
  }, [gl, onContextLost]);
  return null;
}

export default function BrainCanvas({
  pialMesh,
  inflatedMesh,
  sulc,
  surface,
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
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: THREE.NoToneMapping,
      }}
      onCreated={({ gl }) => {
        gl.setClearColor(0xf5efe5, 0);
      }}
      camera={{
        fov: 38,
        near: 1,
        far: 2000,
        position: getViewPosition("left", "pial"),
      }}
    >
      <CanvasLifecycle onContextLost={onContextLost} />
      {/* 3-point soft studio rig for sculptural gyri/sulci on porcelain cortex */}
      <ambientLight intensity={0.26} color="#fffdf9" />
      <hemisphereLight args={["#ffffff", "#8b8696", 0.52]} />
      <directionalLight
        position={[140, 210, 175]}
        intensity={1.45}
        color="#fffdf8"
      />
      <directionalLight
        position={[-185, 25, -110]}
        intensity={0.55}
        color="#e3ecf7"
      />
      <directionalLight
        position={[-40, 155, -220]}
        intensity={0.72}
        color="#ffffff"
      />
      <directionalLight
        position={[0, -140, 140]}
        intensity={0.22}
        color="#f7f3eb"
      />
      <CorticalSurface
        pialMesh={pialMesh}
        inflatedMesh={inflatedMesh}
        sulc={sulc}
        surface={surface}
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
        surface={surface}
        presetNonce={presetNonce}
        reducedMotion={reducedMotion}
        autoOrbit={autoOrbit}
        onUserInteract={onUserInteract}
      />
    </Canvas>
  );
}
