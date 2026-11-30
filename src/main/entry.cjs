// CJS entry point — sets hardware acceleration policy BEFORE any ESM imports
const { app } = require('electron');
const path = require('node:path');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');

const smokeTest = process.argv.includes('--smoke-test');

// The smoke test must never read or write the user's data. This has to run
// before app.ready, so it lives here and not in the ESM bundle.
if (smokeTest) {
  app.setPath('userData', mkdtempSync(path.join(tmpdir(), 'lux-smoke-')));
}

// A packaged smoke test checks what the package ships, whatever the environment says.
if (!process.env.LUX_LIBMPV_DIR || (smokeTest && app.isPackaged)) {
  process.env.LUX_LIBMPV_DIR = app.isPackaged
    ? path.join(process.resourcesPath, 'libmpv')
    : path.join(__dirname, '..', '..', 'vendor', 'libmpv');
}

// Linux/Windows Chromium GPU off unless LUX_HW_ACCEL=true, before ESM import.
// Windows GPU compositor otherwise covers the libmpv child HWND.
if (
  String(process.env.LUX_HW_ACCEL || '').toLowerCase() !== 'true' &&
  (process.platform === 'linux' || process.platform === 'win32')
) {
  app.disableHardwareAcceleration();
}

console.info('[lux] LUX_LIBMPV_DIR=', process.env.LUX_LIBMPV_DIR);

// Load the real ESM entry point
import('./index.js').catch((error) => {
  console.error('[lux] could not load the app', error);
  // Without this the smoke test would stay alive with no window and no report.
  if (smokeTest) {
    app.exit(1);
    return;
  }
  throw error;
});
