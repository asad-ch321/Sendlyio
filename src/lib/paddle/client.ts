import { useEffect, useState, useCallback } from "react";
import { initializePaddle, type Paddle, type Environments } from "@paddle/paddle-js";
import { getPaddleClientConfig } from "./config.functions";

type PaddleConfig = { token: string; environment: Environments };

let cachedConfig: PaddleConfig | null = null;
let configPromise: Promise<PaddleConfig | null> | null = null;
let configChecked = false;

async function fetchPaddleConfig(): Promise<PaddleConfig | null> {
  if (cachedConfig) return cachedConfig;
  if (configPromise) return configPromise;
  configPromise = getPaddleClientConfig()
    .then((res) => {
      configChecked = true;
      if (!res?.token) return null;
      cachedConfig = { token: res.token, environment: res.environment as Environments };
      return cachedConfig;
    })
    .catch(() => {
      configChecked = true;
      return null;
    });
  return configPromise;
}

let paddleSingleton: Paddle | null = null;
let paddlePromise: Promise<Paddle | null> | null = null;

async function loadPaddle(): Promise<Paddle | null> {
  if (paddleSingleton) return paddleSingleton;
  if (paddlePromise) return paddlePromise;
  paddlePromise = (async () => {
    const cfg = await fetchPaddleConfig();
    if (!cfg) return null;
    const p = await initializePaddle({
      environment: cfg.environment,
      token: cfg.token,
    });
    paddleSingleton = p ?? null;
    return paddleSingleton;
  })();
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

/**
 * Hook reporting whether Paddle has been configured on the server.
 * Resolves once the server config fetch completes.
 */
export function usePaddleConfigured() {
  const [state, setState] = useState<{ checked: boolean; configured: boolean }>({
    checked: configChecked,
    configured: cachedConfig !== null,
  });
  useEffect(() => {
    if (state.checked) return;
    let active = true;
    fetchPaddleConfig().then((cfg) => {
      if (active) setState({ checked: true, configured: cfg !== null });
    });
    return () => {
      active = false;
    };
  }, [state.checked]);
  return state;
}

/**
 * Back-compat export. May be stale during initial load — prefer usePaddleConfigured().
 */
export const paddleConfigured = true;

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
  const { configured } = usePaddleConfigured();

  const openCheckout = useCallback(
    async (opts: OpenCheckoutOptions) => {
      const p = paddle ?? (await loadPaddle());
      if (!p) {
        console.warn("Paddle is not configured. Set PADDLE_CLIENT_TOKEN secret.");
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

  /**
   * Launch checkout for a one-time credit top-up. `credits` rides along in
   * custom_data so the Paddle webhook knows how many credits to grant.
   */
  const openTopupCheckout = useCallback(
    async (opts: { priceId: string; userEmail: string; userId: string; credits: number; successUrl?: string }) => {
      const p = paddle ?? (await loadPaddle());
      if (!p) {
        console.warn("Paddle is not configured. Set PADDLE_CLIENT_TOKEN secret.");
        return;
      }
      p.Checkout.open({
        items: [{ priceId: opts.priceId, quantity: 1 }],
        customer: { email: opts.userEmail },
        customData: {
          user_id: opts.userId,
          credits: String(opts.credits),
        },
        settings: {
          displayMode: "overlay",
          theme: "dark",
          successUrl: opts.successUrl ?? `${window.location.origin}/billing?checkout=topup`,
          allowLogout: false,
        },
      });
    },
    [paddle],
  );

  return { openCheckout, openTopupCheckout, ready: !!paddle, configured };
}
