import { useId } from 'react';
import {
  Bell,
  Disc3,
  Flame,
  Headphones,
  Heart,
  Music,
  Play,
  Radio,
  Star,
} from 'lucide-react';
import { ArtworkShape, Playlist, Track } from '../types/music';

interface ArtworkTileProps {
  track: Track;
  size?: number;
  shape?: ArtworkShape;
  isPlaying?: boolean;
  isCurrent?: boolean;
  showPlayBadge?: boolean;
  accent?: string;
  badgeColor?: string;
  className?: string;
}

function getRadiusClass(shape: ArtworkShape = 'rounded', size = 56): string {
  if (shape === 'circle') return 'rounded-full';
  if (shape === 'sharp') return 'rounded-md';
  return size >= 120 ? 'rounded-3xl' : size >= 52 ? 'rounded-2xl' : 'rounded-xl';
}

export function GeometricArt({
  variant = 'rings',
  accent = '#f24405',
  label,
}: {
  variant?: Track['artworkVariant'];
  accent?: string;
  label?: string;
}) {
  const uid = useId().replace(/:/g, '');
  switch (variant) {
    case 'rings':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id={`sunsetRings-${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#fff3b0" />
              <stop offset="22%" stopColor="#ff6b35" />
              <stop offset="46%" stopColor="#ff2e63" />
              <stop offset="70%" stopColor="#ffbe76" />
              <stop offset="92%" stopColor="#f24405" />
              <stop offset="100%" stopColor="#f59e0b" />
            </radialGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#sunsetRings-${uid})`} />
          <circle cx="50" cy="50" r="38" fill="none" stroke="#ffef9f" strokeOpacity="0.45" strokeWidth="6" />
          <circle cx="50" cy="50" r="24" fill="none" stroke="#ef233c" strokeOpacity="0.45" strokeWidth="6" />
          <circle cx="50" cy="50" r="10" fill="#ff7b00" fillOpacity="0.7" />
        </svg>
      );
    case 'graffiti':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`grafBg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8490c" />
              <stop offset="100%" stopColor="#8c1d05" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#grafBg-${uid})`} />
          {/* Brush strokes inspired by screenshot artwork */}
          <path
            d="M12 58C24 44 20 38 30 34C26 52 24 62 34 52C44 40 42 26 48 24C44 46 38 66 52 54C62 44 64 38 74 34C66 48 64 60 80 46"
            fill="none"
            stroke="#5eead4"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M44 60L78 52L76 62L42 70Z"
            fill="#fde047"
            opacity="0.95"
          />
          <path
            d="M52 64V80M60 60V75M68 58V78M74 55V72"
            stroke="#fde047"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <text
            x="50"
            y="14"
            textAnchor="middle"
            fill="#ffffff"
            fillOpacity="0.55"
            fontSize="7"
            fontWeight="700"
            fontFamily="Outfit, sans-serif"
            letterSpacing="1"
          >
            [SD]
          </text>
        </svg>
      );
    case 'grid':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`gridBg-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id={`horizonSun-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#gridBg-${uid})`} />
          <path
            d="M12 36Q50 76 88 36L82 78Q50 60 18 78Z"
            fill="none"
            stroke="#a5b4fc"
            strokeOpacity="0.55"
            strokeWidth="0.9"
          />
          <path d="M16 48Q50 74 84 48" fill="none" stroke="#a5b4fc" strokeOpacity="0.45" strokeWidth="0.8" />
          <path d="M17 60Q50 72 83 60" fill="none" stroke="#a5b4fc" strokeOpacity="0.4" strokeWidth="0.8" />
          <path d="M32 38L28 74M44 46L42 68M56 46L58 68M68 38L72 74" stroke="#a5b4fc" strokeOpacity="0.4" strokeWidth="0.8" />
          <circle cx="50" cy="48" r="14" fill={`url(#horizonSun-${uid})`} />
        </svg>
      );
    case 'mint':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`mintBg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2dd4bf" />
              <stop offset="100%" stopColor="#0f766e" />
            </linearGradient>
            <linearGradient id={`mintOrb-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ecfccb" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#mintBg-${uid})`} />
          <circle cx="30" cy="36" r="18" fill={`url(#mintOrb-${uid})`} fillOpacity="0.9" />
          <circle cx="30" cy="64" r="18" fill={`url(#mintOrb-${uid})`} fillOpacity="0.72" />
          <path d="M52 18A32 32 0 0 1 52 82Z" fill={`url(#mintOrb-${uid})`} fillOpacity="0.95" />
        </svg>
      );
    case 'mosaic':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="0" width="50" height="50" fill={accent} />
          <rect x="50" y="0" width="50" height="50" fill="#1e293b" />
          <rect x="0" y="50" width="50" height="50" fill="#334155" />
          <rect x="50" y="50" width="50" height="50" fill="#f59e0b" />
          <circle cx="25" cy="25" r="12" fill="#ffffff" fillOpacity="0.25" />
          <circle cx="75" cy="75" r="12" fill="#18181b" fillOpacity="0.28" />
        </svg>
      );
    case 'pink':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <rect width="100" height="100" fill="#1f1f23" />
          <circle cx="50" cy="54" r="36" fill="#ec4899" />
          <circle cx="52" cy="56" r="26" fill="#fbcfe8" />
          <circle cx="36" cy="40" r="10" fill="#1e293b" />
        </svg>
      );
    case 'amber':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`amberBg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#amberBg-${uid})`} />
          <rect x="20" y="20" width="60" height="60" rx="14" fill="#18181b" fillOpacity="0.28" transform="rotate(14 50 50)" />
          <circle cx="50" cy="50" r="18" fill="#fef3c7" fillOpacity="0.9" />
          <circle cx="50" cy="50" r="7" fill="#7c2d12" />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`waveBg-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#090d16" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#waveBg-${uid})`} />
          <path d="M0 62Q25 36 50 62T100 62V100H0Z" fill={accent} fillOpacity="0.7" />
          <path d="M0 74Q25 50 50 74T100 74V100H0Z" fill="#38bdf8" fillOpacity="0.5" />
          <circle cx="50" cy="34" r="14" fill="#e2e8f0" fillOpacity="0.88" />
        </svg>
      );
    default:
      return (
        <div
          className="w-full h-full flex items-center justify-center font-display font-bold text-white/90"
          style={{
            background: `linear-gradient(135deg, ${accent}, #18181b)`,
          }}
        >
          {label ? label.slice(0, 2).toUpperCase() : <Music className="w-1/2 h-1/2" />}
        </div>
      );
  }
}

