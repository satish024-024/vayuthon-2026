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
        className="flex flex-col justify-center gap-2.5 rounded-[var(--radius)] border border-danger/50 bg-surface-1 p-4 text-[12px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] tracking-[0.08em] text-danger uppercase">
            {this.props.label} error
          </span>
          <button
            type="button"
            onClick={this.handleReset}
            className="ui-press rounded-[var(--radius)] border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-text hover:border-text-muted"
          >
            Retry
          </button>
        </div>
        <p className="font-mono text-[12px] break-words text-text">
          {error.message || "Unexpected render failure."}
        </p>
        {this.props.fallbackNote ? (
          <p className="text-[12px] text-text-muted">{this.props.fallbackNote}</p>
        ) : null}
      </div>
    );
  }
}
