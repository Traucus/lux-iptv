import React from 'react';
import { Button } from '../../components/atoms/Button';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { useIsFavorite, useToggleFavorite } from '../../queries/use-favorites';
import type { FavoriteKey, TmdbCastMember } from '../../../shared/types/ipc';
import { TMDB_ATTRIBUTION } from './detail-view';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part?.charAt(0).toUpperCase() ?? '').join('') || '?';
}

function CastCard({ member }: { member: TmdbCastMember }): React.ReactElement {
  return (
    <div className="w-28 flex flex-col gap-2" aria-label={member.name}>
      <div className="w-28 h-28 rounded-full overflow-hidden bg-surface-200 border border-white/10 flex items-center justify-center">
        {member.profileUrl ? (
          <img src={member.profileUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <span className="text-2xl font-bold text-gray-500" data-testid="cast-initials">{initials(member.name)}</span>
        )}
      </div>
      <div className="text-center px-1">
        <p className="text-sm text-white truncate">{member.name}</p>
        {member.character ? <p className="text-xs text-gray-400 truncate">{member.character}</p> : null}
      </div>
    </div>
  );
}

/** Cast row with photos (initials when TMDB has no photo). Hidden without cast. */
export function CastRow({ cast }: { cast: readonly TmdbCastMember[] }): React.ReactElement | null {
  return (
    <CategoryRow<TmdbCastMember>
      title="Reparto"
      items={cast}
      itemKey={(member, index) => `${member.name}:${index}`}
      renderItem={(member) => <CastCard member={member} />}
    />
  );
}

export function TmdbAttribution(): React.ReactElement {
  return (
    <p className="text-xs text-gray-500" data-testid="tmdb-attribution">
      {TMDB_ATTRIBUTION}
    </p>
  );
}

/** "Agregar a favoritos" / "En favoritos" for a movie or series. */
export function FavoriteButton({ favoriteKey }: { favoriteKey: FavoriteKey }): React.ReactElement {
  const { data: isFavorite = false } = useIsFavorite(favoriteKey);
  const toggle = useToggleFavorite();
  return (
    <Button
      variant="glass"
      size="lg"
      aria-pressed={isFavorite}
      disabled={toggle.isPending}
      onClick={() => toggle.mutate(favoriteKey)}
    >
      {isFavorite ? '♥ En favoritos' : '♡ Agregar a favoritos'}
    </Button>
  );
}
