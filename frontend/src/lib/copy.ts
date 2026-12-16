import type { OffsetAppliedBy } from "./types";

export const COPY = {
  brainAlwaysOnLabel:
    "Predicted fMRI response (TRIBE v2, average-subject fsaverage5 surface). Not a live scan of any person.",
  uploadHonestyLine:
    "Predicted fMRI response, not live brain activity or a measure of attention.",
  notLiveScan:
    "TRIBE v2 predicts fMRI response patterns for an average subject on the fsaverage5 mesh. It is not live brain activity, not a scan of any person, and not a measure of viewer attention, emotion, boredom, or retention.",
  experimentLine:
    "Experiment: requires viewer testing. Not evidence of a viewer response.",
  licenceLine: "Model: facebook/tribev2 (CC BY-NC 4.0).",
  vertexOrderAssumption:
    "Vertex-order assumption: TRIBE v2 output is mapped as left hemisphere (0-10241) followed by right hemisphere (10242-20483) on fsaverage5.",
  vertexStripLabel: "Vertex-index order, not anatomical",
  unitText: "model output units as returned by TRIBE v2 (not calibrated BOLD %)",
  demoBadge: "Precomputed sample analysis",
  noAudioTribeNote:
    "No audio track in the source video. The TRIBE v2 audio modality input is absent for this job.",
  offsetNotes: {
    "none-verified":
      "Hemodynamic offset (~5 s) handling not verified for this run. Graph x is the segment start returned by the model. Do not read a response as caused by the shot shown at the same instant.",
    model:
      "Hemodynamic offset (~5 s) was applied by the TRIBE v2 model (applied once).",
    cutwise:
      "Hemodynamic offset (~5 s) was applied by CUTWISE (applied once).",
  } satisfies Record<OffsetAppliedBy, string>,
  fallbackReasons: {
    neuralUnavailable: (status: string) =>
      `Predicted neural response is ${status} for this job.`,
    verticesNotFound:
      "Vertex predictions are not available from the backend (404).",
    verticesShapeMismatch: (expected: number, actual: number) =>
      `Vertex array length mismatch: expected ${expected} floats, received ${actual}.`,
    webglUnavailable:
      "WebGL is unavailable or context was lost; showing vertex-index strip instead of 3D surface.",
    meshLoadFailed: (reason: string) =>
      `Cortical mesh asset failed to load (${reason}); showing vertex-index strip instead of 3D surface.`,
  },
  timingRules:
    "Canonical timeline is video seconds. Shot boundaries are rea-video timestamps verbatim. Neural timesteps are the segments returned by TRIBE v2 (1 s bins from 0 s in the demo run); CUTWISE applies no additional time shift. The ~5 s hemodynamic lag is handled inside the model's training; do not read a response at time t as caused solely by the frame at t.",
  licenceNonCommercial:
    "TRIBE v2 is released by Meta FAIR under CC BY-NC 4.0 (non-commercial). CUTWISE is a hackathon research prototype and is not commercially cleared.",
  evidenceBadges: {
    observed: "Observed in video",
    model: "Model output",
    hypothesis: "AI hypothesis",
  },
} as const;
