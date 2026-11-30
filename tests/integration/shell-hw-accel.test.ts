import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  shouldDisableHwAccel,
  readHwAccelOverride,
} from '../../src/main/config/hw-accel';

/**
 * HW-acceleration policy tests. The production code in `src/main/index.ts`
 * applies the decision via `app.disableHardwareAcceleration()` before
 * `app.whenReady()` resolves — that side effect is not exercised here
 * (no Electron runtime in vitest), but the *policy* is the actual
 * production logic, not a duplicate.
 */
describe('shouldDisableHwAccel (policy)', () => {
  it('disables on Linux when LUX_HW_ACCEL is not set', () => {
    expect(shouldDisableHwAccel('linux', undefined)).toBe(true);
  });

  it('disables on Linux when LUX_HW_ACCEL is empty', () => {
    expect(shouldDisableHwAccel('linux', '')).toBe(true);
  });

  it('disables on Linux when LUX_HW_ACCEL is "false"', () => {
    expect(shouldDisableHwAccel('linux', 'false')).toBe(true);
  });

  it('disables on Linux when LUX_HW_ACCEL is "FALSE" (case-insensitive)', () => {
    expect(shouldDisableHwAccel('linux', 'FALSE')).toBe(true);
  });

  it('keeps enabled on Linux when LUX_HW_ACCEL=true', () => {
    expect(shouldDisableHwAccel('linux', 'true')).toBe(false);
  });

  it('keeps enabled on Linux when LUX_HW_ACCEL=TRUE (case-insensitive)', () => {
    expect(shouldDisableHwAccel('linux', 'TRUE')).toBe(false);
  });

  it('keeps enabled on Linux when LUX_HW_ACCEL=True', () => {
    expect(shouldDisableHwAccel('linux', 'True')).toBe(false);
  });

  it('keeps enabled on macOS regardless of override', () => {
    expect(shouldDisableHwAccel('darwin', undefined)).toBe(false);
    expect(shouldDisableHwAccel('darwin', 'false')).toBe(false);
  });

  it('disables on Windows so libmpv child HWND is visible', () => {
    expect(shouldDisableHwAccel('win32', undefined)).toBe(true);
    expect(shouldDisableHwAccel('win32', 'false')).toBe(true);
  });

  it('keeps enabled on Windows when LUX_HW_ACCEL=true', () => {
    expect(shouldDisableHwAccel('win32', 'true')).toBe(false);
  });
});

describe('readHwAccelOverride (reads process.env)', () => {
  it('returns shouldDisable=true on Linux and Windows without override', () => {
    expect(readHwAccelOverride({}).shouldDisable).toBe(
      process.platform === 'linux' || process.platform === 'win32',
    );
  });

  it('honors an explicit LUX_HW_ACCEL=true in the provided env', () => {
    const decision = readHwAccelOverride({ LUX_HW_ACCEL: 'true' });
    expect(decision.override).toBe('true');
    expect(decision.shouldDisable).toBe(false);
  });
});

describe('entry.cjs applies GPU policy before ESM import', () => {
  const source = readFileSync(join(__dirname, '../../src/main/entry.cjs'), 'utf8');

  it('disables Linux/Windows GPU unless LUX_HW_ACCEL=true, before importing index.js', () => {
    expect(source).toMatch(/LUX_HW_ACCEL/);
    expect(source).toMatch(/win32/);
    expect(source.indexOf('disableHardwareAcceleration')).toBeLessThan(source.indexOf("import('./index.js')"));
    expect(source).not.toMatch(
      /if \(process\.platform === 'linux'\) \{\s*app\.disableHardwareAcceleration\(\);\s*\}/,
    );
  });

  it('points packaged LUX_LIBMPV_DIR at extraResources libmpv, not vendor/', () => {
    expect(source).toMatch(/app\.isPackaged/);
    expect(source).toMatch(/resourcesPath/);
    expect(source).toMatch(/['"]libmpv['"]/);
    expect(source.indexOf('isPackaged')).toBeLessThan(source.indexOf("import('./index.js')"));
  });
});
