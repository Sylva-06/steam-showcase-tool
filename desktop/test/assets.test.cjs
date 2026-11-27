const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { HEADERS, resolveAsset } = require('../lib/assets.cjs');

test('serves real assets and locale routes, rejects traversal and missing assets', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'artwork-assets-'));
  try {
    await fs.writeFile(path.join(root, 'index.html'), '<html>local app</html>');
    await fs.writeFile(path.join(root, 'core.wasm'), 'wasm');
    assert.equal((await resolveAsset(root, 'steam-artwork://app/zh')).path, path.join(root, 'index.html'));
    assert.equal((await resolveAsset(root, 'steam-artwork://app/core.wasm')).type, 'application/wasm');
    assert.equal(await resolveAsset(root, 'steam-artwork://app/missing.wasm'), null);
    assert.equal(await resolveAsset(root, 'steam-artwork://other/core.wasm'), null);
    assert.equal(await resolveAsset(root, 'steam-artwork://app/%2e%2e%5csecret.txt'), null);
    assert.equal(await resolveAsset(root, 'https://app/core.wasm'), null);
    assert.equal(HEADERS['Cross-Origin-Embedder-Policy'], 'require-corp');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
