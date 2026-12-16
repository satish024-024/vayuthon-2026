"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  getAnalysis,
  getJobStatus,
  getRecommendations,
  getSignal,
  getVertices,
} from "./api";
import { COPY } from "./copy";
import { loadCorticalMesh, loadSulcalDepth } from "./mesh";
import {
  isStaticDemoJob,
  loadStaticDemoAnalysis,
  loadStaticDemoRecommendations,
  loadStaticDemoSignal,
  loadStaticDemoVertices,
} from "./static-demo";
import type { Analysis, Recommendation, SignalSummary } from "./types";

export type VerticesState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: Float32Array; timesteps: number; vertices: number }
  | { status: "unavailable"; reason: string };

export interface JobContextValue {
  jobId: string;
  analysis: Analysis | null;
  signal: SignalSummary | null;
  recommendations: Recommendation[];
  loading: boolean;
  error: { status: number; message: string } | null;
  verticesState: VerticesState;
  isOfflineDemo: boolean;
  ensureVertices: () => void;
  reload: () => void;
}

const JobContext = createContext<JobContextValue | null>(null);

export function JobProvider({
  jobId,
  children,
}: {
  jobId: string;
  children: ReactNode;
}) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [signal, setSignal] = useState<SignalSummary | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status: number; message: string } | null>(
    null
  );
  const [verticesState, setVerticesState] = useState<VerticesState>({
    status: "idle",
  });
  const [isOfflineDemo, setIsOfflineDemo] = useState(false);
  const verticesStartedRef = useRef(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const reload = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    verticesStartedRef.current = false;
    setVerticesState({ status: "idle" });
    setIsOfflineDemo(false);
    setLoading(true);
    setError(null);

    async function load() {
      try {
        const data = await getAnalysis(jobId);
        if (cancelled) return;
        setIsOfflineDemo(false);
        setAnalysis(data);

        if (data.status === "completed") {
          if (data.neural.status === "completed") {
            // Warm the static cortical mesh & sulcal caches in parallel with signal & recs.
            void loadCorticalMesh("pial").catch(() => undefined);
            void loadSulcalDepth().catch(() => undefined);
            void loadCorticalMesh("inflated").catch(() => undefined);
          }
          const [recs, sig] = await Promise.all([
            getRecommendations(jobId).catch(() => [] as Recommendation[]),
            data.neural.status === "completed"
              ? getSignal(jobId)
              : Promise.resolve(null),
          ]);
          if (cancelled) return;
          setRecommendations(recs);
          setSignal(sig);
        } else {
          setRecommendations([]);
          setSignal(null);
        }
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        const backendUnreachable =
          !(err instanceof ApiError) || err.status === 0 || err.status >= 500;
        if (backendUnreachable && isStaticDemoJob(jobId)) {
          try {
            const [demoAnalysis, demoRecs, demoSignal] = await Promise.all([
              loadStaticDemoAnalysis(),
              loadStaticDemoRecommendations(),
              loadStaticDemoSignal(),
            ]);
            if (cancelled) return;
            void loadCorticalMesh("pial").catch(() => undefined);
            void loadSulcalDepth().catch(() => undefined);
            void loadCorticalMesh("inflated").catch(() => undefined);
            setIsOfflineDemo(true);
            setAnalysis(demoAnalysis);
            setRecommendations(demoRecs);
            setSignal(demoSignal);
            setLoading(false);
            return;
          } catch {
            // Fall through to honest error if static demo bundle also missing
          }
        }
        if (err instanceof ApiError) {
          setError({ status: err.status, message: err.message });
        } else {
          setError({
            status: 0,
            message:
              err instanceof Error ? err.message : "Failed to load analysis.",
          });
        }
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [jobId, reloadNonce]);

  // Poll GET /jobs/{id} every 1500 ms while status is not completed|failed
  useEffect(() => {
    if (!analysis) return;
    if (analysis.status === "completed" || analysis.status === "failed") {
      return;
    }

    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const statusRes = await getJobStatus(jobId);
        if (cancelled) return;
        if (statusRes.status !== analysis.status) {
          reload();
        }
      } catch {
        // Keep polling; transient errors shouldn't break progress view
      }
    }, 1500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [analysis, jobId, reload]);

  const ensureVertices = useCallback(() => {
    if (!analysis) return;
    if (verticesStartedRef.current) return;

    if (analysis.neural.status !== "completed") {
      verticesStartedRef.current = true;
      setVerticesState({
        status: "unavailable",
        reason: COPY.fallbackReasons.neuralUnavailable(analysis.neural.status),
      });
      return;
    }

    verticesStartedRef.current = true;
    setVerticesState({ status: "loading" });

    const verticesPromise = isOfflineDemo
      ? loadStaticDemoVertices()
      : getVertices(jobId);

    verticesPromise
      .then((res) => {
        const expectedLen = analysis.neural.timesteps.length * 20484;
        if (res.data.length !== expectedLen) {
          setVerticesState({
            status: "unavailable",
            reason: COPY.fallbackReasons.verticesShapeMismatch(
              expectedLen,
              res.data.length
            ),
          });
          return;
        }
        setVerticesState({
          status: "ready",
          data: res.data,
          timesteps: res.timesteps,
          vertices: res.vertices,
        });
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setVerticesState({
            status: "unavailable",
            reason: COPY.fallbackReasons.verticesNotFound,
          });
          return;
        }
        setVerticesState({
          status: "unavailable",
          reason:
            err instanceof Error
              ? err.message
              : "Failed to load vertex predictions.",
        });
      });
  }, [analysis, isOfflineDemo, jobId]);

  const value = useMemo<JobContextValue>(
    () => ({
      jobId,
      analysis,
      signal,
      recommendations,
      loading,
      error,
      verticesState,
      isOfflineDemo,
      ensureVertices,
      reload,
    }),
    [
      jobId,
      analysis,
      signal,
      recommendations,
      loading,
      error,
      verticesState,
      isOfflineDemo,
      ensureVertices,
      reload,
    ]
  );

  return <JobContext.Provider value={value}>{children}</JobContext.Provider>;
}

export function useJob(): JobContextValue {
  const ctx = useContext(JobContext);
  if (!ctx) {
    throw new Error("useJob must be used within a JobProvider");
  }
  return ctx;
}

export function useVertices(): VerticesState {
  const { verticesState, ensureVertices } = useJob();
  useEffect(() => {
    ensureVertices();
  }, [ensureVertices]);
  return verticesState;
}
