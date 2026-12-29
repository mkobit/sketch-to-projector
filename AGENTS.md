# Sketch to Projector — Agent Instructions

Sketch to Projector is a zero-CDN, fully static Web Bluetooth drawing studio for `160×128` RGB565 BLE projectors, built with Bun + TypeScript and deployed to Cloudflare Workers.

## Verification Commands
Run all checks before finishing any change:
```bash
bun run check   # typecheck + validate:svg + bun test
bun run build   # emits static dist/
```
For browser testing without physical hardware, start `bun run dev` and open `http://127.0.0.1:8000/?mock=1` to use `MockProjectorTransport`.

## Non-Negotiable Invariants
1. **BLE protocol is hardware-verified — do not refactor byte layouts without hardware testing.**
   - Service UUID: `0000ffe0-0000-1000-8000-00805f9b34fb`
   - Characteristic UUID: `0000ffe3-0000-1000-8000-00805f9b34fb`
   - `Send Image` (`0x01`) 8-byte header: `[0x01, 0x00, 0x00, 0x00, chunkSize, 0x00, compFlag, 0x00]` (default `chunkSize = 0x50` / 80 bytes, `compFlag = 1`).
   - Do not fail a transfer if the final line omits a trailing `OK` after the projector displays the frame.
   - See `.agents/skills/ble-protocol/SKILL.md` for details.
2. **Zero external CDNs & lightweight mobile bundle.**
   - All CSS lives in `src/styles/` (`tokens.css`, `app.css`). Do not add Tailwind CDN, icon font CDNs, or heavy client-side CV/Wasm libraries (e.g., OpenCV).
3. **Human-curated static gallery.**
   - Every file in `public/gallery/` must pass `bun run validate:svg` (`viewBox="0 0 160 128"`, contiguous `<g data-step="1..N">`, optional `<g data-color>`, <= 64 KB, no scripts or event handlers).
   - Do not add backend databases, user accounts, or live upload APIs unless explicitly requested.
   - See `.agents/skills/layered-svg/SKILL.md` for details.
4. **Independent branding.**
   - Keep all branding as Sketch to Projector. Do not include third-party projector trademarks, logos, or cartridge artwork.

## Web interface

Before editing HTML, CSS, or browser interactions, use [Modern Web Guidance](.agents/skills/modern-web-guidance/SKILL.md). Run `bun x modern-web-guidance search "<task>"` and `bun x modern-web-guidance retrieve "<guide-id>"`. Use the installed dev dependency so both commands work offline.

## Repo-Local Skills
- `.agents/skills/ble-protocol/SKILL.md` — BLE GATT framing, RGB565 encoding, and mock transport testing.
- `.agents/skills/layered-svg/SKILL.md` — Layered `160×128` SVG contract, sanitization, and gallery curation.

## Deferred Scope (Phase 3)
- Live camera viewfinder with real-time sketch/edge filter preview (`getUserMedia` + throttled `<canvas>` loop) before snapping a photo.
