"use client";

import { useSyncExternalStore } from "react";

let cachedClientNow: Date | null = null;
const noopSubscribe = () => () => {};

/**
 * Returns `null` during SSR/prerender (safe for Next.js Cache Components)
 * and a stable client `Date` instance once mounted in the browser.
 */
export function useClientNow(): Date | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => {
      if (!cachedClientNow) {
        cachedClientNow = new Date();
      }
      return cachedClientNow;
    },
    () => null
  );
}
