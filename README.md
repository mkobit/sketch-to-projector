# Sketch to Projector

Sketch to Projector is an independent, open-source drawing uploader for compatible 160 × 128 RGB565 Bluetooth projectors. Choose a gallery drawing or import your own layered SVG or photo. Sketch to Projector makes drawing steps and sends them from your browser to the projector. The app and gallery are available offline after the first load.

## Local development

```sh
mise trust
mise install --locked
mise exec -- bun install --frozen-lockfile
mise run check
mise run dev
```

Open [Sketch to Projector in mock mode](http://127.0.0.1:8000/?mock=1) to connect and project without hardware. Use **Kid View** to hide the studio controls while tracing. The app requests a screen wake lock while the projector is connected.

The app targets Chrome on Android over HTTPS. The local loopback URL also supports service workers. Run `mise run build` to build the static site in `dist/`.

## Curated gallery

Add a 160 × 128 SVG with contiguous `data-step` groups and an optional `data-color` group to `public/gallery/`. Register it in `public/gallery/index.json` and run `bun run validate:svg`.

For each gallery contribution, record the author, source, and permission to distribute it. Keep vendor artwork, firmware, and app assets out of the repository.

## Deploy to Cloudflare Pages

Create a Cloudflare Pages Direct Upload project named `sketch-to-projector` with `main` as the production branch. Set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub Actions secrets. Push `main` to run the checks, build `dist/`, and deploy. You can also deploy with `mise exec -- bun run deploy --branch main`. [Cloudflare Direct Upload with CI](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

## Repository tools

GitHub Actions uses the tool versions from mise and installs dependencies from `bun.lock`. Run `mise run lint:actions` to lint the workflows with Arbitre. Run `gh actions-lock` after changing action references. Use `bun run format` to format source files.

Use [GitHub Issues](https://github.com/mkobit/sketch-to-projector/issues) to report bugs and plan features. See `AGENTS.md` and `.agents/skills/` for projector and gallery rules.

## License

MIT. See [LICENSE](LICENSE).
