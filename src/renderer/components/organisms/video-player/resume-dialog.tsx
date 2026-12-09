import React from 'react';
import { Button } from '../../atoms/Button';

interface ResumeDialogProps {
  position: number;
  duration: number;
  onResume: () => void;
  onRestart: () => void;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** Asks whether a movie or episode continues where it was left. */
export function ResumeDialog({ position, duration, onResume, onRestart }: ResumeDialogProps): React.ReactElement {
  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.9)',
        zIndex: 50,
      }}
    >
      <div
        style={{
          background: 'rgba(20,20,30,0.95)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '16px',
          padding: '32px',
          maxWidth: '400px',
          width: '90%',
          textAlign: 'center',
          boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        }}
      >
        <h2 style={{ margin: '0 0 16px', fontSize: '1.5rem', color: '#fff' }}>
          Resume Playback?
        </h2>
        <p style={{ margin: '0 0 24px', color: '#ccc', fontSize: '1rem' }}>
          You watched up to <strong>{formatTime(position)}</strong> of <strong>{formatTime(duration)}</strong>
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <Button
            variant="glass"
            size="lg"
            onClick={onRestart}
            style={{ flex: 1 }}
          >
            Restart
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={onResume}
            style={{ flex: 1 }}
          >
            Resume from {formatTime(position)}
          </Button>
        </div>
      </div>
    </div>
  );
}
