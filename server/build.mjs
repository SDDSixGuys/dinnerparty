// Bundles the server (and the local bootstrap script) into self-contained files so the
// production image ships without node_modules. Type checking is done separately by tsc.
import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts", "src/scripts/bootstrapLocal.ts"],
  outdir: "dist",
  outbase: "src",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  sourcemap: true,
  minifySyntax: true,
  legalComments: "none",
  logLevel: "info",
});
