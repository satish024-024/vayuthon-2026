export const VERTEX_COUNT = 20484;
export const LUT_SIZE = 256;
export const NEUTRAL_LUT_INDEX = 127;

/**
 * Signed diverging cortical palette on porcelain cortex:
 * cool slate-cobalt negative (#195C8A -> #4086B8) -> porcelain cortex (#EDEAE4) ->
 * TRIBE-style hot-metal positive ramp (deep crimson -> vermilion -> orange -> hot amber-gold #FFCE44).
 */
export const PALETTE = {
  neg: [25, 92, 138] as const,
  neutral: [237, 234, 228] as const,
  pos: [255, 206, 68] as const,
} as const;

type RgbStop = readonly [number, number, number];

const NEG_STOPS: readonly { t: number; rgb: RgbStop }[] = [
  { t: 0.0, rgb: PALETTE.neg },
  { t: 0.35, rgb: [64, 134, 184] },
  { t: 0.68, rgb: [138, 184, 214] },
  { t: 0.88, rgb: [206, 220, 228] },
  { t: 1.0, rgb: PALETTE.neutral },
];

const POS_STOPS: readonly { t: number; rgb: RgbStop }[] = [
  { t: 0.0, rgb: PALETTE.neutral },
  { t: 0.14, rgb: [230, 184, 172] },
  { t: 0.36, rgb: [188, 28, 36] },
  { t: 0.6, rgb: [232, 62, 34] },
  { t: 0.82, rgb: [247, 134, 26] },
  { t: 1.0, rgb: PALETTE.pos },
];

export interface ColorScale {
  limit: number;
  method: string;
}

export interface FillColorsStats {
  nanCount: number;
  clampedLow: number;
  clampedHigh: number;
}

function lerpStop(a: RgbStop, b: RgbStop, t: number): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function sampleStops(
  stops: readonly { t: number; rgb: RgbStop }[],
  t: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const cur = stops[i];
    const next = stops[i + 1];
    if (clamped <= next.t) {
      const span = next.t - cur.t;
      const localT = span > 0 ? (clamped - cur.t) / span : 0;
      return lerpStop(cur.rgb, next.rgb, localT);
    }
  }
  const last = stops[stops.length - 1].rgb;
  return [last[0], last[1], last[2]];
}

function buildColorLut(): { rgb: Uint8Array; float: Float32Array } {
  const rgb = new Uint8Array(LUT_SIZE * 3);
  const float = new Float32Array(LUT_SIZE * 3);

  for (let i = 0; i < LUT_SIZE; i++) {
    let r: number;
    let g: number;
    let b: number;

    if (i <= NEUTRAL_LUT_INDEX) {
      const t = i / NEUTRAL_LUT_INDEX;
      [r, g, b] = sampleStops(NEG_STOPS, t);
    } else {
      const t =
        (i - (NEUTRAL_LUT_INDEX + 1)) /
        (LUT_SIZE - 1 - (NEUTRAL_LUT_INDEX + 1));
      [r, g, b] = sampleStops(POS_STOPS, t);
    }

    const offset = i * 3;
    rgb[offset] = r;
    rgb[offset + 1] = g;
    rgb[offset + 2] = b;

    float[offset] = r / 255;
    float[offset + 1] = g / 255;
    float[offset + 2] = b / 255;
  }

  return { rgb, float };
}

const builtLut = buildColorLut();
export const COLOR_LUT_RGB: Uint8Array = builtLut.rgb;
export const COLOR_LUT_FLOAT: Float32Array = builtLut.float;

/**
 * Computes a symmetric diverging colour scale limit across the full vertex array
 * using the 98th percentile of |value|, with optional deterministic stride sampling.
 */
export function computeScale(
  data: Float32Array,
  maxSamples = 200_000
): ColorScale {
  if (data.length === 0) {
    return {
      limit: 0,
      method: "p98 of |value| across all timesteps (empty array)",
    };
  }

  const stride =
    maxSamples > 0 && data.length > maxSamples
      ? Math.ceil(data.length / maxSamples)
      : 1;

  const capacity = Math.ceil(data.length / stride);
  const magnitudes = new Float32Array(capacity);
  let count = 0;

  for (let i = 0; i < data.length; i += stride) {
    const v = data[i];
    if (Number.isFinite(v)) {
      magnitudes[count] = Math.abs(v);
      count++;
    }
  }

  if (count === 0) {
    return {
      limit: 0,
      method: `p98 of |value| across all timesteps (stride=${stride}, 0 finite values)`,
    };
  }

  const filled = magnitudes.subarray(0, count);
  filled.sort();

  const p98Index = Math.min(count - 1, Math.round(0.98 * (count - 1)));
  const limit = filled[p98Index];

  const samplingNote =
    stride === 1
      ? `exact, N=${count} finite values`
      : `deterministic stride=${stride}, N=${count} finite samples`;

  return {
    limit,
    method: `p98 of |value| across all timesteps (${samplingNote})`,
  };
}

