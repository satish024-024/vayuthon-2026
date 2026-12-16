import {
  isAnalysisV1,
  type Analysis,
  type JobListItem,
  type Recommendation,
  type SignalSummary,
} from "./types";

export const STATIC_DEMO_JOB_ID = "2460868dbe21";

export const STATIC_DEMO_JOB_ITEM: JobListItem = {
  job_id: STATIC_DEMO_JOB_ID,
  status: "completed",
  neural_status: "completed",
  duration_s: 52.208,
  shots: 17,
  is_demo_precomputed: true,
};

export function isStaticDemoJob(jobId: string): boolean {
  return jobId === STATIC_DEMO_JOB_ID;
}

export async function loadStaticDemoAnalysis(): Promise<Analysis> {
  const res = await fetch("/demo/analysis.json");
  if (!res.ok) {
    throw new Error(`Static demo analysis unavailable (${res.status}).`);
  }
  const data: unknown = await res.json();
  if (!isAnalysisV1(data)) {
    throw new Error("Static demo analysis contract mismatch.");
  }
  return data;
}

export async function loadStaticDemoSignal(): Promise<SignalSummary | null> {
  const res = await fetch("/demo/signal_summary.json");
  if (!res.ok) return null;
  return (await res.json()) as SignalSummary;
}

export async function loadStaticDemoRecommendations(): Promise<Recommendation[]> {
  const res = await fetch("/demo/recommendations.json");
  if (!res.ok) return [];
  const raw: unknown = await res.json();
  if (Array.isArray(raw)) return raw as Recommendation[];
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as { recommendations?: unknown }).recommendations)
  ) {
    return (raw as { recommendations: Recommendation[] }).recommendations;
  }
  return [];
}

export async function loadStaticDemoVertices(): Promise<{
  data: Float32Array;
  timesteps: number;
  vertices: number;
}> {
  const res = await fetch("/demo/vertices.bin");
  if (!res.ok) {
    throw new Error(`Static demo vertices unavailable (${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  const data = new Float32Array(buffer);
  const vertices = 20484;
  const timesteps = Math.floor(data.length / vertices);
  return { data, timesteps, vertices };
}

export function staticDemoVideoUrl(): string {
  return "/demo/source_video.mp4";
}

export function staticDemoKeyframeUrl(shotId: string): string {
  const safeId = shotId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `/demo/keyframes/${encodeURIComponent(safeId)}.jpg`;
}
