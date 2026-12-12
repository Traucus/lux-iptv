import React, { useState } from 'react';
import { PasswordField } from '../../components/atoms/PasswordField';
import { Button } from '../../components/atoms/Button';
import { useClearTmdbKey, useSetTmdbKey, useTmdbKey } from '../../queries/use-tmdb-key';
import { TmdbKeyInputSchema } from '../../../shared/schemas/tmdb';
import { TMDB_ATTRIBUTION } from '../detail/detail-view';

function Attribution(): React.ReactElement {
  return (
    <p className="text-xs text-gray-500" data-testid="tmdb-attribution">
      {TMDB_ATTRIBUTION}
    </p>
  );
}

/**
 * TMDB key slot in Ajustes. The key stays in main: it is never read back nor
 * shown. With a key saved the person can change it or delete it. Playback
 * works without it; posters, synopses and cast need it.
 */
export function TmdbKeyOnboarding(): React.ReactElement | null {
  const { data: hasKey, isPending } = useTmdbKey();
  const setKey = useSetTmdbKey();
  const clearKey = useClearTmdbKey();
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  if (isPending) {
    return null;
  }

  if (hasKey && !changing) {
    return (
      <section className="flex flex-col gap-3 pt-6 mt-6 border-t border-white/10" data-testid="tmdb-key-configured">
        <h2 className="text-lg font-semibold text-white">Datos de TMDB</h2>
        <p className="text-gray-400 text-sm">Clave de TMDB guardada. La clave nunca se muestra.</p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="glass" onClick={() => setChanging(true)}>
            Cambiar clave
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={clearKey.isPending}
            onClick={() => clearKey.mutate()}
          >
            Borrar clave
          </Button>
        </div>
        <Attribution />
      </section>
    );
  }

  const handleSave = (): void => {
    const parsed = TmdbKeyInputSchema.safeParse({ key: value.trim() });
    if (!parsed.success) {
      setError('Ingresa una clave de TMDB válida.');
      return;
    }
    setError(null);
    setKey.mutate(parsed.data, {
      onSuccess: (data) => {
        if (!data.valid) {
          setError('TMDB rechazó esa clave.');
        } else {
          setValue('');
          setChanging(false);
        }
      },
      onError: () => {
        setError('No se pudo guardar la clave de TMDB.');
      },
    });
  };

  return (
    <section className="flex flex-col gap-4 pt-6 mt-6 border-t border-white/10" data-testid="tmdb-key-onboarding">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-white">
          {changing ? 'Cambiar la clave de TMDB' : 'Clave de la API de TMDB (necesaria)'}
        </h2>
        <p className="text-gray-400 text-sm">
          Los pósters, las sinopsis y el reparto necesitan esta clave. La reproducción funciona sin ella.
        </p>
      </div>
      <PasswordField
        id="tmdb-api-key"
        label="Clave de la API de TMDB"
        value={value}
        onChange={(next) => {
          setValue(next);
          setError(null);
        }}
        required
        error={error}
        visible={visible}
        onToggleVisible={() => setVisible((current) => !current)}
        showLabel="Mostrar clave de TMDB"
        hideLabel="Ocultar clave de TMDB"
        autoComplete="off"
        disabled={setKey.isPending}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={handleSave} disabled={setKey.isPending || value.trim().length === 0}>
          Guardar clave de TMDB
        </Button>
        {changing ? (
          <Button
            type="button"
            variant="glass"
            onClick={() => {
              setChanging(false);
              setValue('');
              setError(null);
            }}
          >
            Cancelar
          </Button>
        ) : null}
      </div>
      <Attribution />
    </section>
  );
}

export default TmdbKeyOnboarding;
