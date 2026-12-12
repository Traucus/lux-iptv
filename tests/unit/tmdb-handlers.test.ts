import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerTmdbHandlers } from '../../src/main/ipc/handlers/tmdb';
import type { TmdbKeyVault } from '../../src/main/services/tmdb-key';
import { createSqlJsDb, initSqlJsModule } from '../../src/main/db/sqljs-adapter';

describe('tmdb IPC handlers', () => {
  let mockVault: TmdbKeyVault;
  let handlers: Record<string, (event: unknown, input?: unknown) => Promise<unknown>>;

  beforeEach(() => {
    mockVault = {
      setTmdbKey: vi.fn(),
      hasTmdbKey: vi.fn(),
      getTmdbKeyPlain: vi.fn(),
      clearTmdbKey: vi.fn(),
    };
    handlers = {};
    // Capture registered handlers
    const mockIpcMain = {
      handle: vi.fn((channel: string, handler: unknown) => {
        handlers[channel] = handler as (event: unknown, input?: unknown) => Promise<unknown>;
      }),
    };
    registerTmdbHandlers(mockIpcMain as unknown as Electron.IpcMain, mockVault);
  });

  describe('tmdb:setKey', () => {
    it('returns INVALID_INPUT for missing key', async () => {
      const result = await handlers['tmdb:setKey']({}, {});
      expect(result).toEqual(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'INVALID_INPUT' }),
        }),
      );
    });

    it('returns INVALID_INPUT for empty key', async () => {
      const result = await handlers['tmdb:setKey']({}, { key: '' });
      expect(result).toEqual(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'INVALID_INPUT' }),
        }),
      );
    });

    it('calls vault.setTmdbKey with valid input', async () => {
      vi.mocked(mockVault.setTmdbKey).mockResolvedValue({ valid: true });
      const result = await handlers['tmdb:setKey']({}, { key: 'abcdef1234567890' });
      expect(mockVault.setTmdbKey).toHaveBeenCalledWith('abcdef1234567890');
      expect(result).toEqual({ data: { valid: true } });
    });

    it('returns { valid: false } for invalid key', async () => {
      vi.mocked(mockVault.setTmdbKey).mockResolvedValue({ valid: false });
      const result = await handlers['tmdb:setKey']({}, { key: 'abcdef1234567890' });
      expect(result).toEqual({ data: { valid: false } });
    });
  });

  describe('tmdb:hasKey', () => {
    it('returns true when key exists', async () => {
      vi.mocked(mockVault.hasTmdbKey).mockReturnValue(true);
      const result = await handlers['tmdb:hasKey']({});
      expect(result).toEqual({ data: true });
    });

    it('returns false when key does not exist', async () => {
      vi.mocked(mockVault.hasTmdbKey).mockReturnValue(false);
      const result = await handlers['tmdb:hasKey']({});
      expect(result).toEqual({ data: false });
    });
  });

  describe('tmdb:getKey', () => {
    it('does not exist: the key never leaves main', () => {
      expect(handlers['tmdb:getKey']).toBeUndefined();
      expect(Object.keys(handlers).sort()).toEqual([
        'tmdb:clearKey',
        'tmdb:details',
        'tmdb:hasKey',
        'tmdb:personTitles',
        'tmdb:season',
        'tmdb:setKey',
      ]);
    });
  });

  describe('tmdb:clearKey', () => {
    it('calls vault.clearTmdbKey', async () => {
      const result = await handlers['tmdb:clearKey']({});
      expect(mockVault.clearTmdbKey).toHaveBeenCalled();
      expect(result).toEqual({ data: undefined });
    });
  });
});

describe('tmdb IPC handlers with the TMDB service', () => {
  let handlers: Record<string, (event: unknown, input?: unknown) => Promise<unknown>>;
  let service: { details: ReturnType<typeof vi.fn>; onKeyChanged: ReturnType<typeof vi.fn> };
  let vault: TmdbKeyVault;

  beforeEach(async () => {
    await initSqlJsModule();
    const db = createSqlJsDb(':memory:');
    db.exec(`CREATE TABLE vod_movies (id INTEGER PRIMARY KEY, name TEXT NOT NULL, year INTEGER);
             CREATE TABLE series (id INTEGER PRIMARY KEY, name TEXT NOT NULL, year INTEGER);
             INSERT INTO vod_movies (id, name, year) VALUES (7, 'Ad Astra (2019) 4K', NULL);`);
    service = { details: vi.fn(), onKeyChanged: vi.fn() };
    vault = {
      setTmdbKey: vi.fn().mockResolvedValue({ valid: true }),
      hasTmdbKey: vi.fn(),
      getTmdbKeyPlain: vi.fn(),
      clearTmdbKey: vi.fn(),
    };
    handlers = {};
    const ipc = {
      handle: (channel: string, handler: unknown) => {
        handlers[channel] = handler as (event: unknown, input?: unknown) => Promise<unknown>;
      },
    };
    registerTmdbHandlers(ipc as unknown as Electron.IpcMain, vault, { db, service });
  });

  it('tmdb:details resolves the catalog row and asks the service', async () => {
    const details = { status: 'enriched', trailerKey: 'dQw4w9WgXcQ' };
    service.details.mockResolvedValue(details);
    const result = await handlers['tmdb:details']({}, { type: 'movie', id: 7 });
    expect(service.details).toHaveBeenCalledWith('movie', 'Ad Astra (2019) 4K', null);
    expect(result).toEqual({ data: details });
  });

  it('tmdb:details rejects invalid input and unknown ids', async () => {
    expect(await handlers['tmdb:details']({}, { type: 'live', id: 7 })).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
    );
    expect(await handlers['tmdb:details']({}, { type: 'movie', id: 99 })).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'NOT_FOUND' }) }),
    );
    expect(service.details).not.toHaveBeenCalled();
  });

  it('setKey (valid) and clearKey tell the service the key changed', async () => {
    await handlers['tmdb:setKey']({}, { key: 'abcdef1234567890' });
    await handlers['tmdb:clearKey']({});
    expect(service.onKeyChanged).toHaveBeenCalledTimes(2);
  });

  it('an invalid key does not restart the service', async () => {
    vi.mocked(vault.setTmdbKey).mockResolvedValue({ valid: false });
    await handlers['tmdb:setKey']({}, { key: 'abcdef1234567890' });
    expect(service.onKeyChanged).not.toHaveBeenCalled();
  });
});
