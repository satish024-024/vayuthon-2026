"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  title?: string;
  ariaLabel?: string;
}

interface PillGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  blurOnSelect = false,
  size = "md",
  mono = false,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  blurOnSelect?: boolean;
  size?: "sm" | "md";
  mono?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [pill, setPill] = useState<PillGeometry | null>(null);

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current.get(value);
    if (!activeBtn) {
      setPill(null);
      return;
    }
    const next: PillGeometry = {
      left: activeBtn.offsetLeft,
      top: activeBtn.offsetTop,
      width: activeBtn.offsetWidth,
      height: activeBtn.offsetHeight,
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
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure, options.length]);

  const padClass =
    size === "sm"
      ? "px-2.5 py-0.5 text-[11px]"
      : "px-3.5 py-1 text-[12px]";

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={`relative inline-flex flex-wrap items-center gap-0.5 rounded-full border border-[var(--hairline)] bg-surface-2 p-1 ${
        disabled ? "opacity-50" : ""
      }`}
    >
      {pill ? (
        <span
          aria-hidden="true"
          style={{
            width: pill.width,
            height: pill.height,
            transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
          }}
          className="pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-text shadow-xs transition-[transform,width,height] duration-[250ms] ease-[cubic-bezier(0.34,1.35,0.64,1)] motion-reduce:transition-none"
        />
      ) : null}

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) {
                btnRefs.current.set(opt.value, el);
              } else {
                btnRefs.current.delete(opt.value);
              }
            }}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            aria-label={opt.ariaLabel}
            title={opt.title}
            onClick={(e: MouseEvent<HTMLButtonElement>) => {
              onChange(opt.value);
              if (blurOnSelect) {
                e.currentTarget.blur();
              }
            }}
            className={`relative z-10 rounded-full font-medium whitespace-nowrap transition-[transform,color] duration-[220ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-x-[1.04] active:scale-y-[0.94] disabled:pointer-events-none motion-reduce:transform-none motion-reduce:transition-none ${padClass} ${
              mono ? "font-mono tabular-nums" : ""
            } ${
              active
                ? pill
                  ? "text-surface-1"
                  : "bg-text text-surface-1"
                : "text-text-secondary hover:text-text"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
