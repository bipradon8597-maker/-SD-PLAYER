import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Heart,
  ListMusic,
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  AudioLines,
  SlidersHorizontal,
  AlignLeft,
  Camera,
  FileText,
} from 'lucide-react';
import {
  ArtworkShape,
  AudioChannelMode,
  RepeatMode,
  Track,
  VisualizerStyle,
} from '../types/music';
import { formatTime } from '../utils/audioSynth';
import {
  ArtworkPalette,
  buildPaletteFromHex,
  extractPaletteFromImage,
  parseLyrics,
} from '../utils/audioMetadata';
import { ArtworkTile } from './ArtworkTile';
import { VisualizerCanvas } from './VisualizerCanvas';
import {
  PlayerMoreSheet,
  PlayerSettingsModal,
  RingtoneModal,
  SmartEditorModal,
} from './PlayerMoreSheet';

interface NowPlayingModalProps {
  open: boolean;
  track: Track | null;
  queue: Track[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  playbackRate: number;
  sleepTimerMinutes: number | null;
  audioChannel: AudioChannelMode;
  lyrics: string;
  lyricsAutoScroll: boolean;
  eqActive: boolean;
  eqPresetName: string;
  artworkShape: ArtworkShape;
  visualizerStyle: VisualizerStyle;
  blurBg: boolean;
  accent: string;
  accentSoft: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (trackId: string) => void;
  onVolumeChange: (v: number) => void;
  onPlaybackRateChange: (r: number) => void;
  onSleepTimerChange: (mins: number | null) => void;
  onCycleAudioChannel: () => void;
  onChangeVisualizerStyle: (style: VisualizerStyle) => void;
  onToggleBlurBg: () => void;
  onToggleLyricsAutoScroll: () => void;
  onOpenAddTo: (track: Track) => void;
  onOpenEQ: () => void;
  onOpenThemes: () => void;
  onOpenInfo: (track: Track) => void;
  onPlayTrack: (track: Track) => void;
  onShareTrack: (track: Track) => void;
  onFileTransfer: (track: Track) => void;
  onDeleteTrack: (trackId: string) => void;
  onChangeCoverFile: (trackId: string, file: File) => Promise<void>;
  onResetCover: (trackId: string) => Promise<void>;
  onSaveMetadata: (
    trackId: string,
    updates: { title: string; artist: string; album: string; lyrics: string }
  ) => void;
  onExportRingtone: (track: Track, startSec: number, lengthSec: number) => Promise<void>;
  onFeedback: (track: Track) => void;
  backInterceptRef?: { current: (() => boolean) | null };
  onNestedDepthChange?: (depth: number) => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SLEEP_OPTIONS: (number | null)[] = [null, 15, 30, 45, 60];
const VIS_ORDER: VisualizerStyle[] = ['aurora', 'orbital', 'bars', 'mirror', 'wave'];

export function NowPlayingModal({
  open,
  track,
  queue,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  playbackRate,
  sleepTimerMinutes,
  audioChannel,
  lyrics,
  lyricsAutoScroll,
  eqActive,
  eqPresetName,
  artworkShape,
  visualizerStyle,
  blurBg,
  accent,
  accentSoft,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onPlaybackRateChange,
  onSleepTimerChange,
  onCycleAudioChannel,
  onChangeVisualizerStyle,
  onToggleBlurBg,
  onToggleLyricsAutoScroll,
  onOpenAddTo,
  onOpenEQ,
  onOpenThemes,
  onOpenInfo,
  onPlayTrack,
  onShareTrack,
  onFileTransfer,
  onDeleteTrack,
  onChangeCoverFile,
  onResetCover,
  onSaveMetadata,
  onExportRingtone,
  onFeedback,
  backInterceptRef,
  onNestedDepthChange,
}: NowPlayingModalProps) {
  const [centerMode, setCenterMode] = useState<'art' | 'lyrics' | 'queue'>('art');
  const [moreOpen, setMoreOpen] = useState(false);
  const [smartEditorOpen, setSmartEditorOpen] = useState(false);
  const [ringtoneOpen, setRingtoneOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [palette, setPalette] = useState<ArtworkPalette>(() =>
    buildPaletteFromHex(track?.dominantColor || accent)
  );

  const coverPickerRef = useRef<HTMLInputElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  // Extract dynamic background color palette from song's real DP whenever track or cover changes
  useEffect(() => {
    let cancelled = false;
    if (!track) return;

    if (track.dominantColor) {
      setPalette(buildPaletteFromHex(track.dominantColor));
    }

    if (track.artworkUrl) {
      extractPaletteFromImage(track.artworkUrl).then((pal) => {
        if (!cancelled) setPalette(pal);
      });
    } else if (!track.dominantColor) {
      setPalette(buildPaletteFromHex(accent));
    }

    return () => {
      cancelled = true;
    };
  }, [track?.id, track?.artworkUrl, track?.dominantColor, accent]);

  // Serial Escape / Back handler closes topmost nested overlay step-by-step
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (smartEditorOpen) setSmartEditorOpen(false);
      else if (ringtoneOpen) setRingtoneOpen(false);
      else if (settingsOpen) setSettingsOpen(false);
      else if (moreOpen) setMoreOpen(false);
      else if (centerMode !== 'art') setCenterMode('art');
      else onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, moreOpen, smartEditorOpen, ringtoneOpen, settingsOpen, centerMode]);

  // Register nested overlays with parent App's single serial Back stack
  const nestedDepth =
    (centerMode !== 'art' ? 1 : 0) +
    (moreOpen ? 1 : 0) +
    (smartEditorOpen ? 1 : 0) +
    (ringtoneOpen ? 1 : 0) +
    (settingsOpen ? 1 : 0);

  useEffect(() => {
    if (!backInterceptRef) return;
    if (!open) {
      backInterceptRef.current = null;
      return;
    }
    backInterceptRef.current = () => {
      if (smartEditorOpen) {
        setSmartEditorOpen(false);
        return true;
      }
      if (ringtoneOpen) {
        setRingtoneOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (moreOpen) {
        setMoreOpen(false);
        return true;
      }
      if (centerMode !== 'art') {
        setCenterMode('art');
        return true;
      }
      return false;
    };
    return () => {
      backInterceptRef.current = null;
    };
  }, [open, backInterceptRef, smartEditorOpen, ringtoneOpen, settingsOpen, moreOpen, centerMode]);

  useEffect(() => {
    onNestedDepthChange?.(open ? nestedDepth : 0);
  }, [open, nestedDepth, onNestedDepthChange]);

  const parsedLyrics = useMemo(() => parseLyrics(lyrics), [lyrics]);

  const activeLyricIndex = useMemo(() => {
    if (!parsedLyrics.isSynced) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLyrics.lines.length; i++) {
      const t = parsedLyrics.lines[i].time;
      if (t !== null && currentTime >= t - 0.15) idx = i;
      else break;
    }
    return idx;
  }, [parsedLyrics, currentTime]);

  useEffect(() => {
    if (centerMode === 'lyrics' && lyricsAutoScroll && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIndex, centerMode, lyricsAutoScroll]);

  if (!open || !track) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const nextSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    onPlaybackRateChange(SPEEDS[(idx + 1) % SPEEDS.length]);
  };

  const nextSleep = () => {
    const idx = SLEEP_OPTIONS.indexOf(sleepTimerMinutes);
    onSleepTimerChange(SLEEP_OPTIONS[(idx + 1) % SLEEP_OPTIONS.length]);
  };

  const cycleModeButton = () => {
    if (!shuffle && repeat === 'off') onCycleRepeat(); // -> all
    else if (!shuffle && repeat === 'all') onCycleRepeat(); // -> one
    else if (!shuffle && repeat === 'one') {
      onCycleRepeat(); // -> off
      onToggleShuffle(); // -> shuffle
    } else {
      onToggleShuffle(); // -> off
    }
  };

  const handleSpectrumCycle = () => {
    const idx = VIS_ORDER.indexOf(visualizerStyle);
    const next = VIS_ORDER[(idx + 1) % VIS_ORDER.length];
    onChangeVisualizerStyle(next);
  };

  const bgGradient = blurBg
    ? `linear-gradient(180deg, ${palette.bgTop} 0%, ${palette.bgMid} 52%, ${palette.bgBottom} 100%)`
    : 'linear-gradient(180deg, #161618 0%, #0d0d0f 100%)';

  const visAccent = blurBg ? palette.accent : accent;
  const visSoft = blurBg ? palette.accentSoft : accentSoft;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
      className="fixed inset-0 z-50 flex flex-col animate-sheet-up overflow-hidden text-white transition-[background] duration-700 ease-out"
      style={{ background: bgGradient }}
    >
      {/* Hidden device DP picker */}
      <input
        ref={coverPickerRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) await onChangeCoverFile(track.id, f);
        }}
      />

      {/* Subtle atmospheric radial depth over DP color */}
      {blurBg && (
        <div
          className="pointer-events-none absolute inset-0 opacity-35 transition-all duration-700"
          style={{
            background: `radial-gradient(circle at 50% 28%, ${palette.accent}33 0%, transparent 62%)`,
          }}
        />
      )}

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-3.5 pb-1 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close now playing"
        >
          <ChevronDown className="w-6 h-6 text-white/90" />
        </button>

        <div className="text-center min-w-0 px-2">
          <div className="text-[10px] uppercase tracking-[0.18em] text-white/55 font-medium">
            Playing From
          </div>
          <div className="text-xs font-semibold text-white/90 truncate max-w-[180px] sm:max-w-[300px]">
            {track.album || track.folderName}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCenterMode((m) => (m === 'lyrics' ? 'art' : 'lyrics'))}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              centerMode === 'lyrics' ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10'
            }`}
            aria-label="Toggle lyrics"
            title="Lyrics"
          >
            <AlignLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setCenterMode((m) => (m === 'queue' ? 'art' : 'queue'))}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              centerMode === 'queue' ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10'
            }`}
            aria-label="Toggle queue"
            title="Up Next Queue"
          >
            <ListMusic className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 flex-1 flex flex-col justify-between max-w-md w-full mx-auto px-6 pb-5 pt-1 overflow-hidden">
        {/* Center Hero: Real Song DP / Lyrics / Queue */}
        <div className="flex-1 flex flex-col items-center justify-center min-h-0 overflow-hidden py-1">
          {centerMode === 'queue' ? (
            <div className="w-full h-full max-h-[380px] rounded-3xl bg-black/25 backdrop-blur-md border border-white/10 p-3.5 overflow-y-auto space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60 px-2 pb-1.5">
                Up Next ({queue.length})
              </div>
              {queue.map((item) => {
                const active = item.id === track.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onPlayTrack(item)}
                    className={`w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                      active ? 'bg-white/15' : 'hover:bg-white/10'
                    }`}
                  >
                    <ArtworkTile
                      track={item}
                      size={42}
                      shape="rounded"
                      isCurrent={active}
                      showPlayBadge={false}
                      accent={visAccent}
                    />
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm truncate ${active ? 'font-bold text-white' : 'text-white/90'}`}>
                        {item.title}
                      </div>
                      <div className="text-xs text-white/55 truncate">{item.artist}</div>
                    </div>
                    <span className="text-[11px] font-mono-num text-white/50">
                      {formatTime(item.duration)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : centerMode === 'lyrics' ? (
            <div className="w-full h-full max-h-[380px] rounded-3xl bg-black/22 backdrop-blur-md border border-white/10 px-5 py-6 overflow-y-auto flex flex-col">
              <div className="flex items-center justify-between mb-4 shrink-0">
                <span className="text-[11px] font-bold uppercase tracking-widest text-white/60 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  {parsedLyrics.isSynced ? 'Synced Lyrics' : 'Lyrics'}
                </span>
                <button
                  type="button"
                  onClick={() => setSmartEditorOpen(true)}
                  className="text-[11px] font-semibold text-white/80 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  {parsedLyrics.lines.length > 0 ? 'Edit' : 'Add / Import .lrc'}
                </button>
              </div>
              {parsedLyrics.lines.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-8">
                  <FileText className="w-10 h-10 text-white/25" />
                  <div className="text-sm font-semibold text-white/80">No lyrics found in this song</div>
                  <p className="text-xs text-white/50 max-w-[230px]">
                    Embedded ID3/FLAC/M4A lyrics load automatically, or add your own `.lrc` / text lyrics.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSmartEditorOpen(true)}
                    className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold cursor-pointer hover:bg-white/90"
                  >
                    Add Lyrics
                  </button>
                </div>
              ) : (
                <div className="space-y-3 pb-10">
                  {parsedLyrics.lines.map((line, i) => {
                    const isActive = parsedLyrics.isSynced && i === activeLyricIndex;
                    const isPast = parsedLyrics.isSynced && activeLyricIndex >= 0 && i < activeLyricIndex;
                    return (
                      <button
                        key={`${i}-${line.time ?? 'p'}`}
                        ref={isActive ? activeLyricRef : null}
                        type="button"
                        onClick={() => {
                          if (line.time !== null) onSeek(line.time);
                        }}
                        className={`block w-full text-left transition-all duration-300 leading-snug ${
                          line.time !== null ? 'cursor-pointer' : 'cursor-default'
                        } ${
                          isActive
                            ? 'text-[22px] font-extrabold text-white scale-[1.01] origin-left'
                            : isPast
                              ? 'text-[16px] font-semibold text-white/40 hover:text-white/70'
                              : 'text-[17px] font-semibold text-white/65 hover:text-white/90'
                        }`}
                      >
                        {line.text}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center min-h-0">
              {/* Large Rounded Square Song DP — scales cleanly with viewport height */}
              <div className="relative group max-h-full max-w-[300px] aspect-square h-full w-auto">
                <div
                  className={`w-full h-full overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-white/10 ${
                    artworkShape === 'circle'
                      ? 'rounded-full'
                      : artworkShape === 'sharp'
                        ? 'rounded-lg'
                        : 'rounded-[26px]'
                  }`}
                >
                  <ArtworkTile
                    track={track}
                    size={300}
                    shape={artworkShape}
                    showPlayBadge={false}
                    accent={visAccent}
                    className="!w-full !h-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => coverPickerRef.current?.click()}
                  title="Change song DP from device"
                  aria-label="Change song cover image"
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-white text-[11px] font-semibold flex items-center gap-1.5 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Change DP</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Player Controls Stack (Exact Match to Reference Screenshots!) */}
        <div className="relative z-10 shrink-0 pt-3 space-y-3.5">
          {/* Spectrum Style Switcher + Equalizer Active Icon Only */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleSpectrumCycle}
                aria-label="Switch spectrum visualizer style"
                title="Switch spectrum visualizer style"
                className="w-10 h-10 rounded-full bg-gradient-to-br from-fuchsia-500 via-purple-500 to-indigo-500 hover:brightness-110 active:scale-95 shadow-lg shadow-purple-950/50 flex items-center justify-center transition-all cursor-pointer ring-1 ring-white/25 shrink-0"
              >
                <AudioLines className="w-[19px] h-[19px] text-white" />
              </button>
              {eqActive && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEQ();
                  }}
                  aria-label="Equalizer active"
                  title={`Equalizer active (${eqPresetName}) — tap to edit`}
                  className="p-1.5 flex items-center justify-center cursor-pointer shrink-0 transition-transform hover:scale-110 active:scale-95"
                  style={{ color: accent }}
                >
                  <SlidersHorizontal className="w-5 h-5" />
                </button>
              )}
            </div>

            {parsedLyrics.lines.length > 0 && centerMode !== 'lyrics' && (
              <button
                type="button"
                onClick={() => setCenterMode('lyrics')}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/18 text-[11px] font-medium text-white/80 cursor-pointer shrink-0"
              >
                Lyrics
              </button>
            )}
          </div>

          {/* Live Unique Audio Spectrum Output (Always Active) */}
          <div className="rounded-2xl bg-black/22 backdrop-blur-sm border border-white/10 px-3 py-1.5 overflow-hidden">
            <VisualizerCanvas
              isPlaying={isPlaying}
              style={visualizerStyle}
              accent={visAccent}
              accentSoft={visSoft}
              height={70}
            />
          </div>

          {/* Song Title, Real Artist Name & Outlined Circular Heart Button */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[23px] sm:text-[26px] font-extrabold text-white leading-tight truncate">
                {track.title}
              </h2>
              <button
                type="button"
                onClick={() => setSmartEditorOpen(true)}
                className="text-[14px] text-white/60 hover:text-white/85 truncate mt-1 block max-w-full text-left cursor-pointer"
                title="Tap to edit song title, artist, DP, or lyrics"
              >
                {track.artist || 'Unknown Artist'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onToggleFavorite(track.id)}
              aria-label={track.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                track.isFavorite
                  ? 'border-white/60 bg-white/15 text-rose-400'
                  : 'border-white/30 bg-transparent text-white/85 hover:border-white/60'
              }`}
            >
              <Heart className={`w-[19px] h-[19px] ${track.isFavorite ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Sleek Minimalist White Pill Seek Bar */}
          <div className="space-y-2">
            <div className="relative h-5 flex items-center">
              <div className="w-full h-[5px] rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-100"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-3.5 rounded-full bg-white shadow-md"
                style={{ left: `${progress}%` }}
              />
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={Math.min(currentTime, Math.max(1, duration))}
                onChange={(e) => onSeek(parseFloat(e.target.value))}
                aria-label="Seek track position"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <div className="flex items-center justify-between text-[12px] font-mono-num text-white/65">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Bottom Transport Row: Repeat/Shuffle | Prev | White Play/Pause | Next | 3-Dot More */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={cycleModeButton}
              aria-label={`Playback mode: ${shuffle ? 'shuffle' : repeat}`}
              title={
                shuffle
                  ? 'Shuffle ON'
                  : repeat === 'one'
                    ? 'Repeat One'
                    : repeat === 'all'
                      ? 'Repeat All'
                      : 'Repeat Off'
              }
              className={`w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer ${
                shuffle || repeat !== 'off' ? 'text-white' : 'text-white/55'
              }`}
            >
              {shuffle ? (
                <Shuffle className="w-[22px] h-[22px]" />
              ) : repeat === 'one' ? (
                <Repeat1 className="w-[22px] h-[22px]" />
              ) : (
                <Repeat className="w-[22px] h-[22px]" />
              )}
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-12 h-12 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            >
              <SkipBack className="w-8 h-8 fill-white" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-11 h-11 fill-white" />
              ) : (
                <Play className="w-11 h-11 fill-white translate-x-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-12 h-12 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            >
              <SkipForward className="w-8 h-8 fill-white" />
            </button>

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="More options"
              title="More options"
              className="w-11 h-11 rounded-full flex items-center justify-center text-white/85 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-[22px] h-[22px]" />
            </button>
          </div>
        </div>
      </div>

      {/* 3-Dot More Options Bottom Sheet */}
      <PlayerMoreSheet
        open={moreOpen}
        track={track}
        sleepTimerMinutes={sleepTimerMinutes}
        playbackRate={playbackRate}
        audioChannel={audioChannel}
        onClose={() => setMoreOpen(false)}
        onOpenEQ={() => {
          onClose();
          onOpenEQ();
        }}
        onCycleSleepTimer={nextSleep}
        onCycleSpeed={nextSpeed}
        onShare={() => onShareTrack(track)}
        onCycleAudioChannel={onCycleAudioChannel}
        onFileTransfer={() => onFileTransfer(track)}
        onOpenAddTo={() => onOpenAddTo(track)}
        onOpenSmartEditor={() => setSmartEditorOpen(true)}
        onOpenRingtone={() => setRingtoneOpen(true)}
        onOpenInfo={() => onOpenInfo(track)}
        onOpenFeedback={() => onFeedback(track)}
        onOpenSettings={() => setSettingsOpen(true)}
        onDelete={() => {
          onClose();
          onDeleteTrack(track.id);
        }}
      />

      {/* Smart Editor Modal (Title / Artist / Album / Change DP / Edit or Import Lyrics) */}
      <SmartEditorModal
        open={smartEditorOpen}
        track={track}
        initialLyrics={lyrics}
        onClose={() => setSmartEditorOpen(false)}
        onSave={(updates) => onSaveMetadata(track.id, updates)}
        onChangeCoverFile={(file) => onChangeCoverFile(track.id, file)}
        onResetCover={() => onResetCover(track.id)}
      />

      {/* Ringtone Maker Modal */}
      <RingtoneModal
        open={ringtoneOpen}
        track={track}
        duration={duration}
        onClose={() => setRingtoneOpen(false)}
        onExportRingtone={(startSec, lengthSec) => onExportRingtone(track, startSec, lengthSec)}
      />

      {/* Player Settings Modal */}
      <PlayerSettingsModal
        open={settingsOpen}
        visualizerStyle={visualizerStyle}
        blurBg={blurBg}
        lyricsAutoScroll={lyricsAutoScroll}
        onClose={() => setSettingsOpen(false)}
        onChangeVisualizer={onChangeVisualizerStyle}
        onToggleBlurBg={onToggleBlurBg}
        onToggleAutoScroll={onToggleLyricsAutoScroll}
        onOpenThemes={() => {
          onClose();
          onOpenThemes();
        }}
      />
    </div>
  );
}
