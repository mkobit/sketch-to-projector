import { watch } from "node:fs";
import { join } from "node:path";

async function rebuild() {
  const proc = Bun.spawn(["bun", "run", "scripts/build.ts"], {
    stdout: "inherit",
    stderr: "inherit",
  });
  return proc.exited;
}

if ((await rebuild()) !== 0) process.exit(1);

let timer: ReturnType<typeof setTimeout> | null = null;
for (const dir of ["src", "public"]) {
  watch(dir, { recursive: true }, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      console.log("↻ Rebuilding...");
      void rebuild();
    }, 120);
  });
}

const distDir = join(process.cwd(), "dist");
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 8000,
  async fetch(req) {
    const url = new URL(req.url);
    const relPath =
      url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
    const file = Bun.file(join(distDir, relPath));
    if (await file.exists()) {
      return new Response(file, { headers: { "Cache-Control": "no-store" } });
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log(
  `Sketch to Projector dev server running at http://${server.hostname}:${server.port}`,
);
