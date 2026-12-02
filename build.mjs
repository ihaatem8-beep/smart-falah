import { build } from "esbuild";
await build({
  entryPoints: ["src/ui/main.ts"],
  outfile: "public/js/app.js",
  bundle: true,
  format: "esm",
  target: "es2020",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  logLevel: "info",
});
