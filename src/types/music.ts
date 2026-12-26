export type ViewTab = 'all' | 'playlists' | 'folders' | 'equalizer' | 'themes';

export type RepeatMode = 'off' | 'all' | 'one';

export type SortField = 'addedAt' | 'title' | 'artist' | 'duration' | 'folder' | 'size' | 'playCount' | 'manual';
export type SortDirection = 'asc' | 'desc';

export type EmblemStyle = 'cassette' | 'dual-reel' | 'folder';
export type ArtworkShape = 'rounded' | 'circle' | 'sharp';
export type VisualizerStyle = 'aurora' | 'orbital' | 'bars' | 'mirror' | 'wave';
export type AudioChannelMode = 'stereo' | 'mono' | 'swap' | 'left' | 'right';
export type RowDensity = 'comfortable' | 'compact';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  folderId: string;
  folderName: string;
  duration: number; // seconds
  addedAt: number; // epoch ms
  size: number; // bytes
  format: string; // e.g., MP3, WAV, FLAC, M4A
  isFavorite: boolean;
  isNew: boolean;
  isLocal: boolean; // uploaded by user (persisted in IndexedDB)
  isFilteredOut?: boolean;
  artworkUrl: string; // data URL or preset art key
  artworkVariant?: 'rings' | 'graffiti' | 'grid' | 'mint' | 'pink' | 'mosaic' | 'amber' | 'wave';
  synthPreset?: string; // for built-in playable starter tracks
  badgeText?: string; // e.g. "MV" or "HQ"
  hasBlob?: boolean;
  hasCustomCover?: boolean;
  hasLyrics?: boolean;
  dominantColor?: string;
  playCount?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  icon: 'bell' | 'heart' | 'music' | 'headphones' | 'flame' | 'star' | 'disc' | 'radio';
  trackIds: string[];
  createdAt: number;
  isSystem?: boolean; // 'recent' | 'favorites'
  systemType?: 'recent' | 'favorites';
}

export interface FolderItem {
  id: string;
  name: string;
  createdAt: number;
  isCustom?: boolean;
  useMosaic?: boolean;
}

export interface EQBand {
  frequency: number;
  label: string;
  gain: number; // -12 to +12 dB
}

export interface EQSettings {
  enabled: boolean;
  presetName: string;
  bands: number[]; // length 10 matching EQ_FREQUENCIES
  preamp: number; // -12 to +12 dB
  bassBoost: number; // 0 to 12 dB
  trebleBoost: number; // -6 to +12 dB
  balance: number; // -1 to 1
}

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  isDark: boolean;
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  bgHover: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentInk: string;
  stackEdge1: string;
  stackEdge2: string;
}

export interface ThemeConfig {
  presetId: string;
  customAccent: string | null;
  emblemStyle: EmblemStyle;
  autoEmblemByTab: boolean;
  artworkShape: ArtworkShape;
  visualizerStyle: VisualizerStyle;
  rowDensity: RowDensity;
  blurNowPlayingBg: boolean;
}

export interface FilterState {
  onlyFavorites: boolean;
  onlyLocal: boolean;
  minDuration: number; // 0 | 20 | 60 | 180 seconds
  showFilteredOut: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}
