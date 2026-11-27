const fs = require('node:fs');
const path = require('node:path');

function resolveDataDirectory({ packaged, executable, desktopDirectory, testProfile }) {
  if (testProfile) return path.resolve(testProfile);
  return path.join(packaged ? path.dirname(executable) : desktopDirectory, 'data');
}

function prepareDataDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true });
  // Verify real write access, including Windows ACLs; never silently fall back to AppData.
  const probe = path.join(directory, `.write-check-${process.pid}-${Date.now()}`);
  fs.writeFileSync(probe, '', { flag: 'wx' });
  fs.unlinkSync(probe);
}

module.exports = { resolveDataDirectory, prepareDataDirectory };
