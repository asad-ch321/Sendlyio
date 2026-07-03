import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import type { PostHog } from "posthog-js";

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

// posthog-js is ~50KB gzipped. Loading it as a static import bundles it into the
// main chunk and slows down first paint / hydration. We instead import it lazily
// (a separate chunk fetched after the app is interactive) so analytics never sit
// on the critical rendering path.
let phPromise: Promise<PostHog | null> | null = null;

function loadPosthog(): Promise<PostHog | null> {
  if (typeof window === "undefined" || !POSTHOG_KEY) return Promise.resolve(null);
  if (!phPromise) {
    phPromise = import("posthog-js").then(({ default: posthog }) => {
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
      return posthog;
    });
  }
  return phPromise;
}

/**
 * Mount once near the app root. Lazily initializes PostHog on the client and
 * sends a $pageview every time the route changes.
 */
export function PostHogTracker() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    // Avoid a duplicate capture for the very first effect run + same path.
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const href = window.location.href;
    void loadPosthog().then((ph) => ph?.capture("$pageview", { $current_url: href }));
  }, [pathname]);

  return null;
}

/** Optional helpers for tagging known users / custom events elsewhere in the app. */
export function identifyUser(id: string, props?: Record<string, unknown>) {
  void loadPosthog().then((ph) => ph?.identify(id, props));
}

export function resetAnalytics() {
  void loadPosthog().then((ph) => ph?.reset());
}

export function trackEvent(event: string, props?: Record<string, unknown>) {
  void loadPosthog().then((ph) => ph?.capture(event, props));
}
