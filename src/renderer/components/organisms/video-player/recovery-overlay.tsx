import React from 'react';
import { Spinner } from '../../atoms/Spinner';
import type { Recovery } from './use-playback-recovery';

export const RECOVERY_TEXT = {
  lost: 'Se perdió la señal del canal',
  cut: 'Se cortó la reproducción',
  openFailed: 'No se pudo abrir',
  openFailedDetail: 'Puede que el canal o el video no esté disponible en el proveedor.',
  loadFailed: 'No se pudo iniciar el reproductor',
  retry: 'Reintentar',
  back: 'Volver',
} as const;

const fullCover: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 16,
  background: 'rgba(0,0,0,0.92)',
  color: '#fff',
  padding: 24,
  textAlign: 'center',
  zIndex: 40,
};

const buttonStyle: React.CSSProperties = {
  minWidth: 140,
  padding: '12px 20px',
  borderRadius: 8,
  border: '1px solid rgba(255,255,255,0.3)',
  background: 'rgba(255,255,255,0.12)',
  color: '#fff',
  fontSize: '1rem',
  cursor: 'pointer',
};

function Actions({ onRetry, onBack }: { onRetry: () => void; onBack: () => void }) {
  return (
    <div style={{ display: 'flex', gap: 12 }}>
      <button type="button" style={{ ...buttonStyle, background: '#2563eb', borderColor: '#2563eb' }} onClick={onRetry} data-testid="recovery-retry">
        {RECOVERY_TEXT.retry}
      </button>
      <button type="button" style={buttonStyle} onClick={onBack} data-testid="recovery-back">
        {RECOVERY_TEXT.back}
      </button>
    </div>
  );
}

/** Reconnecting, a lost live signal, or a cut movie. Nothing technical is shown. */
export function RecoveryOverlay({
  recovery,
  onRetry,
  onBack,
}: {
  recovery: Recovery;
  onRetry: () => void;
  onBack: () => void;
}): React.ReactElement | null {
  if (recovery.phase === 'idle') return null;
  if (recovery.phase === 'reconnecting') {
    return (
      <div style={fullCover} data-testid="recovery-reconnecting" role="status">
        <Spinner size="lg" />
        <p style={{ margin: 0, fontSize: '1.2rem' }}>
          {recovery.total > 1
            ? `Reconectando… (intento ${recovery.attempt} de ${recovery.total})`
            : 'Reconectando…'}
        </p>
        <button type="button" style={buttonStyle} onClick={onBack} data-testid="recovery-back">
          {RECOVERY_TEXT.back}
        </button>
      </div>
    );
  }
  return (
    <div style={fullCover} data-testid={`recovery-${recovery.phase}`} role="alert">
      <h3 style={{ margin: 0, fontSize: '1.4rem' }}>
        {recovery.phase === 'lost' ? RECOVERY_TEXT.lost : RECOVERY_TEXT.cut}
      </h3>
      <Actions onRetry={onRetry} onBack={onBack} />
    </div>
  );
}

/** The content never started (open failed) or libmpv is missing. */
export function OpenFailedOverlay({
  kind,
  onRetry,
  onBack,
}: {
  kind: string;
  onRetry?: () => void;
  onBack: () => void;
}): React.ReactElement {
  const openFailed = kind === 'libmpv-open-failed';
  return (
    <div style={fullCover} data-testid="libmpv-diagnosis" role="alert">
      <h3 style={{ margin: 0, fontSize: '1.4rem' }}>
        {openFailed ? RECOVERY_TEXT.openFailed : RECOVERY_TEXT.loadFailed}
      </h3>
      {openFailed && <p style={{ margin: 0, color: '#bbb' }}>{RECOVERY_TEXT.openFailedDetail}</p>}
      {onRetry ? (
        <Actions onRetry={onRetry} onBack={onBack} />
      ) : (
        <button type="button" style={buttonStyle} onClick={onBack} data-testid="recovery-back">
          {RECOVERY_TEXT.back}
        </button>
      )}
    </div>
  );
}