export function ArtworkTile({
  track,
  size = 52,
  shape = 'rounded',
  isCurrent = false,
  showPlayBadge = true,
  accent = '#f24405',
  badgeColor,
  className = '',
}: ArtworkTileProps) {
  const radius = getRadiusClass(shape, size);

  return (
    <div
      className={`relative shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <div className={`w-full h-full overflow-hidden ${radius} bg-[var(--bg-elevated)]`}>
        {track.artworkUrl ? (
          <img
            src={track.artworkUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <GeometricArt variant={track.artworkVariant} accent={accent} label={track.title} />
        )}
      </div>

      {/* Subtle corner play triangle badge matching selection_36ff47f0.jpg & all_89e11a3f.jpg */}
      {isCurrent && showPlayBadge && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full shadow-md"
          style={{
            width: Math.max(16, Math.round(size * 0.31)),
            height: Math.max(16, Math.round(size * 0.31)),
            backgroundColor: badgeColor || 'var(--accent)',
            color: '#ffffff',
            border: '2px solid var(--bg-canvas)',
          }}
        >
          <Play className="w-[55%] h-[55%] fill-current translate-x-[0.5px]" />
        </span>
      )}
    </div>
  );
}

export function StackedDeckIcon({
  type,
  icon = 'music',
  tracks = [],
  size = 62,
  useMosaic = false,
  showLatestCover = false,
  accent = '#f24405',
}: {
  type: 'playlist' | 'folder';
  icon?: Playlist['icon'];
  tracks?: Track[];
  size?: number;
  useMosaic?: boolean;
  showLatestCover?: boolean;
  accent?: string;
}) {
  const showMosaic = useMosaic && tracks.length >= 2;
  const latestTrack = showLatestCover && tracks.length > 0 ? tracks[tracks.length - 1] : null;

  const renderIcon = () => {
    const cls = 'w-[48%] h-[48%] text-white fill-white/95 drop-shadow-sm';
    if (type === 'folder') {
      return (
        <svg viewBox="0 0 64 64" className="w-[54%] h-[54%]" fill="none">
          <path
            d="M36 12C39 20 45 22 50 24L47 32C42 30 39 28 36 25V44C36 51.2 30.2 57 23 57C15.8 57 10 51.2 10 44C10 36.8 15.8 31 23 31C24.8 31 26.5 31.4 28 32V12H36Z"
            fill="#ffffff"
            transform="rotate(-12 32 32)"
          />
        </svg>
      );
    }

    switch (icon) {
      case 'bell':
        return <Bell className={cls} />;
      case 'heart':
        return <Heart className={cls} />;
      case 'headphones':
        return <Headphones className="w-[46%] h-[46%] text-white" strokeWidth={2.4} />;
      case 'flame':
        return <Flame className={cls} />;
      case 'star':
        return <Star className={cls} />;
      case 'disc':
        return <Disc3 className="w-[46%] h-[46%] text-white" strokeWidth={2.2} />;
      case 'radio':
        return <Radio className="w-[46%] h-[46%] text-white" strokeWidth={2.2} />;
      default:
        return <Music className="w-[46%] h-[46%] text-white" strokeWidth={2.4} />;
    }
  };

  if (latestTrack) {
    return (
      <div
        className="relative shrink-0 rounded-2xl overflow-hidden bg-[var(--bg-elevated)] shadow-lg"
        style={{ width: size, height: size }}
      >
        {latestTrack.artworkUrl ? (
          <img
            src={latestTrack.artworkUrl}
            alt={latestTrack.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <GeometricArt variant={latestTrack.artworkVariant} accent={accent} label={latestTrack.title} />
        )}
      </div>
    );
  }

  if (showMosaic) {
    return (
      <div
        className="relative shrink-0 rounded-2xl overflow-hidden grid grid-cols-2 grid-rows-2 bg-[var(--bg-elevated)]"
        style={{ width: size, height: size }}
      >
        {tracks.slice(0, 4).map((t) => (
          <div key={t.id} className="w-full h-full overflow-hidden">
            {t.artworkUrl ? (
              <img src={t.artworkUrl} alt={t.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <GeometricArt variant={t.artworkVariant} accent={accent} label={t.title} />
            )}
          </div>
        ))}
        {tracks.length < 4 &&
          Array.from({ length: 4 - tracks.length }).map((_, i) => (
            <div key={i} className="w-full h-full opacity-60">
              <GeometricArt variant={i % 2 === 0 ? 'amber' : 'grid'} accent={accent} />
            </div>
          ))}
      </div>
    );
  }

  return (
    <div className="stacked-deck shrink-0 mr-2.5 rounded-2xl" style={{ width: size, height: size }}>
      <div
        className="relative z-10 w-full h-full rounded-2xl flex items-center justify-center shadow-lg"
        style={{
          background: `linear-gradient(145deg, var(--accent-soft), var(--accent) 70%)`,
        }}
      >
        {renderIcon()}
      </div>
    </div>
  );
}
