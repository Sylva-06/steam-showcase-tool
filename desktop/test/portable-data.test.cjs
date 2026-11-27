const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveDataDirectory, prepareDataDirectory } = require('../lib/portableData.cjs');

test('packaged profile belongs to the executable folder; QA can isolate its profile', () => {
  const base = path.resolve(__dirname, '..');
  const app = path.join(base, 'test-results', 'portable-path-test');
  assert.equal(resolveDataDirectory({ packaged: true, executable: path.join(app, 'Artwork.exe'), desktopDirectory: base }), path.join(app, 'data'));
  assert.equal(resolveDataDirectory({ packaged: false, executable: 'electron', desktopDirectory: base }), path.join(base, 'data'));
  assert.equal(resolveDataDirectory({ packaged: true, executable: 'app.exe', testProfile: app }), app);
});

test('preparing a profile preserves existing data and reports unusable paths', () => {
  const results = path.resolve(__dirname, '../test-results');
  fs.mkdirSync(results, { recursive: true });
  const scratch = fs.mkdtempSync(path.join(results, 'portable-test-'));
  const directory = path.join(scratch, 'data');
  prepareDataDirectory(directory);
  const saved = path.join(directory, 'existing-artwork');
  fs.writeFileSync(saved, 'keep');
  prepareDataDirectory(directory);
  assert.equal(fs.readFileSync(saved, 'utf8'), 'keep');
  assert.deepEqual(fs.readdirSync(directory), ['existing-artwork']);
  assert.throws(() => prepareDataDirectory(saved));
});