/** Maps a single scalar value to a 0..255 LUT index under ±limit. */
export function valueToLutIndex(value: number, limit: number): number {
  if (!Number.isFinite(value) || limit <= 0) {
    return NEUTRAL_LUT_INDEX;
  }
  const norm = Math.max(-1, Math.min(1, value / limit));
  if (norm < 0) {
    return Math.round((1 + norm) * NEUTRAL_LUT_INDEX);
  }
  if (norm === 0) {
    return NEUTRAL_LUT_INDEX;
  }
  return (
    NEUTRAL_LUT_INDEX +
    1 +
    Math.round(norm * (LUT_SIZE - 1 - (NEUTRAL_LUT_INDEX + 1)))
  );
}

/**
 * Fills outFloat32[20484 * 3] with sRGB [0..1] vertex colours for timestepIndex,
 * mapping vertex v from data[timestepIndex * 20484 + v], clamping at ±scale.limit,
 * and mapping non-finite values to neutral while counting them.
 */
export function fillColors(
  data: Float32Array,
  timestepIndex: number,
  scale: ColorScale,
  outFloat32: Float32Array
): FillColorsStats {
  if (!Number.isInteger(timestepIndex) || timestepIndex < 0) {
    throw new Error(`Invalid timestepIndex: ${timestepIndex}`);
  }
  const rowStart = timestepIndex * VERTEX_COUNT;
  if (data.length < rowStart + VERTEX_COUNT) {
    throw new Error(
      `Data length ${data.length} is too small for timestep ${timestepIndex} (need ${rowStart + VERTEX_COUNT}).`
    );
  }
  if (outFloat32.length < VERTEX_COUNT * 3) {
    throw new Error(
      `Output Float32Array length ${outFloat32.length} is smaller than ${VERTEX_COUNT * 3}.`
    );
  }

  let nanCount = 0;
  let clampedLow = 0;
  let clampedHigh = 0;
  const limit = scale.limit;
  const lut = COLOR_LUT_FLOAT;

  for (let v = 0; v < VERTEX_COUNT; v++) {
    const val = data[rowStart + v];
    let lutIdx: number;

    if (!Number.isFinite(val)) {
      nanCount++;
      lutIdx = NEUTRAL_LUT_INDEX;
    } else if (limit <= 0) {
      lutIdx = NEUTRAL_LUT_INDEX;
    } else {
      if (val < -limit) clampedLow++;
      else if (val > limit) clampedHigh++;
      lutIdx = valueToLutIndex(val, limit);
    }

    const src = lutIdx * 3;
    const dst = v * 3;
    outFloat32[dst] = lut[src];
    outFloat32[dst + 1] = lut[src + 1];
    outFloat32[dst + 2] = lut[src + 2];
  }

  return { nanCount, clampedLow, clampedHigh };
}

/** Hermite smoothstep in [0, 1]. */
export function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Fills outFloat32[20484 * 3] with sRGB [0..1] vertex colours smoothly interpolated
 * between timestep indexA and indexB using smoothstep(alpha).
 * Produces exact timestep colours when alpha <= 0, alpha >= 1, or indexA === indexB.
 */
export function fillInterpolatedColors(
  data: Float32Array,
  indexA: number,
  indexB: number,
  alpha: number,
  scale: ColorScale,
  outFloat32: Float32Array
): FillColorsStats {
  if (indexA === indexB || alpha <= 0) {
    return fillColors(data, indexA, scale, outFloat32);
  }
  if (alpha >= 1) {
    return fillColors(data, indexB, scale, outFloat32);
  }
  if (!Number.isInteger(indexA) || indexA < 0 || !Number.isInteger(indexB) || indexB < 0) {
    throw new Error(`Invalid timestep indices: ${indexA}, ${indexB}`);
  }
  const rowA = indexA * VERTEX_COUNT;
  const rowB = indexB * VERTEX_COUNT;
  if (data.length < Math.max(rowA, rowB) + VERTEX_COUNT) {
    throw new Error(
      `Data length ${data.length} is too small for timesteps ${indexA}, ${indexB}.`
    );
  }
  if (outFloat32.length < VERTEX_COUNT * 3) {
    throw new Error(
      `Output Float32Array length ${outFloat32.length} is smaller than ${VERTEX_COUNT * 3}.`
    );
  }

  const s = smoothstep(alpha);
  const limit = scale.limit;
  const lut = COLOR_LUT_FLOAT;
  const posSpan = LUT_SIZE - 1 - (NEUTRAL_LUT_INDEX + 1);
  let nanCount = 0;
  let clampedLow = 0;
  let clampedHigh = 0;

  for (let v = 0; v < VERTEX_COUNT; v++) {
    const valA = data[rowA + v];
    const valB = data[rowB + v];
    const finA = Number.isFinite(valA);
    const finB = Number.isFinite(valB);

    let val: number;
    if (finA && finB) {
      val = valA + (valB - valA) * s;
    } else if (finA) {
      val = valA;
      nanCount++;
    } else if (finB) {
      val = valB;
      nanCount++;
    } else {
      nanCount++;
      const neutralSrc = NEUTRAL_LUT_INDEX * 3;
      const dst = v * 3;
      outFloat32[dst] = lut[neutralSrc];
      outFloat32[dst + 1] = lut[neutralSrc + 1];
      outFloat32[dst + 2] = lut[neutralSrc + 2];
      continue;
    }

    if (limit <= 0) {
      const neutralSrc = NEUTRAL_LUT_INDEX * 3;
      const dst = v * 3;
      outFloat32[dst] = lut[neutralSrc];
      outFloat32[dst + 1] = lut[neutralSrc + 1];
      outFloat32[dst + 2] = lut[neutralSrc + 2];
      continue;
    }

    if (val < -limit) clampedLow++;
    else if (val > limit) clampedHigh++;

    const norm = Math.max(-1, Math.min(1, val / limit));
    let exactIdx: number;
    if (norm < 0) {
      exactIdx = (1 + norm) * NEUTRAL_LUT_INDEX;
    } else if (norm === 0) {
      exactIdx = NEUTRAL_LUT_INDEX;
    } else {
      exactIdx = NEUTRAL_LUT_INDEX + 1 + norm * posSpan;
    }

    const lo = Math.floor(exactIdx);
    const hi = Math.min(LUT_SIZE - 1, lo + 1);
    const frac = exactIdx - lo;
    const loOff = lo * 3;
    const hiOff = hi * 3;
    const dst = v * 3;

    outFloat32[dst] = lut[loOff] + (lut[hiOff] - lut[loOff]) * frac;
    outFloat32[dst + 1] = lut[loOff + 1] + (lut[hiOff + 1] - lut[loOff + 1]) * frac;
    outFloat32[dst + 2] = lut[loOff + 2] + (lut[hiOff + 2] - lut[loOff + 2]) * frac;
  }

  return { nanCount, clampedLow, clampedHigh };
}

