import { contextBridge, ipcRenderer } from 'electron';

const luxAPI = {
  ingest: {
    start: (input: unknown) => ipcRenderer.invoke('ingest:start', input),
    refresh: () => ipcRenderer.invoke('ingest:refresh'),
    cancel: (input: unknown) => ipcRenderer.invoke('ingest:cancel', input),
    getProgress: (input: unknown) => ipcRenderer.invoke('ingest:getProgress', input),
    onProgress: (cb: (progress: unknown) => void) => {
      const listener = (_event: unknown, progress: unknown) => cb(progress);
      ipcRenderer.on('ingest:progress', listener);
      return () => {
        ipcRenderer.removeListener('ingest:progress', listener);
      };
    },
  },
  catalog: {
    list: (input: unknown) => ipcRenderer.invoke('catalog:list', input),
    getById: (input: unknown) => ipcRenderer.invoke('catalog:getById', input),
    groups: (input: unknown) => ipcRenderer.invoke('catalog:groups', input),
    grouped: (input: unknown) => ipcRenderer.invoke('catalog:grouped', input),
    facets: (input: unknown) => ipcRenderer.invoke('catalog:facets', input),
    related: (input: unknown) => ipcRenderer.invoke('catalog:related', input),
  },
  favorites: {
    list: () => ipcRenderer.invoke('favorites:list'),
    toggle: (input: unknown) => ipcRenderer.invoke('favorites:toggle', input),
    has: (input: unknown) => ipcRenderer.invoke('favorites:has', input),
  },
  app: {
    openTrailer: (input: unknown) => ipcRenderer.invoke('app:openTrailer', input),
  },
  enrichment: {
    getStatus: () => ipcRenderer.invoke('enrichment:getStatus'),
  },
  epg: {
    nowNext: (input: unknown) => ipcRenderer.invoke('epg:nowNext', input),
  },
  tmdb: {
    setKey: (input: unknown) => ipcRenderer.invoke('tmdb:setKey', input),
    hasKey: () => ipcRenderer.invoke('tmdb:hasKey'),
    clearKey: () => ipcRenderer.invoke('tmdb:clearKey'),
    details: (input: unknown) => ipcRenderer.invoke('tmdb:details', input),
    personTitles: (input: unknown) => ipcRenderer.invoke('tmdb:personTitles', input),
  },
  player: {
    /**
     * Resolve a catalog row to its format metadata. Playback itself happens in
     * main through `play`.
     */
    getSource: (input: unknown) => ipcRenderer.invoke('player:getSource', input),
    /**
     * Report a non-fatal playback error to main (logging only in this slice).
     */
    reportError: (input: unknown) => ipcRenderer.invoke('player:reportError', input),
    /**
     * Forward resume position updates to main (logging only in this slice).
     */
    reportProgress: (input: unknown) => ipcRenderer.invoke('player:reportProgress', input),
    /**
     * Given the current episode id, return the next episode in series order
     * or `null` at the end of the series.
     */
    getNextEpisode: (input: unknown) => ipcRenderer.invoke('player:getNextEpisode', input),
    play: (input: unknown) => ipcRenderer.invoke('player:play', input),
    stop: () => ipcRenderer.invoke('player:stop'),
    setPaused: (input: unknown) => ipcRenderer.invoke('player:setPaused', input),
    setSurface: (input: unknown) => ipcRenderer.invoke('player:setSurface', input),
    getTracks: () => ipcRenderer.invoke('player:getTracks'),
    setAudioTrack: (input: unknown) => ipcRenderer.invoke('player:setAudioTrack', input),
    setSubtitleTrack: (input: unknown) => ipcRenderer.invoke('player:setSubtitleTrack', input),
    setAspect: (input: unknown) => ipcRenderer.invoke('player:setAspect', input),
    pickSubtitle: () => ipcRenderer.invoke('player:pickSubtitle'),
    seek: (input: unknown) => ipcRenderer.invoke('player:seek', input),
    getStatus: () => ipcRenderer.invoke('player:getStatus'),
    getStats: () => ipcRenderer.invoke('player:getStats'),
    setFullScreen: (input: unknown) => ipcRenderer.invoke('player:setFullScreen', input),
  },
  config: {
    saveCredentials: (input: unknown) => ipcRenderer.invoke('config:saveCredentials', input),
    hasSource: () => ipcRenderer.invoke('config:hasSource'),
    sourceSummary: () => ipcRenderer.invoke('config:sourceSummary'),
  },
};

contextBridge.exposeInMainWorld('luxAPI', luxAPI);

// Type declaration for the exposed API
declare global {
  interface Window {
    luxAPI: typeof luxAPI;
  }
}
