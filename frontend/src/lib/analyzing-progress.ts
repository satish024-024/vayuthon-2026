import type { JobStatus, StimulusKind } from "./types";

export type RailNodeState =
  | "done"
  | "active"
  | "pending"
  | "unavailable"
  | "failed";

export interface AnalyzingRailNode {
  key: "process" | "shots" | "neural" | "prepare";
  label: string;
  state: RailNodeState;
}

export interface AnalyzingPresentation {
  /** Deterministic stage boundary percent in 0..100; holds at stage boundary. */
  percent: number;
  topStageText: string;
  showNeuralActiveDot: boolean;
  nodes: AnalyzingRailNode[];
}

/**
 * Documented backend-stage weights (never timer-faked):
 * - queued: 20% (upload bytes 100% received by backend)
 * - validating: 30% (container / image still conversion)
 * - preparing_video: 45% (media metadata written)
 * - analysing_shots: 65% (rea-video / ffmpeg scene segmentation)
 * - running_tribe: 80% (TRIBE_API_URL inference in flight)
 * - processing_signals: 92% (importing finite 20484-vertex predictions)
 * - generating_recommendations: 95% (optional experiment generation)
 * - completed: 100%
 */
export const STAGE_PERCENT_WEIGHTS: Record<Exclude<JobStatus, "failed">, number> = {
  queued: 20,
  validating: 30,
  preparing_video: 45,
  analysing_shots: 65,
  running_tribe: 80,
  processing_signals: 92,
  generating_recommendations: 95,
  completed: 100,
};

export function deriveAnalyzingPresentation({
  status,
  neuralStatus = "unavailable",
  neuralConfigured = false,
  stimulusKind = "video",
  lastReachedPercent = 20,
}: {
  status: JobStatus;
  neuralStatus?: "completed" | "unavailable" | "failed";
  neuralConfigured?: boolean;
  stimulusKind?: StimulusKind;
  lastReachedPercent?: number;
}): AnalyzingPresentation {
  const isAudio = stimulusKind === "audio";
  const isImage = stimulusKind === "image";

  const processLabel = isAudio
    ? "Processing audio"
    : isImage
      ? "Converting still image"
      : "Processing video";

  const shotsBaseLabel = isAudio ? "Shots unavailable" : "Analyzing shots";

  if (status === "failed") {
    const heldPercent = Math.max(0, Math.min(95, lastReachedPercent));
    const reachedShots = heldPercent >= STAGE_PERCENT_WEIGHTS.analysing_shots;
    return {
      percent: heldPercent,
      topStageText: "Pipeline failed",
      showNeuralActiveDot: false,
      nodes: [
        {
          key: "process",
          label: processLabel,
          state: reachedShots ? "done" : "failed",
        },
        {
          key: "shots",
          label: shotsBaseLabel,
          state: isAudio ? "unavailable" : reachedShots ? "failed" : "pending",
        },
        {
          key: "neural",
          label: "Predicting fMRI response (unavailable)",
          state: "unavailable",
        },
        {
          key: "prepare",
          label: "Preparing workspace",
          state: "pending",
        },
      ],
    };
  }

  const rawPercent = STAGE_PERCENT_WEIGHTS[status] ?? 20;
  const percent =
    status === "completed" ? 100 : Math.max(lastReachedPercent, rawPercent);

  const inPreVideo =
    status === "queued" || status === "validating" || status === "preparing_video";
  const inShots = status === "analysing_shots";
  const inNeural = status === "running_tribe" || status === "processing_signals";
  const isCompleted = status === "completed";

  const processNode: AnalyzingRailNode = {
    key: "process",
    label: processLabel,
    state: inPreVideo ? "active" : "done",
  };

  const shotsNode: AnalyzingRailNode = isAudio
    ? {
        key: "shots",
        label: "Shots (unavailable)",
        state: "unavailable",
      }
    : {
        key: "shots",
        label: "Analyzing shots",
        state: inPreVideo ? "pending" : inShots ? "active" : "done",
      };

  let neuralNode: AnalyzingRailNode;
  if (neuralStatus === "completed") {
    neuralNode = {
      key: "neural",
      label: "Predicting fMRI response",
      state: "done",
    };
  } else if (inNeural) {
    neuralNode = {
      key: "neural",
      label: "Predicting fMRI response",
      state: "active",
    };
  } else if (isAudio || isCompleted || (!neuralConfigured && !inPreVideo)) {
    neuralNode = {
      key: "neural",
      label: "Predicting fMRI response (unavailable)",
      state: "unavailable",
    };
  } else {
    neuralNode = {
      key: "neural",
      label: "Predicting fMRI response",
      state: "pending",
    };
  }

  const prepareNode: AnalyzingRailNode = {
    key: "prepare",
    label: "Preparing workspace",
    state: isCompleted
      ? "done"
      : status === "generating_recommendations"
        ? "active"
        : "pending",
  };

  const showNeuralActiveDot =
    !isAudio && (inNeural || neuralStatus === "completed");

  let topStageText: string;
  if (isCompleted) {
    if (isAudio) {
      topStageText = "Audio ready · neural unavailable";
    } else if (neuralStatus === "completed") {
      topStageText = "Analysis complete";
    } else {
      topStageText = "Shots ready · neural unavailable";
    }
  } else if (inNeural) {
    topStageText = "Predicting fMRI";
  } else if (inShots) {
    topStageText = neuralConfigured ? "Analyzing shots" : "Analyzing shots · neural off";
  } else if (isAudio) {
    topStageText = "Validating audio · neural off";
  } else if (isImage) {
    topStageText =
      status === "validating"
        ? "Converting still"
        : neuralConfigured
          ? "Preparing still"
          : "Preparing still · neural off";
  } else {
    topStageText = neuralConfigured
      ? "Processing video"
      : "Processing video · neural off";
  }

  return {
    percent,
    topStageText,
    showNeuralActiveDot,
    nodes: [processNode, shotsNode, neuralNode, prepareNode],
  };
}
