"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { COPY } from "@/lib/copy";
import { JobProvider, useJob } from "@/lib/job-context";

function JobShell({ children }: { children: ReactNode }) {
  const { jobId, analysis, loading, error, reload } = useJob();
  const pathname = usePathname();
  const base = `/jobs/${encodeURIComponent(jobId)}`;

  const navItems = [
    { href: base, label: "Workspace" },
    { href: `${base}/shots`, label: "Shots" },
    { href: `${base}/experiments`, label: "Experiments" },
    { href: `${base}/report`, label: "Report" },
  ];

  if (loading && !analysis) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6 text-text-muted">
        Loading job {jobId}...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-lg rounded-[var(--radius)] border border-danger bg-surface-1 p-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-danger">
              Error {error.status > 0 ? `(${error.status})` : "(Network)"}
            </span>
            <Link
              href="/"
              className="text-xs text-text-muted underline hover:text-text"
            >
              Back to jobs
            </Link>
          </div>
          <p className="mb-4 text-sm text-text">{error.message}</p>
          <button
            type="button"
            onClick={reload}
            className="rounded-[var(--radius)] border border-border bg-surface-2 px-3 py-1.5 text-xs text-text hover:border-accent"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const neuralStatus = analysis?.neural.status ?? "unavailable";
  const neuralBadgeClass =
    neuralStatus === "completed"
      ? "border-ok text-ok"
      : neuralStatus === "failed"
        ? "border-danger text-danger"
        : "border-border text-text-muted";

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="border-b border-border bg-surface-1 px-4 py-2">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/"
              className="font-mono text-xs font-semibold tracking-wider text-text hover:text-accent"
            >
              CUTWISE
            </Link>
            <nav
              aria-label="Job navigation"
              className="flex items-center gap-1"
            >
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-[var(--radius)] px-2.5 py-1 text-xs transition-colors ${
                      active
                        ? "border border-accent bg-accent-dim text-text"
                        : "border border-transparent text-text-muted hover:bg-surface-2 hover:text-text"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-text-muted tabular-nums">
              {jobId}
            </span>
            {analysis?.video.is_demo_precomputed && (
              <span className="rounded-[var(--radius)] border border-accent bg-accent-dim px-2 py-0.5 text-[11px] text-text">
                {COPY.demoBadge}
              </span>
            )}
            <span
              className={`rounded-[var(--radius)] border px-2 py-0.5 font-mono text-[11px] ${neuralBadgeClass}`}
            >
              neural: {neuralStatus}
            </span>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1600px] flex-1 p-3">
        {children}
      </main>
    </div>
  );
}

export default function JobLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  const jobId = typeof params?.id === "string" ? params.id : "";

  return (
    <JobProvider jobId={jobId}>
      <JobShell>{children}</JobShell>
    </JobProvider>
  );
}
