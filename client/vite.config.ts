import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const target = process.env.PROXY_TARGET || "http://localhost:8080";

/**
 * PDF.js loads its JBIG2 / JPEG 2000 decoders (common in scanned PDFs) at runtime from a
 * directory URL, so they can't go through the normal hashed-asset pipeline. This serves them
 * in dev and emits them under a versioned path (/assets/pdfjs-<version>/) in the build, which
 * the server already caches immutably. Only the pure-JS fallbacks are shipped: the .wasm
 * versions would need 'wasm-unsafe-eval' in the CSP.
 */
function pdfjsDecoders(): Plugin {
  const pkgJson = createRequire(import.meta.url).resolve("pdfjs-dist/package.json");
  const { version } = JSON.parse(fs.readFileSync(pkgJson, "utf8")) as { version: string };
  const dir = path.join(path.dirname(pkgJson), "wasm");
  const files = ["jbig2_nowasm_fallback.js", "openjpeg_nowasm_fallback.js"];
  const prefix = `/assets/pdfjs-${version}/`;
  return {
    name: "pdfjs-decoders",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.startsWith(prefix) ? req.url.slice(prefix.length) : "";
        if (!files.includes(name)) return next();
        res.setHeader("Content-Type", "text/javascript");
        res.end(fs.readFileSync(path.join(dir, name)));
      });
    },
    generateBundle() {
      for (const name of files) {
        this.emitFile({
          type: "asset",
          fileName: `${prefix.slice(1)}${name}`,
          source: fs.readFileSync(path.join(dir, name)),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsDecoders()],
  optimizeDeps: {
    include: ["pdfmake/build/pdfmake", "pdfmake/build/vfs_fonts"],
  },
  server: {
    host: true,
    proxy: {
      "/api": {
        target,
        changeOrigin: true,
      },
    },
  },
});
