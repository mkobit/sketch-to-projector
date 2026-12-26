import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validateLayeredSvg } from "../src/svg/validate";
import type { GalleryItem } from "../src/types";

const galleryDir = join(process.cwd(), "public", "gallery");
const manifestPath = join(galleryDir, "index.json");

let failed = false;

const rawManifest = readFileSync(manifestPath, "utf8");
const items = JSON.parse(rawManifest) as GalleryItem[];

if (!Array.isArray(items) || items.length === 0) {
  console.error("✗ public/gallery/index.json must be a non-empty array.");
  process.exit(1);
}

const listedFiles = new Set<string>();
const seenIds = new Set<string>();

for (const item of items) {
  if (!item.id || !item.title || !item.file) {
    console.error(`✗ Invalid gallery manifest entry: ${JSON.stringify(item)}`);
    failed = true;
    continue;
  }
  if (seenIds.has(item.id)) {
    console.error(`✗ Duplicate gallery id "${item.id}" in index.json`);
    failed = true;
  }
  seenIds.add(item.id);
  listedFiles.add(item.file);

  const svgPath = join(galleryDir, item.file);
  let svgText: string;
  try {
    svgText = readFileSync(svgPath, "utf8");
  } catch {
    console.error(`✗ Missing gallery SVG file: ${item.file}`);
    failed = true;
    continue;
  }

  const res = validateLayeredSvg(svgText, item.file);
  for (const w of res.warnings) {
    console.warn(`! ${w}`);
  }
  if (!res.valid) {
    failed = true;
    for (const err of res.errors) {
      console.error(`✗ ${err}`);
    }
  } else {
    console.log(
      `✓ ${item.file} (${res.stepCount} steps${res.hasColorLayer ? " + color" : ""}, ${res.byteSize} B)`,
    );
  }
}

for (const entry of readdirSync(galleryDir)) {
  if (entry.endsWith(".svg") && !listedFiles.has(entry)) {
    console.error(
      `✗ Unlisted SVG in public/gallery/: ${entry} (add to index.json or remove)`,
    );
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}
console.log(`✓ Validated ${items.length} curated gallery drawings.`);
