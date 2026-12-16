"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function JobError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[CUTWISE job error]", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-bg p-6 text-text">
      <div className="w-full max-w-lg rounded-[var(--radius)] border border-danger/60 bg-surface-1 p-6">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] tracking-[0.08em] text-danger uppercase">
            Workspace error
          </span>
          <Link
            href="/"
            className="text-[12px] text-text-muted underline hover:text-text"
          >
            Back to jobs
          </Link>
        </div>
        <p className="mb-4 text-[13px] break-words text-text">
          {error.message || "An error occurred while rendering this job view."}
        </p>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="ui-press rounded-[var(--radius)] border border-border bg-surface-2 px-3 py-1.5 text-[12px] font-medium text-text hover:border-text-muted"
          >
            Try again
          </button>
          <Link
            href="/"
            className="ui-press rounded-[var(--radius)] border border-[var(--hairline)] px-3 py-1.5 text-[12px] text-text-muted hover:text-text"
          >
            All jobs
          </Link>
        </div>
      </div>
    </div>
  );
}
