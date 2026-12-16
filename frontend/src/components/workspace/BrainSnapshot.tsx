"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  MESH_ROTATION,
  OPEN_HEMI_OFFSET,
  SNAPSHOT_VIEW_POSITIONS,
  buildHemisphereGeometries,
  detectWebGLSupport,
  normalizeViewPreset,
  type BrainViewPreset,
} from "@/lib/brain-geometry";
import {
  VERTEX_COUNT,
  applySulcalShading,
  fillColors,
  getCachedScale,
  srgbToLinear,
  type ColorScale,
} from "@/lib/colormap";
import { COPY } from "@/lib/copy";
import { useJob, useVertices } from "@/lib/job-context";
import {
  MeshLoadError,
  loadCorticalMesh,
  loadSulcalDepth,
  type CorticalMesh,
} from "@/lib/mesh";
import { fmtTime } from "@/lib/timeline";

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
  sulc: Float32Array | null,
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
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 2000);
  const pos = SNAPSHOT_VIEW_POSITIONS[view];
  camera.position.set(pos[0], pos[1], pos[2]);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);

  // 3-point studio lighting for pial porcelain cortex
  const ambient = new THREE.AmbientLight(0xfffdf9, 0.26);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8b8696, 0.52);
  const key = new THREE.DirectionalLight(0xfffdf8, 1.45);
  key.position.set(140, 210, 175);
  const fill = new THREE.DirectionalLight(0xe3ecf7, 0.55);
  fill.position.set(-185, 25, -110);
  const rim = new THREE.DirectionalLight(0xffffff, 0.72);
  rim.position.set(-40, 155, -220);
  const bounce = new THREE.DirectionalLight(0xf7f3eb, 0.22);
  bounce.position.set(0, -140, 140);
  scene.add(ambient, hemi, key, fill, rim, bounce);

  const srgb = new Float32Array(VERTEX_COUNT * 3);
  fillColors(data, timestepIndex, scale, srgb);
  if (sulc) {
    applySulcalShading(srgb, sulc);
  }
  const { lhGeometry, rhGeometry, linearColors } = buildHemisphereGeometries(mesh);
  srgbToLinear(srgb, linearColors);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.06,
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
      const [mesh, sulc] = await Promise.all([
        loadCorticalMesh("pial"),
        loadSulcalDepth(),
      ]);
      if (cancelled) return;
      const url = renderSnapshotToDataUrl(
        mesh,
        sulc,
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
        className="flex items-center justify-center rounded-[12px] border border-[var(--hairline)] bg-surface-2/60 text-[12px] text-text-muted"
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
      className="block h-auto max-w-full rounded-[12px] bg-transparent"
    />
  );
}
