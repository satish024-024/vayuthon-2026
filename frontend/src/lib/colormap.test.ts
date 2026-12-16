import { describe, expect, it } from "vitest";
import {
  COLOR_LUT_FLOAT,
  COLOR_LUT_RGB,
  LUT_SIZE,
  NEUTRAL_LUT_INDEX,
  PALETTE,
  VERTEX_COUNT,
  computeScale,
  fillColors,
} from "./colormap";

function expectRgbClose(
  out: Float32Array,
  vertexIdx: number,
  expectedRgb: readonly [number, number, number]
) {
  const offset = vertexIdx * 3;
  expect(out[offset]).toBeCloseTo(expectedRgb[0] / 255, 5);
  expect(out[offset + 1]).toBeCloseTo(expectedRgb[1] / 255, 5);
  expect(out[offset + 2]).toBeCloseTo(expectedRgb[2] / 255, 5);
}

describe("COLOR_LUT", () => {
  it("has 256 steps and exact palette endpoints and midpoint", () => {
    expect(COLOR_LUT_RGB.length).toBe(LUT_SIZE * 3);
    expect(COLOR_LUT_FLOAT.length).toBe(LUT_SIZE * 3);

    // Index 0 -> #3F6E8C
    expect([COLOR_LUT_RGB[0], COLOR_LUT_RGB[1], COLOR_LUT_RGB[2]]).toEqual([
      ...PALETTE.neg,
    ]);

    // Neutral indices (127 & 128) -> #2A3035
    const midA = NEUTRAL_LUT_INDEX * 3;
    const midB = (NEUTRAL_LUT_INDEX + 1) * 3;
    expect([
      COLOR_LUT_RGB[midA],
      COLOR_LUT_RGB[midA + 1],
      COLOR_LUT_RGB[midA + 2],
    ]).toEqual([...PALETTE.neutral]);
    expect([
      COLOR_LUT_RGB[midB],
      COLOR_LUT_RGB[midB + 1],
      COLOR_LUT_RGB[midB + 2],
    ]).toEqual([...PALETTE.neutral]);

    // Index 255 -> #E8A33D
    const last = (LUT_SIZE - 1) * 3;
    expect([
      COLOR_LUT_RGB[last],
      COLOR_LUT_RGB[last + 1],
      COLOR_LUT_RGB[last + 2],
    ]).toEqual([...PALETTE.pos]);
  });
});

describe("computeScale", () => {
  it("computes exact p98 of |value| over positive and negative values", () => {
    const data = new Float32Array(100);
    for (let i = 0; i < 100; i++) {
      // Alternating sign from 1..100
      const mag = i + 1;
      data[i] = i % 2 === 0 ? mag : -mag;
    }
    const scale = computeScale(data, 1000);
    // 0.98 * 99 = 97.02 -> index 97 -> magnitude 98
    expect(scale.limit).toBe(98);
    expect(scale.method).toContain("p98");
    expect(scale.method).toContain("|value|");
    expect(scale.method).toContain("exact");
  });

  it("supports deterministic stride sampling and states it in method", () => {
    const data = new Float32Array(1000);
    for (let i = 0; i < data.length; i++) {
      data[i] = (i % 50) * 0.1;
    }
    const scaleA = computeScale(data, 100);
    const scaleB = computeScale(data, 100);
    expect(scaleA.limit).toBe(scaleB.limit);
    expect(scaleA.limit).toBeGreaterThan(0);
    expect(scaleA.method).toContain("stride=10");
  });

  it("ignores non-finite values and handles all-NaN arrays", () => {
    const data = new Float32Array([NaN, Infinity, -Infinity, 0.5, -2.0]);
    const scale = computeScale(data, 100);
    expect(scale.limit).toBe(2.0);

    const allNan = new Float32Array([NaN, Infinity]);
    const nanScale = computeScale(allNan, 100);
    expect(nanScale.limit).toBe(0);
  });
});

describe("fillColors", () => {
  it("maps 0 -> neutral, +limit -> amber, -limit -> blue-grey, and clamps beyond ±limit", () => {
    const data = new Float32Array(VERTEX_COUNT);
    const limit = 2.5;
    data[0] = 0;
    data[1] = limit;
    data[2] = -limit;
    data[3] = limit * 4;
    data[4] = -limit * 4;

    const out = new Float32Array(VERTEX_COUNT * 3);
    const stats = fillColors(data, 0, { limit, method: "test" }, out);

    expectRgbClose(out, 0, PALETTE.neutral);
    expectRgbClose(out, 1, PALETTE.pos);
    expectRgbClose(out, 2, PALETTE.neg);
    expectRgbClose(out, 3, PALETTE.pos);
    expectRgbClose(out, 4, PALETTE.neg);
    expect(stats.nanCount).toBe(0);
    expect(stats.clampedHigh).toBe(1);
    expect(stats.clampedLow).toBe(1);
  });

  it("maps NaN and Infinity to neutral and counts them", () => {
    const data = new Float32Array(VERTEX_COUNT);
    data[10] = NaN;
    data[11] = Infinity;
    data[12] = -Infinity;

    const out = new Float32Array(VERTEX_COUNT * 3);
    const stats = fillColors(data, 0, { limit: 1.0, method: "test" }, out);

    expect(stats.nanCount).toBe(3);
    expectRgbClose(out, 10, PALETTE.neutral);
    expectRgbClose(out, 11, PALETTE.neutral);
    expectRgbClose(out, 12, PALETTE.neutral);
  });

  it("addresses vertex v at timestep i via data[i * 20484 + v]", () => {
    const timesteps = 4;
    const data = new Float32Array(timesteps * VERTEX_COUNT);
    const targetTimestep = 2;
    const targetVertex = 13579;
    const limit = 3.0;

    // Fill all rows with -limit so only the target vertex stands out
    data.fill(-limit);
    // Set same vertex in other timesteps to 0, and in target timestep to +limit
    data[0 * VERTEX_COUNT + targetVertex] = 0;
    data[1 * VERTEX_COUNT + targetVertex] = 0;
    data[targetTimestep * VERTEX_COUNT + targetVertex] = limit;
    data[3 * VERTEX_COUNT + targetVertex] = 0;

    const out = new Float32Array(VERTEX_COUNT * 3);
    fillColors(data, targetTimestep, { limit, method: "test" }, out);

    expectRgbClose(out, targetVertex, PALETTE.pos);
    expectRgbClose(out, targetVertex - 1, PALETTE.neg);
    expectRgbClose(out, targetVertex + 1, PALETTE.neg);
  });

  it("throws on out-of-range timestep or undersized output buffer", () => {
    const data = new Float32Array(VERTEX_COUNT);
    const out = new Float32Array(VERTEX_COUNT * 3);

    expect(() =>
      fillColors(data, 1, { limit: 1, method: "test" }, out)
    ).toThrow();
    expect(() =>
      fillColors(data, -1, { limit: 1, method: "test" }, out)
    ).toThrow();
    expect(() =>
      fillColors(data, 0, { limit: 1, method: "test" }, new Float32Array(100))
    ).toThrow();
  });
});
