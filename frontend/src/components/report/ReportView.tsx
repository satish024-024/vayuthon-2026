"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/shared/EmptyState";

const BrainSnapshot = dynamic(
  () =>
    import("@/components/workspace/BrainSnapshot").then(
      (mod) => mod.BrainSnapshot
    ),
  { ssr: false }
);
import { RecommendationCard } from "@/components/shared/RecommendationCard";
import { ScienceNote } from "@/components/shared/ScienceNote";
import { Stat } from "@/components/shared/Stat";
import { API_BASE } from "@/lib/api";
import { COPY } from "@/lib/copy";
import { useJob } from "@/lib/job-context";
import { fmtTime, timestepAt, xScale } from "@/lib/timeline";
import type { Recommendation, Shot, SignalPoint, Timestep } from "@/lib/types";
import "../../app/jobs/[id]/report/print.css";

const SNAPSHOT_LIMIT = 5;
const GRAPH = { w: 720, h: 160, padL: 56, padR: 12, padT: 24, padB: 24 };

/** Backend serves keyframes per shot id; the raw file path is not public. */
function shotKeyframeUrl(jobId: string, shotId: string): string {
  return `${API_BASE}/jobs/${encodeURIComponent(jobId)}/shots/${encodeURIComponent(shotId)}/keyframe`;
}

function NotAvailable({ reason }: { reason: string }) {
  return <EmptyState title="Not available" reason={reason} />;
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="report-card flex flex-col gap-3 rounded-[24px] border border-[var(--hairline)] bg-surface-1 p-5 shadow-warm sm:p-6"
    >
      <h2 id={`${id}-title`} className="type-title text-text">
        {title}
      </h2>
      {children}
    </section>
  );
}

function formatNumber(value: number, digits: number): string {
  return Number.isFinite(value) ? value.toFixed(digits) : "n/a";
}

