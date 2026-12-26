import { useState } from 'react';
import {
  ChevronDown,
  Heart,
  ListMusic,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
  AudioWaveform,
} from 'lucide-react';
import {
  ArtworkShape,
  RepeatMode,
  Track,
  VisualizerStyle,
} from '../types/music';
import { formatTime } from '../utils/audioSynth';
import { ArtworkTile } from './ArtworkTile';
import { VisualizerCanvas } from './VisualizerCanvas';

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
  onOpenAddTo: (track: Track) => void;
  onOpenEQ: () => void;
  onPlayTrack: (track: Track) => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SLEEP_OPTIONS: (number | null)[] = [null, 15, 30, 60];

export function NowPlayingModal({
  open,
  track,
  queue,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  volume,
  playbackRate,
  sleepTimerMinutes,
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
  onVolumeChange,
  onPlaybackRateChange,
  onSleepTimerChange,
  onOpenAddTo,
  onOpenEQ,
  onPlayTrack,
}: NowPlayingModalProps) {
  const [showQueue, setShowQueue] = useState(false);
  const [showVisualizer, setShowVisualizer] = useState(false);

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

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col animate-sheet-up overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Ambient radial glow backdrop */}
      {blurBg && (
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background: `radial-gradient(circle at 50% 24%, ${accent} 0%, transparent 58%)`,
          }}
        />
      )}

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-4 pb-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)] transition-colors"
          aria-label="Close now playing"
        >
          <ChevronDown className="w-6 h-6 text-[var(--text-primary)]" />
        </button>

        <div className="text-center min-w-0 px-2">
          <div className="text-[11px] text-[var(--text-secondary)]">Now Playing</div>
          <div className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[180px] sm:max-w-[300px]">
            {track.folderName}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowQueue((prev) => !prev)}
          className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors"
          style={{
            backgroundColor: showQueue ? 'var(--accent)' : 'transparent',
            color: showQueue ? 'var(--accent-ink)' : 'var(--text-primary)',
          }}
          aria-label="Toggle queue"
        >
          <ListMusic className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 overflow-y-auto sd-scroll px-6 sm:px-10 py-4 flex flex-col items-center justify-center">
        {showQueue ? (
          <div className="w-full max-w-xl h-full flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Up Next ({queue.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowQueue(false)}
                className="text-xs font-medium text-[var(--accent)]"
              >
                Show Artwork
              </button>
            </div>
            <div className="space-y-1.5 pb-6">
              {queue.map((item) => {
                const active = item.id === track.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onPlayTrack(item)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    }}
                  >
                    <ArtworkTile
                      track={item}
                      size={46}
                      shape={artworkShape}
                      isCurrent={active}
                      accent={accent}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-sm font-medium truncate"
                        style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        {item.title}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {item.artist}
                      </div>
                    </div>
                    <span className="text-xs font-mono-num text-[var(--text-muted)]">
                      {formatTime(item.duration)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md flex flex-col items-center">
            {/* Artwork / Live Visualizer Stage */}
            <div className="w-full max-w-[300px] sm:max-w-[330px] aspect-square flex items-center justify-center mb-6 relative">
              {showVisualizer ? (
                <div
                  className="w-full h-full rounded-3xl p-6 flex flex-col justify-center items-center border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <VisualizerCanvas
                    isPlaying={isPlaying}
                    style={visualizerStyle}
                    accent={accent}
                    accentSoft={accentSoft}
                    height={180}
                  />
                  <span className="text-xs text-[var(--text-secondary)] mt-4">
                    Real-time spectrum
                  </span>
                </div>
              ) : (
                <div
                  className={`transition-transform duration-500 shadow-2xl ${
                    artworkShape === 'circle' ? 'rounded-full' : artworkShape === 'sharp' ? 'rounded-xl' : 'rounded-[32px]'
                  } ${artworkShape === 'circle' && isPlaying ? 'spin-slow' : ''}`}
                  style={{
                    boxShadow: `0 24px 60px -15px rgba(0,0,0,0.65), 0 0 48px -20px ${accent}`,
                  }}
                >
                  <ArtworkTile
                    track={track}
                    size={280}
                    shape={artworkShape}
                    showPlayBadge={false}
                    accent={accent}
                    className="!w-[260px] !h-[260px] sm:!w-[300px] sm:!h-[300px]"
                  />
                </div>
              )}
            </div>

            {/* Track Info & Quick Actions */}
            <div className="w-full flex items-center justify-between gap-3 mb-5">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] truncate">
                  {track.title}
                </h2>
                <p className="text-sm text-[var(--text-secondary)] truncate mt-0.5">
                  {track.artist} · {track.format}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAddTo(track)}
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Add to playlist"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(track.id)}
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)] transition-colors"
                  aria-label={track.isFavorite ? 'Remove favorite' : 'Add to favorites'}
                >
                  <Heart
                    className="w-5 h-5"
                    style={{
                      color: track.isFavorite ? 'var(--accent)' : 'var(--text-secondary)',
                      fill: track.isFavorite ? 'var(--accent)' : 'transparent',
                    }}
                  />
                </button>
              </div>
            </div>

            {/* Seek Slider */}
            <div className="w-full space-y-2 mb-5">
              <input
                type="range"
                min={0}
                max={Math.max(duration, 1)}
                step={0.1}
                value={Math.min(currentTime, Math.max(duration, 1))}
                onChange={(e) => onSeek(parseFloat(e.target.value))}
                className="sd-slider w-full"
                aria-label="Seek position"
                style={{
                  background: `linear-gradient(to right, var(--accent) ${progress}%, var(--bg-elevated) ${progress}%)`,
                  height: 4,
                  borderRadius: 9999,
                }}
              />
              <div className="flex items-center justify-between text-xs font-mono-num text-[var(--text-secondary)]">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Primary Transport Controls */}
            <div className="w-full flex items-center justify-between max-w-[340px] mb-6">
              <button
                type="button"
                onClick={onToggleShuffle}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: shuffle ? 'var(--accent)' : 'var(--text-secondary)' }}
                aria-label="Toggle shuffle"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onPrev}
                className="min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                aria-label="Previous track"
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="w-[68px] h-[68px] rounded-full flex items-center justify-center shadow-xl active:scale-95 transition-transform"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current translate-x-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                className="min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                aria-label="Next track"
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: repeat !== 'off' ? 'var(--accent)' : 'var(--text-secondary)' }}
                aria-label="Cycle repeat mode"
              >
                {repeat === 'one' ? (
                  <Repeat1 className="w-5 h-5" />
                ) : (
                  <Repeat className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Volume */}
            <div className="w-full max-w-[320px] flex items-center gap-3 mb-6">
              <button
                type="button"
                onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label={volume === 0 ? 'Unmute' : 'Mute'}
              >
                {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="sd-slider flex-1"
                aria-label="Volume"
                style={{
                  background: `linear-gradient(to right, var(--accent) ${volume * 100}%, var(--bg-elevated) ${volume * 100}%)`,
                  height: 4,
                  borderRadius: 9999,
                }}
              />
              <span className="text-xs font-mono-num text-[var(--text-secondary)] w-8 text-right">
                {Math.round(volume * 100)}
              </span>
            </div>

            {/* Utility Controls Bar */}
            <div className="w-full max-w-[360px] grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setShowVisualizer((v) => !v)}
                className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: showVisualizer ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: showVisualizer ? 'var(--accent-ink)' : 'var(--text-secondary)',
                }}
              >
                <AudioWaveform className="w-4 h-4" />
                <span>Visual</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEQ();
                }}
                className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>EQ</span>
              </button>

              <button
                type="button"
                onClick={nextSpeed}
                className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span className="font-mono-num font-semibold text-xs leading-4">
                  {playbackRate}x
                </span>
                <span>Speed</span>
              </button>

              <button
                type="button"
                onClick={nextSleep}
                className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: sleepTimerMinutes ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: sleepTimerMinutes ? 'var(--accent-ink)' : 'var(--text-secondary)',
                }}
              >
                <Timer className="w-4 h-4" />
                <span>{sleepTimerMinutes ? `${sleepTimerMinutes}m` : 'Sleep'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
