// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const root = join(__dirname, '../..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

type Manifest = {
  engines: { node: string };
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  build: {
    asarUnpack?: string[];
    npmRebuild?: boolean;
    nsis?: { include?: string; oneClick?: boolean; perMachine?: boolean };
    extraResources?: Array<{ from: string; filter?: string[] }>;
  };
};

const pkg = JSON.parse(read('package.json')) as Manifest;

describe('supported platform (C03)', () => {
  it('declares Electron 45 with an exact version, only as a dev dependency', () => {
    expect(pkg.dependencies.electron).toBeUndefined();
    expect(pkg.devDependencies.electron).toMatch(/^45\.\d+\.\d+$/);
  });

  it('pins node-gyp and requires Node 24', () => {
    expect(pkg.devDependencies['node-gyp']).toMatch(/^13\.\d+\.\d+$/);
    expect(pkg.engines.node).toBe('>=24.15.0');
    expect(read('.nvmrc').trim()).toBe('24');
  });

  it('builds the native addon with the pinned node-gyp and a fixed Node-API version', () => {
    const script = read('scripts/rebuild-libmpv.cjs');
    expect(script).not.toMatch(/npx/);
    expect(script).toMatch(/node-gyp\/bin\/node-gyp\.js/);
    expect(read('native/lux-libmpv/binding.gyp')).toMatch(/NAPI_VERSION=8/);
  });

  it('builds without POSIX-only commands', () => {
    expect(pkg.scripts['build:main']).toBe('node scripts/build-main.mjs');
    expect(pkg.scripts.build).not.toMatch(/electron-builder/);
    expect(pkg.scripts['package:win']).toMatch(/electron-builder --win/);
    expect(pkg.scripts['dev:main']).toMatch(/build-main\.mjs --assets-only/);
    expect(pkg.scripts['dev:main']).not.toMatch(/node -e/);
  });

  it('unpacks native modules and does not rebuild them while packaging', () => {
    expect(pkg.build.asarUnpack).toContain('**/*.node');
    expect(pkg.build.npmRebuild).toBe(false);
  });
});

describe('Windows installer permissions (C03)', () => {
  it('uses the include script in a per-user installer', () => {
    expect(pkg.build.nsis).toMatchObject({
      include: 'installer/installer.nsh',
      oneClick: true,
      perMachine: false,
    });
    expect(existsSync(join(root, 'installer/installer.nsh'))).toBe(true);
  });

  it('grants only read and execute to ALL APPLICATION PACKAGES', () => {
    const script = read('installer/installer.nsh');
    const grants = script.match(/\/grant\S*\s+\S+/g) ?? [];
    expect(grants).toEqual(['/grant *S-1-15-2-1:(OI)(CI)(RX)']);
  });

  it('grants only when the folder is named like the app, and reports a failure', () => {
    const script = read('installer/installer.nsh');
    expect(script).toMatch(/!macro customInstall/);
    expect(script).toMatch(/\$\{GetFileName\} "\$INSTDIR" \$R0/);
    // Branches of the folder-name guard, matched by their two-space indentation.
    const guard =
      /\n {2}\$\{If\} \$R0 == "\$\{APP_FILENAME\}"\r?\n([\s\S]*?)\r?\n {2}\$\{Else\}\r?\n([\s\S]*?)\r?\n {2}\$\{EndIf\}/.exec(
        script,
      );
    const [, matching = '', other = ''] = guard ?? [];
    expect(matching).toContain('/grant');
    expect(other).not.toContain('icacls');
    expect(script.replace(matching, '')).not.toMatch(/nsExec/);
    expect(other).toMatch(/MessageBox .*\/SD IDOK/);
    expect(matching).toMatch(/\$\{If\} \$R1 != 0[\s\S]*MessageBox .*\/SD IDOK/);
  });

  it('ships only the verified library from vendor/libmpv, fetched while packaging', () => {
    const vendor = pkg.build.extraResources?.find((entry) => entry.from === 'vendor/libmpv');

    expect(vendor?.filter).toEqual(['libmpv-2.dll', 'SOURCE.txt']);
    expect(pkg.scripts['package:win']).toBe(
      'npm run libmpv:fetch && npm run rebuild:libmpv && npm run build && electron-builder --win --publish never',
    );
  });
});

describe('browser tests own the bridge mock (C03)', () => {
  it('keeps window.luxAPI out of the product HTML', () => {
    expect(read('src/renderer/index.html')).not.toMatch(/window\.luxAPI/);
  });

  it('gives Playwright a base URL', () => {
    expect(read('playwright.config.ts')).toMatch(/baseURL:\s*'http:\/\/localhost:5173'/);
  });
});
