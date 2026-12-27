import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Folder,
  FolderPlus,
  Forward,
  Heart,
  LayoutGrid,
  ListFilter,
  ListMusic,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Settings,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
  Filter,
} from 'lucide-react';
import {
  AudioChannelMode,
  EQSettings,
  FilterState,
  FolderItem,
  Playlist,
  RepeatMode,
  SortDirection,
  SortField,
  ThemeConfig,
  ToastMessage,
  Track,
  ViewTab,
} from './types/music';
import {
  DEFAULT_EQ,
  THEME_PRESETS,
} from './utils/defaults';
import {
  formatTime,
  getAudioDurationFromFile,
  getSynthAudioUrl,
} from './utils/audioSynth';
import {
  ArtworkPalette,
  buildPaletteFromHex,
  compressImageToDataUrl,
  extractPaletteFromImage,
  parseAudioMetadata,
} from './utils/audioMetadata';
import { audioEngine } from './utils/audioEngine';
import {
  clearAllAudioBlobs,
  deleteAudioBlob,
  deleteCoverDataUrl,
  getAudioBlob,
  getCoverDataUrl,
  getTrackLyrics,
  saveAudioBlob,
  saveCoverDataUrl,
  saveTrackLyrics,
  storage,
} from './utils/storage';
import { EmblemLogo } from './components/EmblemLogo';
import { ArtworkTile, StackedDeckIcon } from './components/ArtworkTile';
import { EqualizerBars } from './components/EqualizerBars';
import { EqualizerView } from './components/EqualizerView';
import { ThemesView } from './components/ThemesView';
import { NowPlayingModal } from './components/NowPlayingModal';
import { VisualizerCanvas } from './components/VisualizerCanvas';
import {
  AddToSheet,
  BottomSheet,
  FilterSheet,
  FolderFormModal,
  HiddenTracksSheet,
  PlaylistFormModal,
  SortSheet,
  TrackInfoSheet,
  TrackMenuSheet,
} from './components/Modals';

const DEFAULT_THEME: ThemeConfig = {
  presetId: 'obsidian-flare',
  customAccent: null,
  emblemStyle: 'cassette',
  autoEmblemByTab: true,
  artworkShape: 'rounded',
  visualizerStyle: 'aurora',
  rowDensity: 'comfortable',
  blurNowPlayingBg: true,
};

const LEGACY_FOLDER_IDS = new Set([
  'folder-telegram',
  'folder-whatsapp',
  'folder-download',
  'folder-recorder',
  'folder-visha',
]);

function createDefaultPlaylists(): Playlist[] {
  return [
    {
      id: 'sys-recent',
      name: 'Recently added',
      icon: 'bell',
      trackIds: [],
      createdAt: 1,
      isSystem: true,
      systemType: 'recent',
    },
    {
      id: 'sys-favorites',
      name: 'Favorite',
      icon: 'heart',
      trackIds: [],
      createdAt: 2,
      isSystem: true,
      systemType: 'favorites',
    },
  ];
}

function loadCleanTracks(): Track[] {
  const saved = storage.getTracks();
  if (!saved || saved.length === 0) return [];
  return saved.filter((t) => !t.id.startsWith('starter-'));
}

const ART_VARIANTS: Track['artworkVariant'][] = [
  'rings',
  'graffiti',
  'grid',
  'mint',
  'pink',
  'amber',
  'wave',
];

function pickCleanTitle(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim() || filename;
}

