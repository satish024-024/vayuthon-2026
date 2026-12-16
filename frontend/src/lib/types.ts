export type JobStatus =
  | "queued"
  | "validating"
  | "preparing_video"
  | "analysing_shots"
  | "running_tribe"
  | "processing_signals"
  | "generating_recommendations"
  | "completed"
  | "failed";

export const CONTRACT_STAGES: readonly JobStatus[] = [
  "queued",
  "validating",
  "preparing_video",
  "analysing_shots",
  "running_tribe",
  "processing_signals",
  "generating_recommendations",
  "completed",
] as const;

export interface StageError {
  stage: string;
  error: string;
}

export interface VideoMeta {
  file: string;
  duration_s: number;
  fps: number;
  width: number;
  height: number;
  has_audio: boolean;
  is_demo_precomputed: boolean;
}

export interface Shot {
  id: string;
  index: number;
  start_s: number;
  end_s: number;
  keyframe: string;
  production_label: string | null;
  label_confidence: number;
  source: "rea-video" | "ffmpeg-fallback";
}

export interface Timestep {
  index: number;
  start_s: number;
  end_s: number;
}

export type OffsetAppliedBy = "model" | "cutwise" | "none-verified";

export interface NeuralMeta {
  status: "completed" | "unavailable" | "failed";
  model: string;
  licence: string;
  modalities: string[];
  mesh: string;
  vertices: number;
  predictions_file: string;
  timesteps: Timestep[];
  hemodynamic_offset_s: number;
  offset_applied_by: OffsetAppliedBy;
  signal_summary_file: string;
}

export type StimulusKind = "video" | "audio" | "image";

export interface StimulusMeta {
  kind: StimulusKind;
  source_filename?: string | null;
  converted_still?: boolean;
}

export interface Analysis {
  contract_version: number;
  job_id: string;
  status: JobStatus;
  stage_errors: StageError[];
  stimulus?: StimulusMeta;
  video: VideoMeta;
  shots: Shot[];
  neural: NeuralMeta;
  recommendations_file: string;
  limitations: string[];
}

export type SignalMetricKey =
  | "mean_abs_response"
  | "mean_response"
  | "p90_abs_response"
  | "vertex_std";

export interface SignalPoint {
  index: number;
  start_s: number;
  end_s: number;
  mean_response: number;
  mean_abs_response: number;
  p90_abs_response: number;
  vertex_std: number;
}

export interface SignalSummary {
  method?: string;
  parameters?: Record<string, unknown>;
  series: SignalPoint[];
}

export interface Recommendation {
  start_time: number;
  end_time: number;
  observation: string;
  visual_evidence: string[];
  shot_evidence: string[];
  neural_signal_evidence: string[];
  possible_interpretation: string;
  suggested_edit: string;
  confidence: string | number;
  limitations: string[];
}

export interface JobListItem {
  job_id: string;
  status: JobStatus;
  neural_status: "completed" | "unavailable" | "failed";
  is_demo_precomputed: boolean;
  duration_s: number;
  shots: number;
}

export interface JobStatusResponse {
  job_id: string;
  status: JobStatus;
  neural_status?: "completed" | "unavailable" | "failed";
  neural_configured?: boolean;
  shots?: number;
  stimulus_kind?: StimulusKind;
  converted_still?: boolean;
  stage_errors?: StageError[];
}

export function isAnalysisV1(data: unknown): data is Analysis {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.contract_version === 1 &&
    typeof obj.job_id === "string" &&
    typeof obj.status === "string" &&
    typeof obj.video === "object" &&
    obj.video !== null &&
    Array.isArray(obj.shots) &&
    typeof obj.neural === "object" &&
    obj.neural !== null
  );
}
