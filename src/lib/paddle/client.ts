import { useEffect, useState, useCallback } from "react";
import { initializePaddle, type Paddle, type Environments } from "@paddle/paddle-js";

/**
 * Reads Paddle client config from Vite env. Returns null if not configured
 * (so the UI can render disabled checkout buttons until secrets are set).
 */
function getPaddleConfig() {
  const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN as string | undefined;
  const env = (import.meta.env.VITE_PADDLE_ENV as Environments | undefined) ?? "sandbox";
  if (!token) return null;
  return { token, environment: env };
}

export const paddleConfigured = !!getPaddleConfig();

let paddleSingleton: Paddle | null = null;
let paddlePromise: Promise<Paddle | null> | null = null;

async function loadPaddle(): Promise<Paddle | null> {
  if (paddleSingleton) return paddleSingleton;
  if (paddlePromise) return paddlePromise;
  const cfg = getPaddleConfig();
  if (!cfg) return null;
  paddlePromise = initializePaddle({
    environment: cfg.environment,
    token: cfg.token,
  }).then((p) => {
    paddleSingleton = p ?? null;
    return paddleSingleton;
  });
  return paddlePromise;
}

/**
 * Hook to access the initialized Paddle instance.
 * Returns null while loading or if not configured.
 */
export function usePaddle() {
  const [paddle, setPaddle] = useState<Paddle | null>(paddleSingleton);
  useEffect(() => {
    if (paddleSingleton) return;
    let active = true;
    loadPaddle().then((p) => {
      if (active) setPaddle(p);
    });
    return () => {
      active = false;
    };
  }, []);
  return paddle;
}

export interface OpenCheckoutOptions {
  priceId: string;
  userEmail: string;
  userId: string;
  planId: string;
  billingCycle: "monthly" | "annual";
  trialDays?: number;
  successUrl?: string;
}

/**
 * Hook returning a `openCheckout` function that launches the Paddle overlay.
 * Pre-fills email + attaches custom_data so the webhook can match the user.
 */
export function useCheckout() {
  const paddle = usePaddle();

  const openCheckout = useCallback(
    async (opts: OpenCheckoutOptions) => {
      const p = paddle ?? (await loadPaddle());
      if (!p) {
        // Surface in console; UI should also gate the button via paddleConfigured.
        console.warn("Paddle is not configured. Set VITE_PADDLE_CLIENT_TOKEN.");
        return;
      }
      p.Checkout.open({
        items: [{ priceId: opts.priceId, quantity: 1 }],
        customer: { email: opts.userEmail },
        customData: {
          user_id: opts.userId,
          plan_id: opts.planId,
          billing_cycle: opts.billingCycle,
        },
        settings: {
          displayMode: "overlay",
          theme: "dark",
          successUrl: opts.successUrl ?? `${window.location.origin}/billing?checkout=success`,
          allowLogout: false,
        },
      });
    },
    [paddle],
  );

  return { openCheckout, ready: !!paddle, configured: paddleConfigured };
}
