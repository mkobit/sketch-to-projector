---
name: layered-svg
description: Canonical 160x128 layered SVG drawing format, security sanitization rules, and curated gallery workflow for Sketch to Projector.
---

# Sketch to Projector Layered SVG Contract

## Canonical Structure
Every drawing in `public/gallery/` (and any AI-generated or user-imported `.svg`) follows this schema:

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 128">
  <g data-color="true">
    <!-- Optional flat color fills shown on the final Color Guide step -->
  </g>
  <g data-step="1" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <!-- Step 1: largest/primary silhouette strokes -->
  </g>
  <g data-step="2" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <!-- Step 2: secondary shapes -->
  </g>
</svg>
```

## Validation Rules (`bun run validate:svg`)
- Must have root `<svg>` with `viewBox="0 0 160 128"` (160×120 produces a warning).
- Must contain at least one `<g data-step="1">` and contiguous step numbers `1..N` with no gaps or duplicates.
- At most one `<g data-color>` group (optional).
- Maximum file size: **64 KB** (keeps mobile rasterization and offline PWA cache fast).
- **Security**: Zero `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `javascript:` URIs, `on*=` event handlers, or external `http://`/`https://` `href` links.

## Curating the Gallery
1. Add the `.svg` file under `public/gallery/<id>.svg`.
2. Add an entry (`id`, `title`, `emoji`, `file`) to `public/gallery/index.json`.
3. Run `bun run validate:svg` and `bun test` before committing.
