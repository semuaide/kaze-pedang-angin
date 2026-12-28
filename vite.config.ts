import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "/kaze-pedang-angin/",
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1600 },
});
