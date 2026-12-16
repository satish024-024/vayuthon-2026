import { describe, expect, it } from "vitest";
import {
  MAX_STIMULUS_BYTES,
  classifyStimulusFilename,
  formatBytes,
  formatEtaSeconds,
  validateStimulusFile,
} from "./stimulus";

describe("stimulus classification and validation", () => {
  it("classifies video, audio, image, and unknown extensions", () => {
    expect(classifyStimulusFilename("trailer.MP4")).toBe("video");
    expect(classifyStimulusFilename("voiceover.wav")).toBe("audio");
    expect(classifyStimulusFilename("still.JPG")).toBe("image");
    expect(classifyStimulusFilename("notes.pdf")).toBeNull();
  });

  it("validates size and extension boundaries after drop", () => {
    expect(validateStimulusFile({ name: "notes.txt", size: 1024 }).error).toMatch(
      /Unsupported extension/
    );
    expect(validateStimulusFile({ name: "empty.mp4", size: 0 }).error).toMatch(
      /empty/
    );
    expect(
      validateStimulusFile({ name: "huge.mov", size: MAX_STIMULUS_BYTES + 1 }).error
    ).toMatch(/200 MB/);

    expect(validateStimulusFile({ name: "clip.webm", size: 2048 })).toEqual({
      kind: "video",
      error: null,
    });
    expect(validateStimulusFile({ name: "tone.mp3", size: 2048 })).toEqual({
      kind: "audio",
      error: null,
    });
    expect(validateStimulusFile({ name: "frame.png", size: 2048 })).toEqual({
      kind: "image",
      error: null,
    });
  });

  it("formats byte counts and ETA strings cleanly", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(formatEtaSeconds(null)).toBe("--");
    expect(formatEtaSeconds(0.4)).toBe("<1s left");
    expect(formatEtaSeconds(12.2)).toBe("13s left");
    expect(formatEtaSeconds(75)).toBe("1m 15s left");
  });
});
