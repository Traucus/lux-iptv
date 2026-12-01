import React from 'react';

/** A round icon button with its name written underneath. */
export interface OsdButtonProps {
  icon: React.ReactNode;
  label: string;
  title: string;
  testId: string;
  onClick: () => void;
  disabled?: boolean;
  /** Overrides the accessible name; defaults to the title. */
  ariaLabel?: string;
  /** Set for buttons that open a list. */
  expanded?: boolean;
  primary?: boolean;
}

export function OsdButton({
  icon,
  label,
  title,
  testId,
  onClick,
  disabled = false,
  ariaLabel,
  expanded,
  primary = false,
}: OsdButtonProps): React.ReactElement {
  return (
    <button
      type="button"
      className={primary ? 'osd-button osd-button--primary' : 'osd-button'}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel ?? title}
      {...(expanded === undefined ? {} : { 'aria-expanded': expanded, 'aria-haspopup': 'listbox' })}
      data-testid={testId}
    >
      <span className="osd-button__circle">{icon}</span>
      <span className="osd-button__label">{label}</span>
    </button>
  );
}

export const OSD_BUTTON_STYLES = `
.osd-button { display: flex; flex-direction: column; align-items: center; gap: 4px;
  min-width: 68px; padding: 0; border: none; background: none; color: #fff; cursor: pointer; }
.osd-button__circle { display: flex; align-items: center; justify-content: center;
  width: 48px; height: 48px; border-radius: 50%; background: rgba(255,255,255,0.18);
  transition: background 0.2s, transform 0.1s; }
.osd-button--primary .osd-button__circle { width: 56px; height: 56px; background: rgba(255,255,255,0.3); }
.osd-button__label { font-size: 12px; line-height: 14px; white-space: nowrap; }
.osd-button:hover:not(:disabled) .osd-button__circle { background: rgba(255,255,255,0.42); }
.osd-button:active:not(:disabled) .osd-button__circle { transform: scale(0.95); }
.osd-button:focus-visible .osd-button__circle { outline: 2px solid #fff; outline-offset: 2px; }
.osd-button:disabled { opacity: 0.35; cursor: not-allowed; }
`;
