const path = require('node:path');
const fs = require('node:fs/promises');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.gif': 'image/gif', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip',
};

const HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: blob:; frame-src 'none'; object-src 'none'; base-uri 'self'",
};

async function resolveAsset(root, rawURL) {
  const url = new URL(rawURL);
  if (url.protocol !== 'steam-artwork:' || url.hostname !== 'app') return null;
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return null; }
  if (pathname.includes('\\') || pathname.includes('\0')) return null;
  const relative = pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative || 'index.html');
  if (!file.startsWith(path.resolve(root) + path.sep) && file !== path.resolve(root, 'index.html')) return null;
  let resolved = file;
  try {
    if (!(await fs.stat(file)).isFile()) return null;
  } catch {
    // Only known app routes may fall back to the entry point; missing assets must fail.
    if (!/^\/(?:en|zh|uk|cs|es)\/?$/.test(pathname)) return null;
    resolved = path.join(root, 'index.html');
  }
  return { path: resolved, type: MIME[path.extname(resolved)] || 'application/octet-stream' };
}

module.exports = { HEADERS, resolveAsset };
