import { EmblemStyle } from '../types/music';

interface EmblemLogoProps {
  style: EmblemStyle;
  accent?: string;
  size?: number;
  className?: string;
}

export function EmblemLogo({ style, accent = '#f24405', size = 56, className = '' }: EmblemLogoProps) {
  if (style === 'dual-reel') {
    // Matches the dual magnetic reel emblem in playlist_990850f1.png
    return (
      <svg
        width={size * 1.32}
        height={size * 0.92}
        viewBox="0 0 132 92"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="[SD] PLAYER dual-reel emblem"
      >
        <defs>
          <linearGradient id="reelSteel" x1="0" y1="0" x2="132" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#d4d4d8" />
            <stop offset="50%" stopColor="#71717a" />
            <stop offset="100%" stopColor="#27272a" />
          </linearGradient>
          <radialGradient id="reelCopper" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#18181b" />
            <stop offset="45%" stopColor="#3f3f46" />
            <stop offset="55%" stopColor={accent} />
            <stop offset="92%" stopColor="#9a3412" />
            <stop offset="100%" stopColor="#fdba74" />
          </radialGradient>
        </defs>
        {/* Outer octagonal wireframe frame */}
        <path
          d="M66 5L118 28L127 46L118 64L66 87L14 64L5 46L14 28L66 5Z"
          fill="#0c0c0e"
          stroke={accent}
          strokeWidth="2.2"
        />
        <path
          d="M66 11L112 31L119 46L112 61L66 81L20 61L13 46L20 31L66 11Z"
          stroke="#d4d4d8"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        {/* Left Reel */}
        <circle cx="42" cy="46" r="24" fill="url(#reelCopper)" stroke="#e4e4e7" strokeWidth="1.4" />
        <circle cx="42" cy="46" r="19" stroke="#000000" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="3 2" />
        <circle cx="42" cy="46" r="11" fill="#18181b" stroke="#d4d4d8" strokeWidth="1.5" />
        <circle cx="42" cy="46" r="4.5" fill="#d4d4d8" />
        <path d="M42 35V39M42 53V57M31 46H35M49 46H53" stroke="#e4e4e7" strokeWidth="1.8" strokeLinecap="round" />
        {/* Right Reel */}
        <circle cx="90" cy="46" r="24" fill="url(#reelCopper)" stroke="#e4e4e7" strokeWidth="1.4" />
        <circle cx="90" cy="46" r="19" stroke="#000000" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="3 2" />
        <circle cx="90" cy="46" r="11" fill="#18181b" stroke="#d4d4d8" strokeWidth="1.5" />
        <circle cx="90" cy="46" r="4.5" fill="#d4d4d8" />
        <path d="M90 35V39M90 53V57M79 46H83M97 46H101" stroke="#e4e4e7" strokeWidth="1.8" strokeLinecap="round" />
        {/* Center bridge */}
        <rect x="61" y="34" width="10" height="24" rx="3" fill="url(#reelSteel)" stroke="#18181b" strokeWidth="1.2" />
        <circle cx="66" cy="46" r="2.2" fill={accent} />
        {/* Top emblem notch */}
        <path d="M66 15L68.5 21L66 23L63.5 21L66 15Z" fill="#fde68a" />
      </svg>
    );
  }

  if (style === 'folder') {
    // Matches the brushed metallic folder emblem in folders_41c360ca.png
    return (
      <svg
        width={size * 1.1}
        height={size}
        viewBox="0 0 110 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="[SD] PLAYER folder emblem"
      >
        <defs>
          <linearGradient id="folderMetal" x1="10" y1="20" x2="100" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e4e4e7" />
            <stop offset="48%" stopColor="#a1a1aa" />
            <stop offset="100%" stopColor="#52525b" />
          </linearGradient>
          <linearGradient id="folderTab" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#d4d4d8" />
            <stop offset="100%" stopColor="#71717a" />
          </linearGradient>
        </defs>
        {/* Back tab */}
        <path
          d="M10 22C10 16.5 14.5 12 20 12H44L52 22H94C99.5 22 104 26.5 104 32V82C104 87.5 99.5 92 94 92H20C14.5 92 10 87.5 10 82V22Z"
          fill="#27272a"
          stroke="#52525b"
          strokeWidth="1.5"
        />
        {/* Accent inner strip */}
        <rect x="18" y="18" width="26" height="4" rx="2" fill={accent} />
        <rect x="48" y="25" width="46" height="6" rx="2" fill={accent} />
        {/* Front metallic plate */}
        <path
          d="M6 34C6 29.6 9.6 26 14 26H43L51 34H96C100.4 34 104 37.6 104 42V84C104 88.4 100.4 92 96 92H14C9.6 92 6 88.4 6 84V34Z"
          fill="url(#folderMetal)"
          stroke="#f4f4f5"
          strokeWidth="1.2"
        />
        {/* Diagonal racing stripes */}
        <path d="M18 32L32 90H24L10 32H18Z" fill={accent} fillOpacity="0.92" />
        <path d="M90 36L78 90H86L98 36H90Z" fill={accent} fillOpacity="0.92" />
        {/* Metallic diagonal sheen */}
        <path d="M36 34L62 92H70L44 34H36Z" fill="#ffffff" fillOpacity="0.22" />
        {/* Star emblem */}
        <path d="M55 44L57.8 51.5L65 54L57.8 56.5L55 64L52.2 56.5L45 54L52.2 51.5L55 44Z" fill="#fef3c7" stroke={accent} strokeWidth="1" />
        {/* Bottom dark nameplate */}
        <rect x="24" y="71" width="62" height="15" rx="3" fill="#111113" fillOpacity="0.92" stroke="#d4d4d8" strokeWidth="0.8" />
        <text
          x="55"
          y="81.5"
          textAnchor="middle"
          fill="#f4f4f5"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
          letterSpacing="0.6"
        >
          [SD] PLAYER
        </text>
      </svg>
    );
  }

  // Default: cassette shield with headphones (matches all_89e11a3f.jpg)
  return (
    <svg
      width={size}
      height={size * 1.06}
      viewBox="0 0 100 106"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="[SD] PLAYER cassette emblem"
    >
      <defs>
        <linearGradient id="shieldMetal" x1="0" y1="0" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a1a1aa" />
          <stop offset="50%" stopColor="#52525b" />
          <stop offset="100%" stopColor="#18181b" />
        </linearGradient>
        <linearGradient id="cassetteBody" x1="18" y1="36" x2="82" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d4d4d8" />
          <stop offset="100%" stopColor="#71717a" />
        </linearGradient>
      </defs>
      {/* Shield badge */}
      <path
        d="M50 4L88 22V66L50 102L12 66V22L50 4Z"
        fill="url(#shieldMetal)"
        stroke="#e4e4e7"
        strokeWidth="2"
      />
      <path
        d="M50 10L82 25V63L50 95L18 63V25L50 10Z"
        fill="#161618"
        stroke="#3f3f46"
        strokeWidth="1"
      />
      {/* Top star */}
      <path d="M50 15L52.2 21L58 23L52.2 25L50 31L47.8 25L42 23L47.8 21L50 15Z" fill="#fde68a" />
      {/* Headphone arc */}
      <path d="M22 50C22 31 34 22 50 22C66 22 78 31 78 50" stroke={accent} strokeWidth="5.5" strokeLinecap="round" />
      <rect x="16" y="47" width="9" height="22" rx="4" fill={accent} stroke="#18181b" strokeWidth="1.2" />
      <rect x="75" y="47" width="9" height="22" rx="4" fill={accent} stroke="#18181b" strokeWidth="1.2" />
      {/* Cassette body */}
      <rect x="24" y="38" width="52" height="36" rx="5" fill="url(#cassetteBody)" stroke="#18181b" strokeWidth="1.5" />
      <rect x="29" y="42" width="42" height="10" rx="2" fill="#18181b" />
      <text
        x="50"
        y="49.5"
        textAnchor="middle"
        fill="#f4f4f5"
        fontSize="6.5"
        fontWeight="700"
        fontFamily="Outfit, sans-serif"
        letterSpacing="0.5"
      >
        [SD] PLAYER
      </text>
      {/* Orange tape window */}
      <rect x="29" y="54" width="42" height="12" rx="2.5" fill={accent} />
      <circle cx="40" cy="60" r="4.2" fill="#18181b" stroke="#f4f4f5" strokeWidth="1" />
      <circle cx="60" cy="60" r="4.2" fill="#18181b" stroke="#f4f4f5" strokeWidth="1" />
      <rect x="46" y="58" width="8" height="4" rx="1" fill="#18181b" />
      {/* Bottom cassette trapezoid */}
      <path d="M32 74L35 68H65L68 74H32Z" fill="#3f3f46" />
      {/* Accent rivets */}
      <circle cx="28" cy="41" r="1.2" fill="#27272a" />
      <circle cx="72" cy="41" r="1.2" fill="#27272a" />
    </svg>
  );
}
