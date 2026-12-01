import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
  plugins: [tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: { cloud: ["@supabase/supabase-js"], validation: ["zod"] },
      },
    },
  },
  server: { host: "0.0.0.0", allowedHosts: [".e2b.app"] },
});
