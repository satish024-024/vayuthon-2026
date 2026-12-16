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

  const isWorkspaceRoute = pathname === base;
  const neuralStatus = analysis?.neural.status ?? "unavailable";
  const neuralDotClass =
    neuralStatus === "completed"
      ? "bg-ok"
      : neuralStatus === "failed"
        ? "bg-danger"
        : "bg-text-muted";

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="sticky top-0 z-40 border-b border-[var(--hairline)] bg-bg/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-11 max-w-[1680px] items-center justify-between gap-4 px-3 lg:px-5">
          <div className="flex items-center gap-5">
            <Link
              href="/"
              className="ui-press font-mono text-[12px] font-semibold tracking-[0.12em] text-text hover:text-accent"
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
                    aria-current={active ? "page" : undefined}
                    className={`ui-press relative rounded-[var(--radius)] px-2.5 py-1 text-[12px] font-medium ${
                      active
                        ? "bg-surface-2 text-text"
                        : "text-text-muted hover:bg-surface-1 hover:text-text"
                    }`}
                  >
                    {item.label}
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2.5 -bottom-[9px] h-[2px] rounded-full bg-accent"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden items-center gap-3 sm:flex">
            {analysis?.video.is_demo_precomputed && (
              <span className="rounded-[var(--radius)] bg-surface-1 px-2 py-0.5 text-[11px] text-text-muted">
                {COPY.demoBadge}
              </span>
            )}
            <span className="font-mono text-[12px] text-text-muted tabular-nums">
              {jobId}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-text-muted tabular-nums">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${neuralDotClass}`}
              />
              neural {neuralStatus}
            </span>
          </div>
        </div>
      </header>
      <main
        className={`mx-auto flex w-full max-w-[1680px] flex-1 flex-col ${
          isWorkspaceRoute ? "" : "p-3 lg:p-5"
        }`}
      >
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
