import React from 'react';

/** OSD icons, drawn on a 24x24 grid. Every button also shows a text label. */
function Icon({ children, size = 26 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function Seconds() {
  return (
    <text x="12" y="15.2" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="currentColor" stroke="none">
      10
    </text>
  );
}

export const RewindIcon = () => (
  <Icon>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.9-6.4" />
    <path d="M3.8 2.8v4.6h4.6" />
    <Seconds />
  </Icon>
);

export const ForwardIcon = () => (
  <Icon>
    <path d="M20.5 12a8.5 8.5 0 1 1-2.9-6.4" />
    <path d="M20.2 2.8v4.6h-4.6" />
    <Seconds />
  </Icon>
);

export const PlayIcon = () => (
  <Icon size={30}>
    <path d="M8 5v14l11-7z" fill="currentColor" />
  </Icon>
);

export const PauseIcon = () => (
  <Icon size={30}>
    <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
    <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
  </Icon>
);

/** Headphones. */
export const AudioIcon = () => (
  <Icon>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3" y="14" width="4.5" height="6.5" rx="1.5" />
    <rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5" />
  </Icon>
);

/** A screen with caption lines. */
export const SubtitlesIcon = () => (
  <Icon>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M6 15h5M14 15h4M6 11.5h2.5M11.5 11.5H18" />
  </Icon>
);

/** A folder with a plus sign. */
export const OpenFileIcon = () => (
  <Icon>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M12 10.5v5.5M9.2 13.2h5.6" />
  </Icon>
);

export const FullscreenIcon = () => (
  <Icon>
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
  </Icon>
);

export const ExitFullscreenIcon = () => (
  <Icon>
    <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
  </Icon>
);

/** A screen with resize corners. */
export const AspectIcon = () => (
  <Icon>
    <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
    <path d="M6.5 11.5v-3h3M17.5 12.5v3h-3" />
  </Icon>
);

/** Chevron up: the channel before this one. */
export const ChannelUpIcon = () => (
  <Icon>
    <path d="M6 15l6-6 6 6" />
  </Icon>
);

/** Chevron down: the channel after this one. */
export const ChannelDownIcon = () => (
  <Icon>
    <path d="M6 9l6 6 6-6" />
  </Icon>
);

/** A list of rows: the channels of a category. */
export const ChannelListIcon = () => (
  <Icon>
    <path d="M8 6h12M8 12h12M8 18h12" />
    <circle cx="4" cy="6" r="1" />
    <circle cx="4" cy="12" r="1" />
    <circle cx="4" cy="18" r="1" />
  </Icon>
);

/** An "i" in a circle. */
export const InfoIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 11v6M12 7.5v.01" />
  </Icon>
);
