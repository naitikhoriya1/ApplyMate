"use client";

import React from "react";
import { usePathname } from "next/navigation";

interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Triggers a liquid-glass top shimmer loader bar, diagonal specular canvas sweep,
 * and staggered page entrance animation on every route change.
 */
export function PageTransition({ children }: PageTransitionProps) {
  const pathname = usePathname() || "/";

  return (
    <>
      {/* Top liquid shimmer progress loader bar */}
      <div key={`bar-${pathname}`} className="route-progress-track" aria-hidden="true">
        <div className="route-progress-fill" />
      </div>

      {/* Frosted glass canvas wrapper with diagonal light sweep */}
      <div className="glass-canvas rounded-[32px] p-5 sm:p-7 lg:p-9 min-h-[calc(100vh-8rem)] relative overflow-x-clip">
        <div key={`sweep-${pathname}`} className="canvas-sweep" aria-hidden="true" />
        <div key={`page-${pathname}`} className="page-liquid-enter">
          {children}
        </div>
      </div>
    </>
  );
}
