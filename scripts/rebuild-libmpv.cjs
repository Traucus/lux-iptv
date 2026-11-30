'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const electronPkg = require(path.join(root, 'node_modules', 'electron', 'package.json'));
const nodeGyp = require.resolve('node-gyp/bin/node-gyp.js', { paths: [root] });

const result = spawnSync(
  process.execPath,
  [
    nodeGyp,
    'rebuild',
    `--target=${electronPkg.version}`,
    '--dist-url=https://www.electronjs.org/headers',
  ],
  {
    cwd: path.join(root, 'native', 'lux-libmpv'),
    stdio: 'inherit',
  },
);

process.exit(result.status === null ? 1 : result.status);