export default function App() {
  // Persisted state initialization (starts blank; strips legacy starter tracks)
  const [tracks, setTracks] = useState<Track[]>(() => loadCleanTracks());

  const [folders, setFolders] = useState<FolderItem[]>(() => {
    const saved = storage.getFolders();
    if (!saved || saved.length === 0) return [];
    const activeTrackFolderIds = new Set(loadCleanTracks().map((t) => t.folderId));
    return saved.filter(
      (f) => f.isCustom || activeTrackFolderIds.has(f.id) || !LEGACY_FOLDER_IDS.has(f.id)
    );
  });

  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    const saved = storage.getPlaylists();
    if (!saved || saved.length === 0) return createDefaultPlaylists();
    const cleaned = saved
      .filter((p) => p.id !== 'pl-night-mix')
      .map((p) => ({
        ...p,
        trackIds: p.trackIds.filter((id) => !id.startsWith('starter-')),
      }));
    return cleaned.length > 0 ? cleaned : createDefaultPlaylists();
  });

  const [theme, setTheme] = useState<ThemeConfig>(() => storage.getTheme(DEFAULT_THEME));
  const [eq, setEq] = useState<EQSettings>(() => {
    try {
      localStorage.removeItem('sd_player_eq_v1');
    } catch {}
    const saved = storage.getEQ(DEFAULT_EQ);
    if (!saved || !saved.enabled || saved.presetName === 'Normal') {
      return { ...DEFAULT_EQ };
    }
    return saved;
  });

  // Navigation & view state
  const [activeTab, setActiveTab] = useState<ViewTab>('all');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Sort & filter (permanently persisted)
  const [sortField, setSortField] = useState<SortField>(() => storage.getSort().field);
  const [sortDir, setSortDir] = useState<SortDirection>(() => storage.getSort().dir);
  const [filter, setFilter] = useState<FilterState>({
    onlyFavorites: false,
    onlyLocal: false,
    minDuration: 0,
    showFilteredOut: false,
  });

  // Selection mode (matches selection_36ff47f0.jpg)
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Playback state
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(() => {
    const last = storage.getLastTrackId();
    const list = loadCleanTracks();
    if (last && !last.startsWith('starter-') && list.some((t) => t.id === last)) return last;
    return list[0]?.id ?? null;
  });
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [volume, setVolume] = useState<number>(() => storage.getVolume());
  const [playbackRate, setPlaybackRate] = useState(1);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [audioChannel, setAudioChannel] = useState<AudioChannelMode>(() => {
    const saved = storage.getAudioChannel();
    return ['stereo', 'mono', 'swap', 'left', 'right'].includes(saved)
      ? (saved as AudioChannelMode)
      : 'stereo';
  });
  const [lyricsAutoScroll, setLyricsAutoScroll] = useState<boolean>(() =>
    storage.getLyricsAutoScroll()
  );
  const [currentTrackLyrics, setCurrentTrackLyrics] = useState<string>('');
  const [currentTrackPalette, setCurrentTrackPalette] = useState<ArtworkPalette>(() =>
    buildPaletteFromHex(DEFAULT_THEME.customAccent || '#f24405')
  );
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    active: boolean;
    source: 'files' | 'folder' | null;
    done: number;
    total: number;
    pct: number;
  }>({ active: false, source: null, done: 0, total: 0, pct: 0 });
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [dragDropAfter, setDragDropAfter] = useState(false);

  // Modals / Sheets
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [importShareOpen, setImportShareOpen] = useState(false);
  const [playlistModal, setPlaylistModal] = useState<{
    open: boolean;
    mode: 'create' | 'rename';
    playlist?: Playlist;
  }>({ open: false, mode: 'create' });
  const [folderModal, setFolderModal] = useState<{
    open: boolean;
    mode: 'create' | 'rename';
    folder?: FolderItem;
  }>({ open: false, mode: 'create' });
  const [addToTrackIds, setAddToTrackIds] = useState<string[] | null>(null);
  const [menuTrack, setMenuTrack] = useState<Track | null>(null);
  const [infoTrack, setInfoTrack] = useState<Track | null>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [hiddenManagerOpen, setHiddenManagerOpen] = useState(false);
  const [detailSortMenuOpen, setDetailSortMenuOpen] = useState(false);
  const [detailMoreMenuOpen, setDetailMoreMenuOpen] = useState(false);
  const [addSongsModalOpen, setAddSongsModalOpen] = useState(false);
  const [addSongsSearch, setAddSongsSearch] = useState('');
  const [addSongsDraftIds, setAddSongsDraftIds] = useState<string[]>([]);
  const [removeSongsModalOpen, setRemoveSongsModalOpen] = useState(false);
  const [removeSongsSearch, setRemoveSongsSearch] = useState('');
  const [removeSongsDraftIds, setRemoveSongsDraftIds] = useState<string[]>([]);
  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const returnToPlayerFromEqRef = useRef(false);
  const prevTabBeforeSettingsRef = useRef<ViewTab>('all');
  const nowPlayingBackRef = useRef<(() => boolean) | null>(null);
  const [nowPlayingNestedDepth, setNowPlayingNestedDepth] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const currentBlobUrlRef = useRef<string | null>(null);
  const loadRequestIdRef = useRef(0);
  const suppressNextClickRef = useRef(false);
  const foldersRef = useRef<FolderItem[]>(folders);
  const tracksRef = useRef<Track[]>(tracks);
  foldersRef.current = folders;
  tracksRef.current = tracks;
  const toastTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    trackId: string | null;
    overTrackId: string | null;
    dropAfter: boolean;
    startY: number;
    rowTop: number;
    context: 'all' | 'playlist' | 'folder';
    playlistId: string | null;
    listOrder: string[];
  }>({
    active: false,
    trackId: null,
    overTrackId: null,
    dropAfter: false,
    startY: 0,
    rowTop: 0,
    context: 'all',
    playlistId: null,
    listOrder: [],
  });
  const importResetTimerRef = useRef<number | null>(null);

  // Toast helper
  const showToast = useCallback(
    (text: string, actionLabel?: string, onAction?: () => void) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: String(Date.now()), text, actionLabel, onAction });
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    []
  );

  // Resolve active theme preset & apply CSS variables
  const activePreset = useMemo(
    () => THEME_PRESETS.find((p) => p.id === theme.presetId) || THEME_PRESETS[0],
    [theme.presetId]
  );

  const activeAccent = theme.customAccent || activePreset.accent;
  const activeAccentSoft = theme.customAccent ? `${theme.customAccent}cc` : activePreset.accentSoft;

  useEffect(() => {
    const root = document.documentElement;
    if (activePreset.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--bg-canvas', activePreset.bgCanvas);
    root.style.setProperty('--bg-surface', activePreset.bgSurface);
    root.style.setProperty('--bg-elevated', activePreset.bgElevated);
    root.style.setProperty('--bg-hover', activePreset.bgHover);
    root.style.setProperty('--border-subtle', activePreset.borderSubtle);
    root.style.setProperty('--text-primary', activePreset.textPrimary);
    root.style.setProperty('--text-secondary', activePreset.textSecondary);
    root.style.setProperty('--text-muted', activePreset.textMuted);
    root.style.setProperty('--accent', activeAccent);
    root.style.setProperty('--accent-soft', activeAccentSoft);
    root.style.setProperty('--accent-ink', theme.customAccent ? '#0a0a0a' : activePreset.accentInk);
    root.style.setProperty('--accent-glow', `${activeAccent}45`);
    root.style.setProperty('--stack-edge-1', activePreset.stackEdge1);
    root.style.setProperty('--stack-edge-2', activePreset.stackEdge2);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', activePreset.bgCanvas);

    storage.setTheme(theme);
  }, [activePreset, activeAccent, activeAccentSoft, theme]);

  // Persist data changes (strip large base64 cover data from localStorage — covers live in IndexedDB)
  useEffect(() => {
    const lite = tracks.map((t) =>
      t.artworkUrl && t.artworkUrl.startsWith('data:image/') ? { ...t, artworkUrl: '' } : t
    );
    storage.setTracks(lite);
  }, [tracks]);

  // Hydrate saved cover DPs from IndexedDB on initial mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ids = tracksRef.current.filter((t) => t.isLocal).map((t) => t.id);
      if (ids.length === 0) return;
      const updates = new Map<string, string>();
      for (const id of ids) {
        const cover = await getCoverDataUrl(id);
        if (cover) updates.set(id, cover);
      }
      if (!cancelled && updates.size > 0) {
        setTracks((prev) =>
          prev.map((t) => {
            const c = updates.get(t.id);
            return c && !t.artworkUrl ? { ...t, artworkUrl: c } : t;
          })
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load lyrics for current track from IndexedDB
  useEffect(() => {
    let cancelled = false;
    if (!currentTrackId) {
      setCurrentTrackLyrics('');
      return;
    }
    getTrackLyrics(currentTrackId).then((txt) => {
      if (!cancelled) setCurrentTrackLyrics(txt);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrackId]);

  useEffect(() => {
    storage.setAudioChannel(audioChannel);
    audioEngine.applyChannelMode(audioChannel);
  }, [audioChannel]);

  useEffect(() => {
    storage.setLyricsAutoScroll(lyricsAutoScroll);
  }, [lyricsAutoScroll]);

  useEffect(() => {
    storage.setSort(sortField, sortDir);
  }, [sortField, sortDir]);

  useEffect(() => {
    storage.setFolders(folders);
  }, [folders]);

  useEffect(() => {
    storage.setPlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    storage.setEQ(eq);
    audioEngine.applyEQ(eq);
  }, [eq]);

  useEffect(() => {
    storage.setVolume(volume);
    audioEngine.audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    audioEngine.audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    if (currentTrackId) storage.setLastTrackId(currentTrackId);
  }, [currentTrackId]);

  // Sleep timer
  useEffect(() => {
    if (sleepTimerRef.current) {
      window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (sleepTimerMinutes && sleepTimerMinutes > 0) {
      sleepTimerRef.current = window.setTimeout(() => {
        audioEngine.audio.pause();
        setIsPlaying(false);
        setSleepTimerMinutes(null);
        showToast('Sleep timer finished — playback paused');
      }, sleepTimerMinutes * 60 * 1000);
    }
    return () => {
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    };
  }, [sleepTimerMinutes, showToast]);

  // Derived data
  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || null,
    [tracks, currentTrackId]
  );

  // Keep footer Spectrum color synced with Now Playing player's dynamic DP Spectrum color
  useEffect(() => {
    let cancelled = false;
    if (!currentTrack) {
      setCurrentTrackPalette(buildPaletteFromHex(activeAccent));
      return;
    }
    if (currentTrack.dominantColor) {
      setCurrentTrackPalette(buildPaletteFromHex(currentTrack.dominantColor));
    }
    if (currentTrack.artworkUrl) {
      extractPaletteFromImage(currentTrack.artworkUrl).then((pal) => {
        if (!cancelled) setCurrentTrackPalette(pal);
      });
    } else if (!currentTrack.dominantColor) {
      setCurrentTrackPalette(buildPaletteFromHex(activeAccent));
    }
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.artworkUrl, currentTrack?.dominantColor, activeAccent]);

  const playingHighlightColor = theme.blurNowPlayingBg ? currentTrackPalette.accent : activeAccent;

  const sortTrackList = useCallback(
    (list: Track[]): Track[] => {
      if (sortField === 'manual') return list;
      const mult = sortDir === 'asc' ? 1 : -1;
      return [...list].sort((a, b) => {
        switch (sortField) {
          case 'title':
            return a.title.localeCompare(b.title) * mult;
          case 'artist':
            return a.artist.localeCompare(b.artist) * mult;
          case 'duration':
            return (a.duration - b.duration) * mult;
          case 'size':
            return ((a.size || 0) - (b.size || 0)) * mult;
          case 'playCount':
            return ((a.playCount || 0) - (b.playCount || 0)) * mult;
          case 'folder':
            return a.folderName.localeCompare(b.folderName) * mult;
          default:
            return (a.addedAt - b.addedAt) * mult;
        }
      });
    },
    [sortField, sortDir]
  );

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tracks.filter((t) => {
      if (!filter.showFilteredOut && t.isFilteredOut) return false;
      if (filter.onlyFavorites && !t.isFavorite) return false;
      if (filter.onlyLocal && !t.isLocal) return false;
      if (filter.minDuration > 0 && t.duration < filter.minDuration) return false;
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.folderName.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return sortTrackList(filtered);
  }, [tracks, searchQuery, filter, sortTrackList]);

  const hiddenTracks = useMemo(
    () => tracks.filter((t) => t.isFilteredOut),
    [tracks]
  );

  const getPlaylistTracks = useCallback(
    (pl: Playlist): Track[] => {
      if (pl.systemType === 'recent') {
        return [...tracks]
          .filter((t) => !t.isFilteredOut)
          .sort((a, b) => b.addedAt - a.addedAt)
          .slice(0, 12);
      }
      if (pl.systemType === 'favorites') {
        return tracks.filter((t) => t.isFavorite && !t.isFilteredOut);
      }
      const map = new Map(tracks.map((t) => [t.id, t]));
      return pl.trackIds.map((id) => map.get(id)).filter((t): t is Track => !!t && !t.isFilteredOut);
    },
    [tracks]
  );

  const getFolderTracks = useCallback(
    (folderId: string): Track[] =>
      tracks.filter((t) => t.folderId === folderId && !t.isFilteredOut),
    [tracks]
  );

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || null,
    [playlists, activePlaylistId]
  );

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) || null,
    [folders, activeFolderId]
  );

  const queueTracks = useMemo(() => {
    const map = new Map(tracks.map((t) => [t.id, t]));
    const resolved = queueIds.map((id) => map.get(id)).filter((t): t is Track => !!t);
    return resolved.length > 0 ? resolved : visibleTracks;
  }, [queueIds, tracks, visibleTracks]);

  // Emblem automatically matches uploaded screenshots per tab when autoEmblemByTab is enabled
  const resolvedEmblem = useMemo(() => {
    if (!theme.autoEmblemByTab) return theme.emblemStyle;
    if (activeTab === 'playlists') return 'dual-reel';
    if (activeTab === 'folders') return 'folder';
    return 'cassette';
  }, [theme.autoEmblemByTab, theme.emblemStyle, activeTab]);

  // Core audio loading & playback
  const loadAndPlayTrack = useCallback(
    async (track: Track, autoPlay = true, customQueue?: Track[]) => {
      const requestId = ++loadRequestIdRef.current;
      setCurrentTrackId(track.id);
      setIsLoadingAudio(true);

      if (customQueue && customQueue.length > 0) {
        setQueueIds(customQueue.map((t) => t.id));
      } else if (queueIds.length === 0) {
        setQueueIds(visibleTracks.map((t) => t.id));
      }

      try {
        let src = '';
        if (track.isLocal) {
          const blob = await getAudioBlob(track.id);
          if (requestId !== loadRequestIdRef.current) return;
          if (!blob) {
            showToast('Local file is no longer cached. Please re-import it.');
            setIsLoadingAudio(false);
            setIsPlaying(false);
            return;
          }
          if (currentBlobUrlRef.current) {
            URL.revokeObjectURL(currentBlobUrlRef.current);
          }
          src = URL.createObjectURL(blob);
          currentBlobUrlRef.current = src;
        } else {
          src = await getSynthAudioUrl(track.synthPreset || 'sunset');
          if (requestId !== loadRequestIdRef.current) return;
          if (currentBlobUrlRef.current) {
            URL.revokeObjectURL(currentBlobUrlRef.current);
            currentBlobUrlRef.current = null;
          }
        }

        audioEngine.ensureInitialized();
        audioEngine.applyEQ(eq);
        const audio = audioEngine.audio;
        if (audio.src !== src) {
          audio.src = src;
        }
        audio.playbackRate = playbackRate;
        audio.volume = volume;
        setCurrentTime(0);

        if (autoPlay) {
          await audio.play();
          if (requestId !== loadRequestIdRef.current) return;
          setIsPlaying(true);
          setTracks((prev) =>
            prev.map((t) => (t.id === track.id ? { ...t, playCount: (t.playCount || 0) + 1 } : t))
          );
        }
      } catch {
        if (requestId !== loadRequestIdRef.current) return;
        setIsPlaying(false);
        showToast('Tap play to start audio playback');
      } finally {
        if (requestId === loadRequestIdRef.current) {
          setIsLoadingAudio(false);
        }
      }
    },
    [eq, playbackRate, queueIds.length, showToast, visibleTracks, volume]
  );

  const handleTogglePlay = useCallback(async () => {
    const audio = audioEngine.audio;
    if (!currentTrack) {
      const first = visibleTracks[0] || tracks[0];
      if (first) await loadAndPlayTrack(first, true, visibleTracks);
      return;
    }

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    audioEngine.ensureInitialized();
    audioEngine.applyEQ(eq);

    if (!audio.src || audio.currentSrc === '') {
      await loadAndPlayTrack(currentTrack, true);
      return;
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      await loadAndPlayTrack(currentTrack, true);
    }
  }, [currentTrack, eq, isPlaying, loadAndPlayTrack, tracks, visibleTracks]);

  const handleNext = useCallback(() => {
    const list = queueTracks.length > 0 ? queueTracks : tracks;
    if (list.length === 0) return;

    if (shuffle && list.length > 1) {
      const candidates = list.filter((t) => t.id !== currentTrackId);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) loadAndPlayTrack(next, true, list);
      return;
    }

    const idx = list.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx === -1 ? 0 : idx + 1;
    if (nextIdx >= list.length) {
      if (repeat === 'all') {
        loadAndPlayTrack(list[0], true, list);
      } else {
        setIsPlaying(false);
        audioEngine.audio.pause();
      }
      return;
    }
    loadAndPlayTrack(list[nextIdx], true, list);
  }, [currentTrackId, loadAndPlayTrack, queueTracks, repeat, shuffle, tracks]);

  const handlePrev = useCallback(() => {
    const audio = audioEngine.audio;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const list = queueTracks.length > 0 ? queueTracks : tracks;
    if (list.length === 0) return;
    const idx = list.findIndex((t) => t.id === currentTrackId);
    const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
    loadAndPlayTrack(list[prevIdx], true, list);
  }, [currentTrackId, loadAndPlayTrack, queueTracks, tracks]);

  // Wire HTMLAudioElement events
  useEffect(() => {
    const audio = audioEngine.audio;

    let lastTime = -1;
    const onTime = () => {
      const next = audio.currentTime || 0;
      if (lastTime < 0 || Math.abs(next - lastTime) >= (nowPlayingOpen ? 0.15 : 0.35) || next === 0) {
        lastTime = next;
        setCurrentTime(next);
      }
    };
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        if (currentTrackId) {
          setTracks((prev) =>
            prev.map((t) =>
              t.id === currentTrackId && (!t.duration || Math.abs(t.duration - audio.duration) > 1.5)
                ? { ...t, duration: Math.round(audio.duration) }
                : t
            )
          );
        }
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (repeat === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        handleNext();
      }
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [currentTrackId, handleNext, nowPlayingOpen, repeat]);

  // Sync duration placeholder when changing track before metadata loads
  useEffect(() => {
    if (currentTrack && !isPlaying && currentTime === 0) {
      setDuration(currentTrack.duration || 0);
    }
  }, [currentTrack, currentTime, isPlaying]);

  // Global Serial Back navigation (handles browser/phone Back button & UI Back buttons LIFO)
  const backStateRef = useRef({
    deleteConfirmIds,
    hiddenManagerOpen,
    removeSongsModalOpen,
    addSongsModalOpen,
    detailSortMenuOpen,
    detailMoreMenuOpen,
    infoTrack,
    menuTrack,
    addToTrackIds,
    sortOpen,
    filterOpen,
    playlistModalOpen: playlistModal.open,
    folderModalOpen: folderModal.open,
    importShareOpen,
    nowPlayingOpen,
    selectionMode,
    searchOpen,
    activeTab,
    activePlaylistId,
    activeFolderId,
  });
  backStateRef.current = {
    deleteConfirmIds,
    hiddenManagerOpen,
    removeSongsModalOpen,
    addSongsModalOpen,
    detailSortMenuOpen,
    detailMoreMenuOpen,
    infoTrack,
    menuTrack,
    addToTrackIds,
    sortOpen,
    filterOpen,
    playlistModalOpen: playlistModal.open,
    folderModalOpen: folderModal.open,
    importShareOpen,
    nowPlayingOpen,
    selectionMode,
    searchOpen,
    activeTab,
    activePlaylistId,
    activeFolderId,
  };

  const handleSerialBack = useCallback((): boolean => {
    const s = backStateRef.current;
    if (s.deleteConfirmIds) {
      setDeleteConfirmIds(null);
      return true;
    }
    if (s.hiddenManagerOpen) {
      setHiddenManagerOpen(false);
      return true;
    }
    if (s.removeSongsModalOpen) {
      setRemoveSongsModalOpen(false);
      return true;
    }
    if (s.addSongsModalOpen) {
      setAddSongsModalOpen(false);
      return true;
    }
    if (s.detailSortMenuOpen) {
      setDetailSortMenuOpen(false);
      return true;
    }
    if (s.detailMoreMenuOpen) {
      setDetailMoreMenuOpen(false);
      return true;
    }
    if (s.infoTrack) {
      setInfoTrack(null);
      return true;
    }
    if (s.menuTrack) {
      setMenuTrack(null);
      return true;
    }
    if (s.addToTrackIds) {
      setAddToTrackIds(null);
      return true;
    }
    if (s.sortOpen) {
      setSortOpen(false);
      return true;
    }
    if (s.filterOpen) {
      setFilterOpen(false);
      return true;
    }
    if (s.playlistModalOpen) {
      setPlaylistModal({ open: false, mode: 'create' });
      return true;
    }
    if (s.folderModalOpen) {
      setFolderModal({ open: false, mode: 'create' });
      return true;
    }
    if (s.importShareOpen) {
      setImportShareOpen(false);
      return true;
    }
    if (s.nowPlayingOpen) {
      if (nowPlayingBackRef.current?.()) {
        return true;
      }
      setNowPlayingOpen(false);
      return true;
    }
    if (s.selectionMode) {
      setSelectionMode(false);
      setSelectedIds([]);
      return true;
    }
    if (s.searchOpen) {
      setSearchOpen(false);
      setSearchQuery('');
      return true;
    }
    if (s.activeTab === 'equalizer') {
      if (returnToPlayerFromEqRef.current && currentTrackId) {
        returnToPlayerFromEqRef.current = false;
        setActiveTab(prevTabBeforeSettingsRef.current === 'equalizer' ? 'all' : prevTabBeforeSettingsRef.current);
        setNowPlayingOpen(true);
      } else {
        setActiveTab('all');
      }
      return true;
    }
    if (s.activeTab === 'themes') {
      const target = prevTabBeforeSettingsRef.current;
      setActiveTab(target === 'themes' ? 'all' : target);
      return true;
    }
    if (s.activePlaylistId) {
      setActivePlaylistId(null);
      return true;
    }
    if (s.activeFolderId) {
      setActiveFolderId(null);
      return true;
    }
    if (s.activeTab !== 'all') {
      setActiveTab('all');
      return true;
    }
    return false;
  }, [currentTrackId]);

  const navDepth =
    (deleteConfirmIds ? 1 : 0) +
    (hiddenManagerOpen ? 1 : 0) +
    (removeSongsModalOpen ? 1 : 0) +
    (addSongsModalOpen ? 1 : 0) +
    (detailSortMenuOpen ? 1 : 0) +
    (detailMoreMenuOpen ? 1 : 0) +
    (infoTrack ? 1 : 0) +
    (menuTrack ? 1 : 0) +
    (addToTrackIds ? 1 : 0) +
    (sortOpen ? 1 : 0) +
    (filterOpen ? 1 : 0) +
    (playlistModal.open ? 1 : 0) +
    (folderModal.open ? 1 : 0) +
    (importShareOpen ? 1 : 0) +
    (nowPlayingOpen ? 1 : 0) +
    (nowPlayingOpen ? nowPlayingNestedDepth : 0) +
    (selectionMode ? 1 : 0) +
    (searchOpen ? 1 : 0) +
    (activeTab === 'equalizer' ? 1 : 0) +
    (activeTab === 'themes' ? 1 : 0) +
    (activePlaylistId ? 1 : 0) +
    (activeFolderId ? 1 : 0) +
    (activeTab === 'playlists' || activeTab === 'folders' ? 1 : 0);

  const prevNavDepthRef = useRef(0);
  useEffect(() => {
    if (navDepth > prevNavDepthRef.current) {
      window.history.pushState({ sdDepth: navDepth }, '');
    }
    prevNavDepthRef.current = navDepth;
  }, [navDepth]);

  useEffect(() => {
    const onPopState = () => {
      handleSerialBack();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleSerialBack]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight' && e.shiftKey) {
        handleNext();
      } else if (e.code === 'ArrowLeft' && e.shiftKey) {
        handlePrev();
      } else if (e.code === 'ArrowRight') {
        audioEngine.audio.currentTime = Math.min(
          audioEngine.audio.duration || 0,
          audioEngine.audio.currentTime + 5
        );
      } else if (e.code === 'ArrowLeft') {
        audioEngine.audio.currentTime = Math.max(0, audioEngine.audio.currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        setVolume((v) => (v > 0 ? 0 : 0.85));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, handleTogglePlay]);

  // Local audio file & folder import (with exact live percentage)
  const importFiles = useCallback(
    async (
      fileList: FileList | File[],
      targetFolderName?: string,
      source: 'files' | 'folder' = 'files'
    ) => {
      const files = Array.from(fileList).filter((f) => {
        const ext = f.name.split('.').pop()?.toLowerCase() || '';
        return (
          f.type.startsWith('audio/') ||
          ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus', 'webm', 'wma'].includes(ext)
        );
      });

      if (files.length === 0) {
        showToast('No supported audio files found');
        return;
      }

      if (importResetTimerRef.current) {
        window.clearTimeout(importResetTimerRef.current);
        importResetTimerRef.current = null;
      }

      const total = files.length;
      const reportPct = (doneCount: number, fraction = 0) => {
        const pct = Math.min(100, Math.max(0, Math.round(((doneCount + fraction) / total) * 100)));
        setImportProgress({ active: true, source, done: doneCount, total, pct });
      };
      reportPct(0, 0);

      const addedTracks: Track[] = [];
      const createdFolders: FolderItem[] = [];
      const folderMap = new Map<string, FolderItem>();
      foldersRef.current.forEach((f) => folderMap.set(f.name.toLowerCase(), f));

      try {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
          const folderFromPath = relPath.includes('/') ? relPath.split('/')[0] : '';
          const chosenFolderName = targetFolderName || folderFromPath || 'Imported Music';
          const folderKey = chosenFolderName.toLowerCase();

          let folderObj = folderMap.get(folderKey);
          if (!folderObj) {
            folderObj = {
              id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: chosenFolderName,
              createdAt: Date.now(),
              isCustom: true,
            };
            folderMap.set(folderKey, folderObj);
            createdFolders.push(folderObj);
          }

          const trackId = `local-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
          reportPct(i, 0.15);
          await saveAudioBlob(trackId, file);
          reportPct(i, 0.55);
          const [dur, meta] = await Promise.all([
            getAudioDurationFromFile(file),
            parseAudioMetadata(file),
          ]);
          reportPct(i, 0.85);
          const ext = (file.name.split('.').pop() || 'AUDIO').toUpperCase();
          if (meta.coverDataUrl) {
            await saveCoverDataUrl(trackId, meta.coverDataUrl).catch(() => {});
          }
          if (meta.lyrics) {
            await saveTrackLyrics(trackId, meta.lyrics).catch(() => {});
          }

          addedTracks.push({
            id: trackId,
            title: meta.title || pickCleanTitle(file.name),
            artist: meta.artist || 'Unknown Artist',
            album: meta.album || chosenFolderName,
            folderId: folderObj.id,
            folderName: folderObj.name,
            duration: Math.round(dur),
            addedAt: Date.now() + i,
            size: file.size,
            format: ext,
            isFavorite: false,
            isNew: true,
            isLocal: true,
            hasBlob: true,
            hasCustomCover: Boolean(meta.coverDataUrl),
            hasLyrics: Boolean(meta.lyrics),
            dominantColor: meta.dominantColor,
            artworkUrl: meta.coverDataUrl || '',
            artworkVariant: ART_VARIANTS[(tracksRef.current.length + i) % ART_VARIANTS.length],
          });
          reportPct(i + 1, 0);
        }

        if (createdFolders.length > 0) {
          setFolders((prev) => {
            const existing = new Set(prev.map((f) => f.name.toLowerCase()));
            const uniqueNew = createdFolders.filter((f) => !existing.has(f.name.toLowerCase()));
            return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
          });
        }
        setTracks((prev) => [...addedTracks, ...prev]);
        showToast(
          `Added ${addedTracks.length} ${addedTracks.length === 1 ? 'song' : 'songs'} to library`,
          'Play now',
          () => loadAndPlayTrack(addedTracks[0], true, [...addedTracks, ...tracksRef.current])
        );
      } finally {
        setImportProgress({ active: true, source, done: total, total, pct: 100 });
        importResetTimerRef.current = window.setTimeout(() => {
          setImportProgress({ active: false, source: null, done: 0, total: 0, pct: 0 });
          importResetTimerRef.current = null;
        }, 700);
      }
    },
    [loadAndPlayTrack, showToast]
  );

  // Drag and drop anywhere
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDraggingFiles(false);
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        importFiles(e.dataTransfer.files);
      }
    },
    [importFiles]
  );

  // Shuffle play all in a given list
  const handleShufflePlay = (list: Track[]) => {
    if (list.length === 0) return;
    setShuffle(true);
    const randomTrack = list[Math.floor(Math.random() * list.length)];
    loadAndPlayTrack(randomTrack, true, list);
  };

  // Toggle favorite
  const toggleFavorite = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, isFavorite: !t.isFavorite } : t))
    );
  };

  // Multi-selection helpers
  const enterSelectionWith = (trackId: string) => {
    setSelectionMode(true);
    setSelectedIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
  };

  const toggleSelectId = (trackId: string) => {
    setSelectedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  // Playlist CRUD
  const handleSavePlaylist = (name: string, icon: Playlist['icon']) => {
    if (playlistModal.mode === 'create') {
      const next: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        icon,
        trackIds: [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [...prev, next]);
      showToast(`Created playlist "${name}"`);
    } else if (playlistModal.playlist) {
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistModal.playlist!.id ? { ...p, name, icon } : p))
      );
      showToast(`Updated playlist "${name}"`);
    }
  };

  const handleDeletePlaylist = (playlistId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    if (activePlaylistId === playlistId) setActivePlaylistId(null);
    showToast('Playlist deleted');
  };

  const handleAddTracksToPlaylist = (playlistId: string, ids: string[]) => {
    if (playlistId === 'sys-favorites') {
      const idSet = new Set(ids);
      setTracks((prev) =>
        prev.map((t) => (idSet.has(t.id) ? { ...t, isFavorite: true } : t))
      );
      showToast(`Added ${ids.length} to Favorites`);
      exitSelection();
      return;
    }

    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const merged = Array.from(new Set([...p.trackIds, ...ids]));
        return { ...p, trackIds: merged };
      })
    );
    const target = playlists.find((p) => p.id === playlistId);
    showToast(`Added ${ids.length} to "${target?.name || 'playlist'}"`);
    exitSelection();
  };

  // Folder CRUD
  const handleSaveFolder = (name: string) => {
    if (folderModal.mode === 'create') {
      const next: FolderItem = {
        id: `folder-${Date.now()}`,
        name,
        createdAt: Date.now(),
        isCustom: true,
      };
      setFolders((prev) => [...prev, next]);
      showToast(`Created folder "${name}"`);
    } else if (folderModal.folder) {
      const targetId = folderModal.folder.id;
      setFolders((prev) => prev.map((f) => (f.id === targetId ? { ...f, name } : f)));
      setTracks((prev) =>
        prev.map((t) => (t.folderId === targetId ? { ...t, folderName: name } : t))
      );
      showToast(`Renamed folder to "${name}"`);
    }
  };

  const handleDeleteFolder = (folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    if (activeFolderId === folderId) setActiveFolderId(null);
    showToast('Folder removed');
  };

  const handleMoveTracksToFolder = (folderId: string, ids: string[]) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    const idSet = new Set(ids);
    setTracks((prev) =>
      prev.map((t) =>
        idSet.has(t.id) ? { ...t, folderId: folder.id, folderName: folder.name } : t
      )
    );
    showToast(`Moved ${ids.length} to "${folder.name}"`);
    exitSelection();
  };

  // Filter out / Hide
  const handleFilterOutIds = (ids: string[]) => {
    const idSet = new Set(ids);
    setTracks((prev) =>
      prev.map((t) => (idSet.has(t.id) ? { ...t, isFilteredOut: true } : t))
    );
    exitSelection();
    showToast(
      `Filtered out ${ids.length} ${ids.length === 1 ? 'song' : 'songs'}`,
      'Undo',
      () => {
        setTracks((prev) =>
          prev.map((t) => (idSet.has(t.id) ? { ...t, isFilteredOut: false } : t))
        );
      }
    );
  };

  // Delete tracks
  const confirmDeleteTracks = async (ids: string[]) => {
    const idSet = new Set(ids);
    for (const id of ids) {
      await deleteAudioBlob(id);
    }
    setTracks((prev) => prev.filter((t) => !idSet.has(t.id)));
    setPlaylists((prev) =>
      prev.map((p) => ({
        ...p,
        trackIds: p.trackIds.filter((id) => !idSet.has(id)),
      }))
    );
    if (currentTrackId && idSet.has(currentTrackId)) {
      loadRequestIdRef.current++;
      audioEngine.audio.pause();
      audioEngine.audio.removeAttribute('src');
      if (currentBlobUrlRef.current) {
        URL.revokeObjectURL(currentBlobUrlRef.current);
        currentBlobUrlRef.current = null;
      }
      setIsPlaying(false);
      setCurrentTrackId(null);
      setCurrentTime(0);
      setDuration(0);
    }
    setDeleteConfirmIds(null);
    exitSelection();
    showToast(`Deleted ${ids.length} ${ids.length === 1 ? 'song' : 'songs'}`);
  };

  // Share helper
  const handleShareTracks = async (items: Track[]) => {
    if (items.length === 0) return;
    const text =
      items.length === 1
        ? `Listening to "${items[0].title}" by ${items[0].artist} on [SD] Player`
        : `Sharing ${items.length} tracks from [SD] Player:\n${items
            .slice(0, 8)
            .map((t) => `• ${t.title} — ${t.artist}`)
            .join('\n')}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: '[SD] Player', text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast('Track info copied to clipboard');
      } else {
        showToast('Ready to share');
      }
    } catch {
      // User dismissed share dialog
    }
  };

  const handleRestoreLibrary = async () => {
    await clearAllAudioBlobs();
    storage.clearAllMetadata();
    setTracks([]);
    setFolders([]);
    setPlaylists(createDefaultPlaylists());
    setTheme(DEFAULT_THEME);
    setEq(DEFAULT_EQ);
    setActivePlaylistId(null);
    setActiveFolderId(null);
    setCurrentTrackId(null);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    loadRequestIdRef.current++;
    audioEngine.audio.pause();
    audioEngine.audio.removeAttribute('src');
    if (currentBlobUrlRef.current) {
      URL.revokeObjectURL(currentBlobUrlRef.current);
      currentBlobUrlRef.current = null;
    }
    showToast('Library cleared');
  };

  // Active filter count badge
  const activeFilterCount =
    (filter.onlyFavorites ? 1 : 0) +
    (filter.onlyLocal ? 1 : 0) +
    (filter.minDuration > 0 ? 1 : 0) +
    (filter.showFilteredOut ? 1 : 0);

  // Current list shown in main view
  const displayedListForContext: Track[] = useMemo(() => {
    if (activeTab === 'playlists' && activePlaylist) {
      const list = getPlaylistTracks(activePlaylist);
      return sortField === 'manual' ? list : sortTrackList(list);
    }
    if (activeTab === 'folders' && activeFolder) {
      const list = getFolderTracks(activeFolder.id);
      return sortField === 'manual' ? list : sortTrackList(list);
    }
    return visibleTracks;
  }, [activeFolder, activePlaylist, activeTab, getFolderTracks, getPlaylistTracks, sortField, sortTrackList, visibleTracks]);

  const hiddenInActiveFolder = useMemo(() => {
    if (activeTab !== 'folders' || !activeFolder) return [];
    return tracks.filter((t) => t.folderId === activeFolder.id && t.isFilteredOut);
  }, [activeFolder, activeTab, tracks]);

  const isDetailView =
    (activeTab === 'playlists' && !!activePlaylist) ||
    (activeTab === 'folders' && !!activeFolder);

  const handleMovePlaylistTrack = (playlistId: string, trackId: string, direction: -1 | 1) => {
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        const idx = p.trackIds.indexOf(trackId);
        const nextIdx = idx + direction;
        if (idx === -1 || nextIdx < 0 || nextIdx >= p.trackIds.length) return p;
        const nextIds = [...p.trackIds];
        const [moved] = nextIds.splice(idx, 1);
        nextIds.splice(nextIdx, 0, moved);
        return { ...p, trackIds: nextIds };
      })
    );
  };

  const openAddSongsModal = (_playlist: Playlist) => {
    setAddSongsDraftIds([]);
    setAddSongsSearch('');
    setAddSongsModalOpen(true);
  };

  const handleSaveAddSongs = () => {
    if (!activePlaylist || addSongsDraftIds.length === 0) return;
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== activePlaylist.id) return p;
        const merged = Array.from(new Set([...p.trackIds, ...addSongsDraftIds]));
        return { ...p, trackIds: merged };
      })
    );
    showToast(
      `Added ${addSongsDraftIds.length} ${addSongsDraftIds.length === 1 ? 'song' : 'songs'} to "${activePlaylist.name}"`
    );
    setAddSongsModalOpen(false);
  };

  const openRemoveSongsModal = () => {
    setRemoveSongsDraftIds([]);
    setRemoveSongsSearch('');
    setRemoveSongsModalOpen(true);
  };

  const handleSaveRemoveSongs = () => {
    if (!activePlaylist || removeSongsDraftIds.length === 0) return;
    const removeSet = new Set(removeSongsDraftIds);
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === activePlaylist.id
          ? { ...p, trackIds: p.trackIds.filter((id) => !removeSet.has(id)) }
          : p
      )
    );
    showToast(
      `Removed ${removeSongsDraftIds.length} ${removeSongsDraftIds.length === 1 ? 'song' : 'songs'} from "${activePlaylist.name}"`
    );
    setRemoveSongsModalOpen(false);
  };

  const allDisplayedSelected =
    displayedListForContext.length > 0 &&
    displayedListForContext.every((t) => selectedIds.includes(t.id));

  const tabs: { id: ViewTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'all', label: 'All', Icon: LayoutGrid },
    { id: 'playlists', label: 'Playlists', Icon: ListMusic },
    { id: 'folders', label: 'Folders', Icon: Folder },
  ];

  const isEqCustomized =
    eq.enabled &&
    (eq.presetName !== 'Normal' ||
      eq.bands.some((b) => b !== 0) ||
      eq.bassBoost !== 0 ||
      eq.trebleBoost !== 0 ||
      eq.preamp !== 0 ||
      eq.balance !== 0);

  // Global pointer tracking for long-press drag reorder
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active || !ds.trackId) return;
      e.preventDefault();
      setDragOffsetY(e.clientY - ds.startY);

      // Auto-scroll near top / bottom edges of the track list
      const scroller = scrollContainerRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        if (e.clientY < sRect.top + 60) {
          scroller.scrollTop -= 12;
        } else if (e.clientY > sRect.bottom - 80) {
          scroller.scrollTop += 12;
        }
      }

      // Hit-test visible track rows to find drop target (skip dragged row itself)
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest?.('[data-track-id]') as HTMLElement | null;
      if (row) {
        const targetId = row.getAttribute('data-track-id');
        if (targetId && targetId !== ds.trackId && ds.listOrder.includes(targetId)) {
          const rRect = row.getBoundingClientRect();
          const after = e.clientY > rRect.top + rRect.height / 2;
          ds.overTrackId = targetId;
          ds.dropAfter = after;
          setDragOverTrackId(targetId);
          setDragDropAfter(after);
        }
      }
    };

    const finishDrag = (e: PointerEvent) => {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      const ds = dragStateRef.current;
      if (!ds.active || !ds.trackId) return;

      const movedDist = Math.abs(e.clientY - ds.startY);
      const srcId = ds.trackId;
      const targetId = ds.overTrackId;
      const dropAfter = ds.dropAfter;
      const context = ds.context;
      const playlistId = ds.playlistId;
      const listOrder = ds.listOrder;

      // Reset ref & state
      ds.active = false;
      ds.trackId = null;
      ds.overTrackId = null;
      setDragTrackId(null);
      setDragOverTrackId(null);
      setDragOffsetY(0);
      setDragDropAfter(false);

      if (targetId && targetId !== srcId) {
        const reordered = listOrder.filter((id) => id !== srcId);
        let insertIdx = reordered.indexOf(targetId);
        if (insertIdx !== -1) {
          if (dropAfter) insertIdx += 1;
          reordered.splice(insertIdx, 0, srcId);

          if (context === 'playlist' && playlistId) {
            setPlaylists((prev) =>
              prev.map((p) => {
                if (p.id !== playlistId) return p;
                const reorderedSet = new Set(reordered);
                const hiddenOrOther = p.trackIds.filter((id) => !reorderedSet.has(id));
                return { ...p, trackIds: [...reordered, ...hiddenOrOther] };
              })
            );
          } else {
            // Bake the new displayed order into tracks so 'manual' persists exact order
            setTracks((prev) => {
              const map = new Map(prev.map((t) => [t.id, t]));
              const reorderedSet = new Set(reordered);
              const orderedTracks = reordered
                .map((id) => map.get(id))
                .filter((t): t is Track => !!t);
              if (context === 'folder') {
                // Replace only the positions occupied by this folder's visible tracks
                let cursor = 0;
                return prev.map((t) => (reorderedSet.has(t.id) ? orderedTracks[cursor++] : t));
              }
              const rest = prev.filter((t) => !reorderedSet.has(t.id));
              return [...orderedTracks, ...rest];
            });
          }

          setSortField('manual');
          showToast('Song position updated');
        }
      } else if (movedDist < 8) {
        // Long-press released without dragging → enter multi-select mode
        enterSelectionWith(srcId);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [showToast]);

  // Reusable Track Row matching exact screenshot styling
  const renderTrackRow = (
    track: Track,
    listContext: Track[],
    removeFromPlaylistId?: string,
    manualMove?: { onUp?: () => void; onDown?: () => void }
  ) => {
    const isCurrent = track.id === currentTrackId;
    const isSelected = selectedIds.includes(track.id);
    const isDraggingThis = dragTrackId === track.id;
    const isDropTarget = dragTrackId !== null && dragOverTrackId === track.id && dragTrackId !== track.id;
    const compact = theme.rowDensity === 'compact';

    return (
      <div
        key={track.id}
        data-track-id={track.id}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            return;
          }
          if (selectionMode) {
            toggleSelectId(track.id);
          } else {
            loadAndPlayTrack(track, true, listContext);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (selectionMode) toggleSelectId(track.id);
            else loadAndPlayTrack(track, true, listContext);
          }
        }}
        onPointerDown={(e) => {
          if (selectionMode) return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          // Ignore long-press starting on action buttons inside the row
          if ((e.target as HTMLElement | null)?.closest('button')) return;
          if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
          suppressNextClickRef.current = false;
          const startY = e.clientY;
          dragStateRef.current.startY = startY;
          const rowRect = e.currentTarget.getBoundingClientRect();
          const ctx: 'all' | 'playlist' | 'folder' =
            activeTab === 'playlists' && activePlaylist && !activePlaylist.isSystem
              ? 'playlist'
              : activeTab === 'folders' && activeFolder
              ? 'folder'
              : 'all';
          const plId = ctx === 'playlist' && activePlaylist ? activePlaylist.id : null;
          const listIds = listContext.map((t) => t.id);

          longPressTimerRef.current = window.setTimeout(() => {
            suppressNextClickRef.current = true;
            navigator.vibrate?.(25);
            dragStateRef.current = {
              active: true,
              trackId: track.id,
              overTrackId: track.id,
              dropAfter: false,
              startY,
              rowTop: rowRect.top,
              context: ctx,
              playlistId: plId,
              listOrder: listIds,
            };
            setDragTrackId(track.id);
            setDragOverTrackId(track.id);
            setDragOffsetY(0);
            setDragDropAfter(false);
          }, 420);
        }}
        onPointerUp={() => {
          if (!dragStateRef.current.active && longPressTimerRef.current) {
            window.clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
        }}
        onPointerMove={(e) => {
          // Cancel pending long-press if user starts scrolling immediately before 420ms
          if (!dragStateRef.current.active && longPressTimerRef.current) {
            const startY = dragStateRef.current.startY;
            if (startY !== 0 && Math.abs(e.clientY - startY) > 12) {
              window.clearTimeout(longPressTimerRef.current);
              longPressTimerRef.current = null;
            }
          }
        }}
        onContextMenu={(e) => {
          if (dragStateRef.current.active || dragTrackId) e.preventDefault();
        }}
        className={`relative group flex items-center gap-3.5 rounded-2xl select-none cursor-pointer ${
          compact ? 'px-2 py-1.5' : 'px-2 py-2.5'
        } ${
          isDraggingThis
            ? 'z-30 shadow-2xl ring-2 ring-[var(--accent)] opacity-95 pointer-events-none'
            : 'transition-colors hover:bg-[var(--bg-surface)]'
        }`}
        style={{
          backgroundColor: isDraggingThis
            ? 'var(--bg-elevated)'
            : isSelected
            ? 'var(--bg-elevated)'
            : undefined,
          transform: isDraggingThis ? `translateY(${dragOffsetY}px) scale(1.02)` : undefined,
          touchAction: isDraggingThis ? 'none' : undefined,
        }}
      >
        {isDropTarget && (
          <span
            className={`absolute left-2 right-2 h-[3px] rounded-full pointer-events-none z-20 ${
              dragDropAfter ? '-bottom-[2px]' : '-top-[2px]'
            }`}
            style={{ backgroundColor: 'var(--accent)' }}
          />
        )}
        <ArtworkTile
          track={track}
          size={compact ? 46 : 56}
          shape={theme.artworkShape}
          isCurrent={isCurrent}
          accent={activeAccent}
          badgeColor={playingHighlightColor}
        />

        <div className="min-w-0 flex-1">
          <div
            className={`font-medium truncate leading-snug ${
              compact ? 'text-[15px]' : 'text-[17px]'
            }`}
            style={{
              color: isCurrent ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            {track.title}
          </div>

          <div className="flex items-center gap-2 mt-0.5 text-[13px] text-[var(--text-secondary)] truncate">
            {track.isNew && (
              <span
                className="text-[10px] font-semibold px-1.5 py-[1px] rounded-full border shrink-0 leading-tight"
                style={{
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                New
              </span>
            )}
            <span className="truncate">{track.artist}</span>
            {track.badgeText && (
              <span className="text-[10px] font-medium px-1.5 py-[1px] rounded border border-[var(--text-muted)] text-[var(--text-secondary)] shrink-0 leading-tight">
                {track.badgeText}
              </span>
            )}
          </div>
        </div>

        {/* Duration visible on sm+ */}
        {!selectionMode && (
          <span className="hidden sm:inline text-xs font-mono-num text-[var(--text-muted)] shrink-0 mr-1">
            {formatTime(track.duration)}
          </span>
        )}

        {/* Right slot: Checkbox in Selection Mode, or Menu ⋮ */}
        {selectionMode ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSelectId(track.id);
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
            aria-label={isSelected ? `Deselect ${track.title}` : `Select ${track.title}`}
          >
            <span
              className="w-6 h-6 rounded-[6px] border-2 flex items-center justify-center transition-all"
              style={{
                backgroundColor: isSelected ? 'var(--accent)' : 'transparent',
                borderColor: isSelected ? 'var(--accent)' : 'var(--text-muted)',
                color: 'var(--accent-ink)',
              }}
            >
              {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
            </span>
          </button>
        ) : (
          <div className="flex items-center shrink-0">
            {isCurrent && isPlaying && (
              <span className="mr-1.5 inline-flex">
                <EqualizerBars playing size="sm" color={playingHighlightColor} />
              </span>
            )}
            {manualMove && (
              <div className="flex items-center mr-0.5">
                <button
                  type="button"
                  disabled={!manualMove.onUp}
                  onClick={(e) => {
                    e.stopPropagation();
                    manualMove.onUp?.();
                  }}
                  className="min-w-[30px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  aria-label="Move song up"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!manualMove.onDown}
                  onClick={(e) => {
                    e.stopPropagation();
                    manualMove.onDown?.();
                  }}
                  className="min-w-[30px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  aria-label="Move song down"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
            {removeFromPlaylistId && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPlaylists((prev) =>
                    prev.map((p) =>
                      p.id === removeFromPlaylistId
                        ? { ...p, trackIds: p.trackIds.filter((id) => id !== track.id) }
                        : p
                    )
                  );
                  showToast('Removed from playlist');
                }}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)]"
                aria-label="Remove from playlist"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuTrack(track);
              }}
              className="min-w-[40px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              aria-label={`Options for ${track.title}`}
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="h-screen w-full flex flex-col overflow-hidden relative"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden native inputs for real local file & directory playback */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.webm"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) importFiles(e.target.files, undefined, 'files');
          e.target.value = '';
        }}
      />
      <input
        ref={(el) => {
          folderInputRef.current = el;
          if (el) el.setAttribute('webkitdirectory', '');
        }}
        type="file"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) importFiles(e.target.files, undefined, 'folder');
          e.target.value = '';
        }}
      />

      {/* Drag & drop overlay */}
      {isDraggingFiles && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-md border-4 border-dashed pointer-events-none"
          style={{
            backgroundColor: 'rgba(0,0,0,0.78)',
            borderColor: 'var(--accent)',
          }}
        >
          <Upload className="w-12 h-12 mb-3" style={{ color: 'var(--accent)' }} />
          <p className="font-display text-2xl font-semibold text-white">
            Drop audio files to play in [SD] Player
          </p>
          <p className="text-sm text-neutral-400 mt-1">MP3, WAV, FLAC, M4A, OGG supported</p>
        </div>
      )}

      {/* Main 3-Zone Responsive Shell */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside
          className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r px-4 py-5 select-none"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Brand Emblem */}
          <div className="flex items-center gap-3.5 px-1 mb-6">
            <EmblemLogo style={resolvedEmblem} accent={activeAccent} size={64} />
            <div className="min-w-0">
              <div className="font-display font-bold text-base tracking-tight text-[var(--text-primary)] truncate">
                [SD] Player
              </div>
              <div className="text-xs text-[var(--text-muted)] tabular-nums">
                {tracks.filter((t) => !t.isFilteredOut).length} songs
              </div>
            </div>
          </div>

          {/* Primary Nav */}
          <nav className="space-y-1 mb-6">
            {tabs.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setActivePlaylistId(null);
                    setActiveFolderId(null);
                    exitSelection();
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-full flex items-center gap-3 text-sm font-medium transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Local Import Actions (with exact live percentage fill) */}
          <div className="space-y-2 mb-6 pt-4 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={importProgress.active}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[40px] px-3.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-all hover:bg-[var(--bg-hover)] disabled:cursor-wait overflow-hidden relative"
              style={{
                background:
                  importProgress.active && importProgress.source === 'files'
                    ? `linear-gradient(to right, var(--accent) ${importProgress.pct}%, var(--bg-elevated) ${importProgress.pct}%)`
                    : 'var(--bg-elevated)',
                color:
                  importProgress.active && importProgress.source === 'files' && importProgress.pct > 55
                    ? '#ffffff'
                    : 'var(--text-primary)',
              }}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Upload
                  className="w-4 h-4 shrink-0"
                  style={{
                    color:
                      importProgress.active && importProgress.source === 'files' && importProgress.pct > 25
                        ? '#ffffff'
                        : 'var(--accent)',
                  }}
                />
                <span className="truncate">
                  {importProgress.active && importProgress.source === 'files'
                    ? 'Importing Audio...'
                    : 'Import Audio Files'}
                </span>
              </span>
              {importProgress.active && importProgress.source === 'files' && (
                <span className="font-mono-num text-xs font-bold shrink-0">
                  {importProgress.pct}%
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={importProgress.active}
              onClick={() => folderInputRef.current?.click()}
              className="w-full min-h-[40px] px-3.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-all hover:bg-[var(--bg-hover)] disabled:cursor-wait overflow-hidden relative"
              style={{
                background:
                  importProgress.active && importProgress.source === 'folder'
                    ? `linear-gradient(to right, var(--accent) ${importProgress.pct}%, var(--bg-elevated) ${importProgress.pct}%)`
                    : 'transparent',
                color:
                  importProgress.active && importProgress.source === 'folder' && importProgress.pct > 55
                    ? '#ffffff'
                    : 'var(--text-secondary)',
              }}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FolderPlus className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {importProgress.active && importProgress.source === 'folder'
                    ? 'Importing Folder...'
                    : 'Import Local Folder'}
                </span>
              </span>
              {importProgress.active && importProgress.source === 'folder' && (
                <span className="font-mono-num text-xs font-bold shrink-0 text-[var(--text-primary)]">
                  {importProgress.pct}%
                </span>
              )}
            </button>
          </div>

          {/* Quick Playlists in Sidebar */}
          <div className="flex-1 min-h-0 flex flex-col pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">Playlists</span>
              <button
                type="button"
                onClick={() => setPlaylistModal({ open: true, mode: 'create' })}
                className="text-[var(--text-secondary)] hover:text-[var(--accent)] p-1"
                aria-label="Create playlist"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto sd-scroll space-y-0.5 pr-1">
              {playlists.map((pl) => {
                const count = getPlaylistTracks(pl).length;
                const active = activeTab === 'playlists' && activePlaylistId === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      setActiveTab('playlists');
                      setActivePlaylistId(pl.id);
                      setActiveFolderId(null);
                      exitSelection();
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded-xl flex items-center justify-between gap-2 text-sm transition-colors hover:bg-[var(--bg-hover)]"
                    style={{
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    }}
                  >
                    <span className="truncate font-medium">{pl.name}</span>
                    <span className="text-xs font-mono-num text-[var(--text-muted)] shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center Main Stage */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
          {/* Header — transforms into Selection Header (selection_36ff47f0.jpg) */}
          {selectionMode ? (
            <header
              className="shrink-0 flex items-center justify-between px-4 sm:px-6 h-16 border-b"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={exitSelection}
                  className="min-w-[44px] min-h-[44px] -ml-2 rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)]"
                  aria-label="Exit selection mode"
                >
                  <X className="w-6 h-6 text-[var(--text-primary)]" />
                </button>
                <span className="font-display text-lg font-medium text-[var(--text-primary)] tabular-nums truncate">
                  {selectedIds.length} {selectedIds.length === 1 ? 'Item' : 'Items'} Selected
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (allDisplayedSelected) setSelectedIds([]);
                  else setSelectedIds(displayedListForContext.map((t) => t.id));
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label={allDisplayedSelected ? 'Deselect all' : 'Select all'}
              >
                <span
                  className="w-6 h-6 rounded-[6px] border-2 flex items-center justify-center transition-all"
                  style={{
                    backgroundColor: allDisplayedSelected ? 'var(--accent)' : 'transparent',
                    borderColor: allDisplayedSelected ? 'var(--accent)' : 'var(--text-muted)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  {allDisplayedSelected && <Check className="w-4 h-4 stroke-[3]" />}
                </span>
              </button>
            </header>
          ) : isDetailView ? (
            <header className="shrink-0 relative z-30 px-3 sm:px-5 h-16 flex items-center justify-between gap-3">
              {/* Click-outside backdrop for header popovers */}
              {(detailSortMenuOpen || detailMoreMenuOpen) && (
                <button
                  type="button"
                  aria-label="Close menu"
                  className="fixed inset-0 z-20 bg-transparent cursor-default"
                  onClick={() => {
                    setDetailSortMenuOpen(false);
                    setDetailMoreMenuOpen(false);
                  }}
                />
              )}

              <div className="flex items-center gap-2.5 min-w-0 relative z-30">
                <button
                  type="button"
                  onClick={() => {
                    setDetailSortMenuOpen(false);
                    setDetailMoreMenuOpen(false);
                    if (activeTab === 'playlists') setActivePlaylistId(null);
                    else if (activeTab === 'folders') setActiveFolderId(null);
                    exitSelection();
                  }}
                  className="min-w-[42px] min-h-[42px] -ml-1 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
                  aria-label="Back"
                >
                  <ArrowLeft className="w-6 h-6" />
                </button>
                <h1 className="font-display text-xl sm:text-2xl font-semibold text-[var(--text-primary)] truncate">
                  {activeTab === 'playlists' ? activePlaylist?.name : activeFolder?.name}
                </h1>
              </div>

              <div className="flex items-center gap-1 shrink-0 relative z-30">
                {/* Sort popover trigger */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailMoreMenuOpen(false);
                      setDetailSortMenuOpen((prev) => !prev);
                    }}
                    className="min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                    aria-label="Sort songs"
                    title="Sort"
                  >
                    <ArrowUpDown className="w-5 h-5" />
                  </button>

                  {detailSortMenuOpen && (
                    <div
                      className="absolute right-0 top-12 w-56 rounded-2xl py-2 shadow-2xl border z-40 animate-fade-in"
                      style={{
                        backgroundColor: '#1f1f21',
                        borderColor: 'rgba(255,255,255,0.08)',
                      }}
                    >
                      {(
                        [
                          { id: 'addedAt', label: 'Date' },
                          { id: 'title', label: 'Name' },
                          { id: 'duration', label: 'Length' },
                          { id: 'size', label: 'Size' },
                          { id: 'playCount', label: 'Playback Record' },
                          { id: 'manual', label: 'Sort Manually' },
                        ] as { id: SortField; label: string }[]
                      ).map((opt) => {
                        const active = sortField === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              if (opt.id === 'manual') {
                                setSortField('manual');
                              } else if (sortField === opt.id) {
                                setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                              } else {
                                setSortField(opt.id);
                                setSortDir(opt.id === 'title' ? 'asc' : 'desc');
                              }
                              setDetailSortMenuOpen(false);
                            }}
                            className="w-full px-5 py-3.5 flex items-center justify-between text-[15px] font-medium hover:bg-white/5 transition-colors text-left"
                            style={{ color: active ? 'var(--accent)' : '#f4f4f5' }}
                          >
                            <span>{opt.label}</span>
                            {active && opt.id !== 'manual' && (
                              sortDir === 'desc' ? (
                                <ArrowDown className="w-4 h-4 shrink-0" />
                              ) : (
                                <ArrowUp className="w-4 h-4 shrink-0" />
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Custom Playlist 3-dot Menu (Add New Songs / Rename / Delete) */}
                {activeTab === 'playlists' && activePlaylist && !activePlaylist.isSystem && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailSortMenuOpen(false);
                        setDetailMoreMenuOpen((prev) => !prev);
                      }}
                      className="min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      aria-label="Playlist options"
                      title="More options"
                    >
                      <MoreVertical className="w-5 h-5" />
                    </button>

                    {detailMoreMenuOpen && (
                      <div
                        className="absolute right-0 top-12 w-52 rounded-2xl py-2 shadow-2xl border z-40 animate-fade-in"
                        style={{
                          backgroundColor: '#1f1f21',
                          borderColor: 'rgba(255,255,255,0.08)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setDetailMoreMenuOpen(false);
                            openAddSongsModal(activePlaylist);
                          }}
                          className="w-full px-5 py-3.5 text-left text-[15px] font-medium text-zinc-100 hover:bg-white/5 transition-colors"
                        >
                          Add New Songs
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailMoreMenuOpen(false);
                            openRemoveSongsModal();
                          }}
                          className="w-full px-5 py-3.5 text-left text-[15px] font-medium text-zinc-100 hover:bg-white/5 transition-colors"
                        >
                          Remove Songs
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailMoreMenuOpen(false);
                            setPlaylistModal({
                              open: true,
                              mode: 'rename',
                              playlist: activePlaylist,
                            });
                          }}
                          className="w-full px-5 py-3.5 text-left text-[15px] font-medium text-zinc-100 hover:bg-white/5 transition-colors"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailMoreMenuOpen(false);
                            handleDeletePlaylist(activePlaylist.id);
                          }}
                          className="w-full px-5 py-3.5 text-left text-[15px] font-medium text-zinc-100 hover:bg-white/5 transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Empty custom Folder Delete icon button in header */}
                {activeTab === 'folders' &&
                  activeFolder &&
                  activeFolder.isCustom &&
                  !tracks.some((t) => t.folderId === activeFolder.id) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteFolder(activeFolder.id)}
                      className="min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center text-red-400 hover:bg-[var(--bg-hover)] transition-colors"
                      aria-label="Delete empty folder"
                      title="Delete empty folder"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
              </div>
            </header>
          ) : (
            <header className="shrink-0 px-4 sm:px-6 pt-3 pb-2 space-y-3">
              {/* Top Brand Emblem + Action Icons Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 lg:hidden">
                  {activeTab === 'equalizer' ? (
                    <button
                      type="button"
                      onClick={() => handleSerialBack()}
                      className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      aria-label="Back from Equalizer"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('all');
                        setActivePlaylistId(null);
                        setActiveFolderId(null);
                      }}
                      className="shrink-0 flex items-center gap-2 focus:outline-none"
                      aria-label="[SD] Player Home"
                    >
                      <EmblemLogo style={resolvedEmblem} accent={activeAccent} size={58} />
                    </button>
                  )}
                  {activeTab === 'equalizer' && (
                    <span className="font-display text-lg font-bold text-[var(--text-primary)] truncate">
                      Equalizer
                    </span>
                  )}
                </div>

                {/* Desktop context title */}
                <div className="hidden lg:flex items-center gap-2.5 min-w-0">
                  {activeTab === 'equalizer' && (
                    <button
                      type="button"
                      onClick={() => handleSerialBack()}
                      className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      aria-label="Back from Equalizer"
                      title="Back"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                  )}
                  <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] truncate">
                    {activeTab === 'all' && 'All Songs'}
                    {activeTab === 'playlists' && (activePlaylist ? activePlaylist.name : 'Playlists')}
                    {activeTab === 'folders' && (activeFolder ? activeFolder.name : 'Folders')}
                    {activeTab === 'equalizer' && 'Equalizer'}
                    {activeTab === 'themes' && 'Settings & Themes'}
                  </h1>
                  {(activeTab === 'all' ||
                    (activeTab === 'playlists' && activePlaylist) ||
                    (activeTab === 'folders' && activeFolder)) && (
                    <span className="text-sm font-mono-num text-[var(--text-muted)]">
                      {displayedListForContext.length}
                    </span>
                  )}
                </div>

                {/* Right Icon Toolbar matching all_89e11a3f.jpg */}
                <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-auto">
                  {/* Glowing coral-orange circular Share/Import button */}
                  <button
                    type="button"
                    onClick={() => setImportShareOpen(true)}
                    className="w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 mr-1"
                    style={{
                      background: `linear-gradient(135deg, #ffd1c2 0%, var(--accent-soft) 55%, var(--accent) 100%)`,
                      color: '#ffffff',
                    }}
                    aria-label="Import or share music"
                    title="Import local music or share"
                  >
                    <Forward className="w-5 h-5 fill-white" />
                  </button>

                  {activeTab === 'playlists' && (
                    <button
                      type="button"
                      onClick={() => setPlaylistModal({ open: true, mode: 'create' })}
                      className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      aria-label="New Playlist"
                      title="New Playlist"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  )}

                  {activeTab === 'folders' && (
                    <button
                      type="button"
                      onClick={() => folderInputRef.current?.click()}
                      className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      aria-label="Import Folder"
                      title="Import Folder"
                    >
                      <Upload className="w-5 h-5" />
                    </button>
                  )}

                  {activeTab === 'all' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setFilterOpen(true)}
                        className="relative min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        aria-label="Filter songs"
                      >
                        <ListFilter className="w-5 h-5" />
                        {activeFilterCount > 0 && (
                          <span
                            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full"
                            style={{ backgroundColor: 'var(--accent)' }}
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSortOpen(true)}
                        className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        aria-label="Sort songs"
                      >
                        <ArrowUpDown className="w-5 h-5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen((prev) => !prev);
                      if (searchOpen) setSearchQuery('');
                    }}
                    className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    aria-label="Search library"
                  >
                    {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (activeTab === 'themes') {
                        handleSerialBack();
                      } else {
                        prevTabBeforeSettingsRef.current = activeTab;
                        setActiveTab('themes');
                        setActivePlaylistId(null);
                        setActiveFolderId(null);
                        exitSelection();
                      }
                    }}
                    className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-colors hover:bg-[var(--bg-hover)]"
                    style={{
                      color: activeTab === 'themes' ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                    aria-label={activeTab === 'themes' ? 'Close settings' : 'Settings'}
                    title={activeTab === 'themes' ? 'Close Settings' : 'Settings & Themes'}
                  >
                    {activeTab === 'themes' ? (
                      <X className="w-5 h-5" />
                    ) : (
                      <Settings className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Search Input Bar */}
              {searchOpen && (
                <div className="relative animate-fade-in">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search songs, artists, albums, or folders..."
                    className="w-full min-h-[44px] pl-10 pr-9 rounded-2xl text-sm border bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              {/* Segmented Capsule Tab Bar matching exact screenshot style (mobile & tablet) */}
              <div className="flex lg:hidden items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {tabs.map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setActivePlaylistId(null);
                        setActiveFolderId(null);
                        exitSelection();
                      }}
                      aria-label={label}
                      className={`h-10 rounded-full flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                        active ? 'px-5 font-semibold text-[15px]' : 'w-14'
                      }`}
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {active && <span>{label}</span>}
                    </button>
                  );
                })}
              </div>
            </header>
          )}

          {/* Scrollable Content View */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto sd-scroll px-4 sm:px-6 pb-36 lg:pb-28"
          >
            {/* Mobile / Tablet Live Import Progress Banner */}
            {importProgress.active && (
              <div
                className="lg:hidden mb-3 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold border overflow-hidden"
                style={{
                  background: `linear-gradient(to right, var(--accent) ${importProgress.pct}%, var(--bg-elevated) ${importProgress.pct}%)`,
                  borderColor: 'var(--border-subtle)',
                  color: importProgress.pct > 50 ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                <span>
                  {importProgress.source === 'folder' ? 'Importing Folder...' : 'Importing Audio...'}
                </span>
                <span className="font-mono-num">{importProgress.pct}%</span>
              </div>
            )}
            {/* ALL SONGS TAB */}
            {activeTab === 'all' && (
              <div className="space-y-1 pt-1">
                {activeFilterCount > 0 && (
                  <div className="flex items-center justify-between py-2 px-1 text-xs text-[var(--text-secondary)]">
                    <span>
                      Showing {visibleTracks.length} filtered songs
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFilter({
                          onlyFavorites: false,
                          onlyLocal: false,
                          minDuration: 0,
                          showFilteredOut: false,
                        })
                      }
                      className="text-[var(--accent)] font-medium"
                    >
                      Clear filters
                    </button>
                  </div>
                )}

                {visibleTracks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-20 px-4">
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <Upload className="w-7 h-7 text-[var(--accent)]" />
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {tracks.length === 0 ? 'Your library is empty' : 'No matching songs'}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-xs">
                      {tracks.length === 0
                        ? 'Import audio files or a music folder from your device to start playing.'
                        : 'Try clearing your search or import audio files directly from your device.'}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[44px] px-6 rounded-full text-sm font-semibold"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                      >
                        Import Audio Files
                      </button>
                      <button
                        type="button"
                        onClick={() => folderInputRef.current?.click()}
                        className="min-h-[44px] px-5 rounded-full text-sm font-medium border"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        Import Folder
                      </button>
                    </div>
                  </div>
                ) : (
                  visibleTracks.map((track) => renderTrackRow(track, visibleTracks))
                )}
              </div>
            )}

            {/* PLAYLISTS TAB */}
            {activeTab === 'playlists' && !activePlaylist && (
              <div className="space-y-3 pt-2 animate-fade-in">
                {playlists.map((pl) => {
                  const plTracks = getPlaylistTracks(pl);
                  const hasPlayingTrack =
                    !!currentTrackId && isPlaying && plTracks.some((t) => t.id === currentTrackId);
                  return (
                    <div
                      key={pl.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setActivePlaylistId(pl.id);
                        exitSelection();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActivePlaylistId(pl.id);
                          exitSelection();
                        }
                      }}
                      className="group flex items-center gap-4 py-2 px-1 rounded-2xl hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                    >
                      <StackedDeckIcon
                        type="playlist"
                        icon={pl.icon}
                        tracks={plTracks}
                        size={64}
                        showLatestCover={!pl.isSystem}
                        accent={activeAccent}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-[19px] font-medium text-[var(--text-primary)] truncate">
                          {pl.name}
                        </div>
                        <div className="text-[14px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                          {plTracks.length} {plTracks.length === 1 ? 'song' : 'songs'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 pr-1">
                        {hasPlayingTrack && (
                          <EqualizerBars playing size="md" color={playingHighlightColor} />
                        )}
                        <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* PLAYLIST DETAIL VIEW */}
            {activeTab === 'playlists' && activePlaylist && (
              <div className="space-y-2 pt-1 animate-fade-in">
                {/* Sleek Listen to All Row */}
                <button
                  type="button"
                  disabled={displayedListForContext.length === 0}
                  onClick={() =>
                    displayedListForContext.length > 0 &&
                    loadAndPlayTrack(displayedListForContext[0], true, displayedListForContext)
                  }
                  className="flex items-center gap-3 px-2 py-2.5 rounded-2xl hover:bg-[var(--bg-surface)] transition-colors disabled:opacity-45 text-left"
                >
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-md"
                    style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                  </span>
                  <span className="text-[15px] font-medium text-[var(--text-primary)]">
                    Listen to All
                  </span>
                  <span className="text-[14px] text-[var(--text-muted)] tabular-nums">
                    ({displayedListForContext.length})
                  </span>
                </button>

                {displayedListForContext.length === 0 ? (
                  <div className="text-center py-14 px-4">
                    <p className="text-sm text-[var(--text-secondary)]">
                      No songs in this playlist yet.
                    </p>
                    {!activePlaylist.isSystem && (
                      <button
                        type="button"
                        onClick={() => openAddSongsModal(activePlaylist)}
                        className="mt-4 min-h-[42px] px-5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                      >
                        <Plus className="w-4 h-4" />
                        Add New Songs
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {displayedListForContext.map((t, idx) =>
                      renderTrackRow(
                        t,
                        displayedListForContext,
                        activePlaylist.isSystem ? undefined : activePlaylist.id,
                        !activePlaylist.isSystem && sortField === 'manual'
                          ? {
                              onUp:
                                idx > 0
                                  ? () => handleMovePlaylistTrack(activePlaylist.id, t.id, -1)
                                  : undefined,
                              onDown:
                                idx < displayedListForContext.length - 1
                                  ? () => handleMovePlaylistTrack(activePlaylist.id, t.id, 1)
                                  : undefined,
                            }
                          : undefined
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* FOLDERS TAB */}
            {activeTab === 'folders' && !activeFolder && (
              <div className="space-y-3 pt-2 animate-fade-in">
                {folders.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-20 px-4">
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <Folder className="w-7 h-7 text-[var(--accent)]" />
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      No folders yet
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-xs">
                      Tap the upload icon in the top bar to import a music folder from your device.
                    </p>
                  </div>
                ) : (
                  folders.map((folder) => {
                    const folderTracks = getFolderTracks(folder.id);
                    const hasPlaying =
                      !!currentTrack &&
                      currentTrack.folderId === folder.id &&
                      isPlaying;
                    return (
                      <div
                        key={folder.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setActiveFolderId(folder.id);
                          exitSelection();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveFolderId(folder.id);
                            exitSelection();
                          }
                        }}
                        className="group flex items-center gap-4 py-2 px-1 rounded-2xl hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                      >
                        <StackedDeckIcon
                          type="folder"
                          tracks={folderTracks}
                          useMosaic={folder.useMosaic}
                          size={64}
                          accent={activeAccent}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-[19px] font-medium text-[var(--text-primary)] truncate">
                            {folder.name}
                          </div>
                          <div className="text-[14px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                            {folderTracks.length} {folderTracks.length === 1 ? 'song' : 'songs'}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 pr-1">
                          {hasPlaying && (
                            <EqualizerBars playing size="md" color={playingHighlightColor} />
                          )}
                          <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* FOLDER DETAIL VIEW */}
            {activeTab === 'folders' && activeFolder && (
              <div className="space-y-2 pt-1 animate-fade-in">
                {/* Sleek Listen to All Row */}
                <button
                  type="button"
                  disabled={displayedListForContext.length === 0}
                  onClick={() =>
                    displayedListForContext.length > 0 &&
                    loadAndPlayTrack(displayedListForContext[0], true, displayedListForContext)
                  }
                  className="flex items-center gap-3 px-2 py-2.5 rounded-2xl hover:bg-[var(--bg-surface)] transition-colors disabled:opacity-45 text-left"
                >
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-md"
                    style={{ backgroundColor: 'var(--accent)', color: '#ffffff' }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                  </span>
                  <span className="text-[15px] font-medium text-[var(--text-primary)]">
                    Listen to All
                  </span>
                  <span className="text-[14px] text-[var(--text-muted)] tabular-nums">
                    ({displayedListForContext.length})
                  </span>
                </button>

                {displayedListForContext.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)] text-center py-12">
                    This folder is empty.
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {displayedListForContext.map((t) => renderTrackRow(t, displayedListForContext))}
                  </div>
                )}

                {hiddenInActiveFolder.length > 0 && (
                  <div className="pt-5 pb-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setHiddenManagerOpen(true)}
                      className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      <span>
                        View {hiddenInActiveFolder.length}{' '}
                        {hiddenInActiveFolder.length === 1 ? 'song' : 'songs'} filtered out
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* EQUALIZER TAB */}
            {activeTab === 'equalizer' && (
              <div className="pt-2">
                <EqualizerView
                  eq={eq}
                  onChange={setEq}
                  isPlaying={isPlaying}
                  visualizerStyle={theme.visualizerStyle}
                  accent={activeAccent}
                  accentSoft={activeAccentSoft}
                  onResetToast={() => showToast('Equalizer reset to Normal')}
                />
              </div>
            )}

            {/* THEMES TAB */}
            {activeTab === 'themes' && (
              <div className="pt-2">
                <ThemesView
                  theme={theme}
                  activeAccent={activeAccent}
                  hiddenCount={hiddenTracks.length}
                  onChange={setTheme}
                  onOpenHiddenManager={() => setHiddenManagerOpen(true)}
                />
              </div>
            )}
          </div>

          {/* Floating Fiery Orange Shuffle FAB (matches all_89e11a3f.jpg) */}
          {!selectionMode &&
            (activeTab === 'all' ||
              (activeTab === 'playlists' && activePlaylist) ||
              (activeTab === 'folders' && activeFolder)) &&
            displayedListForContext.length > 0 && (
              <button
                type="button"
                onClick={() => handleShufflePlay(displayedListForContext)}
                className="fixed lg:absolute right-5 bottom-[92px] lg:bottom-6 z-30 w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-transform active:scale-90 hover:scale-105"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                  boxShadow: `0 10px 28px ${activeAccent}66`,
                }}
                aria-label="Shuffle play"
                title="Shuffle play"
              >
                <Shuffle className="w-6 h-6 stroke-[2.4]" />
              </button>
            )}
        </main>

        {/* Desktop Right Now-Playing / Visualizer / Queue Panel */}
        <aside
          className="hidden xl:flex xl:flex-col w-80 shrink-0 border-l p-5 select-none"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Now Playing</span>
            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Expand
            </button>
          </div>

          {currentTrack ? (
            <>
              <button
                type="button"
                onClick={() => setNowPlayingOpen(true)}
                className="w-full aspect-square mb-4 flex items-center justify-center rounded-3xl overflow-hidden transition-transform hover:scale-[1.01]"
              >
                <ArtworkTile
                  track={currentTrack}
                  size={276}
                  shape={theme.artworkShape}
                  showPlayBadge={false}
                  accent={activeAccent}
                  className="!w-full !h-full"
                />
              </button>

              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <div className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                    {currentTrack.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {currentTrack.artist} · {currentTrack.folderName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFavorite(currentTrack.id)}
                  className="p-1.5 rounded-full hover:bg-[var(--bg-hover)] shrink-0"
                  aria-label="Toggle favorite"
                >
                  <Heart
                    className="w-4 h-4"
                    style={{
                      color: currentTrack.isFavorite ? 'var(--accent)' : 'var(--text-secondary)',
                      fill: currentTrack.isFavorite ? 'var(--accent)' : 'transparent',
                    }}
                  />
                </button>
              </div>

              {/* Compact Spectrum Visualizer */}
              <div
                className="rounded-2xl p-3 mb-4 border"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <VisualizerCanvas
                  isPlaying={isPlaying}
                  style={theme.visualizerStyle}
                  accent={activeAccent}
                  accentSoft={activeAccentSoft}
                  height={62}
                />
              </div>

              {/* Up Next Preview */}
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="text-xs font-medium text-[var(--text-muted)] mb-2">Up Next</div>
                <div className="flex-1 overflow-y-auto sd-scroll space-y-1 pr-1">
                  {queueTracks.slice(0, 8).map((item) => {
                    const active = item.id === currentTrackId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => loadAndPlayTrack(item, true, queueTracks)}
                        className="w-full flex items-center gap-2.5 p-1.5 rounded-xl text-left hover:bg-[var(--bg-hover)] transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                        }}
                      >
                        <ArtworkTile
                          track={item}
                          size={36}
                          shape={theme.artworkShape}
                          isCurrent={active}
                          showPlayBadge={false}
                          accent={activeAccent}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="text-xs font-medium truncate"
                            style={{ color: active ? playingHighlightColor : 'var(--text-primary)' }}
                          >
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {item.artist}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                          {formatTime(item.duration)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-sm text-[var(--text-secondary)]">
              Select a track to start listening
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Bar: Selection Action Bar (selection_36ff47f0.jpg) OR Docked Player Bar */}
      {selectionMode ? (
        <div
          className="fixed bottom-0 left-0 right-0 z-40 border-t grid grid-cols-4 pb-safe"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() =>
              handleShareTracks(tracks.filter((t) => selectedIds.includes(t.id)))
            }
            className="min-h-[64px] flex flex-col items-center justify-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <Share2 className="w-5 h-5" />
            <span>Share</span>
          </button>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => handleFilterOutIds(selectedIds)}
            className="min-h-[64px] flex flex-col items-center justify-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <Filter className="w-5 h-5" />
            <span>Filter out</span>
          </button>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => setAddToTrackIds(selectedIds)}
            className="min-h-[64px] flex flex-col items-center justify-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <Plus className="w-5 h-5" />
            <span>Add to</span>
          </button>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => setDeleteConfirmIds(selectedIds)}
            className="min-h-[64px] flex flex-col items-center justify-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-red-400 disabled:opacity-40"
          >
            <Trash2 className="w-5 h-5" />
            <span>Delete</span>
          </button>
        </div>
      ) : (
        <footer
          className="fixed lg:relative bottom-0 left-0 right-0 z-40 border-t shrink-0 pb-safe"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Thin top hairline progress bar for mobile */}
          <div className="lg:hidden h-[2px] w-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full transition-all duration-150"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>

          <div className="h-[72px] lg:h-[88px] px-3 sm:px-6 flex items-center justify-between gap-3 lg:gap-5">
            {/* Left: Current Track Clickable to open Now Playing */}
            <button
              type="button"
              onClick={() => currentTrack && setNowPlayingOpen(true)}
              className="flex items-center gap-3 min-w-0 flex-1 lg:flex-none lg:w-[250px] text-left"
            >
              {currentTrack ? (
                <>
                  <ArtworkTile
                    track={currentTrack}
                    size={46}
                    shape={theme.artworkShape}
                    showPlayBadge={false}
                    accent={activeAccent}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {currentTrack.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {isLoadingAudio ? 'Loading audio…' : currentTrack.artist}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-sm text-[var(--text-secondary)]">No track selected</div>
              )}
            </button>

            {/* Middle: Centered Desktop Transport Controls + Scrub Bar */}
            <div className="hidden lg:flex flex-col items-center justify-center flex-1 max-w-xl gap-1.5">
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShuffle((s) => !s)}
                  className="p-2 rounded-full hover:bg-[var(--bg-hover)]"
                  style={{ color: shuffle ? 'var(--accent)' : 'var(--text-secondary)' }}
                  aria-label="Toggle shuffle"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handlePrev}
                  className="p-2 rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  aria-label="Previous track"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current translate-x-[0.5px]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="p-2 rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  aria-label="Next track"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
                  }
                  className="p-2 rounded-full hover:bg-[var(--bg-hover)]"
                  style={{ color: repeat !== 'off' ? 'var(--accent)' : 'var(--text-secondary)' }}
                  aria-label="Cycle repeat mode"
                >
                  {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>
              </div>

              <div className="w-full flex items-center gap-2.5 text-[11px] font-mono-num text-[var(--text-muted)]">
                <span className="w-9 text-right">{formatTime(currentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(duration, 1)}
                  step={0.1}
                  value={Math.min(currentTime, Math.max(duration, 1))}
                  onChange={(e) => {
                    const t = parseFloat(e.target.value);
                    audioEngine.audio.currentTime = t;
                    setCurrentTime(t);
                  }}
                  className="sd-slider flex-1"
                  aria-label="Seek"
                  style={{
                    background: `linear-gradient(to right, var(--accent) ${progressPct}%, var(--bg-elevated) ${progressPct}%)`,
                    height: 4,
                    borderRadius: 9999,
                  }}
                />
                <span className="w-9">{formatTime(duration)}</span>
              </div>
            </div>

            {/* Right: Desktop Live Spectrum (top, dynamic player color) + Heart & Volume (below) / Mobile Compact Transport */}
            <div className="flex flex-col items-end justify-center gap-1.5 shrink-0 lg:w-[250px]">
              {currentTrack && (
                <div className="hidden lg:block w-full rounded-xl bg-black/25 border border-white/5 px-2.5 py-0.5 overflow-hidden">
                  <VisualizerCanvas
                    isPlaying={isPlaying}
                    style={theme.visualizerStyle}
                    accent={theme.blurNowPlayingBg ? currentTrackPalette.accent : activeAccent}
                    accentSoft={theme.blurNowPlayingBg ? currentTrackPalette.accentSoft : activeAccentSoft}
                    height={38}
                  />
                </div>
              )}

              <div className="flex items-center gap-1 lg:gap-2.5 lg:w-full lg:justify-end">
                {currentTrack && (
                  <button
                    type="button"
                    onClick={() => toggleFavorite(currentTrack.id)}
                    className="min-w-[40px] min-h-[40px] lg:min-w-[30px] lg:min-h-[30px] rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)]"
                    aria-label="Favorite current track"
                  >
                    <Heart
                      className="w-5 h-5 lg:w-4 lg:h-4"
                      style={{
                        color: currentTrack.isFavorite ? 'var(--accent)' : 'var(--text-secondary)',
                        fill: currentTrack.isFavorite ? 'var(--accent)' : 'transparent',
                      }}
                    />
                  </button>
                )}

                {/* Mobile Play/Pause + Next */}
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="lg:hidden min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current translate-x-[0.5px]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="lg:hidden min-w-[40px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-primary)]"
                  aria-label="Next track"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>

                {/* Desktop Volume */}
                <div className="hidden lg:flex items-center gap-2 flex-1 max-w-[160px]">
                  <button
                    type="button"
                    onClick={() => setVolume((v) => (v > 0 ? 0 : 0.85))}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    aria-label="Toggle mute"
                  >
                    {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={(e) => setVolume(parseFloat(e.target.value))}
                    className="sd-slider w-full"
                    aria-label="Volume"
                    style={{
                      background: `linear-gradient(to right, var(--accent) ${volume * 100}%, var(--bg-elevated) ${volume * 100}%)`,
                      height: 4,
                      borderRadius: 9999,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </footer>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className="fixed left-1/2 -translate-x-1/2 bottom-24 z-50 px-4 py-2.5 rounded-full shadow-2xl border flex items-center gap-3 text-sm animate-fade-in whitespace-nowrap max-w-[92vw]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="truncate">{toast.text}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
              className="font-semibold text-[var(--accent)] shrink-0"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Full-Screen Now Playing */}
      <NowPlayingModal
        open={nowPlayingOpen}
        track={currentTrack}
        queue={queueTracks}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        shuffle={shuffle}
        repeat={repeat}
        volume={volume}
        playbackRate={playbackRate}
        sleepTimerMinutes={sleepTimerMinutes}
        audioChannel={audioChannel}
        lyrics={currentTrackLyrics}
        lyricsAutoScroll={lyricsAutoScroll}
        eqActive={isEqCustomized}
        eqPresetName={eq.presetName}
        artworkShape={theme.artworkShape}
        visualizerStyle={theme.visualizerStyle}
        blurBg={theme.blurNowPlayingBg}
        accent={activeAccent}
        accentSoft={activeAccentSoft}
        onClose={() => setNowPlayingOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(t) => {
          audioEngine.audio.currentTime = t;
          setCurrentTime(t);
        }}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleFavorite={toggleFavorite}
        onVolumeChange={setVolume}
        onPlaybackRateChange={(r) => {
          setPlaybackRate(r);
          showToast(`Playback speed set to ${r}x`);
        }}
        onSleepTimerChange={(mins) => {
          setSleepTimerMinutes(mins);
          showToast(mins ? `Sleep timer set for ${mins} minutes` : 'Sleep timer off');
        }}
        onCycleAudioChannel={() => {
          const order: AudioChannelMode[] = ['stereo', 'mono', 'swap', 'left', 'right'];
          const labels: Record<AudioChannelMode, string> = {
            stereo: 'Stereo',
            mono: 'Mono',
            swap: 'Swap L/R',
            left: 'Left Only',
            right: 'Right Only',
          };
          const next = order[(order.indexOf(audioChannel) + 1) % order.length];
          setAudioChannel(next);
          showToast(`Audio Channel: ${labels[next]}`);
        }}
        onChangeVisualizerStyle={(style) => {
          setTheme((prev) => ({ ...prev, visualizerStyle: style }));
          showToast(`Visualizer: ${style === 'bars' ? 'Prism' : style.charAt(0).toUpperCase() + style.slice(1)}`);
        }}
        onToggleBlurBg={() =>
          setTheme((prev) => ({ ...prev, blurNowPlayingBg: !prev.blurNowPlayingBg }))
        }
        onToggleLyricsAutoScroll={() => setLyricsAutoScroll((v) => !v)}
        onOpenAddTo={(t) => setAddToTrackIds([t.id])}
        onOpenEQ={() => {
          returnToPlayerFromEqRef.current = true;
          prevTabBeforeSettingsRef.current = activeTab === 'equalizer' ? 'all' : activeTab;
          setActiveTab('equalizer');
        }}
        onOpenThemes={() => {
          prevTabBeforeSettingsRef.current = activeTab;
          setActiveTab('themes');
        }}
        onOpenInfo={(t) => setInfoTrack(t)}
        onPlayTrack={(t) => loadAndPlayTrack(t, true, queueTracks)}
        onShareTrack={(t) => handleShareTracks([t])}
        onFileTransfer={async (t) => {
          if (!t.isLocal) {
            showToast('File transfer is available for imported local songs');
            return;
          }
          const blob = await getAudioBlob(t.id);
          if (!blob) {
            showToast('Audio file not found in offline cache');
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${t.title}.${(t.format || 'mp3').toLowerCase()}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          showToast(`Exported "${t.title}"`);
        }}
        onDeleteTrack={(trackId) => setDeleteConfirmIds([trackId])}
        onChangeCoverFile={async (trackId, file) => {
          try {
            const dataUrl = await compressImageToDataUrl(file, 512, 0.85);
            const pal = await extractPaletteFromImage(dataUrl);
            await saveCoverDataUrl(trackId, dataUrl);
            setTracks((prev) =>
              prev.map((t) =>
                t.id === trackId
                  ? {
                      ...t,
                      artworkUrl: dataUrl,
                      dominantColor: pal.dominant,
                      hasCustomCover: true,
                    }
                  : t
              )
            );
            showToast('Song DP updated');
          } catch {
            showToast('Could not read that image file');
          }
        }}
        onResetCover={async (trackId) => {
          await deleteCoverDataUrl(trackId);
          setTracks((prev) =>
            prev.map((t) =>
              t.id === trackId
                ? { ...t, artworkUrl: '', dominantColor: undefined, hasCustomCover: false }
                : t
            )
          );
          showToast('Reset song cover');
        }}
        onSaveMetadata={async (trackId, updates) => {
          await saveTrackLyrics(trackId, updates.lyrics);
          setTracks((prev) =>
            prev.map((t) =>
              t.id === trackId
                ? {
                    ...t,
                    title: updates.title,
                    artist: updates.artist,
                    album: updates.album,
                    hasLyrics: Boolean(updates.lyrics.trim()),
                  }
                : t
            )
          );
          if (trackId === currentTrackId) setCurrentTrackLyrics(updates.lyrics);
          showToast('Song details & lyrics saved');
        }}
        onExportRingtone={async (t, startSec, lengthSec) => {
          try {
            const blob = await getAudioBlob(t.id);
            if (!blob) {
              showToast('Audio file not found for ringtone');
              return;
            }
            const wav = await audioEngine.exportRingtoneWav(blob, startSec, lengthSec);
            const url = URL.createObjectURL(wav);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${t.title}-ringtone.wav`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            showToast(`Ringtone saved (${lengthSec}s .WAV)`);
          } catch {
            showToast('Failed to export ringtone clip');
          }
        }}
        onFeedback={async (t) => {
          const info = `[SD] Player Feedback\nTrack: ${t.title} — ${t.artist}\nFormat: ${t.format} | Duration: ${formatTime(t.duration)}\nTracks in library: ${tracks.length}`;
          try {
            await navigator.clipboard.writeText(info);
            showToast('Diagnostic summary copied to clipboard');
          } catch {
            showToast('[SD] Player is running locally with offline IndexedDB storage');
          }
        }}
        backInterceptRef={nowPlayingBackRef}
        onNestedDepthChange={setNowPlayingNestedDepth}
      />

      {/* Import / Share Quick Action Sheet (triggered by coral-orange arrow button) */}
      <BottomSheet
        open={importShareOpen}
        title="Add Local Music & Share"
        onClose={() => setImportShareOpen(false)}
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setImportShareOpen(false);
              fileInputRef.current?.click();
            }}
            className="w-full min-h-[54px] px-4 rounded-2xl flex items-center gap-3.5 text-left transition-colors"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Upload className="w-5 h-5 shrink-0" />
            <div>
              <div className="text-sm font-semibold">Import Local Audio Files</div>
              <div className="text-xs opacity-80">MP3, WAV, FLAC, M4A, OGG stored offline</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportShareOpen(false);
              folderInputRef.current?.click();
            }}
            className="w-full min-h-[54px] px-4 rounded-2xl flex items-center gap-3.5 text-left bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]"
          >
            <FolderPlus className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div>
              <div className="text-sm font-semibold">Import Entire Music Folder</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Automatically groups tracks by folder name
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportShareOpen(false);
              setSelectionMode(true);
            }}
            className="w-full min-h-[50px] px-4 rounded-2xl flex items-center gap-3.5 text-left bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]"
          >
            <Check className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
            <span className="text-sm font-medium">Select Multiple Songs</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportShareOpen(false);
              handleShareTracks(currentTrack ? [currentTrack] : tracks.slice(0, 3));
            }}
            className="w-full min-h-[50px] px-4 rounded-2xl flex items-center gap-3.5 text-left bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]"
          >
            <Share2 className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
            <span className="text-sm font-medium">
              {currentTrack ? `Share "${currentTrack.title}"` : 'Share Playlist'}
            </span>
          </button>
        </div>
      </BottomSheet>

      {/* Playlist Form Modal */}
      <PlaylistFormModal
        open={playlistModal.open}
        mode={playlistModal.mode}
        initialName={playlistModal.playlist?.name}
        initialIcon={playlistModal.playlist?.icon}
        onClose={() => setPlaylistModal({ open: false, mode: 'create' })}
        onSave={handleSavePlaylist}
      />

      {/* Folder Form Modal */}
      <FolderFormModal
        open={folderModal.open}
        mode={folderModal.mode}
        initialName={folderModal.folder?.name}
        onClose={() => setFolderModal({ open: false, mode: 'create' })}
        onSave={handleSaveFolder}
      />

      {/* Add To Sheet */}
      <AddToSheet
        open={!!addToTrackIds}
        trackIds={addToTrackIds || []}
        playlists={playlists}
        folders={folders}
        onClose={() => setAddToTrackIds(null)}
        onAddToPlaylist={handleAddTracksToPlaylist}
        onMoveToFolder={handleMoveTracksToFolder}
        onCreatePlaylist={() => setPlaylistModal({ open: true, mode: 'create' })}
      />

      {/* Add New Songs Picker Modal (already added songs shown disabled) */}
      <BottomSheet
        open={addSongsModalOpen && !!activePlaylist}
        title={activePlaylist ? `Add songs to "${activePlaylist.name}"` : 'Add New Songs'}
        onClose={() => setAddSongsModalOpen(false)}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={addSongsSearch}
              onChange={(e) => setAddSongsSearch(e.target.value)}
              placeholder="Search library songs..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl text-sm border bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div className="max-h-[46vh] overflow-y-auto sd-scroll space-y-1 pr-1">
            {tracks
              .filter((t) => !t.isFilteredOut)
              .filter((t) => {
                const q = addSongsSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  t.title.toLowerCase().includes(q) ||
                  t.artist.toLowerCase().includes(q) ||
                  t.folderName.toLowerCase().includes(q)
                );
              })
              .map((t) => {
                const alreadyAdded = activePlaylist?.trackIds.includes(t.id) ?? false;
                const checked = alreadyAdded || addSongsDraftIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => {
                      if (alreadyAdded) return;
                      setAddSongsDraftIds((prev) =>
                        prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                      );
                    }}
                    className={`w-full flex items-center gap-3 p-2 rounded-xl transition-colors text-left ${
                      alreadyAdded
                        ? 'opacity-45 cursor-not-allowed'
                        : 'hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <ArtworkTile track={t} size={42} showPlayBadge={false} accent={activeAccent} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {t.title}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] truncate">
                        <span className="truncate">{t.artist}</span>
                        {alreadyAdded && (
                          <span className="text-[10px] font-medium px-1.5 py-[1px] rounded border border-[var(--text-muted)] text-[var(--text-muted)] shrink-0">
                            Added
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className="w-6 h-6 rounded-[6px] border-2 flex items-center justify-center shrink-0 transition-all"
                      style={{
                        backgroundColor: checked ? (alreadyAdded ? 'var(--text-muted)' : 'var(--accent)') : 'transparent',
                        borderColor: checked ? (alreadyAdded ? 'var(--text-muted)' : 'var(--accent)') : 'var(--text-muted)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      {checked && <Check className="w-4 h-4 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            {tracks.filter((t) => !t.isFilteredOut).length === 0 && (
              <p className="text-sm text-[var(--text-secondary)] text-center py-8">
                No songs in your library yet. Import audio files first.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {addSongsDraftIds.length} new selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddSongsModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addSongsDraftIds.length === 0}
                onClick={handleSaveAddSongs}
                className="min-h-[40px] px-5 rounded-xl text-sm font-semibold disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                Add{addSongsDraftIds.length > 0 ? ` (${addSongsDraftIds.length})` : ''}
              </button>
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* Remove Songs Picker Modal (select from already added songs in playlist) */}
      <BottomSheet
        open={removeSongsModalOpen && !!activePlaylist}
        title={activePlaylist ? `Remove songs from "${activePlaylist.name}"` : 'Remove Songs'}
        onClose={() => setRemoveSongsModalOpen(false)}
      >
        {activePlaylist && (() => {
          const playlistSongs = getPlaylistTracks(activePlaylist);
          const filteredSongs = playlistSongs.filter((t) => {
            const q = removeSongsSearch.trim().toLowerCase();
            if (!q) return true;
            return (
              t.title.toLowerCase().includes(q) ||
              t.artist.toLowerCase().includes(q)
            );
          });
          const allFilteredSelected =
            filteredSongs.length > 0 &&
            filteredSongs.every((t) => removeSongsDraftIds.includes(t.id));

          return (
            <div className="space-y-3">
              {playlistSongs.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="search"
                      value={removeSongsSearch}
                      onChange={(e) => setRemoveSongsSearch(e.target.value)}
                      placeholder="Search added songs..."
                      className="w-full min-h-[42px] pl-10 pr-4 rounded-xl text-sm border bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (allFilteredSelected) {
                        const filteredSet = new Set(filteredSongs.map((t) => t.id));
                        setRemoveSongsDraftIds((prev) => prev.filter((id) => !filteredSet.has(id)));
                      } else {
                        setRemoveSongsDraftIds((prev) =>
                          Array.from(new Set([...prev, ...filteredSongs.map((t) => t.id)]))
                        );
                      }
                    }}
                    className="min-h-[42px] px-3 rounded-xl text-xs font-semibold bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
                  >
                    {allFilteredSelected ? 'Clear' : 'All'}
                  </button>
                </div>
              )}

              <div className="max-h-[46vh] overflow-y-auto sd-scroll space-y-1 pr-1">
                {filteredSongs.map((t) => {
                  const checked = removeSongsDraftIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setRemoveSongsDraftIds((prev) =>
                          prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                        )
                      }
                      className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[var(--bg-elevated)] transition-colors text-left"
                    >
                      <ArtworkTile track={t} size={42} showPlayBadge={false} accent={activeAccent} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {t.title}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate">
                          {t.artist}
                        </div>
                      </div>
                      <span
                        className="w-6 h-6 rounded-[6px] border-2 flex items-center justify-center shrink-0 transition-all"
                        style={{
                          backgroundColor: checked ? '#ef4444' : 'transparent',
                          borderColor: checked ? '#ef4444' : 'var(--text-muted)',
                          color: '#ffffff',
                        }}
                      >
                        {checked && <Check className="w-4 h-4 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
                {playlistSongs.length === 0 && (
                  <p className="text-sm text-[var(--text-secondary)] text-center py-8">
                    No songs in this playlist to remove.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {removeSongsDraftIds.length} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRemoveSongsModalOpen(false)}
                    className="min-h-[40px] px-4 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={removeSongsDraftIds.length === 0}
                    onClick={handleSaveRemoveSongs}
                    className="min-h-[40px] px-5 rounded-xl text-sm font-semibold text-white bg-red-500 hover:bg-red-600 disabled:opacity-40 transition-colors"
                  >
                    Remove{removeSongsDraftIds.length > 0 ? ` (${removeSongsDraftIds.length})` : ''}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* Track Menu Sheet */}
      <TrackMenuSheet
        track={menuTrack}
        onClose={() => setMenuTrack(null)}
        onPlayNow={(t) => loadAndPlayTrack(t, true, displayedListForContext)}
        onPlayNext={(t) => {
          if (t.id === currentTrackId) {
            showToast(`"${t.title}" is already playing`);
            return;
          }
          setQueueIds((prev) => {
            const sourceList = prev.length > 0 ? prev : visibleTracks.map((x) => x.id);
            const base = sourceList.filter((id) => id !== t.id);
            const curIdx = currentTrackId ? base.indexOf(currentTrackId) : -1;
            const next = [...base];
            next.splice(curIdx + 1, 0, t.id);
            return next;
          });
          showToast(`"${t.title}" queued next`);
        }}
        onToggleFavorite={toggleFavorite}
        onAddTo={(t) => setAddToTrackIds([t.id])}
        onSelectMode={(id) => enterSelectionWith(id)}
        onToggleFilterOut={(id) => {
          const target = tracks.find((t) => t.id === id);
          if (!target) return;
          if (target.isFilteredOut) {
            setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, isFilteredOut: false } : t)));
            showToast('Restored to library');
          } else {
            handleFilterOutIds([id]);
          }
        }}
        onShare={(t) => handleShareTracks([t])}
        onShowInfo={(t) => setInfoTrack(t)}
        onDelete={(id) => setDeleteConfirmIds([id])}
      />

      {/* Sort & Filter */}
      <SortSheet
        open={sortOpen}
        sortField={sortField}
        sortDir={sortDir}
        onClose={() => setSortOpen(false)}
        onChange={(f, d) => {
          setSortField(f);
          setSortDir(d);
        }}
      />
      <FilterSheet
        open={filterOpen}
        filter={filter}
        onClose={() => setFilterOpen(false)}
        onChange={setFilter}
      />

      {/* Track Info */}
      <TrackInfoSheet track={infoTrack} onClose={() => setInfoTrack(null)} />

      {/* Hidden Tracks Manager */}
      <HiddenTracksSheet
        open={hiddenManagerOpen}
        tracks={hiddenTracks}
        onClose={() => setHiddenManagerOpen(false)}
        onRestore={(id) => {
          setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, isFilteredOut: false } : t)));
          showToast('Track restored');
        }}
        onRestoreAll={() => {
          setTracks((prev) => prev.map((t) => ({ ...t, isFilteredOut: false })));
          showToast('All filtered tracks restored');
        }}
      />

      {/* Delete Confirmation */}
      <BottomSheet
        open={!!deleteConfirmIds}
        title="Delete selected audio?"
        onClose={() => setDeleteConfirmIds(null)}
      >
        <p className="text-sm text-[var(--text-secondary)] mb-5">
          Remove {deleteConfirmIds?.length || 0}{' '}
          {(deleteConfirmIds?.length || 0) === 1 ? 'song' : 'songs'} from your [SD] Player library?
        </p>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteConfirmIds(null)}
            className="min-h-[42px] px-5 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => deleteConfirmIds && confirmDeleteTracks(deleteConfirmIds)}
            className="min-h-[42px] px-5 rounded-xl text-sm font-semibold bg-red-600 text-white hover:bg-red-500"
          >
            Delete
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
