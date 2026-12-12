import type { IpcMain } from 'electron';
import type { IpcResult, EnrichmentStatus } from '../../../shared/types/ipc.js';

export type EnrichmentStatusSource = { status(): EnrichmentStatus };

const IDLE: EnrichmentStatus = { queueLength: 0, lastEnrichedAt: null, isRunning: false };

/** Reports the main-process TMDB queue. */
export function registerEnrichmentHandlers(ipcMain: IpcMain, source?: EnrichmentStatusSource): void {
  ipcMain.handle('enrichment:getStatus', async (): Promise<IpcResult<EnrichmentStatus>> => {
    return { data: source ? source.status() : IDLE };
  });
}
