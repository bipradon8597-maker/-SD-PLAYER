import { EmblemStyle } from '../types/music';

interface EmblemLogoProps {
  style: EmblemStyle;
  accent?: string;
  size?: number;
  className?: string;
}

export function EmblemLogo({ style, size = 56, className = '' }: EmblemLogoProps) {
  if (style === 'dual-reel') {
    return (
      <img
        src="/assets/logos/playlist2-logo.png"
        alt="[SD] Player dual-reel emblem"
        aria-label="[SD] Player dual-reel emblem"
        width={Math.round(size * 1.25)}
        height={Math.round(size * 1.05)}
        className={`object-contain select-none pointer-events-none drop-shadow-md ${className}`}
        style={{ width: size * 1.25, height: size * 1.05 }}
        draggable={false}
      />
    );
  }

  if (style === 'folder') {
    return (
      <img
        src="/assets/logos/folders-logo.png"
        alt="[SD] Player folder emblem"
        aria-label="[SD] Player folder emblem"
        width={Math.round(size * 1.12)}
        height={Math.round(size * 1.12)}
        className={`object-contain select-none pointer-events-none drop-shadow-md ${className}`}
        style={{ width: size * 1.12, height: size * 1.12 }}
        draggable={false}
      />
    );
  }

  // Default: "all" cassette shield emblem (transparent cutout)
  return (
    <img
      src="/assets/logos/all-logo.png"
      alt="[SD] Player cassette emblem"
      aria-label="[SD] Player cassette emblem"
      width={Math.round(size * 1.12)}
      height={Math.round(size * 1.12)}
      className={`object-contain select-none pointer-events-none drop-shadow-md ${className}`}
      style={{ width: size * 1.12, height: size * 1.12 }}
      draggable={false}
    />
  );
}