/**
 * Applies subtle FreeSurfer-style sulcal depth shading to sRGB vertex colours in place:
 * inactive cortex shows porcelain gyri (#EDEAE4) and darker sulci (~#9E9A94), while
 * active peaks preserve mild sulcal fold occlusion so gyri/sulci remain crisp.
 */
export function applySulcalShading(
  srgb: Float32Array,
  sulc: Float32Array,
  strength = 1.0
): void {
  const nR = PALETTE.neutral[0] / 255;
  const nG = PALETTE.neutral[1] / 255;
  const nB = PALETTE.neutral[2] / 255;
  const maxVerts = Math.min(VERTEX_COUNT, sulc.length, Math.floor(srgb.length / 3));

  for (let v = 0; v < maxVerts; v++) {
    const s = sulc[v];
    if (!Number.isFinite(s)) continue;

    // FreeSurfer sulc: positive = deep sulcus, negative = gyral crown.
    const sulcNorm = Math.max(0, Math.min(1, (s + 0.3) / 1.45));
    const baseDarken = sulcNorm * 0.34 * strength;

    const dst = v * 3;
    const r = srgb[dst];
    const g = srgb[dst + 1];
    const b = srgb[dst + 2];

    const diff = Math.max(
      Math.abs(r - nR),
      Math.abs(g - nG),
      Math.abs(b - nB)
    );
    const activity = Math.min(1, diff * 2.2);
    const mul = 1 - baseDarken * (1 - 0.58 * activity);

    srgb[dst] = r * mul;
    srgb[dst + 1] = g * mul;
    srgb[dst + 2] = b * mul;
  }
}

const scaleCache = new WeakMap<Float32Array, ColorScale>();

/** Returns cached symmetric p98 scale for a vertex Float32Array. */
export function getCachedScale(data: Float32Array): ColorScale {
  const existing = scaleCache.get(data);
  if (existing) return existing;
  const computed = computeScale(data);
  scaleCache.set(data, computed);
  return computed;
}

const SRGB_LUT_STEPS = 1024;
const SRGB_TO_LINEAR_LUT = (() => {
  const lut = new Float32Array(SRGB_LUT_STEPS + 1);
  for (let i = 0; i <= SRGB_LUT_STEPS; i++) {
    const c = i / SRGB_LUT_STEPS;
    lut[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return lut;
})();

/**
 * Converts sRGB [0..1] triplets to linear-sRGB in place for WebGL BufferAttributes
 * via a precomputed 1024-step interpolated lookup table (avoids per-vertex Math.pow).
 */
export function srgbToLinear(srcSrgb: Float32Array, dstLinear: Float32Array): void {
  const len = Math.min(srcSrgb.length, dstLinear.length);
  const lut = SRGB_TO_LINEAR_LUT;
  for (let i = 0; i < len; i++) {
    const c = srcSrgb[i];
    if (c <= 0) {
      dstLinear[i] = 0;
    } else if (c >= 1) {
      dstLinear[i] = 1;
    } else {
      const scaled = c * SRGB_LUT_STEPS;
      const idx = scaled | 0;
      const frac = scaled - idx;
      const lo = lut[idx];
      dstLinear[i] = lo + (lut[idx + 1] - lo) * frac;
    }
  }
}
