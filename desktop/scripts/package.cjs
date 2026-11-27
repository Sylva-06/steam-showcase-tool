const fs = require('node:fs');
const path = require('node:path');
const { packager } = require('@electron/packager');
const JSZip = require('../../web/node_modules/jszip');

const desktop = path.resolve(__dirname, '..');
const root = path.dirname(desktop);
const packageMetadata = JSON.parse(fs.readFileSync(path.join(desktop, 'package.json'), 'utf8'));
const stage = path.join(desktop, 'app', packageMetadata.version);
const release = path.join(desktop, 'release', packageMetadata.version);

function zipTree(zip, directory, prefix) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const name = prefix + entry.name;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) zipTree(zip, file, name + '/');
    else zip.file(name, fs.readFileSync(file));
  }
}

async function main() {
  const sourceRepository = process.env.DESKTOP_SOURCE_REPOSITORY;
  if (sourceRepository && !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(sourceRepository)) {
    throw new Error('DESKTOP_SOURCE_REPOSITORY must be a GitHub repository URL.');
  }
  if (!fs.existsSync(path.join(root, 'web/dist/index.html'))) throw new Error('Build web first: npm run build -- --mode desktop');
  if (fs.existsSync(stage) || fs.existsSync(release)) throw new Error('This release version already exists. Preserve it and choose a new version.');
  fs.mkdirSync(stage, { recursive: true });
  fs.copyFileSync(path.join(desktop, 'main.cjs'), path.join(stage, 'main.cjs'));
  fs.copyFileSync(path.join(desktop, 'preload.cjs'), path.join(stage, 'preload.cjs'));
  fs.cpSync(path.join(desktop, 'assets'), path.join(stage, 'assets'), { recursive: true });
  fs.cpSync(path.join(desktop, 'lib'), path.join(stage, 'lib'), { recursive: true });
  fs.cpSync(path.join(root, 'web/dist'), path.join(stage, 'web'), { recursive: true });
  const metadata = JSON.parse(fs.readFileSync(path.join(desktop, 'package.json'), 'utf8'));
  delete metadata.devDependencies;
  delete metadata.scripts;
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(metadata, null, 2));
  const version = require('../node_modules/electron/package.json').version;
  const paths = await packager({
    dir: stage, out: release, name: 'SteamArtworkDesktop', executableName: 'SteamArtworkDesktop',
    platform: 'win32', arch: 'x64', electronVersion: version,
    electronZipDir: path.resolve(root, '../electron-dist-cache'),
    asar: true, overwrite: true, prune: false,
    icon: path.join(desktop, 'assets', 'icon.ico'),
    appVersion: metadata.version, appCopyright: 'Artwork Studio contributors; AGPL-3.0-or-later',
    win32metadata: { ProductName: 'Steam Artwork Desktop', FileDescription: 'Offline Steam showcase artwork tool' },
  });
  const folder = paths[0];
  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(folder, 'LICENSE-ARTWORK-STUDIO.txt'));
  const sourceInfo = fs.readFileSync(path.join(root, 'OPEN_SOURCE.md'), 'utf8');
  const sourceLink = sourceRepository
    ? `\n[对应源码 / Corresponding source — v${metadata.version}](${sourceRepository}/tree/v${metadata.version})\n`
    : '';
  fs.writeFileSync(path.join(folder, 'OPEN_SOURCE.md'), sourceLink + sourceInfo);
  fs.cpSync(path.join(root, 'licenses'), path.join(folder, 'licenses'), { recursive: true });
  fs.copyFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), path.join(folder, 'THIRD_PARTY_NOTICES.md'));
  const output = process.argv[2] ? path.resolve(process.argv[2]) : release;
  fs.mkdirSync(output, { recursive: true });
  const archive = new JSZip();
  zipTree(archive, folder, 'SteamArtworkDesktop/');
  const name = `SteamArtworkDesktop-${metadata.version}-Windows-x64.zip`;
  fs.writeFileSync(path.join(output, name), await archive.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } }));
  if (path.resolve(output) !== path.resolve(release)) {
    fs.cpSync(folder, path.join(output, `SteamArtworkDesktop-${metadata.version}`), { recursive: true });
  }
  console.log('Portable release:', path.join(output, name));
  console.log('Executable:', path.join(folder, 'SteamArtworkDesktop.exe'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
