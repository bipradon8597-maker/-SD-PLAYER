import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  AudioLines,
  Check,
  ChevronRight,
  Folder,
  FolderPlus,
  Forward,
  Heart,
  LayoutGrid,
  ListFilter,
  ListMusic,
  MoreVertical,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
  Filter,
} from 'lucide-react';
import {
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
import { audioEngine } from './utils/audioEngine';
import {
  clearAllAudioBlobs,
  deleteAudioBlob,
  getAudioBlob,
  saveAudioBlob,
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
  visualizerStyle: 'bars',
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
  const [eq, setEq] = useState<EQSettings>(() => storage.getEQ(DEFAULT_EQ));

  // Navigation & view state
  const [activeTab, setActiveTab] = useState<ViewTab>('all');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Sort & filter
  const [sortField, setSortField] = useState<SortField>('addedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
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
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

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
  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const currentBlobUrlRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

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

  // Persist data changes
  useEffect(() => {
    storage.setTracks(tracks);
  }, [tracks]);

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

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks
      .filter((t) => {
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
      })
      .sort((a, b) => {
        const mult = sortDir === 'asc' ? 1 : -1;
        switch (sortField) {
          case 'title':
            return a.title.localeCompare(b.title) * mult;
          case 'artist':
            return a.artist.localeCompare(b.artist) * mult;
          case 'duration':
            return (a.duration - b.duration) * mult;
          case 'folder':
            return a.folderName.localeCompare(b.folderName) * mult;
          default:
            return (a.addedAt - b.addedAt) * mult;
        }
      });
  }, [tracks, searchQuery, filter, sortField, sortDir]);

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
          setIsPlaying(true);
          setTracks((prev) =>
            prev.map((t) => (t.id === track.id ? { ...t, playCount: (t.playCount || 0) + 1 } : t))
          );
        }
      } catch {
        setIsPlaying(false);
        showToast('Tap play to start audio playback');
      } finally {
        setIsLoadingAudio(false);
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

    const onTime = () => setCurrentTime(audio.currentTime || 0);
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
  }, [currentTrackId, handleNext, repeat]);

  // Sync duration placeholder when changing track before metadata loads
  useEffect(() => {
    if (currentTrack && !isPlaying && currentTime === 0) {
      setDuration(currentTrack.duration || 0);
    }
  }, [currentTrack, currentTime, isPlaying]);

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

  // Local audio file & folder import
  const importFiles = useCallback(
    async (fileList: FileList | File[], targetFolderName?: string) => {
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

      const addedTracks: Track[] = [];
      const newFoldersMap = new Map<string, FolderItem>();
      folders.forEach((f) => newFoldersMap.set(f.name.toLowerCase(), f));

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
        const folderFromPath = relPath.includes('/') ? relPath.split('/')[0] : '';
        const chosenFolderName = targetFolderName || folderFromPath || 'Imported Music';
        const folderKey = chosenFolderName.toLowerCase();

        let folderObj = newFoldersMap.get(folderKey);
        if (!folderObj) {
          folderObj = {
            id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: chosenFolderName,
            createdAt: Date.now(),
            isCustom: true,
          };
          newFoldersMap.set(folderKey, folderObj);
        }

        const trackId = `local-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        await saveAudioBlob(trackId, file);
        const dur = await getAudioDurationFromFile(file);
        const ext = (file.name.split('.').pop() || 'AUDIO').toUpperCase();

        addedTracks.push({
          id: trackId,
          title: pickCleanTitle(file.name),
          artist: 'Local Library',
          album: chosenFolderName,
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
          artworkUrl: '',
          artworkVariant: ART_VARIANTS[(tracks.length + i) % ART_VARIANTS.length],
        });
      }

      setFolders(Array.from(newFoldersMap.values()));
      setTracks((prev) => [...addedTracks, ...prev]);
      showToast(
        `Added ${addedTracks.length} ${addedTracks.length === 1 ? 'song' : 'songs'} to library`,
        'Play now',
        () => loadAndPlayTrack(addedTracks[0], true, [...addedTracks, ...tracks])
      );
    },
    [folders, loadAndPlayTrack, showToast, tracks]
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
      audioEngine.audio.pause();
      setIsPlaying(false);
      setCurrentTrackId(null);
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
        ? `Listening to "${items[0].title}" by ${items[0].artist} on [SD] PLAYER`
        : `Sharing ${items.length} tracks from [SD] PLAYER:\n${items
            .slice(0, 8)
            .map((t) => `• ${t.title} — ${t.artist}`)
            .join('\n')}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: '[SD] PLAYER', text });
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
    audioEngine.audio.pause();
    audioEngine.audio.removeAttribute('src');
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
      return getPlaylistTracks(activePlaylist);
    }
    if (activeTab === 'folders' && activeFolder) {
      return getFolderTracks(activeFolder.id);
    }
    return visibleTracks;
  }, [activeFolder, activePlaylist, activeTab, getFolderTracks, getPlaylistTracks, visibleTracks]);

  const allDisplayedSelected =
    displayedListForContext.length > 0 &&
    displayedListForContext.every((t) => selectedIds.includes(t.id));

  const tabs: { id: ViewTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'all', label: 'All', Icon: LayoutGrid },
    { id: 'playlists', label: 'Playlists', Icon: ListMusic },
    { id: 'folders', label: 'Folders', Icon: Folder },
    { id: 'equalizer', label: 'Equalizer', Icon: AudioLines },
    { id: 'themes', label: 'Themes', Icon: Palette },
  ];

  // Reusable Track Row matching exact screenshot styling
  const renderTrackRow = (track: Track, listContext: Track[], removeFromPlaylistId?: string) => {
    const isCurrent = track.id === currentTrackId;
    const isSelected = selectedIds.includes(track.id);
    const compact = theme.rowDensity === 'compact';

    return (
      <div
        key={track.id}
        role="button"
        tabIndex={0}
        onClick={() => {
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
        onPointerDown={() => {
          if (selectionMode) return;
          longPressTimerRef.current = window.setTimeout(() => {
            enterSelectionWith(track.id);
          }, 520);
        }}
        onPointerUp={() => {
          if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
        }}
        onPointerLeave={() => {
          if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
        }}
        className={`group flex items-center gap-3.5 rounded-2xl transition-colors select-none cursor-pointer ${
          compact ? 'px-2 py-1.5' : 'px-2 py-2.5'
        } hover:bg-[var(--bg-surface)]`}
        style={{
          backgroundColor: isSelected ? 'var(--bg-elevated)' : undefined,
        }}
      >
        <ArtworkTile
          track={track}
          size={compact ? 46 : 56}
          shape={theme.artworkShape}
          isCurrent={isCurrent}
          accent={activeAccent}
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
              <span className="mr-1.5 hidden xs:inline-flex">
                <EqualizerBars playing size="sm" />
              </span>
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
          if (e.target.files) importFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="sr-only"
        webkitdirectory=""
        onChange={(e) => {
          if (e.target.files) importFiles(e.target.files);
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
            Drop audio files to play in [SD] PLAYER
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
          <div className="flex items-center gap-3 px-2 mb-6">
            <EmblemLogo style={resolvedEmblem} accent={activeAccent} size={46} />
            <div className="min-w-0">
              <div className="font-display font-bold text-base tracking-tight text-[var(--text-primary)] truncate">
                [SD] PLAYER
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

          {/* Local Import Actions */}
          <div className="space-y-2 mb-6 pt-4 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[40px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-2.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <Upload className="w-4 h-4 text-[var(--accent)]" />
              <span>Import Audio Files</span>
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="w-full min-h-[40px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-2.5 transition-colors hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Import Local Folder</span>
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
          ) : (
            <header className="shrink-0 px-4 sm:px-6 pt-3 pb-2 space-y-3">
              {/* Top Brand Emblem + Action Icons Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 lg:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('all');
                      setActivePlaylistId(null);
                      setActiveFolderId(null);
                    }}
                    className="shrink-0 flex items-center gap-2 focus:outline-none"
                    aria-label="[SD] PLAYER Home"
                  >
                    <EmblemLogo style={resolvedEmblem} accent={activeAccent} size={50} />
                  </button>
                </div>

                {/* Desktop context title */}
                <div className="hidden lg:flex items-center gap-2.5 min-w-0">
                  <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] truncate">
                    {activeTab === 'all' && 'All Songs'}
                    {activeTab === 'playlists' && (activePlaylist ? activePlaylist.name : 'Playlists')}
                    {activeTab === 'folders' && (activeFolder ? activeFolder.name : 'Folders')}
                    {activeTab === 'equalizer' && 'Equalizer'}
                    {activeTab === 'themes' && 'Themes'}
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
          <div className="flex-1 overflow-y-auto sd-scroll px-4 sm:px-6 pb-36 lg:pb-28">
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

            {/* PLAYLISTS TAB (matches playlist_990850f1.png) */}
            {activeTab === 'playlists' && !activePlaylist && (
              <div className="space-y-4 pt-2 animate-fade-in">
                {/* Wide dark + New Playlist button matching screenshot */}
                <button
                  type="button"
                  onClick={() => setPlaylistModal({ open: true, mode: 'create' })}
                  className="w-full h-14 rounded-2xl flex items-center justify-center gap-3 text-[17px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Plus className="w-6 h-6" />
                  <span>New Playlist</span>
                </button>

                {/* Playlist rows */}
                <div className="space-y-3 pt-1">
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
                          {hasPlayingTrack && <EqualizerBars playing size="md" />}
                          <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PLAYLIST DETAIL VIEW */}
            {activeTab === 'playlists' && activePlaylist && (
              <div className="space-y-4 pt-2 animate-fade-in">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePlaylistId(null);
                      exitSelection();
                    }}
                    className="min-h-[42px] px-3 -ml-2 rounded-full flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Playlists
                  </button>
                  {!activePlaylist.isSystem && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPlaylistModal({
                            open: true,
                            mode: 'rename',
                            playlist: activePlaylist,
                          })
                        }
                        className="min-h-[38px] px-3 rounded-full text-xs font-medium bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlaylist(activePlaylist.id)}
                        className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-red-400 hover:bg-[var(--bg-hover)]"
                        aria-label="Delete playlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Hero Banner */}
                <div
                  className="flex flex-wrap items-center gap-4 p-4 rounded-3xl border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <StackedDeckIcon
                    type="playlist"
                    icon={activePlaylist.icon}
                    tracks={displayedListForContext}
                    size={72}
                    accent={activeAccent}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] truncate">
                      {activePlaylist.name}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] tabular-nums mt-0.5">
                      {displayedListForContext.length}{' '}
                      {displayedListForContext.length === 1 ? 'song' : 'songs'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={displayedListForContext.length === 0}
                      onClick={() => handleShufflePlay(displayedListForContext)}
                      className="min-h-[42px] px-4 rounded-full text-sm font-medium flex items-center gap-2 bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <Shuffle className="w-4 h-4" />
                      Shuffle
                    </button>
                    <button
                      type="button"
                      disabled={displayedListForContext.length === 0}
                      onClick={() =>
                        loadAndPlayTrack(displayedListForContext[0], true, displayedListForContext)
                      }
                      className="min-h-[42px] px-5 rounded-full text-sm font-semibold flex items-center gap-2 disabled:opacity-40"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Play
                    </button>
                  </div>
                </div>

                {displayedListForContext.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)] text-center py-12">
                    No songs in this playlist yet. Open the menu (⋮) on any song to add it here.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {displayedListForContext.map((t) =>
                      renderTrackRow(
                        t,
                        displayedListForContext,
                        activePlaylist.isSystem ? undefined : activePlaylist.id
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* FOLDERS TAB (matches folders_41c360ca.png) */}
            {activeTab === 'folders' && !activeFolder && (
              <div className="space-y-4 pt-2 animate-fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFolderModal({ open: true, mode: 'create' })}
                    className="h-13 rounded-2xl flex items-center justify-center gap-2.5 text-[15px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <FolderPlus className="w-5 h-5 text-[var(--accent)]" />
                    <span>New Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="h-13 rounded-2xl flex items-center justify-center gap-2.5 text-[15px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Upload className="w-5 h-5" />
                    <span>Import Disk Folder</span>
                  </button>
                </div>

                <div className="space-y-3 pt-1">
                  {folders.map((folder) => {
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
                          {hasPlaying && <EqualizerBars playing size="md" />}
                          <ChevronRight className="w-5 h-5 text-[var(--text-muted)]" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* FOLDER DETAIL VIEW */}
            {activeTab === 'folders' && activeFolder && (
              <div className="space-y-4 pt-2 animate-fade-in">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFolderId(null);
                      exitSelection();
                    }}
                    className="min-h-[42px] px-3 -ml-2 rounded-full flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Folders
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setFolderModal({ open: true, mode: 'rename', folder: activeFolder })
                      }
                      className="min-h-[38px] px-3 rounded-full text-xs font-medium bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    >
                      Rename
                    </button>
                    {activeFolder.isCustom && displayedListForContext.length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(activeFolder.id)}
                        className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-red-400 hover:bg-[var(--bg-hover)]"
                        aria-label="Delete empty folder"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center gap-4 p-4 rounded-3xl border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <StackedDeckIcon
                    type="folder"
                    tracks={displayedListForContext}
                    useMosaic={activeFolder.useMosaic}
                    size={68}
                    accent={activeAccent}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] truncate">
                      {activeFolder.name}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] tabular-nums mt-0.5">
                      {displayedListForContext.length}{' '}
                      {displayedListForContext.length === 1 ? 'song' : 'songs'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={displayedListForContext.length === 0}
                      onClick={() =>
                        loadAndPlayTrack(displayedListForContext[0], true, displayedListForContext)
                      }
                      className="min-h-[42px] px-5 rounded-full text-sm font-semibold flex items-center gap-2 disabled:opacity-40"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Play All
                    </button>
                  </div>
                </div>

                {displayedListForContext.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)] text-center py-12">
                    This folder is empty. Move songs here from the track menu or import local audio files.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {displayedListForContext.map((t) => renderTrackRow(t, displayedListForContext))}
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
                  onResetToast={() => showToast('Equalizer reset to Flat')}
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
                  onResetLibrary={handleRestoreLibrary}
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
                            style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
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

          <div className="h-[68px] lg:h-[78px] px-3 sm:px-6 flex items-center justify-between gap-3">
            {/* Left: Current Track Clickable to open Now Playing */}
            <button
              type="button"
              onClick={() => currentTrack && setNowPlayingOpen(true)}
              className="flex items-center gap-3 min-w-0 flex-1 lg:flex-none lg:w-[280px] text-left"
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

            {/* Center: Desktop Transport Controls + Scrub Bar */}
            <div className="hidden lg:flex flex-col items-center justify-center flex-1 max-w-xl gap-1.5">
              <div className="flex items-center gap-3">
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

            {/* Right: Mobile Compact Transport / Desktop Volume & EQ */}
            <div className="flex items-center gap-1 lg:gap-2.5 shrink-0 lg:w-[240px] lg:justify-end">
              {currentTrack && (
                <button
                  type="button"
                  onClick={() => toggleFavorite(currentTrack.id)}
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)]"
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

              {/* Desktop EQ shortcut & Volume */}
              <button
                type="button"
                onClick={() => setActiveTab('equalizer')}
                className="hidden lg:flex p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Open equalizer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <div className="hidden lg:flex items-center gap-2 w-28">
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
        onOpenAddTo={(t) => setAddToTrackIds([t.id])}
        onOpenEQ={() => setActiveTab('equalizer')}
        onPlayTrack={(t) => loadAndPlayTrack(t, true, queueTracks)}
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
        onCreateFolder={() => setFolderModal({ open: true, mode: 'create' })}
      />

      {/* Track Menu Sheet */}
      <TrackMenuSheet
        track={menuTrack}
        onClose={() => setMenuTrack(null)}
        onPlayNow={(t) => loadAndPlayTrack(t, true, displayedListForContext)}
        onPlayNext={(t) => {
          setQueueIds((prev) => {
            const base = prev.length > 0 ? prev.filter((id) => id !== t.id) : visibleTracks.map((x) => x.id).filter((id) => id !== t.id);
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
          {(deleteConfirmIds?.length || 0) === 1 ? 'song' : 'songs'} from your [SD] PLAYER library?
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
