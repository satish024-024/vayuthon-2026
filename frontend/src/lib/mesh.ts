export const EXPECTED_VERTICES = 20484;
export const EXPECTED_FACES = 40960;
export const EXPECTED_LH_COUNT = 10242;
export const EXPECTED_RH_COUNT = 10242;

export type CorticalSurfaceKind = "pial" | "inflated";

export class MeshLoadError extends Error {
  public readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.name = "MeshLoadError";
    this.reason = reason;
  }
}

export interface MeshMetadata {
  vertices: number;
  faces: number;
  lh_count: number;
  rh_count: number;
  positions_offset: number;
  faces_offset: number;
  source: string;
  translate_x: number;
}

export interface MeshBounds {
  min: [number, number, number];
  max: [number, number, number];
  center: [number, number, number];
  radius: number;
}

export interface CorticalMesh {
  positions: Float32Array;
  faces: Uint16Array;
  metadata: MeshMetadata;
  bounds: MeshBounds;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates mesh JSON metadata and binary buffer layout, returning typed views
 * for vertex positions and triangle indices.
 */
export function validateAndParseMesh(
  metaRaw: unknown,
  buffer: ArrayBuffer
): CorticalMesh {
  if (!isPlainObject(metaRaw)) {
    throw new MeshLoadError("Mesh metadata JSON is not an object.");
  }

  const vertices = metaRaw.vertices;
  const faces = metaRaw.faces;
  const lhCount = metaRaw.lh_count;
  const rhCount = metaRaw.rh_count;
  const positionsOffset = metaRaw.positions_offset;
  const facesOffset = metaRaw.faces_offset;
  const source = typeof metaRaw.source === "string" ? metaRaw.source : "unknown";
  const translateX =
    typeof metaRaw.translate_x === "number" ? metaRaw.translate_x : 0;

  if (vertices !== EXPECTED_VERTICES) {
    throw new MeshLoadError(
      `Expected ${EXPECTED_VERTICES} vertices, got ${String(vertices)}.`
    );
  }
  if (lhCount !== EXPECTED_LH_COUNT || rhCount !== EXPECTED_RH_COUNT) {
    throw new MeshLoadError(
      `Expected lh/rh split of ${EXPECTED_LH_COUNT}/${EXPECTED_RH_COUNT}, got ${String(lhCount)}/${String(rhCount)}.`
    );
  }
  if (lhCount + rhCount !== vertices) {
    throw new MeshLoadError(
      `Hemisphere counts (${lhCount} + ${rhCount}) do not sum to ${vertices}.`
    );
  }
  if (faces !== EXPECTED_FACES) {
    throw new MeshLoadError(
      `Expected ${EXPECTED_FACES} faces, got ${String(faces)}.`
    );
  }

  if (
    typeof positionsOffset !== "number" ||
    !Number.isInteger(positionsOffset) ||
    positionsOffset < 0 ||
    positionsOffset % 4 !== 0
  ) {
    throw new MeshLoadError(
      `Invalid positions_offset: ${String(positionsOffset)}.`
    );
  }
  if (
    typeof facesOffset !== "number" ||
    !Number.isInteger(facesOffset) ||
    facesOffset < 0 ||
    facesOffset % 2 !== 0
  ) {
    throw new MeshLoadError(`Invalid faces_offset: ${String(facesOffset)}.`);
  }

  const posBytes = vertices * 3 * Float32Array.BYTES_PER_ELEMENT;
  const faceBytes = faces * 3 * Uint16Array.BYTES_PER_ELEMENT;

  if (facesOffset < positionsOffset + posBytes) {
    throw new MeshLoadError(
      `faces_offset (${facesOffset}) overlaps positions block (ends at ${positionsOffset + posBytes}).`
    );
  }

  const expectedByteLength = facesOffset + faceBytes;
  if (buffer.byteLength !== expectedByteLength) {
    throw new MeshLoadError(
      `Mesh binary byteLength mismatch: expected ${expectedByteLength} bytes, got ${buffer.byteLength}.`
    );
  }

  const positions = new Float32Array(buffer, positionsOffset, vertices * 3);
  const faceIndices = new Uint16Array(buffer, facesOffset, faces * 3);

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new MeshLoadError(
        `Non-finite vertex coordinate at vertex ${i / 3}.`
      );
    }
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
  }

  for (let i = 0; i < faceIndices.length; i++) {
    if (faceIndices[i] >= vertices) {
      throw new MeshLoadError(
        `Face index out of bounds at element ${i}: ${faceIndices[i]} >= ${vertices}.`
      );
    }
  }

  const center: [number, number, number] = [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
  ];
  const dx = max[0] - center[0];
  const dy = max[1] - center[1];
  const dz = max[2] - center[2];
  const radius = Math.sqrt(dx * dx + dy * dy + dz * dz);

  return {
    positions,
    faces: faceIndices,
    metadata: {
      vertices,
      faces,
      lh_count: lhCount,
      rh_count: rhCount,
      positions_offset: positionsOffset,
      faces_offset: facesOffset,
      source,
      translate_x: translateX,
    },
    bounds: { min, max, center, radius },
  };
}

