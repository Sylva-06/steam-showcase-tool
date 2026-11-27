const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const source = path.join(root, 'web/node_modules/@ffmpeg/core/dist/esm');
const target = path.join(root, 'web/public/vendor/ffmpeg/0.12.10');
const expected = {
  'ffmpeg-core.js': '67a48f11645f85439f3fde4f2119042c16b374b910206b7a7a24f342e28dcae3',
  'ffmpeg-core.wasm': '9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7',
};
fs.mkdirSync(target, { recursive: true });
for (const [file, hash] of Object.entries(expected)) {
  const bytes = fs.readFileSync(path.join(source, file));
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(`FFmpeg integrity mismatch: ${file}`);
  fs.writeFileSync(path.join(target, file), bytes);
}
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(target, 'ARTWORK_STUDIO_LICENSE.txt'));
console.log('Bundled FFmpeg core 0.12.10; both integrity checks passed.');

const multiSource = path.join(root, 'web/node_modules/@ffmpeg/core-mt/dist/esm');
const multiTarget = path.join(root, 'web/public/vendor/ffmpeg-mt/0.12.10');
const multiExpected = {
  'ffmpeg-core.js': '270a2e6ff945e173238610669a3f7132df5f9c52698a9bf708cf5c2ab6bda0de',
  'ffmpeg-core.wasm': 'be2c97605366b78f3f13e21b52e81a55a79e1f29c133b03a68ec187b1a2ec41a',
  'ffmpeg-core.worker.js': 'f77898d631dc010b45c29c23cb4379c611a7d7b131bf591d08a656bb729a4ca3',
};
fs.mkdirSync(multiTarget, { recursive: true });
for (const [file, hash] of Object.entries(multiExpected)) {
  const bytes = fs.readFileSync(path.join(multiSource, file));
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(`FFmpeg MT integrity mismatch: ${file}`);
  fs.writeFileSync(path.join(multiTarget, file), bytes);
}
console.log('Bundled multi-thread FFmpeg core 0.12.10; all three integrity checks passed.');
