import React from 'react';

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }): React.ReactElement {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
      <p className="text-red-400 text-lg">No se pudo cargar el inicio</p>
      <p className="text-gray-400 text-sm">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="px-4 py-2 rounded-lg bg-primary-500 text-white hover:bg-primary-600 transition-colors"
      >
        Reintentar
      </button>
    </div>
  );
}

export function TmdbRequiredBanner({ onAddKey }: { onAddKey: () => void }): React.ReactElement {
  return (
    <section
      className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      data-testid="tmdb-required-banner"
    >
      <p className="text-sm text-amber-100">
        Agrega una clave de TMDB para ver pósters y sinopsis. La reproducción funciona igual.
      </p>
      <button
        type="button"
        onClick={onAddKey}
        className="self-start px-4 py-2 rounded-lg bg-primary-500 text-white hover:bg-primary-600 transition-colors font-medium"
      >
        Agregar clave de TMDB
      </button>
    </section>
  );
}

export function DegradedHero({ onAddSource }: { onAddSource: () => void }): React.ReactElement {
  return (
    <section
      className="relative w-full h-[45vh] min-h-[360px] overflow-hidden rounded-2xl bg-gradient-to-br from-surface-200 via-surface-300 to-surface-400"
      aria-label="Bienvenida a Lux IPTV"
    >
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative z-10 h-full flex items-center justify-center text-center px-6">
        <div className="flex flex-col gap-4 max-w-lg">
          <h2 className="text-display-sm font-bold text-white">Te damos la bienvenida a Lux IPTV</h2>
          <p className="text-gray-300">
            Agrega una fuente IPTV para ver tus canales, películas y series.
          </p>
          <button
            type="button"
            onClick={onAddSource}
            className="self-center px-6 py-3 rounded-lg bg-primary-500 text-white hover:bg-primary-600 transition-colors font-medium"
          >
            Agregar fuente
          </button>
        </div>
      </div>
    </section>
  );
}
