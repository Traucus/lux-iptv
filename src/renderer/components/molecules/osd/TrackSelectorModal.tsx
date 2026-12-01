import React, { useEffect, useRef } from 'react';

/**
 * TrackSelectorModal — list of options shown over the whole player.
 *
 * The video surface is hidden while it is open: Chromium cannot paint above the
 * native video window.
 */

export interface Track {
  id: number;
  name: string;
  lang?: string;
}

export interface TrackSelectorModalProps {
  tracks: Track[];
  /** Id of the active option, or `null` when none is. */
  selectedId: number | null;
  onSelect: (id: number) => void;
  onClose: () => void;
  title: string;
  /** Whether to show the "Off" option, with id -1 (subtitles). */
  showOffOption?: boolean;
  testId?: string;
  optionTestId?: (id: number, index: number) => string;
}

function optionLabel(track: Track): string {
  return track.lang && track.lang !== track.name ? `[${track.lang}] ${track.name}` : track.name;
}

/** Closes on Escape or on a press outside, and keeps Tab inside the list. */
function useDialogDismiss(ref: React.RefObject<HTMLDivElement>, onClose: () => void): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onMouseDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [ref, onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const focusable = dialog.querySelectorAll<HTMLElement>('button');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const onTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const edge = event.shiftKey ? first : last;
      if (document.activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    };
    dialog.addEventListener('keydown', onTab);
    first?.focus();
    return () => dialog.removeEventListener('keydown', onTab);
  }, [ref]);
}

export const TrackSelectorModal: React.FC<TrackSelectorModalProps> = ({
  tracks,
  selectedId,
  onSelect,
  onClose,
  title,
  showOffOption = false,
  testId = 'track-selector-modal',
  optionTestId = (_id, index) => `track-option-${index}`,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogDismiss(dialogRef, onClose);
  const options: Track[] = showOffOption ? [{ id: -1, name: 'Off' }, ...tracks] : tracks;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      // The backdrop covers the player; pressing it closes the list.
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 30,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.85)',
      }}
      data-testid={testId}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: 'min(420px, 90%)',
          maxHeight: '80%',
          padding: 12,
          background: 'rgb(24,24,34)',
          border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px 12px' }}>
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600, color: '#fff' }}>{title}</h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
            aria-label="Close"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div role="listbox" aria-label={title} style={{ overflowY: 'auto' }}>
          {options.map((track, index) => {
            const selected = track.id === selectedId;
            return (
              <button
                key={track.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelect(track.id);
                  onClose();
                }}
                className={selected ? 'bg-white/15' : 'hover:bg-white/10'}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 16px',
                  border: 'none',
                  borderRadius: 8,
                  color: '#fff',
                  fontSize: '0.95rem',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
                data-testid={optionTestId(track.id, index)}
              >
                <span>{optionLabel(track)}</span>
                {selected && (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TrackSelectorModal;
