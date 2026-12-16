import { describe, expect, it } from "vitest";
import {
  STAGE_PERCENT_WEIGHTS,
  deriveAnalyzingPresentation,
} from "./analyzing-progress";

describe("deriveAnalyzingPresentation", () => {
  it("computes deterministic stage boundaries with honest neural state", () => {
    const pre = deriveAnalyzingPresentation({
      status: "validating",
      neuralConfigured: false,
      stimulusKind: "video",
    });
    expect(pre.percent).toBe(STAGE_PERCENT_WEIGHTS.validating);
    expect(pre.showNeuralActiveDot).toBe(false);
    expect(pre.nodes[0].state).toBe("active");
    expect(pre.nodes[1].state).toBe("pending");

    const shots = deriveAnalyzingPresentation({
      status: "analysing_shots",
      neuralConfigured: false,
      stimulusKind: "video",
    });
    expect(shots.percent).toBe(65);
    expect(shots.nodes[0].state).toBe("done");
    expect(shots.nodes[1].state).toBe("active");
    expect(shots.nodes[2].state).toBe("unavailable");
    expect(shots.nodes[2].label).toContain("unavailable");

    const doneNoNeural = deriveAnalyzingPresentation({
      status: "completed",
      neuralStatus: "unavailable",
      neuralConfigured: false,
      stimulusKind: "video",
    });
    expect(doneNoNeural.percent).toBe(100);
    expect(doneNoNeural.showNeuralActiveDot).toBe(false);
    expect(doneNoNeural.nodes[2].state).toBe("unavailable");
    expect(doneNoNeural.nodes[3].state).toBe("done");
  });

  it("shows Predicting fMRI active and done only when TRIBE inference runs/completes", () => {
    const running = deriveAnalyzingPresentation({
      status: "running_tribe",
      neuralStatus: "unavailable",
      neuralConfigured: true,
      stimulusKind: "video",
    });
    expect(running.percent).toBe(80);
    expect(running.showNeuralActiveDot).toBe(true);
    expect(running.nodes[2].state).toBe("active");

    const doneNeural = deriveAnalyzingPresentation({
      status: "completed",
      neuralStatus: "completed",
      neuralConfigured: true,
      stimulusKind: "video",
    });
    expect(doneNeural.percent).toBe(100);
    expect(doneNeural.showNeuralActiveDot).toBe(true);
    expect(doneNeural.nodes[2].state).toBe("done");
  });

  it("handles image conversion, audio unavailability, and failures honestly", () => {
    const img = deriveAnalyzingPresentation({
      status: "preparing_video",
      stimulusKind: "image",
    });
    expect(img.nodes[0].label).toBe("Converting still image");

    const audio = deriveAnalyzingPresentation({
      status: "completed",
      neuralStatus: "unavailable",
      stimulusKind: "audio",
    });
    expect(audio.nodes[1].state).toBe("unavailable");
    expect(audio.nodes[2].state).toBe("unavailable");

    const failed = deriveAnalyzingPresentation({
      status: "failed",
      stimulusKind: "video",
      lastReachedPercent: 30,
    });
    expect(failed.percent).toBe(30);
    expect(failed.nodes[0].state).toBe("failed");
    expect(failed.nodes[2].state).toBe("unavailable");
  });
});
