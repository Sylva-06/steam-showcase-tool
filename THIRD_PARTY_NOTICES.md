# Third-Party Notices

## Desktop distribution

- Artwork Studio: AGPL-3.0-or-later. See `OPEN_SOURCE.md` for corresponding application source and build instructions.
- Electron 45.3.2: MIT, with Chromium and other bundled components; see the runtime's `LICENSE` and `LICENSES.chromium.html` files.
- `@ffmpeg/core` 0.12.10: GPL-2.0-or-later; unmodified WebAssembly distribution from `https://github.com/ffmpegwasm/ffmpeg.wasm` (npm package version 0.12.10). The corresponding application source includes the lockfile and checksum validation for the bundled package.
- `@ffmpeg/ffmpeg` and `@ffmpeg/util`: MIT; source and license at `https://github.com/ffmpegwasm/ffmpeg.wasm`.
- React and React DOM: MIT; `https://github.com/facebook/react`.
- React Intl: BSD-3-Clause; `https://github.com/formatjs/formatjs`.
- JSZip: MIT or GPL-3.0-or-later; distributed under MIT, `https://github.com/Stuk/jszip`.

## gifski-wasm

- Package: `gifski-wasm`
- Version: `2.2.0`
- License: `AGPL-3.0-or-later`
- Upstream: <https://github.com/jamsinclair/gifski-wasm>
- License text source used in this repository: `web/node_modules/gifski-wasm/LICENSE`

## Bundled license texts and reference artwork

- Additional dependency license texts are supplied in `licenses/`; Electron runtime licenses remain beside the executable.
- `desktop/test/fixtures/tall-seam-animation.gif` is an original synthetic test fixture created for this project and supplied under the application's license.

## steam-cut

- Embedded audio cover parsing in `web/src/music/audioCover.js` is adapted from `kisukri/steam-cut`, `js/cover.js`, retrieved 2026-11-23.
- Upstream: <https://github.com/kisukri/steam-cut>. Copyright (c) 2026 キスクリ. MIT license supplied in `licenses/steam-cut-MIT.txt`.
- Local changes add file-size, offset, frame and atom boundary checks and a nesting limit. Disc rendering, UI and GIF generation are implemented locally using the existing gifski runtime.

- `desktop/test/fixtures/transparent-loop.gif` is an original deterministic transparency test fixture, supplied under the application license.

## Multithread processing core (desktop 1.0.9)

- `@ffmpeg/core-mt` 0.12.10: GPL-2.0-or-later, unmodified npm ESM distribution from <https://github.com/ffmpegwasm/ffmpeg.wasm>. Same upstream FFmpeg core license supplied in `licenses/FFmpeg-GPL-2.0.txt`.
- Exact npm package integrity is pinned in `web/package-lock.json`. The JS loader, WASM module and pthread worker are individually SHA-256 checked by `desktop/scripts/prepare-assets.cjs` and again at runtime. The original distribution is retained under `web/public/vendor/ffmpeg-mt/0.12.10/` in the corresponding source. See upstream build sources and instructions at <https://github.com/ffmpegwasm/ffmpeg.wasm/tree/v0.12.10>.
