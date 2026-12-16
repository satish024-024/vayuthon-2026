import * as THREE from "three";
import { VERTEX_COUNT } from "./colormap";
import type { CorticalMesh, CorticalSurfaceKind } from "./mesh";

export type BrainViewPreset = "left" | "right" | "top" | "front" | "open";

export const VIEW_LABELS: Record<BrainViewPreset, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  front: "Front",
  open: "Open",
};

export const SURFACE_LABELS: Record<CorticalSurfaceKind, string> = {
  pial: "Pial",
  inflated: "Inflated",
};

/** Camera positions tuned for anatomical pial fsaverage5 so the brain fills the hero stage. */
export const PIAL_VIEW_POSITIONS: Record<
  BrainViewPreset,
  [number, number, number]
> = {
  left: [-232, 14, 0],
  right: [232, 14, 0],
  top: [0, 238, 0.1],
  front: [0, 10, -238],
  open: [0, 205, -205],
};

/** Camera positions scaled for the larger inflated surface. */
export const INFLATED_VIEW_POSITIONS: Record<
  BrainViewPreset,
  [number, number, number]
> = {
  left: [-288, 16, 0],
  right: [288, 16, 0],
  top: [0, 294, 0.1],
  front: [0, 12, -294],
  open: [0, 272, -256],
};

/** Backwards-compatible alias pointing to default pial view positions. */
export const VIEW_POSITIONS = PIAL_VIEW_POSITIONS;

export const SNAPSHOT_VIEW_POSITIONS: Record<
  BrainViewPreset,
  [number, number, number]
> = {
  left: [-258, 14, 0],
  right: [258, 14, 0],
  top: [0, 264, 0.1],
  front: [0, 10, -264],
  open: [0, 224, -220],
};

export function getViewPosition(
  preset: BrainViewPreset,
  surface: CorticalSurfaceKind
): [number, number, number] {
  return surface === "inflated"
    ? INFLATED_VIEW_POSITIONS[preset]
    : PIAL_VIEW_POSITIONS[preset];
}

export function getOpenHemiOffset(surface: CorticalSurfaceKind): number {
  return surface === "inflated" ? 48 : 34;
}

export const MESH_ROTATION: [number, number, number] = [-Math.PI / 2, 0, 0];
export const OPEN_HEMI_OFFSET = 34;
export const PRESET_TWEEN_MS = 600;
export const SURFACE_MORPH_MS = 600;
export const AUTO_ORBIT_SPEED = 0.55;

export function detectWebGLSupport(): boolean {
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

export function formatScaleValue(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 100) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(1);
  if (abs >= 1) return value.toFixed(2);
  return value.toFixed(3);
}