function ShotTable({ shots, jobId }: { shots: Shot[]; jobId: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-[11px] text-text-secondary">
            <th className="py-2 pr-3 font-semibold">#</th>
            <th className="py-2 pr-3 font-semibold">Keyframe</th>
            <th className="py-2 pr-3 font-semibold">Start</th>
            <th className="py-2 pr-3 font-semibold">End</th>
            <th className="py-2 pr-3 font-semibold">Duration</th>
            <th className="py-2 pr-3 font-semibold">Production label</th>
            <th className="py-2 pr-3 font-semibold">Label conf.</th>
            <th className="py-2 font-semibold">Source</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--hairline)]">
          {shots.map((shot) => (
            <tr key={shot.id} className="align-middle">
              <td className="py-2 pr-3 font-mono tabular-nums text-text">
                {shot.index}
              </td>
              <td className="py-2 pr-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shotKeyframeUrl(jobId, shot.id)}
                  alt={`Keyframe for ${shot.id}`}
                  width={96}
                  height={54}
                  className="w-[96px] rounded-[10px] object-cover ring-1 ring-[var(--hairline)]"
                />
              </td>
              <td className="py-2 pr-3 font-mono tabular-nums text-text">
                {fmtTime(shot.start_s)}
              </td>
              <td className="py-2 pr-3 font-mono tabular-nums text-text">
                {fmtTime(shot.end_s)}
              </td>
              <td className="py-2 pr-3 font-mono tabular-nums text-text-secondary">
                {formatNumber(shot.end_s - shot.start_s, 2)} s
              </td>
              <td className="py-2 pr-3 text-text">
                {shot.production_label ?? "no label"}
              </td>
              <td className="py-2 pr-3 font-mono tabular-nums text-text-secondary">
                {formatNumber(shot.label_confidence, 2)}
              </td>
              <td className="py-2 font-mono text-[11px] text-text-secondary">
                {shot.source}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Static copy of the default Timeline series, drawn with the shared xScale. */
function StaticGraph({
  series,
  duration,
  recStarts,
}: {
  series: SignalPoint[];
  duration: number;
  recStarts: number[];
}) {
  const { w, h, padL, padR, padT, padB } = GRAPH;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxV = Math.max(
    1e-9,
    ...series.map((p) =>
      Number.isFinite(p.mean_abs_response) ? p.mean_abs_response : 0
    )
  );
  const yFor = (v: number) => padT + plotH - (v / maxV) * plotH;
  const points = series
    .map(
      (p) =>
        `${xScale(p.start_s, duration, padL, plotW).toFixed(1)},${yFor(p.mean_abs_response).toFixed(1)}`
    )
    .join(" ");
  const ticks = [0, duration / 2, duration];

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="Static graph of mean_abs_response per timestep"
        className="w-full min-w-[480px]"
      >
        <line
          x1={padL}
          x2={w - padR}
          y1={padT + plotH}
          y2={padT + plotH}
          style={{ stroke: "var(--border)" }}
        />
        <line
          x1={padL}
          x2={padL}
          y1={padT}
          y2={padT + plotH}
          style={{ stroke: "var(--border)" }}
        />
        <text
          x={padL - 6}
          y={padT + 4}
          textAnchor="end"
          className="font-mono"
          style={{ fill: "var(--text-secondary)", fontSize: 10 }}
        >
          {formatNumber(maxV, 3)}
        </text>
        <text
          x={padL - 6}
          y={padT + plotH}
          textAnchor="end"
          className="font-mono"
          style={{ fill: "var(--text-secondary)", fontSize: 10 }}
        >
          0
        </text>
        <text
          x={padL}
          y={padT - 10}
          style={{ fill: "var(--text-secondary)", fontSize: 10 }}
        >
          mean_abs_response (model units)
        </text>
        {ticks.map((t) => (
          <text
            key={t}
            x={xScale(t, duration, padL, plotW)}
            y={padT + plotH + 14}
            textAnchor={t === 0 ? "start" : t === duration ? "end" : "middle"}
            className="font-mono"
            style={{ fill: "var(--text-secondary)", fontSize: 10 }}
          >
            {t.toFixed(1)} s
          </text>
        ))}
        {recStarts
          .filter((t) => t >= 0 && t <= duration)
          .map((t, i) => {
            const x = xScale(t, duration, padL, plotW);
            return (
              <line
                key={`${t}-${i}`}
                x1={x}
                x2={x}
                y1={padT}
                y2={padT + plotH}
                style={{ stroke: "var(--coral)", strokeDasharray: "2 2" }}
              />
            );
          })}
        {series.length > 0 ? (
          <polyline
            points={points}
            fill="none"
            style={{ stroke: "var(--violet)", strokeWidth: 1.75 }}
          />
        ) : null}
      </svg>
    </div>
  );
}

export function ReportView() {
  const { jobId, analysis, signal, recommendations, loading, error } = useJob();
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);

  useEffect(() => {
    setGeneratedAt(new Date().toISOString());
  }, []);

  const sortedRecs = useMemo(
    () => [...recommendations].sort((a, b) => a.start_time - b.start_time),
    [recommendations]
  );

  if (!analysis) {
    return (
      <div className="mx-auto w-full max-w-4xl py-6">
        <NotAvailable
          reason={
            loading
              ? "Loading analysis.json."
              : (error?.message ?? "analysis.json was not returned by the backend.")
          }
        />
      </div>
    );
  }

  const { neural, video, shots, limitations, stage_errors: stageErrors } = analysis;
  const neuralCompleted = neural.status === "completed";
  const neuralReason = COPY.fallbackReasons.neuralUnavailable(neural.status);
  const timesteps: Timestep[] = neural.timesteps;
  const series: SignalPoint[] = signal?.series ?? [];
  const recStarts = sortedRecs.map((r: Recommendation) => r.start_time);

  const snapshots = (() => {
    const seen = new Set<number>();
    const items: { index: number; rec: number; clamped: string | null }[] = [];
    sortedRecs.forEach((rec, i) => {
      if (items.length >= SNAPSHOT_LIMIT) return;
      const match = timestepAt(timesteps, rec.start_time);
      if (match.index < 0 || seen.has(match.index)) return;
      seen.add(match.index);
      items.push({ index: match.index, rec: i + 1, clamped: match.clamped });
    });
    return items;
  })();

  const recordedRecStageErrors = stageErrors.filter((e) =>
    e.stage.toLowerCase().includes("recommend")
  );
  const firstTs = timesteps[0];
  const lastTs = timesteps[timesteps.length - 1];

  return (
    <div className="report-root mx-auto flex w-full max-w-4xl flex-col gap-6 py-2 text-[14px] text-text">
      <header className="flex flex-col gap-4 rounded-[24px] border border-[var(--hairline)] bg-surface-1 p-6 shadow-warm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="type-display text-text">
              CUTWISE{" "}
              <span className="font-script text-[44px] font-bold text-coral">
                analysis
              </span>{" "}
              report
            </h1>
            {video.is_demo_precomputed ? (
              <div>
                <span className="inline-flex items-center rounded-full bg-tint-sky px-3 py-0.5 text-[11.5px] font-medium text-sky-ink">
                  {COPY.demoBadge}
                </span>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="no-print ui-squash rounded-full bg-coral px-4 py-2 text-[12.5px] font-semibold text-surface-1 shadow-sm hover:bg-[#EB4C51]"
          >
            Print / Save as PDF
          </button>
        </div>

        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          <Stat label="Job ID" value={analysis.job_id} />
          <Stat label="Generated at" value={generatedAt ?? "pending"} />
          <Stat label="Analysis status" value={analysis.status} />
          <Stat label="Predicted neural response" value={neural.status} />
        </dl>
        <ScienceNote>{COPY.notLiveScan}</ScienceNote>
      </header>

      <Section id="video" title="Video">
        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          <Stat label="Source file" value={video.file} />
          <Stat
            label="Duration"
            value={formatNumber(video.duration_s, 2)}
            unit="s"
          />
          <Stat
            label="Frame rate"
            value={formatNumber(video.fps, 2)}
            unit="fps"
          />
          <Stat label="Resolution" value={`${video.width} × ${video.height}`} />
          <Stat label="Audio track" value={video.has_audio ? "yes" : "no"} />
          <Stat label="Shots" value={String(shots.length)} />
        </dl>
      </Section>

      <Section id="status" title="Analysis status and model metadata">
        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          <Stat
            label="Contract version"
            value={String(analysis.contract_version)}
          />
          <Stat label="Model" value={neural.model} />
          <Stat label="Licence" value={neural.licence} />
          <Stat
            label="Modalities"
            value={neural.modalities.join(", ") || "none listed"}
          />
          <Stat label="Mesh" value={neural.mesh} />
          <Stat label="Vertices" value={String(neural.vertices)} />
          <Stat label="Timesteps" value={String(timesteps.length)} />
          <Stat label="Predictions file" value={neural.predictions_file} />
          <Stat
            label="Hemodynamic offset"
            value={formatNumber(neural.hemodynamic_offset_s, 1)}
            unit="s"
          />
          <Stat label="Offset applied by" value={neural.offset_applied_by} />
        </dl>
        {stageErrors.length === 0 ? (
          <p className="type-caption">No stage errors recorded.</p>
        ) : (
          <ul className="flex list-disc flex-col gap-1 pl-4 text-[12.5px]">
            {stageErrors.map((e, i) => (
              <li key={`${e.stage}-${i}`}>
                <span className="font-mono">{e.stage}</span>: {e.error}
              </li>
            ))}
          </ul>
        )}
        {neuralCompleted ? null : <NotAvailable reason={neuralReason} />}
      </Section>

      <Section id="shots" title="Shots">
        {shots.length === 0 ? (
          <NotAvailable reason="analysis.json contains no shots." />
        ) : (
          <ShotTable shots={shots} jobId={jobId} />
        )}
      </Section>

      <Section id="graph" title="Predicted neural response over time">
        {!neuralCompleted ? (
          <NotAvailable reason={neuralReason} />
        ) : signal === null ? (
          <NotAvailable reason="signal_summary.json was not returned by the backend (404)." />
        ) : series.length === 0 ? (
          <NotAvailable reason="signal_summary.json contains no series points." />
        ) : (
          <div className="flex flex-col gap-2">
            <StaticGraph
              series={series}
              duration={video.duration_s}
              recStarts={recStarts}
            />
            <ScienceNote>{COPY.unitText}</ScienceNote>
            <ScienceNote>
              {COPY.offsetNotes[neural.offset_applied_by] ??
                "Offset handling is not recorded in analysis.json."}
            </ScienceNote>
          </div>
        )}
      </Section>

      <Section id="snapshots" title="Cortical snapshots at recommendation starts">
        {!neuralCompleted ? (
          <NotAvailable reason={neuralReason} />
        ) : sortedRecs.length === 0 ? (
          <p className="type-caption">
            No recommendations in this job, so no cortical snapshots.
          </p>
        ) : snapshots.length === 0 ? (
          <NotAvailable reason="No recommendation start time maps to a timestep in analysis.json." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {snapshots.map((s) => {
                const ts = timesteps[s.index];
                return (
                  <figure key={s.index} className="flex flex-col gap-1.5">
                    <BrainSnapshot index={s.index} view="left" size={200} />
                    <figcaption className="font-mono text-[11px] tabular-nums text-text-secondary">
                      timestep {ts.index}, [{ts.start_s.toFixed(2)},{" "}
                      {ts.end_s.toFixed(2)}), predicted fMRI response
                      {s.clamped ? ` (clamped to ${s.clamped})` : ""}
                      <br />
                      From recommendation #{s.rec}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
            <ScienceNote>{COPY.brainAlwaysOnLabel}</ScienceNote>
            <ScienceNote>{COPY.vertexOrderAssumption}</ScienceNote>
          </>
        )}
      </Section>

      <Section id="experiments" title="Experiments">
        <ScienceNote>{COPY.experimentLine}</ScienceNote>
        {sortedRecs.length === 0 ? (
          <>
            <p className="type-caption">
              No recommendations generated for this job.
            </p>
            {recordedRecStageErrors.map((e, i) => (
              <p key={i} className="text-[12.5px] text-danger">
                {e.stage}: {e.error}
              </p>
            ))}
          </>
        ) : (
          <div className="flex flex-col gap-4">
            {sortedRecs.map((rec, i) => (
              <RecommendationCard key={`${rec.start_time}-${i}`} rec={rec} index={i} />
            ))}
          </div>
        )}
      </Section>

      <Section id="method" title="Methodology and timing alignment">
        {signal?.method ? (
          <p className="font-mono text-[12px] text-text">{signal.method}</p>
        ) : (
          <NotAvailable
            reason={
              signal
                ? "signal_summary.json has no method field."
                : neuralCompleted
                  ? "signal_summary.json was not returned by the backend (404)."
                  : neuralReason
            }
          />
        )}
        {signal?.parameters ? (
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-[12px] border border-[var(--hairline)] bg-surface-2/65 p-3 font-mono text-[11.5px] tabular-nums text-text">
            {JSON.stringify(signal.parameters, null, 2)}
          </pre>
        ) : (
          <NotAvailable reason="signal_summary.json has no parameters." />
        )}
        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          <Stat
            label="First timestep"
            value={
              firstTs
                ? `[${firstTs.start_s.toFixed(2)}, ${firstTs.end_s.toFixed(2)})`
                : "n/a"
            }
          />
          <Stat
            label="Last timestep"
            value={
              lastTs
                ? `[${lastTs.start_s.toFixed(2)}, ${lastTs.end_s.toFixed(2)})`
                : "n/a"
            }
          />
          <Stat label="Offset applied by" value={neural.offset_applied_by} />
        </dl>
        <ScienceNote>
          {COPY.offsetNotes[neural.offset_applied_by] ??
            "Offset handling is not recorded in analysis.json."}
        </ScienceNote>
        <ScienceNote>{COPY.vertexOrderAssumption}</ScienceNote>
        <ScienceNote>{COPY.timingRules}</ScienceNote>
      </Section>

      <Section id="limitations" title="Limitations">
        {limitations.length === 0 ? (
          <NotAvailable reason="analysis.json lists no limitations." />
        ) : (
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-[13px] leading-relaxed text-text-secondary">
            {limitations.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
        <ScienceNote>{COPY.notLiveScan}</ScienceNote>
      </Section>

      <Section id="licence" title="Licence and attribution">
        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          <Stat label="Model" value={neural.model} />
          <Stat label="Licence" value={neural.licence} />
        </dl>
        <ScienceNote>{COPY.licenceLine}</ScienceNote>
        <ScienceNote>{COPY.licenceNonCommercial}</ScienceNote>
      </Section>
    </div>
  );
}
