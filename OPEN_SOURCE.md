# Steam Artwork Desktop — source and distribution

This is a modified desktop adaptation of [Steam Artwork Studio](https://github.com/lannahirave/steam-artwork-simplifier). Existing copyright notices and the AGPL-3.0-or-later license are retained. No GitHub publication or website deployment is performed by the build scripts.

## What is included

- `LICENSE-ARTWORK-STUDIO.txt`: the application license; `THIRD_PARTY_NOTICES.md` and `licenses/`: third-party attribution and license texts.
- The runtime retains Electron's `LICENSE` and `LICENSES.chromium.html`.

Public distributions provide corresponding source via the versioned repository link in this notice and on the release page. Install dependencies from the npm lockfiles with an internet connection.

## Build on Windows x64

Use Node.js 24 or newer and npm. Extract the source to a writable folder, then run:

```powershell
npm ci --prefix web
npm ci --prefix desktop
node desktop/scripts/prepare-assets.cjs
npm run build --prefix web -- --mode desktop
npm start --prefix desktop
```

To create a portable release, place the official `electron-v45.3.2-win32-x64.zip` in `../electron-dist-cache/` relative to the source root and run `node desktop/scripts/package.cjs`. The script uses a new version-specific release directory and refuses to replace an existing one. Keep the complete resulting application folder; the EXE alone is not sufficient.

## Validate

```powershell
npm test --prefix web
npm test --prefix desktop
node desktop/scripts/creation-switch-smoke.cjs
```

The desktop scripts use isolated test profiles. To check a packaged application, set `DESKTOP_PACKAGED_EXE` to its absolute EXE path before running the desktop UI script. Test results are written under `desktop/test-results/`. `tall-seam-animation.gif` is an original four-frame diagonal-line test fixture, not a user's artwork.

## Processing dependencies

FFmpeg core is the unchanged `@ffmpeg/core@0.12.10` WebAssembly package. `desktop/scripts/prepare-assets.cjs` records and verifies the exact bundled JS/WASM checksums. Package metadata declares GPL-2.0-or-later. The upstream source and build recipes are at https://github.com/ffmpegwasm/ffmpeg.wasm and the FFmpeg source is at https://github.com/FFmpeg/FFmpeg.

GIF encoding uses unchanged `gifski-wasm@2.2.0` (AGPL-3.0-or-later); upstream source: https://github.com/jamsinclair/gifski-wasm. The application now passes the resolved output dimensions explicitly and verifies the actual GIF header.

## Artwork and reference images

The application links to Steam community examples and help pages. Their content and trademarks belong to their respective rights holders.

## Changes in this adaptation

Local Electron processing and portable data storage; black/gray desktop design; portrait/landscape layout recommendations; independent multi-row slices; plain-language showcase and repair guides; resource links with real Steam examples; profile comment formatting notes; five-language desktop text, native menus and in-app guidance; preserved tall GIF output dimensions. See CHANGELOG.md for application changes.

Desktop split-video conversion also bundles the unmodified `@ffmpeg/core-mt` 0.12.10 distribution. Rebuild its three verified offline assets with `node desktop/scripts/prepare-assets.cjs`; version, source and license details are in THIRD_PARTY_NOTICES.md. The desktop app selects it only when isolated shared memory is available, and bounds active decoder threads to four.