export function normalizeViewPreset(view?: string): BrainViewPreset {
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

export interface CachedNormals {
  lhPositions: Float32Array;
  rhPositions: Float32Array;
  lhFaces: Uint16Array;
  rhFaces: Uint16Array;
  lhNormals: Float32Array;
  rhNormals: Float32Array;
}

const normalsCache = new WeakMap<CorticalMesh, CachedNormals>();

export function getOrComputeMeshBuffers(mesh: CorticalMesh): CachedNormals {
  const existing = normalsCache.get(mesh);
  if (existing) return existing;

  const lhCount = mesh.metadata.lh_count;
  const halfFaces = Math.floor(mesh.metadata.faces / 2);
  const faceSplit = halfFaces * 3;

  const lhPositions = mesh.positions.subarray(0, lhCount * 3);
  const rhPositions = mesh.positions.subarray(lhCount * 3);
  const lhFaces = mesh.faces.subarray(0, faceSplit);

  const rhFaces = new Uint16Array(mesh.faces.length - faceSplit);
  for (let i = 0; i < rhFaces.length; i++) {
    rhFaces[i] = mesh.faces[faceSplit + i] - lhCount;
  }

  const tmpLh = new THREE.BufferGeometry();
  tmpLh.setAttribute("position", new THREE.BufferAttribute(lhPositions, 3));
  tmpLh.setIndex(new THREE.BufferAttribute(lhFaces, 1));
  tmpLh.computeVertexNormals();
  const lhNormals = new Float32Array(
    (tmpLh.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array
  );
  tmpLh.dispose();

  const tmpRh = new THREE.BufferGeometry();
  tmpRh.setAttribute("position", new THREE.BufferAttribute(rhPositions, 3));
  tmpRh.setIndex(new THREE.BufferAttribute(rhFaces, 1));
  tmpRh.computeVertexNormals();
  const rhNormals = new Float32Array(
    (tmpRh.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array
  );
  tmpRh.dispose();

  const cached: CachedNormals = {
    lhPositions,
    rhPositions,
    lhFaces,
    rhFaces,
    lhNormals,
    rhNormals,
  };
  normalsCache.set(mesh, cached);
  return cached;
}

/** Builds static LH and RH Three.js BufferGeometries sharing precomputed normals. */
export function buildHemisphereGeometries(mesh: CorticalMesh) {
  const lhCount = mesh.metadata.lh_count;
  const rhCount = mesh.metadata.rh_count;
  const cached = getOrComputeMeshBuffers(mesh);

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
  lhGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(cached.lhPositions, 3)
  );
  lhGeometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(cached.lhNormals, 3)
  );
  lhGeometry.setIndex(new THREE.BufferAttribute(cached.lhFaces, 1));
  lhGeometry.setAttribute("color", lhColorAttr);

  const rhGeometry = new THREE.BufferGeometry();
  rhGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(cached.rhPositions, 3)
  );
  rhGeometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(cached.rhNormals, 3)
  );
  rhGeometry.setIndex(new THREE.BufferAttribute(cached.rhFaces, 1));
  rhGeometry.setAttribute("color", rhColorAttr);

  return {
    lhCount,
    lhPositions: cached.lhPositions,
    rhPositions: cached.rhPositions,
    lhGeometry,
    rhGeometry,
    lhColorAttr,
    rhColorAttr,
    linearColors,
  };
}

/**
 * Builds mutable LH and RH BufferGeometries suitable for smooth 60fps morphing
 * between pial (t=0) and inflated (t=1) surfaces sharing identical topology.
 */
export function buildMorphableHemisphereGeometries(pialMesh: CorticalMesh) {
  const lhCount = pialMesh.metadata.lh_count;
  const rhCount = pialMesh.metadata.rh_count;
  const pialBuf = getOrComputeMeshBuffers(pialMesh);

  const lhPos = new Float32Array(pialBuf.lhPositions);
  const rhPos = new Float32Array(pialBuf.rhPositions);
  const lhNorm = new Float32Array(pialBuf.lhNormals);
  const rhNorm = new Float32Array(pialBuf.rhNormals);

  const lhPosAttr = new THREE.BufferAttribute(lhPos, 3);
  const rhPosAttr = new THREE.BufferAttribute(rhPos, 3);
  const lhNormAttr = new THREE.BufferAttribute(lhNorm, 3);
  const rhNormAttr = new THREE.BufferAttribute(rhNorm, 3);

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
  lhGeometry.setAttribute("position", lhPosAttr);
  lhGeometry.setAttribute("normal", lhNormAttr);
  lhGeometry.setIndex(new THREE.BufferAttribute(pialBuf.lhFaces, 1));
  lhGeometry.setAttribute("color", lhColorAttr);

  const rhGeometry = new THREE.BufferGeometry();
  rhGeometry.setAttribute("position", rhPosAttr);
  rhGeometry.setAttribute("normal", rhNormAttr);
  rhGeometry.setIndex(new THREE.BufferAttribute(pialBuf.rhFaces, 1));
  rhGeometry.setAttribute("color", rhColorAttr);

  return {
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
  };
}
