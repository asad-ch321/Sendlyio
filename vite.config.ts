import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Self-hosted on Vercel + Supabase.
// The config wrapper provides the TanStack Start / React / Tailwind / alias setup
// and defaults the Nitro deploy preset to Cloudflare. We force the Vercel preset so
// `vite build` emits Vercel's Build Output API (.vercel/output) instead.
export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's server entry to src/server.ts (our SSR error wrapper).
    server: { entry: "server" },
  },
  nitro: {
    preset: "vercel",
  },
});
