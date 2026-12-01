import React from 'react';
import { createPortal } from 'react-dom';
import { ASPECT_OPTIONS, OSD_CONTROL_TITLES, type AspectMode } from '../../../../shared/player-chrome';
import { AspectIcon } from './icons';
import { OsdButton } from './OsdButton';
import { TrackSelectorModal } from './TrackSelectorModal';

/** AspectRatioSelector — picture size button and its list. */
export interface AspectRatioSelectorProps {
  current: AspectMode;
  onChange: (mode: AspectMode) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the list is drawn; inline when `null`. */
  menuHost: HTMLElement | null;
}

const optionTestId = (id: number): string =>
  `aspect-ratio-option-${(ASPECT_OPTIONS[id]?.mode ?? '').replace(':', '-')}`;

export const AspectRatioSelector: React.FC<AspectRatioSelectorProps> = ({
  current,
  onChange,
  open,
  onOpenChange,
  menuHost,
}) => {
  const currentLabel = ASPECT_OPTIONS.find((option) => option.mode === current)?.label ?? '';
  const menu = (
    <TrackSelectorModal
      title={OSD_CONTROL_TITLES.aspect}
      tracks={ASPECT_OPTIONS.map((option, id) => ({ id, name: option.label }))}
      selectedId={ASPECT_OPTIONS.findIndex((option) => option.mode === current)}
      onSelect={(id) => {
        const option = ASPECT_OPTIONS[id];
        if (option) onChange(option.mode);
      }}
      onClose={() => onOpenChange(false)}
      testId="aspect-ratio-menu"
      optionTestId={optionTestId}
    />
  );

  return (
    <div data-testid="aspect-ratio-selector">
      <OsdButton
        icon={<AspectIcon />}
        label="Aspect"
        title={OSD_CONTROL_TITLES.aspect}
        ariaLabel={`${OSD_CONTROL_TITLES.aspect}: ${currentLabel}`}
        testId="aspect-ratio-button"
        expanded={open}
        onClick={() => onOpenChange(!open)}
      />
      {open && (menuHost ? createPortal(menu, menuHost) : menu)}
    </div>
  );
};

export default AspectRatioSelector;
