"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export interface OriginMenuItem {
  id: string;
  label: string;
  hint?: string;
  href?: string;
  onSelect?: () => void;
}

/**
 * Origin-aware popover menu anchored to its trigger button corner.
 * Animates scale + opacity from the trigger origin and respects reduced-motion.
 */
export function OriginMenu({
  label,
  items,
  align = "right",
  triggerClassName = "",
  icon,
}: {
  label: string;
  items: readonly OriginMenuItem[];
  align?: "left" | "right";
  triggerClassName?: string;
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className={`ui-squash inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-surface-1 px-3 py-1.5 text-[12px] font-medium text-text hover:border-text/30 hover:bg-surface-2 ${triggerClassName}`}
      >
        {icon}
        <span>{label}</span>
        <svg
          aria-hidden="true"
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          className={`text-text-muted transition-transform duration-120 motion-reduce:transition-none ${
            open ? "rotate-180" : ""
          }`}
        >
          <path
            d="M3 4.5 6 7.5 9 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          style={{
            transformOrigin: align === "right" ? "top right" : "top left",
          }}
          className={`cutwise-origin-open shadow-popover absolute top-[calc(100%+6px)] z-50 min-w-[216px] rounded-[16px] border border-[var(--hairline)] bg-surface-1 p-1.5 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {items.map((item) => {
            const content = (
              <span className="flex w-full items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-text">
                  {item.label}
                </span>
                {item.hint ? (
                  <span className="font-mono text-[11px] text-text-muted tabular-nums">
                    {item.hint}
                  </span>
                ) : null}
              </span>
            );

            if (item.href) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center rounded-[10px] px-2.5 py-2 text-left transition-colors duration-120 hover:bg-surface-2 motion-reduce:transition-none"
                >
                  {content}
                </a>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
                className="flex w-full items-center rounded-[10px] px-2.5 py-2 text-left transition-colors duration-120 hover:bg-surface-2 motion-reduce:transition-none"
              >
                {content}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
