import { createServerFn } from "@tanstack/react-start";

/**
 * Returns the public Paddle client config (token + environment).
 * The client token is a publishable identifier, safe to expose to the browser.
 */
export const getPaddleClientConfig = createServerFn({ method: "GET" }).handler(async () => {
  const token = process.env.PADDLE_CLIENT_TOKEN ?? null;
  const envRaw = (process.env.PADDLE_ENV ?? "live").toLowerCase();
  const environment = envRaw === "sandbox" ? "sandbox" : "production";
  return { token, environment };
});
