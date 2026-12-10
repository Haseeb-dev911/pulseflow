"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "down" | "left" | "right" | "zoom" | "none";
  threshold?: number;
}

const HIDDEN_CLASSES: Record<NonNullable<ScrollRevealProps["direction"]>, string> = {
  up: "opacity-0 translate-y-6 scale-[0.985]",
  down: "opacity-0 -translate-y-6 scale-[0.985]",
  left: "opacity-0 translate-x-6",
  right: "opacity-0 -translate-x-6",
  zoom: "opacity-0 scale-95",
  none: "opacity-0",
};

const VISIBLE_CLASSES = "opacity-100 translate-y-0 translate-x-0 scale-100";

export function ScrollReveal({
  children,
  className,
  delay = 0,
  direction = "up",
  threshold = 0.12,
}: ScrollRevealProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = React.useState(false);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold, rootMargin: "0px 0px -40px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: delay ? `${delay}ms` : undefined,
        transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={cn(
        "transition-all duration-700 will-change-transform motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none",
        isVisible ? VISIBLE_CLASSES : HIDDEN_CLASSES[direction],
        className
      )}
    >
      {children}
    </div>
  );
}
