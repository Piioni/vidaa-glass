#!/usr/bin/env node
/* Build the Q0804 "Minimal Glass" native Home candidate (own design).
 * Pattern: alvidaa's build-native-75u8qtuk.cjs. The stock bundle and the
 * output contain vendor code and stay in the gitignored build/; the stock
 * sha256 pins the exact TV revision.
 * Parts: the 75U8QTUK SDK adapter (contract-verified on this engine),
 * our component, and the shared native entry.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

const ROOT = path.resolve(__dirname, '..');             // minimal-glass/
const VENDOR = path.join(ROOT, 'vendor');
const PRIVATE = path.join(ROOT, 'build');                // gitignored: holds vendor code
const DEFAULT_STOCK = path.join(PRIVATE, 'stock-app.js');
const DEFAULT_OUTPUT = path.join(PRIVATE, 'minimal-glass.js');

const STOCK_HASH = '380d337ecbfa08487768b18cb8342630db1c2880c6e6c14811e6f7d1c72f2c8f';
const PARTS = [
  path.join(VENDOR, 'native-platform-75u8qtuk.js'),
  path.join(ROOT, 'src', 'home.js'),
  path.join(VENDOR, 'native-entry.js')
];

// Shown in Preferencias > Acerca de: the nearest tag, plus commits since it and a dirty mark.
function version() {
  try {
    return require('node:child_process').execSync('git describe --tags --always --dirty', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch (error) {
    return 'dev';
  }
}

function build(stockFile, output) {
  const stock = fs.readFileSync(stockFile);
  assert.equal(hash(stock), STOCK_HASH, 'wrong stock launcher revision');
  const license = fs.readFileSync(path.join(VENDOR, 'LICENSE.free-my-tv'), 'utf8');
  const header = '/* Q0804_MINIMAL_GLASS\n' +
    ' * Own design on the MIT Free My TV scaffold; see LICENSE below and\n' +
    ' * minimal-glass/src/home.js header for attribution.\n' + license + '\n*/\n';
  const candidate = header + stock + '\n;\n' +
    PARTS.map(file => fs.readFileSync(file, 'utf8')).join('\n;\n').replace(/__MG_VERSION__/g, version());
  new vm.Script(candidate, { filename: 'minimal-glass-candidate.js' });
  if (output) {
    const target = path.resolve(output);
    const privateRoot = PRIVATE + path.sep;
    assert.ok(target.startsWith(privateRoot) || target.startsWith('/tmp/'),
      'vendor-containing output must stay private');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, candidate, { mode: 0o600 });
    fs.chmodSync(target, 0o600);
  }
  return candidate;
}

if (require.main === module) {
  const [stock = DEFAULT_STOCK, output = DEFAULT_OUTPUT] = process.argv.slice(2);
  const candidate = build(stock, output);
  const buf = Buffer.from(candidate);
  console.log('Built Minimal Glass candidate: ' + buf.length + ' bytes; sha256 ' + hash(buf));
}
module.exports = { build, STOCK_HASH, PARTS };
