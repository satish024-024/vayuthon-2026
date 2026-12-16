import { describe, expect, it } from "vitest";
import exampleAnalysis from "../../fixtures/example_analysis.json";
import { fmtTime, recsAt, shotAt, timestepAt, xScale } from "./timeline";
import type { Analysis, Shot, Timestep } from "./types";

const analysis = exampleAnalysis as unknown as Analysis;

describe("timestepAt", () => {
  const uniform: Timestep[] = [
    { index: 0, start_s: 0, end_s: 2 },
    { index: 1, start_s: 2, end_s: 4 },
    { index: 2, start_s: 4, end_s: 6 },
  ];

  const nonUniform: Timestep[] = [
    { index: 0, start_s: 1.0, end_s: 2.5 },
    { index: 1, start_s: 2.5, end_s: 5.0 },
    { index: 2, start_s: 6.0, end_s: 8.5 },
  ];

  it("handles t=0", () => {
    expect(timestepAt(uniform, 0)).toEqual({ index: 0, clamped: null });
  });

  it("handles mid-interval", () => {
    expect(timestepAt(uniform, 3.1)).toEqual({ index: 1, clamped: null });
  });

  it("treats end_s as exclusive at exact boundary", () => {
    expect(timestepAt(uniform, 2)).toEqual({ index: 1, clamped: null });
    expect(timestepAt(uniform, 4)).toEqual({ index: 2, clamped: null });
  });

  it("clamps to end when t >= last end_s", () => {
    expect(timestepAt(uniform, 6)).toEqual({ index: 2, clamped: "end" });
    expect(timestepAt(uniform, 12.5)).toEqual({ index: 2, clamped: "end" });
  });

  it("clamps to start when t < first start_s", () => {
    expect(timestepAt(nonUniform, 0.2)).toEqual({ index: 0, clamped: "start" });
    expect(timestepAt(uniform, -1)).toEqual({ index: 0, clamped: "start" });
  });

  it("handles non-uniform steps and gaps", () => {
    expect(timestepAt(nonUniform, 2.5)).toEqual({ index: 1, clamped: null });
    // 5.2 is in the gap [5.0, 6.0), closer to midpoint of index 1 (3.75) vs index 2 (7.25)
    expect(timestepAt(nonUniform, 5.2)).toEqual({ index: 1, clamped: null });
    // 5.8 is closer to midpoint of index 2 (7.25) than index 1 (3.75)
    expect(timestepAt(nonUniform, 5.8)).toEqual({ index: 2, clamped: null });
  });

  it("handles empty timesteps", () => {
    expect(timestepAt([], 1.0)).toEqual({ index: -1, clamped: null });
  });

  it("works with fixtures/example_analysis.json", () => {
    const ts = analysis.neural.timesteps;
    if (ts.length > 0) {
      expect(timestepAt(ts, ts[0].start_s)).toEqual({ index: 0, clamped: null });
      const last = ts[ts.length - 1];
      expect(timestepAt(ts, last.end_s)).toEqual({
        index: ts.length - 1,
        clamped: "end",
      });
    }
  });
});

describe("shotAt", () => {
  const shots: Shot[] = analysis.shots;

  it("returns shot at exact start_s and treats end_s as exclusive", () => {
    expect(shots.length).toBeGreaterThan(0);
    const first = shots[0];
    expect(shotAt(shots, first.start_s)?.id).toBe(first.id);
    if (shots.length > 1) {
      expect(shotAt(shots, first.end_s)?.id).toBe(shots[1].id);
    }
  });

  it("returns last shot when t >= last end_s", () => {
    const last = shots[shots.length - 1];
    expect(shotAt(shots, last.end_s + 5)?.id).toBe(last.id);
  });

  it("returns null for empty shots or t < first start_s", () => {
    expect(shotAt([], 0)).toBeNull();
    expect(shotAt(shots, -0.5)).toBeNull();
  });
});

describe("xScale", () => {
  it("maps 0 and duration to padL and padL + plotW", () => {
    expect(xScale(0, 60, 40, 800)).toBe(40);
    expect(xScale(60, 60, 40, 800)).toBe(840);
    expect(xScale(30, 60, 40, 800)).toBe(440);
  });

  it("clamps out-of-range times", () => {
    expect(xScale(-5, 60, 40, 800)).toBe(40);
    expect(xScale(90, 60, 40, 800)).toBe(840);
  });
});

describe("fmtTime & recsAt", () => {
  it("formats seconds as M:SS.s", () => {
    expect(fmtTime(0)).toBe("0:00.0");
    expect(fmtTime(4.2)).toBe("0:04.2");
    expect(fmtTime(72.5)).toBe("1:12.5");
  });

  it("filters recommendations covering t", () => {
    const recs = [
      {
        start_time: 2,
        end_time: 5,
        observation: "",
        visual_evidence: [],
        shot_evidence: [],
        neural_signal_evidence: [],
        possible_interpretation: "",
        suggested_edit: "",
        confidence: "low",
        limitations: [],
      },
    ];
    expect(recsAt(recs, 3)).toHaveLength(1);
    expect(recsAt(recs, 6)).toHaveLength(0);
  });
});
