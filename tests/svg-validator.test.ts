import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateLayeredSvg } from "../src/svg/validate";
import type { GalleryItem } from "../src/types";

describe("validateLayeredSvg", () => {
  test("all bundled curated gallery SVGs pass validation", () => {
    const galleryDir = join(process.cwd(), "public", "gallery");
    const items = JSON.parse(
      readFileSync(join(galleryDir, "index.json"), "utf8"),
    ) as GalleryItem[];
    expect(items.length).toBeGreaterThan(0);

    for (const item of items) {
      const svgText = readFileSync(join(galleryDir, item.file), "utf8");
      const res = validateLayeredSvg(svgText, item.file);
      expect(res.valid).toBe(true);
      expect(res.errors).toEqual([]);
      expect(res.stepCount).toBeGreaterThan(0);
    }
  });

  test("rejects script injection and inline event handlers", () => {
    const bad = `<svg viewBox="0 0 160 128"><g data-step="1" onclick="alert(1)"><script>alert(1)</script><path d="M0 0 L10 10"/></g></svg>`;
    const res = validateLayeredSvg(bad, "bad.svg");
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("<script>"))).toBe(true);
    expect(res.errors.some((e) => e.includes("event handler"))).toBe(true);
  });

  test("rejects non-contiguous data-step numbering", () => {
    const gap = `<svg viewBox="0 0 160 128"><g data-step="1"></g><g data-step="3"></g></svg>`;
    const res = validateLayeredSvg(gap, "gap.svg");
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("contiguous"))).toBe(true);
  });

  test("rejects wrong viewBox dimensions", () => {
    const wrongVb = `<svg viewBox="0 0 512 512"><g data-step="1"></g></svg>`;
    const res = validateLayeredSvg(wrongVb, "wrong.svg");
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("viewBox"))).toBe(true);
  });
});
