"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

/**
 * Desktop magnetic CTA link: subtly follows fine-pointer movement within ±6 px
 * and springs back on leave. Inert on touch devices and reduced-motion.
 */
export function MagneticLink({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLAnchorElement | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [engaged, setEngaged] = useState(false);

  function handlePointerMove(e: React.PointerEvent<HTMLAnchorElement>) {
    if (e.pointerType !== "mouse") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY =
      (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const maxShift = 6;
    setEngaged(true);
    setOffset({
      x: Math.max(-maxShift, Math.min(maxShift, relX * maxShift)),
      y: Math.max(-maxShift, Math.min(maxShift, relY * maxShift)),
    });
  }

  function handlePointerLeave() {
    setEngaged(false);
    setOffset({ x: 0, y: 0 });
  }

  return (
    <Link
      ref={ref}
      href={href}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
      }}
      className={`inline-flex items-center justify-center transition-transform ${
        engaged
          ? "duration-100 ease-out"
          : "duration-[320ms] ease-[cubic-bezier(0.34,1.56,0.64,1)]"
      } motion-reduce:transform-none motion-reduce:transition-none ${className}`}
    >
      {children}
    </Link>
  );
}
