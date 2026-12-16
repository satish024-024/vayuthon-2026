export const VERTEX_COUNT = 20484;
export const LUT_SIZE = 256;
export const NEUTRAL_LUT_INDEX = 127;

/**
 * Diverging palette endpoints matching design tokens:
 * negative (#3F6E8C) -> neutral (#2A3035) -> positive (#E8A33D).
 */
export const PALETTE = {
  neg: [63, 110, 140] as const,
  neutral: [42, 48, 53] as const,
  pos: [232, 163, 61] as const,
} as const;

export interface ColorScale {
  limit: number;
  method: string;
}

export interface FillColorsStats {
  nanCount: number;
  clampedLow: number;
  clampedHigh: number;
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
      r = Math.round(PALETTE.neg[0] + (PALETTE.neutral[0] - PALETTE.neg[0]) * t);
      g = Math.round(PALETTE.neg[1] + (PALETTE.neutral[1] - PALETTE.neg[1]) * t);
      b = Math.round(PALETTE.neg[2] + (PALETTE.neutral[2] - PALETTE.neg[2]) * t);
    } else {
      const t = (i - (NEUTRAL_LUT_INDEX + 1)) / (LUT_SIZE - 1 - (NEUTRAL_LUT_INDEX + 1));
      r = Math.round(PALETTE.neutral[0] + (PALETTE.pos[0] - PALETTE.neutral[0]) * t);
      g = Math.round(PALETTE.neutral[1] + (PALETTE.pos[1] - PALETTE.neutral[1]) * t);
      b = Math.round(PALETTE.neutral[2] + (PALETTE.pos[2] - PALETTE.neutral[2]) * t);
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

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Converts sRGB [0..1] triplets to linear-sRGB in place for WebGL BufferAttributes.
 */
export function srgbToLinear(srcSrgb: Float32Array, dstLinear: Float32Array): void {
  const len = Math.min(srcSrgb.length, dstLinear.length);
  for (let i = 0; i < len; i++) {
    dstLinear[i] = srgbChannelToLinear(srcSrgb[i]);
  }
}
