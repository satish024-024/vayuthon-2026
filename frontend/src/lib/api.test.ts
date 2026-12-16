import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, generateRecommendations } from "./api";

describe("generateRecommendations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns completed payload with recommendations", async () => {
    const rec = {
      start_time: 1.0,
      end_time: 3.0,
      observation: "Shot change at 1.0s.",
      visual_evidence: [],
      shot_evidence: ["shot_001 spans 0.0-3.0s"],
      neural_signal_evidence: ["timestep 1 mean_abs_response=0.14"],
      possible_interpretation: "Hypothesis only.",
      suggested_edit: "Experiment: trim 0.3s and test with viewers.",
      confidence: "low",
      limitations: ["Requires viewer testing."],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            job_id: "job123",
            status: "completed",
            model: "gemini-2.5-flash",
            stored: 1,
            recommendations: [rec],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const res = await generateRecommendations("job123");
    expect(res.status).toBe("completed");
    expect(res.model).toBe("gemini-2.5-flash");
    expect(res.recommendations).toHaveLength(1);
  });

  it("returns no_key status honestly on 503", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            job_id: "job123",
            status: "no_key",
            error: "GEMINI_API_KEY is not configured.",
            recommendations: [],
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const res = await generateRecommendations("job123");
    expect(res.status).toBe("no_key");
    expect(res.recommendations).toEqual([]);
    expect(res.error).toContain("GEMINI_API_KEY");
  });

  it("returns failed status with validation errors on 502", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            job_id: "job123",
            status: "failed",
            error: "Validation rejected output.",
            validation_errors: ["rec[0] outside duration"],
            recommendations: [],
          }),
          { status: 502, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const res = await generateRecommendations("job123");
    expect(res.status).toBe("failed");
    expect(res.validation_errors).toEqual(["rec[0] outside duration"]);
  });

  it("throws ApiError on unexpected non-JSON error response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("Bad Gateway", { status: 502, statusText: "Bad Gateway" })
      )
    );

    await expect(generateRecommendations("job123")).rejects.toBeInstanceOf(
      ApiError
    );
  });
});
