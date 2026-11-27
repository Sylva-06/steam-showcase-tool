# Steam Artwork Desktop

Local desktop adaptation of lannahirave/steam-artwork-simplifier, upstream snapshot
`65a819ca5a289f0131cfc8cadbe7518a338aa2e4`. Licensed AGPL-3.0-or-later.

The Electron shell loads bundled files using the secure `steam-artwork://app` protocol.
It never loads the online Studio. FFmpeg core 0.12.10 and gifski 2.2.0 are bundled;
the original FFmpeg SHA-256 verification is retained. Renderer network requests are
restricted to local resources. User-clicked HTTPS links open in the system browser.
The remote SteamCanvas integration is disabled; conversion previews and the local
artwork library remain available. New works are saved directly to the configured folder. Optional exports use native save dialogs.

Portable data is stored in `data/` beside the packaged executable (or beside
`main.cjs` during development). Both Electron userData and sessionData point there,
including the artwork index, thumbnails, and settings. The app verifies write access
and never silently falls back to AppData. Existing AppData libraries are left
untouched; the library shows the old folder when available. Keep
`data/` and the actual works folders when upgrading or moving the app. Portable releases exclude user data.

## Build

Requires Node.js 24+, npm and Windows x64. From the source root:

```powershell
cd web
npm ci
cd ../desktop
npm ci
node scripts/prepare-assets.cjs
cd ../web
npm run build -- --mode desktop
cd ../desktop
npm start
```

To package, place the official Electron ZIP matching the pinned package version in
`../electron-dist-cache/electron-v45.3.2-win32-x64.zip` relative to the source root
(that is, a sibling directory of the source root). Then:

```powershell
npm run package -- C:\path\to\output
```

Public builds set DESKTOP_SOURCE_REPOSITORY to the GitHub source repository URL before packaging. The release links to the exact version tag in the included source notice. The EXE and its runtime files belong in the same folder.

## Validation

```powershell
npm test
node scripts/creation-switch-smoke.cjs
```

The smoke script uses the actual Electron runtime to check media preview and the production interface. Its artifacts are stored under `desktop/test-results/`.
