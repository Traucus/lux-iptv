import React from 'react';
import { OsdButton } from '../../molecules/osd/OsdButton';
import { ChannelDownIcon, ChannelListIcon, ChannelUpIcon, InfoIcon } from '../../molecules/osd/icons';
import type { SidePanel } from './side-panel';

/** Channel switching (live only) and Info, at the end of the OSD bar. */
export function OsdExtraButtons({
  live,
  panel,
  previousId,
  nextId,
  onSelectChannel,
  onTogglePanel,
}: {
  live: boolean;
  panel: SidePanel;
  previousId: number | null;
  nextId: number | null;
  onSelectChannel: (id: number) => void;
  onTogglePanel: (panel: Exclude<SidePanel, null>) => void;
}): React.ReactElement {
  return (
    <>
      {live && (
        <>
          <OsdButton
            icon={<ChannelUpIcon />}
            label="Anterior"
            title="Canal anterior (flecha arriba)"
            testId="osd-channel-previous"
            disabled={previousId === null}
            onClick={() => previousId !== null && onSelectChannel(previousId)}
          />
          <OsdButton
            icon={<ChannelDownIcon />}
            label="Siguiente"
            title="Canal siguiente (flecha abajo)"
            testId="osd-channel-next"
            disabled={nextId === null}
            onClick={() => nextId !== null && onSelectChannel(nextId)}
          />
          <OsdButton
            icon={<ChannelListIcon />}
            label="Canales"
            title="Canales y categorías"
            testId="osd-channels"
            expanded={panel === 'channels'}
            onClick={() => onTogglePanel('channels')}
          />
        </>
      )}
      <OsdButton
        icon={<InfoIcon />}
        label="Info"
        title="Información de la conexión"
        testId="osd-info"
        expanded={panel === 'info'}
        onClick={() => onTogglePanel('info')}
      />
    </>
  );
}
