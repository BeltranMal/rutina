import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

// GitHub Pages sirve el repo bajo /rutina/. En dev la base es "/".
export default defineConfig(({ command, isPreview }) => ({
  base: command === "build" || isPreview ? "/rutina/" : "/",
  plugins: [preact()],
  build: { target: "es2022" }
}));
