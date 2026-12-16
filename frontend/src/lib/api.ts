import {
  type Analysis,
  type JobListItem,
  type JobStatusResponse,
  type Recommendation,
  type SignalSummary,
  isAnalysisV1,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return res.statusText || `HTTP ${res.status}`;
    try {
      const json = JSON.parse(text) as { detail?: unknown; message?: unknown };
      if (typeof json.detail === "string") return json.detail;
      if (typeof json.message === "string") return json.message;
    } catch {
      // plain text body
    }
    return text;
  } catch {
    return res.statusText || `HTTP ${res.status}`;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    const message = await readErrorMessage(res);
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}

export async function listJobs(): Promise<JobListItem[]> {
  return fetchJson<JobListItem[]>("/jobs");
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  return fetchJson<JobStatusResponse>(`/jobs/${encodeURIComponent(jobId)}`);
}

export async function getAnalysis(jobId: string): Promise<Analysis> {
  const data = await fetchJson<unknown>(
    `/jobs/${encodeURIComponent(jobId)}/analysis`
  );
  if (!isAnalysisV1(data)) {
    const version =
      typeof data === "object" && data !== null
        ? (data as Record<string, unknown>).contract_version
        : "unknown";
    throw new ApiError(
      422,
      `Unsupported analysis contract_version: ${String(version)} (expected 1)`
    );
  }
  return data;
}

export async function getSignal(jobId: string): Promise<SignalSummary | null> {
  const res = await fetch(
    `${API_BASE}/jobs/${encodeURIComponent(jobId)}/signal`
  );
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const message = await readErrorMessage(res);
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as SignalSummary;
}

export async function getRecommendations(
  jobId: string
): Promise<Recommendation[]> {
  const body = await fetchJson<{ recommendations: Recommendation[] }>(
    `/jobs/${encodeURIComponent(jobId)}/recommendations`
  );
  return body.recommendations;
}

export interface GenerateRecommendationsResult {
  job_id: string;
  status: "completed" | "no_key" | "failed";
  model?: string;
  stored?: number;
  error?: string;
  validation_errors?: string[];
  recommendations: Recommendation[];
}

export async function generateRecommendations(
  jobId: string
): Promise<GenerateRecommendationsResult> {
  const res = await fetch(
    `${API_BASE}/jobs/${encodeURIComponent(jobId)}/recommendations/generate`,
    { method: "POST" }
  );

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // non-JSON fallback
  }

  if (
    body &&
    typeof body === "object" &&
    "status" in body &&
    ((body as { status: unknown }).status === "completed" ||
      (body as { status: unknown }).status === "no_key" ||
      (body as { status: unknown }).status === "failed")
  ) {
    const typed = body as GenerateRecommendationsResult;
    return {
      ...typed,
      recommendations: Array.isArray(typed.recommendations)
        ? typed.recommendations
        : [],
    };
  }

  if (!res.ok) {
    const detail =
      body &&
      typeof body === "object" &&
      typeof (body as { detail?: unknown }).detail === "string"
        ? (body as { detail: string }).detail
        : res.statusText || `HTTP ${res.status}`;
    throw new ApiError(res.status, detail);
  }

  throw new ApiError(
    res.status,
    "Unexpected response from recommendations generator."
  );
}

export interface VerticesResponse {
  data: Float32Array;
  timesteps: number;
  vertices: number;
}

export async function getVertices(jobId: string): Promise<VerticesResponse> {
  const res = await fetch(
    `${API_BASE}/jobs/${encodeURIComponent(jobId)}/neural/vertices`
  );
  if (!res.ok) {
    const message = await readErrorMessage(res);
    throw new ApiError(res.status, message);
  }

  const timestepsHeader = res.headers.get("X-Timesteps");
  const verticesHeader = res.headers.get("X-Vertices");
  const dtypeHeader = res.headers.get("X-Dtype");

  if (dtypeHeader && dtypeHeader !== "float32-le") {
    throw new ApiError(
      500,
      `Unexpected vertex dtype header: ${dtypeHeader} (expected float32-le)`
    );
  }

  const buffer = await res.arrayBuffer();
  const data = new Float32Array(buffer);
  const timesteps = timestepsHeader ? Number(timestepsHeader) : 0;
  const vertices = verticesHeader ? Number(verticesHeader) : 20484;

  return { data, timesteps, vertices };
}

export async function uploadVideo(file: File): Promise<{ job_id: string }> {
  const form = new FormData();
  form.append("video", file);
  return fetchJson<{ job_id: string }>("/jobs", {
    method: "POST",
    body: form,
  });
}

import { staticDemoKeyframeUrl, staticDemoVideoUrl } from "./static-demo";

export function videoUrl(jobId: string, offlineDemo = false): string {
  if (offlineDemo) return staticDemoVideoUrl();
  return `${API_BASE}/jobs/${encodeURIComponent(jobId)}/video`;
}

export function audioUrl(jobId: string): string {
  return `${API_BASE}/jobs/${encodeURIComponent(jobId)}/audio`;
}

export function keyframeUrl(
  jobId: string,
  shotId: string,
  offlineDemo = false
): string {
  if (offlineDemo) return staticDemoKeyframeUrl(shotId);
  return `${API_BASE}/jobs/${encodeURIComponent(jobId)}/shots/${encodeURIComponent(shotId)}/keyframe`;
}
