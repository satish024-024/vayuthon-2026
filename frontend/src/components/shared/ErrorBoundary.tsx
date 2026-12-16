"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  label: string;
  fallbackNote?: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[CUTWISE ${this.props.label}]`, error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex flex-col justify-center gap-2.5 rounded-[14px] border border-danger/40 bg-surface-warn p-4 text-[13px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-danger uppercase">
            {this.props.label} error
          </span>
          <button
            type="button"
            onClick={this.handleReset}
            className="ui-press rounded-full border border-[var(--border)] bg-surface-1 px-3 py-1 text-[12px] font-medium text-text hover:border-text/40"
          >
            Retry
          </button>
        </div>
        <p className="font-mono text-[12px] break-words text-text">
          {error.message || "Unexpected render failure."}
        </p>
        {this.props.fallbackNote ? (
          <p className="text-[12px] text-text-secondary">
            {this.props.fallbackNote}
          </p>
        ) : null}
      </div>
    );
  }
}
