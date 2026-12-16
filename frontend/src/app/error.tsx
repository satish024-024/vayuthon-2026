"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[NeuroScene AI root error]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-6 text-text">
      <div className="w-full max-w-lg border-l-2 border-danger/60 pl-5">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-danger uppercase">
            Application error
          </span>
          <Link
            href="/"
            className="text-[12px] font-medium text-text-secondary underline hover:text-text"
          >
            Back to home
          </Link>
        </div>
        <p className="mb-4 text-[14px] break-words text-text">
          {error.message || "An unexpected client error occurred."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="ui-press rounded-full border border-[var(--border)] bg-surface-2 px-4 py-1.5 text-[12px] font-medium text-text hover:border-text/40"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
