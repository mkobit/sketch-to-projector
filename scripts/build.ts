import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const distDir = join(process.cwd(), "dist");
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

const result = await Bun.build({
  entrypoints: ["src/main.ts"],
  outdir: distDir,
  target: "browser",
  format: "esm",
  minify: true,
  sourcemap: "external",
  naming: "assets/[name].[ext]",
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

cpSync("src/index.html", join(distDir, "index.html"));
cpSync("src/styles", join(distDir, "styles"), { recursive: true });

cpSync("public", distDir, { recursive: true });

const workerPath = join(distDir, "sw.js");
const worker = readFileSync(workerPath, "utf8");
const revision = createHash("sha256").update(worker);
const assets = Array.from(new Bun.Glob("**/*").scanSync({ cwd: distDir }))
  .sort()
  .filter((path) => path !== "sw.js" && !path.endsWith(".map"));

for (const path of assets) {
  const contents = readFileSync(join(distDir, path));
  revision.update(JSON.stringify([path, contents.length])).update(contents);
}

writeFileSync(
  workerPath,
  worker
    .replace("__BUILD_REVISION__", revision.digest("hex").slice(0, 16))
    .replace(
      "/* __APP_SHELL__ */ []",
      JSON.stringify(assets.map((path) => `./${path}`)),
    ),
);

console.log("✓ Built static site to dist/");
