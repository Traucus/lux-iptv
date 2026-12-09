import React, { useState } from 'react';
import type { StreamFormatChoice } from '../../../../shared/player-chrome';
import { readFormatChoice, saveFormatChoice } from './stream-format';

const OPTIONS: Array<[StreamFormatChoice, string]> = [
  ['auto', 'Automático (recomendado)'],
  ['ts', 'MPEG-TS'],
  ['hls', 'HLS'],
];

/** Live only: which format is asked first. Changing it opens the channel again. */
export function FormatSetting({ onReopen }: { onReopen: () => Promise<boolean> }): React.ReactElement {
  const [choice, setChoice] = useState(readFormatChoice);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);

  const change = async (next: StreamFormatChoice) => {
    setChoice(next);
    saveFormatChoice(next);
    setFailed(false);
    setOpening(true);
    const ok = await onReopen().catch(() => false);
    setOpening(false);
    setFailed(!ok);
  };

  return (
    <label style={{ display: 'block', padding: '16px', fontSize: '0.8rem', color: '#aaa' }}>
      Formato de transmisión
      <select
        value={choice}
        // Two openings at once would answer for each other.
        disabled={opening}
        onChange={(event) => void change(event.target.value as StreamFormatChoice)}
        data-testid="format-select"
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
        {OPTIONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {failed && (
        <span role="alert" style={{ display: 'block', marginTop: 8, color: '#f87171' }}>
          No se pudo abrir el canal
        </span>
      )}
    </label>
  );
}
