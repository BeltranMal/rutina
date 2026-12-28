import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";

/** Anuncia el 3D en el HTML: el navegador lo baja sin demorar la app y el service worker sabe qué guardar. */
const prefetch3D: Plugin = {
  name: "prefetch-3d",
  transformIndexHtml: {
    order: "post",
    handler: (_, { bundle }) => Object.values(bundle ?? {}).filter((f) => f.type === "chunk" && f.isDynamicEntry)
      .map((f) => ({ tag: "link", attrs: { rel: "prefetch", as: "script", crossorigin: true, href: "/rutina/" + f.fileName }, injectTo: "head" as const }))
  }
};

// GitHub Pages sirve el repo bajo /rutina/. En dev la base es "/".
export default defineConfig(({ command, isPreview }) => ({
  base: command === "build" || isPreview ? "/rutina/" : "/",
  plugins: [preact(), prefetch3D],
  build: { target: "es2022" }
}));
