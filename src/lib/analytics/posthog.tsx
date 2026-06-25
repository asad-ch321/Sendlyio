import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import posthog from "posthog-js";

// PostHog product analytics.
// The PROJECT API key (phc_...) is a PUBLIC, client-side key — it ships in the
// browser bundle and is visible to every visitor (same as the Supabase anon
// key). It is NOT a secret. Hardcoded as the default so analytics work out of
// the box, with an optional env override for rotation without a code change.
const POSTHOG_KEY =
  (import.meta.env.VITE_POSTHOG_KEY as string | undefined) ||
  "phc_wgipCN427JN8PwiE8eJe5GtPcfrmQy4cRgKRXZEHGJPx";
const POSTHOG_HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || "https://us.i.posthog.com";

let initialized = false;

function ensureInit(): boolean {
  if (typeof window === "undefined") return false;
  if (!POSTHOG_KEY) return false;
  if (!initialized) {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      // We send pageviews manually on route change (SPA navigation).
      capture_pageview: false,
      capture_pageleave: true,
      // Capture Core Web Vitals (LCP, INP, CLS) for performance + SEO insight.
      capture_performance: { web_vitals: true },
      // Only create person profiles for identified users — keeps anonymous
      // visitor volume (and cost) down while still tracking funnels.
      person_profiles: "identified_only",
    });
    initialized = true;
  }
  return true;
}

/**
 * Mount once near the app root. Initializes PostHog on the client and sends a
 * $pageview every time the route changes.
 */
export function PostHogTracker() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!ensureInit()) return;
    // Avoid a duplicate capture for the very first effect run + same path.
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    posthog.capture("$pageview", { $current_url: window.location.href });
  }, [pathname]);

  return null;
}

/** Optional helpers for tagging known users / custom events elsewhere in the app. */
export function identifyUser(id: string, props?: Record<string, unknown>) {
  if (!ensureInit()) return;
  posthog.identify(id, props);
}

export function resetAnalytics() {
  if (typeof window === "undefined" || !POSTHOG_KEY) return;
  posthog.reset();
}

export function trackEvent(event: string, props?: Record<string, unknown>) {
  if (!ensureInit()) return;
  posthog.capture(event, props);
}
