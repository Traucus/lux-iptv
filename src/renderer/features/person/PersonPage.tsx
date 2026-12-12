import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Spinner } from '../../components/atoms/Spinner';
import { Button } from '../../components/atoms/Button';
import { PlaceholderArt } from '../../components/molecules/MoviePosterCard';
import { PosterItemCard } from '../catalog/PosterItemCard';
import { usePersonTitles, IpcQueryError } from '../../queries/use-person-titles';
import { useTmdbKey } from '../../queries/use-tmdb-key';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';

export const PERSON_EMPTY = 'No hay títulos de esta persona en tu lista';
export const PERSON_NO_KEY = 'Para ver a esta persona necesitas una clave de TMDB. Agrégala en Ajustes.';
export const PERSON_KEY_REJECTED = 'TMDB rechazó tu clave. Revísala en Ajustes.';
export const PERSON_NOT_FOUND = 'TMDB no tiene datos de esta persona.';
export const PERSON_NETWORK = 'No se pudo conectar con TMDB. Revisa tu conexión e inténtalo de nuevo.';

/** Spanish text for a failed read (key problems are shown apart, with "Ir a Ajustes"). */
function errorText(error: Error): string {
  if (error instanceof IpcQueryError) {
    if (error.code === 'NOT_FOUND') return PERSON_NOT_FOUND;
    if (error.code === 'NETWORK') return PERSON_NETWORK;
  }
  return `No se pudo cargar esta persona: ${error.message}`;
}

function isPoster(item: EnrichedCatalogItem): item is EnrichedCatalogItem & { contentType: 'movie' | 'series' } {
  return item.contentType === 'movie' || item.contentType === 'series';
}

/**
 * PersonPage — /persona/:id inside the shell: photo and name of a TMDB
 * person and "En tu lista", the catalog movies and series where they act.
 * Without a TMDB key, or after a 401, it says so and points to Ajustes.
 */
export function PersonPage(): React.ReactElement {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const numericId = id ? Number(id) : NaN;
  const personId = Number.isInteger(numericId) && numericId > 0 ? numericId : null;
  const keyQuery = useTmdbKey();
  const hasKey = keyQuery.data;
  // Ask main only once the key is known (an unreadable answer lets main decide).
  const keyKnown = hasKey !== undefined || keyQuery.isError;
  const { data, isLoading: titlesLoading, error } = usePersonTitles(keyKnown && hasKey !== false ? personId : null);
  const isLoading = !keyKnown || titlesLoading;

  const goBack = (): void => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };
  const authError = error instanceof IpcQueryError && error.code === 'AUTH_FAILED';
  const noKey = hasKey === false || authError;
  const keyText = authError && error.reason === 'key_rejected' ? PERSON_KEY_REJECTED : PERSON_NO_KEY;

  let body: React.ReactNode;
  if (personId == null) {
    body = <p className="text-red-400">El identificador de la persona no es válido.</p>;
  } else if (noKey) {
    body = (
      <div className="flex flex-col items-start gap-3" data-testid="person-no-key">
        <p className="text-amber-300">{keyText}</p>
        <Button variant="glass" onClick={() => navigate('/ingest')}>
          Ir a Ajustes
        </Button>
      </div>
    );
  } else if (isLoading) {
    body = (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Spinner size="lg" label="Cargando persona" />
      </div>
    );
  } else if (error || !data) {
    body = (
      <p className="text-red-400" data-testid="person-error">
        {error ? errorText(error) : 'No se pudo cargar esta persona.'}
      </p>
    );
  } else {
    body = <PersonTitles name={data.name} profileUrl={data.profileUrl} items={data.items.filter(isPoster)} />;
  }

  return (
    <div>
      <div className="mb-4">
        <Button onClick={goBack} variant="glass" size="sm">
          ← Volver
        </Button>
      </div>
      {body}
    </div>
  );
}

function PersonTitles({
  name,
  profileUrl,
  items,
}: {
  name: string | null;
  profileUrl: string | null;
  items: Array<EnrichedCatalogItem & { contentType: 'movie' | 'series' }>;
}): React.ReactElement {
  const label = name ?? 'Persona sin nombre';
  return (
    <article className="flex flex-col gap-8">
      <header className="flex items-center gap-6" aria-label={label}>
        <div className="w-36 h-36 rounded-full overflow-hidden border border-white/10 flex-shrink-0">
          {profileUrl ? (
            <img src={profileUrl} alt={label} data-role="person-photo" className="w-full h-full object-cover" />
          ) : (
            <PlaceholderArt label={label} />
          )}
        </div>
        <h1 className="text-display-md font-bold text-white leading-tight">{label}</h1>
      </header>
      <section aria-label="En tu lista">
        <h2 className="text-lg font-semibold text-white mb-3">En tu lista</h2>
        {items.length === 0 ? (
          <p className="text-gray-400" data-testid="person-empty">{PERSON_EMPTY}</p>
        ) : (
          <div className="flex flex-wrap gap-4" data-testid="person-grid">
            {items.map((item) => (
              <PosterItemCard key={`${item.contentType}:${item.id}`} type={item.contentType} item={item} />
            ))}
          </div>
        )}
      </section>
    </article>
  );
}

export default PersonPage;
