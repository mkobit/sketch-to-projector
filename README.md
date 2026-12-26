# SketchBeam

SketchBeam is an independent drawing studio for 160 × 128 RGB565 BLE projectors. Use a curated layered SVG or import a photo to make drawing steps and a final color guide. The app runs in the browser and stores the app and gallery for offline use.

## Local development

```sh
mise trust
mise install --locked
mise exec -- bun install --frozen-lockfile
mise run check
mise run dev
```

Open [SketchBeam in mock mode](http://127.0.0.1:8000/?mock=1) to connect and project without hardware. Use **Kid View** to hide the studio controls while tracing. The app requests a screen wake lock while the projector is connected.

The app targets Chrome on Android over HTTPS. The local loopback URL also supports service workers. Run `mise run build` to build the static site in `dist/`.

## Curated gallery

Add a 160 × 128 SVG with contiguous `data-step` groups and an optional `data-color` group to `public/gallery/`. Register it in `public/gallery/index.json` and run `bun run validate:svg`.

## Deploy to Cloudflare Pages

Create a Cloudflare Pages Direct Upload project named `sketchbeam` with `main` as the production branch. Set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub Actions secrets. Push `main` to run the checks, build `dist/`, and deploy. You can also deploy with `mise exec -- bun run deploy --branch main`. [Cloudflare Direct Upload with CI](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

## Repository tools

GitHub Actions uses the Bun version from mise and installs dependencies from `bun.lock`. Run `gh actions-lock` after changing action references. Use `bun run format` to format source files.

Use Beads for issue tracking. Run `bd init --prefix sketchbeam --init-if-missing --skip-agents --skip-hooks` to set up the local database in a fresh clone. See `AGENTS.md` and `.agents/skills/` for projector and gallery rules.

## License

MIT. See [LICENSE](LICENSE).
