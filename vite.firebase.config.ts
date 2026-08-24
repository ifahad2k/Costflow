import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "firebase-src",
  publicDir: "../public",
  plugins: [react()],
  build: {
    outDir: "../firebase-dist",
    emptyOutDir: true,
    sourcemap: false,
  },
});
