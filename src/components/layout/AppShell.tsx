"use client";

import React from "react";
import { TopNav } from "./TopNav";
import { PageTransition } from "./PageTransition";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Diffused animated pastel liquid-glass atmosphere */}
      <div className="mesh-backdrop" aria-hidden="true">
        <div className="mesh-orb mesh-orb-coral" />
        <div className="mesh-orb mesh-orb-pink" />
        <div className="mesh-orb mesh-orb-lavender" />
        <div className="mesh-orb mesh-orb-peach" />
        <div className="mesh-orb mesh-orb-mint" />
      </div>

      {/* Foreground app layer */}
      <div className="relative z-10 flex flex-col min-h-screen">
        <TopNav />

        {/* Near-white frosted glass canvas with animated route transitions */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 pb-12">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
