import React from 'react';
import { Button } from '../../components/atoms/Button';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { useIsFavorite, useToggleFavorite } from '../../queries/use-favorites';
import type { FavoriteKey, TmdbCastMember } from '../../../shared/types/ipc';
import { TMDB_ATTRIBUTION } from './detail-view';

/**
 * Translucent, blurred box for a section under the header: the backdrop
 * shows behind it. A light blur (`backdrop-blur-sm`) with a darker fill:
 * the blur is redrawn on every scroll frame over the full-size image.
 */
export function DetailPanel({
  label,
  children,
}: {
  label?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div
      className="rounded-2xl bg-black/60 backdrop-blur-sm border border-white/10 p-5"
      data-testid="detail-panel"
      data-section={label}
    >
      {children}
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part?.charAt(0).toUpperCase() ?? '').join('') || '?';
}

function CastFace({ member }: { member: TmdbCastMember }): React.ReactElement {
  return (
    <>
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
    </>
  );
}

function CastCard({
  member,
  onOpenPerson,
}: {
  member: TmdbCastMember;
  onOpenPerson?: (personId: number) => void;
}): React.ReactElement {
  // Cast cached before person ids were stored has id 0: shown, not clickable.
  if (member.id > 0 && onOpenPerson) {
    return (
      <button
        type="button"
        className="w-28 flex flex-col gap-2 rounded-xl hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60"
        aria-label={`Ver a ${member.name}`}
        onClick={() => onOpenPerson(member.id)}
      >
        <CastFace member={member} />
      </button>
    );
  }
  return (
    <div className="w-28 flex flex-col gap-2" aria-label={member.name}>
      <CastFace member={member} />
    </div>
  );
}

/** Row of people cards with photos (initials when TMDB has no photo). Hidden when empty. */
export function PeopleRow({
  title,
  people,
  onOpenPerson,
}: {
  title: string;
  people: readonly TmdbCastMember[];
  onOpenPerson?: (personId: number) => void;
}): React.ReactElement | null {
  if (people.length === 0) return null;
  return (
    <CategoryRow<TmdbCastMember>
      title={title}
      items={people}
      className="!mb-0"
      itemKey={(member, index) => `${member.id}:${member.name}:${index}`}
      renderItem={(member) => <CastCard member={member} onOpenPerson={onOpenPerson} />}
    />
  );
}

/** Cast row in its own panel (season page: "Reparto de la temporada"). Hidden without cast. */
export function CastRow({
  cast,
  onOpenPerson,
  title = 'Reparto',
}: {
  cast: readonly TmdbCastMember[];
  onOpenPerson?: (personId: number) => void;
  title?: string;
}): React.ReactElement | null {
  if (cast.length === 0) return null;
  return (
    <DetailPanel label={title}>
      <PeopleRow title={title} people={cast} onOpenPerson={onOpenPerson} />
    </DetailPanel>
  );
}

export function TmdbAttribution(): React.ReactElement {
  return (
    <p className="text-xs text-gray-400 px-1" data-testid="tmdb-attribution">
      {TMDB_ATTRIBUTION}
    </p>
  );
}

/**
 * Last line of a detail or season page: the TMDB attribution, small, on
 * the dark page band so it reads over any backdrop. Only when the page
 * shows TMDB data (`shown`).
 */
export function TmdbFooter({ shown }: { shown: boolean }): React.ReactElement | null {
  if (!shown) return null;
  return (
    <footer className="self-start max-w-5xl px-3 py-2 rounded-lg bg-black/60">
      <TmdbAttribution />
    </footer>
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