const meshCache = new Map<string, Promise<CorticalMesh>>();
const sulcCache = new Map<string, Promise<Float32Array | null>>();

/**
 * Fetches and validates an fsaverage5 mesh asset ("pial" or "inflated") from public/mesh.
 * Caches successful loads per basePath + surface; failed loads clear the cache entry.
 */
export function loadCorticalMesh(
  surface: CorticalSurfaceKind = "pial",
  basePath = "/mesh"
): Promise<CorticalMesh> {
  const key = `${basePath}:${surface}`;
  const existing = meshCache.get(key);
  if (existing) return existing;

  const stem = surface === "inflated" ? "fsaverage5_inflated" : "fsaverage5_pial";

  const promise = (async () => {
    try {
      const [metaRes, binRes] = await Promise.all([
        fetch(`${basePath}/${stem}.json`, { cache: "force-cache" }),
        fetch(`${basePath}/${stem}.bin`, { cache: "force-cache" }),
      ]);

      if (!metaRes.ok) {
        throw new MeshLoadError(
          `HTTP ${metaRes.status} loading ${stem}.json`
        );
      }
      if (!binRes.ok) {
        throw new MeshLoadError(
          `HTTP ${binRes.status} loading ${stem}.bin`
        );
      }

      const [metaJson, binBuf] = await Promise.all([
        metaRes.json() as Promise<unknown>,
        binRes.arrayBuffer(),
      ]);

      return validateAndParseMesh(metaJson, binBuf);
    } catch (err) {
      meshCache.delete(key);
      if (err instanceof MeshLoadError) {
        throw err;
      }
      const message =
        err instanceof Error ? err.message : "Unknown error loading mesh";
      throw new MeshLoadError(message);
    }
  })();

  meshCache.set(key, promise);
  return promise;
}

/**
 * Optionally fetches fsaverage5 sulcal depth (20484 float32s, lh then rh) for
 * anatomical gyri/sulci shading. Returns null gracefully if unavailable.
 */
export function loadSulcalDepth(
  basePath = "/mesh"
): Promise<Float32Array | null> {
  const existing = sulcCache.get(basePath);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`${basePath}/fsaverage5_sulc.bin`, {
        cache: "force-cache",
      });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength !== EXPECTED_VERTICES * Float32Array.BYTES_PER_ELEMENT) {
        return null;
      }
      return new Float32Array(buf);
    } catch {
      return null;
    }
  })();

  sulcCache.set(basePath, promise);
  return promise;
}

/** Clears the cached cortical meshes (useful in tests). */
export function clearMeshCache(): void {
  meshCache.clear();
  sulcCache.clear();
}
