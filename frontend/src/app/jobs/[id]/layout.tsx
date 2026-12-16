"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { OriginMenu, type OriginMenuItem } from "@/components/shared/OriginMenu";
import { WorkspaceSkeleton } from "@/components/workspace/WorkspaceSkeleton";
import { COPY } from "@/lib/copy";
import { JobProvider, useJob } from "@/lib/job-context";
import { getTime } from "@/lib/playback";
import { fmtTime } from "@/lib/timeline";

interface TabGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

function JobShell({ children }: { children: ReactNode }) {
  const { jobId, analysis, loading, error, isOfflineDemo, reload } = useJob();
  const pathname = usePathname();
  const router = useRouter();
  const base = `/jobs/${encodeURIComponent(jobId)}`;
  const [copiedNote, setCopiedNote] = useState(false);

  const navItems = useMemo(
    () => [
      { href: base, label: "Workspace" },
      { href: `${base}/shots`, label: "Shots" },
      { href: `${base}/experiments`, label: "Experiments" },
      { href: `${base}/report`, label: "Report" },
    ],
    [base]
  );

  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const [pill, setPill] = useState<TabGeometry | null>(null);

  const measureNav = useCallback(() => {
    const activeEl = linkRefs.current.get(pathname);
    if (!activeEl) {
      setPill(null);
      return;
    }
    const next: TabGeometry = {
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
    };
    setPill((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.width === next.width &&
      prev.height === next.height
        ? prev
        : next
    );
  }, [pathname]);

  useLayoutEffect(() => {
    measureNav();
    const el = navRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureNav());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureNav]);

  const menuItems = useMemo<OriginMenuItem[]>(
    () => [
      {
        id: "copy-link",
        label: copiedNote ? "Timestamp link copied" : "Copy moment link",
        hint: fmtTime(getTime()),
        onSelect: () => {
          const t = getTime().toFixed(2);
          const url = `${window.location.origin}${base}?t=${t}`;
          void navigator.clipboard?.writeText(url).catch(() => undefined);
          setCopiedNote(true);
          setTimeout(() => setCopiedNote(false), 1800);
        },
      },
      {
        id: "open-report",
        label: "Open printable report",
        hint: "PDF",
        onSelect: () => router.push(`${base}/report`),
      },
      {
        id: "reload-job",
        label: "Refresh analysis data",
        onSelect: () => reload(),
      },
      {
        id: "all-jobs",
        label: "All jobs",
        href: "/",
      },
    ],
    [base, copiedNote, reload, router]
  );

  const isWorkspaceRoute = pathname === base;
  const isAnalyzingRoute = pathname === `${base}/analyzing`;
  if (isAnalyzingRoute) {
    return <>{children}</>;
  }

  if (loading && !analysis) {
    return <WorkspaceSkeleton />;
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="w-full max-w-lg border-l-2 border-danger/60 pl-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-danger">
              Error {error.status > 0 ? `(${error.status})` : "(Network)"}
            </span>
            <Link
              href="/"
              className="text-xs font-medium text-text-secondary underline hover:text-text"
            >
              Back to jobs
            </Link>
          </div>
          <p className="mb-1.5 text-sm font-medium text-text">{error.message}</p>
          <p className="mb-4 text-xs text-text-secondary">
            Other saved jobs remain available on the home screen. Retry once the backend is running, or return to all jobs.
          </p>
          <button
            type="button"
            onClick={reload}
            className="ui-press rounded-full border border-[var(--border)] bg-surface-2 px-4 py-1.5 text-xs font-medium text-text hover:border-text/40"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }
  const neuralStatus = analysis?.neural.status ?? "unavailable";
  const neuralTextClass =
    neuralStatus === "completed"
      ? "text-text-secondary"
      : neuralStatus === "failed"
        ? "text-danger"
        : "text-text-muted";
  const neuralDotClass =
    neuralStatus === "completed"
      ? "bg-ok"
      : neuralStatus === "failed"
        ? "bg-danger"
        : "bg-text-muted";

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="sticky top-0 z-40 border-b border-[var(--hairline)] bg-bg/95 print:hidden">
        <div className="mx-auto flex h-12 max-w-[1680px] items-center justify-between gap-2 px-2.5 sm:gap-4 sm:px-3 lg:px-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-5">
            <Link
              href="/"
              className="ui-press flex shrink-0 items-center gap-1.5 text-text hover:opacity-80 sm:gap-2"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-coral"
              />
              <span className="whitespace-nowrap text-[10px] font-semibold tracking-[0.02em] sm:text-[12.5px] sm:tracking-[0.06em]">
                NeuroScene AI
              </span>
            </Link>

            <nav
              ref={navRef}
              aria-label="Job navigation"
              className="relative inline-flex min-w-0 items-center gap-0.5 rounded-full border border-[var(--hairline)] bg-surface-2 p-0.5 sm:p-1"
            >
              {pill ? (
                <span
                  aria-hidden="true"
                  style={{
                    width: pill.width,
                    height: pill.height,
                    transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
                  }}
                  className="pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-text shadow-xs transition-[transform,width,height] duration-[220ms] ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
                />
              ) : null}

              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    ref={(el) => {
                      if (el) {
                        linkRefs.current.set(item.href, el);
                      } else {
                        linkRefs.current.delete(item.href);
                      }
                    }}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative z-10 rounded-full px-1.5 py-1 text-[10.5px] font-medium whitespace-nowrap transition-colors duration-120 sm:px-3.5 sm:text-[12px] motion-reduce:transition-none ${
                      active
                        ? pill
                          ? "text-surface-1"
                          : "bg-text text-surface-1"
                        : "text-text-secondary hover:text-text"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {analysis?.video.is_demo_precomputed && (
              <span className="hidden text-[12px] text-text-muted md:inline">
                {isOfflineDemo ? COPY.offlineDemoBadge : COPY.demoBadge}
              </span>
            )}
            <span className="hidden font-mono text-[12px] tabular-nums text-text-muted lg:inline">
              {jobId}
            </span>
            <span
              className={`hidden items-center gap-1.5 text-[12px] sm:inline-flex ${neuralTextClass}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${neuralDotClass}`}
              />
              neural {neuralStatus}
            </span>
            <div className="hidden sm:block">
              <OriginMenu label="Actions" items={menuItems} align="right" />
            </div>
          </div>
        </div>
      </header>
      <main
        className={`mx-auto flex w-full min-w-0 max-w-[1680px] flex-1 flex-col ${
          isWorkspaceRoute ? "" : "p-3 lg:p-6"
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
