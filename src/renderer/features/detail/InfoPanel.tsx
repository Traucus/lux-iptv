import React from 'react';
import type { TmdbCastMember } from '../../../shared/types/ipc';
import { DetailPanel, PeopleRow } from './DetailExtras';
import type { InfoRow } from './detail-info';

export const INFO_TITLE = 'Información';
export const PEOPLE_TITLE = 'Reparto y equipo';

/**
 * "Información" panel under the header (fichas v2): the facts TMDB has
 * (direction, writing, release… or creators, network, status…), then
 * "Reparto y equipo". Hidden when there is nothing to show.
 */
export function InfoPanel({
  rows,
  people,
  onOpenPerson,
}: {
  rows: readonly InfoRow[];
  people: readonly TmdbCastMember[];
  onOpenPerson?: (personId: number) => void;
}): React.ReactElement | null {
  if (rows.length === 0 && people.length === 0) return null;
  return (
    <DetailPanel label={INFO_TITLE}>
      <section aria-label={INFO_TITLE} className="flex flex-col gap-6">
        {rows.length > 0 ? (
          <div>
            <h2 className="text-lg font-semibold text-white mb-3 px-1">{INFO_TITLE}</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-3 px-1" data-testid="detail-info">
              {rows.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-xs uppercase tracking-wide text-gray-400">{row.label}</dt>
                  <dd className="text-sm text-white">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
        <PeopleRow title={PEOPLE_TITLE} people={people} onOpenPerson={onOpenPerson} />
      </section>
    </DetailPanel>
  );
}

export default InfoPanel;
