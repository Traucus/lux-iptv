import React, { useEffect, useState } from 'react';
import { SIDE_PANEL_WIDTH, type PlayerStats } from '../../../../shared/player-chrome';
import { createLuxAPI } from '../../../lib/api';
import { FormatSetting } from './format-setting';
import type { ChannelEntry } from './use-channel-list';

export type SidePanel = 'channels' | 'info' | null;

const panelStyle: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  width: SIDE_PANEL_WIDTH,
  display: 'flex',
  flexDirection: 'column',
  background: '#111318',
  borderLeft: '1px solid rgba(255,255,255,0.12)',
  color: '#fff',
  zIndex: 30,
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '16px 16px 8px',
  fontSize: '1.1rem',
  fontWeight: 700,
};

function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div style={headerStyle}>
      <span>{title}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        title="Cerrar"
        data-testid="side-panel-close"
        style={{ background: 'none', border: 'none', color: '#fff', fontSize: '1.4rem', cursor: 'pointer' }}
      >
        ×
      </button>
    </div>
  );
}

export function ChannelsPanel({
  currentId,
  groups,
  browseGroup,
  channels,
  onBrowseGroup,
  onSelect,
  onClose,
}: {
  currentId: number;
  groups: string[];
  browseGroup: string | null;
  channels: ChannelEntry[];
  onBrowseGroup: (title: string) => void;
  onSelect: (id: number) => void;
  onClose: () => void;
}): React.ReactElement {
  return (
    <aside style={panelStyle} data-testid="channels-panel" aria-label="Canales">
      <PanelHeader title="Canales" onClose={onClose} />
      <label style={{ padding: '0 16px 12px', fontSize: '0.8rem', color: '#aaa' }}>
        Categoría
        <select
          value={browseGroup ?? ''}
          onChange={(event) => onBrowseGroup(event.target.value)}
          data-testid="channels-group-select"
          style={{
            display: 'block',
            width: '100%',
            marginTop: 4,
            padding: '8px',
            background: '#1d2029',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: 6,
            fontSize: '0.95rem',
          }}
        >
          {groups.map((title) => (
            <option key={title} value={title}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <ul style={{ listStyle: 'none', margin: 0, padding: '0 8px 16px', overflowY: 'auto', flex: 1 }}>
        {channels.map((channel) => {
          const current = channel.id === currentId;
          return (
            <li key={channel.id}>
              <button
                type="button"
                onClick={() => onSelect(channel.id)}
                aria-current={current ? 'true' : undefined}
                data-testid={`channel-option-${channel.id}`}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 12px',
                  border: 'none',
                  borderRadius: 6,
                  background: current ? 'rgba(59,130,246,0.35)' : 'transparent',
                  color: '#fff',
                  fontSize: '0.95rem',
                  cursor: 'pointer',
                }}
              >
                {channel.name}
              </button>
            </li>
          );
        })}
        {channels.length === 0 && (
          <li style={{ padding: '12px', color: '#aaa' }}>Esta categoría no tiene canales.</li>
        )}
      </ul>
    </aside>
  );
}

const dash = '—';

const CONTAINERS: Record<string, string> = { mpegts: 'MPEG-TS', hls: 'HLS' };

/** Display values of the Info box. Exported for tests. */
export function formatStats(stats: PlayerStats | null): Array<[string, string]> {
  const mbps =
    stats?.downloadBytesPerSecond != null
      ? `${((stats.downloadBytesPerSecond * 8) / 1_000_000).toFixed(1)} Mbps`
      : dash;
  return [
    ['Velocidad de descarga', mbps],
    ['Cargado', stats?.bufferedSeconds != null ? `${stats.bufferedSeconds.toFixed(0)} s` : dash],
    ['Resolución', stats?.width && stats.height ? `${stats.width}×${stats.height}` : dash],
    ['Códec de video', stats?.videoCodec ?? dash],
    ['Decodificación por hardware', stats?.hardwareDecoding && stats.hardwareDecoding !== 'no' ? stats.hardwareDecoding : 'No'],
    ['Cuadros perdidos', stats?.droppedFrames != null ? String(stats.droppedFrames) : dash],
    ['Formato', stats?.container ? (CONTAINERS[stats.container] ?? stats.container) : dash],
  ];
}

export function InfoPanel({
  onClose,
  onReopen,
}: {
  onClose: () => void;
  /** Present for live channels, which can be asked in another format. */
  onReopen?: () => Promise<boolean>;
}): React.ReactElement {
  const [stats, setStats] = useState<PlayerStats | null>(null);

  useEffect(() => {
    let alive = true;
    const read = async () => {
      try {
        const result = await createLuxAPI().player.getStats();
        if (alive && result?.data) setStats(result.data);
      } catch {
        // The box keeps its last values.
      }
    };
    void read();
    const timer = setInterval(() => void read(), 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <aside style={panelStyle} data-testid="info-panel" aria-label="Información de la reproducción">
      <PanelHeader title="Información" onClose={onClose} />
      <dl style={{ margin: 0, padding: '0 16px' }}>
        {formatStats(stats).map(([name, value]) => (
          <div key={name} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <dt style={{ color: '#aaa' }}>{name}</dt>
            <dd style={{ margin: 0 }}>{value}</dd>
          </div>
        ))}
      </dl>
      {onReopen && <FormatSetting onReopen={onReopen} />}
    </aside>
  );
}
