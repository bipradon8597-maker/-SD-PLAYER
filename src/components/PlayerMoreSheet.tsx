import { useEffect, useRef, useState } from 'react';
import {
  SlidersHorizontal,
  Timer,
  Gauge,
  Share2,
  Cast,
  FolderOutput,
  Plus,
  Wand2,
  Bell,
  Info,
  HelpCircle,
  Settings,
  Trash2,
  X,
  ImagePlus,
  FileText,
  RotateCcw,
  Download,
  Check,
  Loader2,
} from 'lucide-react';
import { AudioChannelMode, Track, VisualizerStyle } from '../types/music';
import { formatTime } from '../utils/audioSynth';

const CHANNEL_LABELS: Record<AudioChannelMode, string> = {
  stereo: 'Stereo',
  mono: 'Mono',
  swap: 'Swap L/R',
  left: 'Left Only',
  right: 'Right Only',
};

const VISUALIZER_OPTIONS: Array<{ id: VisualizerStyle; label: string }> = [
  { id: 'aurora', label: 'Aurora' },
  { id: 'orbital', label: 'Orbital' },
  { id: 'bars', label: 'Prism' },
  { id: 'mirror', label: 'Mirror' },
  { id: 'wave', label: 'Wave' },
];

interface PlayerMoreSheetProps {
  open: boolean;
  track: Track;
  sleepTimerMinutes: number | null;
  playbackRate: number;
  audioChannel: AudioChannelMode;
  onClose: () => void;
  onOpenEQ: () => void;
  onCycleSleepTimer: () => void;
  onCycleSpeed: () => void;
  onShare: () => void;
  onCycleAudioChannel: () => void;
  onFileTransfer: () => void;
  onOpenAddTo: () => void;
  onOpenSmartEditor: () => void;
  onOpenRingtone: () => void;
  onOpenInfo: () => void;
  onOpenFeedback: () => void;
  onOpenSettings: () => void;
  onDelete: () => void;
}

export function PlayerMoreSheet({
  open,
  track,
  sleepTimerMinutes,
  playbackRate,
  audioChannel,
  onClose,
  onOpenEQ,
  onCycleSleepTimer,
  onCycleSpeed,
  onShare,
  onCycleAudioChannel,
  onFileTransfer,
  onOpenAddTo,
  onOpenSmartEditor,
  onOpenRingtone,
  onOpenInfo,
  onOpenFeedback,
  onOpenSettings,
  onDelete,
}: PlayerMoreSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const menuRows = [
    {
      label: 'Audio Channel',
      icon: Cast,
      badge: CHANNEL_LABELS[audioChannel],
      onClick: onCycleAudioChannel,
      closeOnClick: false,
    },
    { label: 'File Transfer', icon: FolderOutput, onClick: onFileTransfer, closeOnClick: true },
    { label: 'Add', icon: Plus, onClick: onOpenAddTo, closeOnClick: true },
    { label: 'Smart Editor', icon: Wand2, onClick: onOpenSmartEditor, closeOnClick: true },
    { label: 'Ringtone', icon: Bell, onClick: onOpenRingtone, closeOnClick: true },
    { label: 'Info', icon: Info, onClick: onOpenInfo, closeOnClick: true },
    { label: 'Feedback', icon: HelpCircle, onClick: onOpenFeedback, closeOnClick: true },
    { label: 'Settings', icon: Settings, onClick: onOpenSettings, closeOnClick: true },
    { label: 'Delete', icon: Trash2, onClick: onDelete, closeOnClick: true, danger: true },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Player options"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-[28px] bg-[#1e1e1e] text-white px-5 pt-3 pb-7 shadow-2xl border-t border-white/10 max-h-[86vh] overflow-y-auto animate-sheet-up"
      >
        {/* Drag handle */}
        <div className="w-11 h-1 rounded-full bg-white/25 mx-auto mb-5" />

        {/* Song title */}
        <h3 className="text-[19px] font-bold text-white truncate mb-5 pr-2">{track.title}</h3>

        {/* Top 4 rounded-square quick action buttons matching 3dot of player.jpg */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            {
              label: 'Equalizer',
              icon: SlidersHorizontal,
              active: false,
              onClick: () => {
                onClose();
                onOpenEQ();
              },
            },
            {
              label: sleepTimerMinutes ? `${sleepTimerMinutes}m` : 'Timer',
              icon: Timer,
              active: Boolean(sleepTimerMinutes),
              onClick: onCycleSleepTimer,
            },
            {
              label: playbackRate !== 1 ? `${playbackRate}x` : 'Speed',
              icon: Gauge,
              active: playbackRate !== 1,
              onClick: onCycleSpeed,
            },
            {
              label: 'Share',
              icon: Share2,
              active: false,
              onClick: () => {
                onClose();
                onShare();
              },
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={tile.onClick}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${
                    tile.active
                      ? 'bg-white text-black'
                      : 'bg-white/[0.08] text-white/90 group-hover:bg-white/[0.14]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-medium text-white/75">{tile.label}</span>
              </button>
            );
          })}
        </div>

        {/* Menu list rows */}
        <div className="flex flex-col">
          {menuRows.map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.label}
                type="button"
                onClick={() => {
                  row.onClick();
                  if (row.closeOnClick) onClose();
                }}
                className={`w-full h-12 px-1 rounded-xl flex items-center justify-between gap-4 hover:bg-white/[0.06] transition-colors text-left cursor-pointer ${
                  row.danger ? 'text-rose-300' : 'text-white/92'
                }`}
              >
                <span className="flex items-center gap-4 min-w-0">
                  <Icon className="w-[21px] h-[21px] shrink-0 opacity-90" strokeWidth={1.7} />
                  <span className="text-[15px] font-medium truncate">{row.label}</span>
                </span>
                {row.badge && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold text-white/80 shrink-0">
                    {row.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SmartEditorModalProps {
  open: boolean;
  track: Track;
  initialLyrics: string;
  onClose: () => void;
  onSave: (updates: { title: string; artist: string; album: string; lyrics: string }) => void;
  onChangeCoverFile: (file: File) => Promise<void>;
  onResetCover: () => Promise<void>;
}

export function SmartEditorModal({
  open,
  track,
  initialLyrics,
  onClose,
  onSave,
  onChangeCoverFile,
  onResetCover,
}: SmartEditorModalProps) {
  const [title, setTitle] = useState(track.title);
  const [artist, setArtist] = useState(track.artist);
  const [album, setAlbum] = useState(track.album);
  const [lyrics, setLyrics] = useState(initialLyrics);
  const [busyCover, setBusyCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(track.title);
      setArtist(track.artist);
      setAlbum(track.album);
      setLyrics(initialLyrics);
    }
  }, [open, track, initialLyrics]);

  if (!open) return null;

  const handleCoverPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyCover(true);
    try {
      await onChangeCoverFile(file);
    } finally {
      setBusyCover(false);
    }
  };

  const handleLrcPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setLyrics(text);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Smart Editor"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#1b1b1d] border border-white/10 text-white p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Smart Editor</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cover DP Editor */}
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/[0.06]">
          <div className="w-16 h-16 rounded-xl overflow-hidden bg-black/40 shrink-0 flex items-center justify-center">
            {track.artworkUrl ? (
              <img src={track.artworkUrl} alt={track.title} className="w-full h-full object-cover" />
            ) : (
              <ImagePlus className="w-6 h-6 text-white/40" />
            )}
          </div>
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <span className="text-xs font-semibold text-white/90">Song Cover / DP</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyCover}
                onClick={() => coverInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {busyCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                Change DP
              </button>
              {track.artworkUrl && (
                <button
                  type="button"
                  disabled={busyCover}
                  onClick={() => onResetCover()}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleCoverPicked}
            />
          </div>
        </div>

        {/* Tag fields */}
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 focus:border-white/50 text-sm text-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">Artist</span>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 focus:border-white/50 text-sm text-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">Album</span>
            <input
              type="text"
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 focus:border-white/50 text-sm text-white focus:outline-none"
            />
          </label>
        </div>

        {/* Lyrics editor + .lrc import */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">
              Lyrics (supports .LRC timestamps)
            </span>
            <button
              type="button"
              onClick={() => lrcInputRef.current?.click()}
              className="text-[11px] font-semibold text-fuchsia-300 hover:text-fuchsia-200 flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3 h-3" />
              Import .lrc / .txt
            </button>
            <input
              ref={lrcInputRef}
              type="file"
              accept=".lrc,.txt,text/plain"
              className="sr-only"
              onChange={handleLrcPicked}
            />
          </div>
          <textarea
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            rows={5}
            placeholder={'[00:12.00] First line of song...\n[00:18.50] Second line of song...'}
            className="w-full p-3 rounded-xl bg-black/40 border border-white/15 focus:border-white/50 text-xs font-mono text-white placeholder:text-white/30 focus:outline-none resize-y"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            onSave({
              title: title.trim() || track.title,
              artist: artist.trim() || 'Unknown Artist',
              album: album.trim() || track.album,
              lyrics,
            });
            onClose();
          }}
          className="w-full h-11 rounded-xl bg-white hover:bg-white/90 text-black font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          Save Changes
        </button>
      </div>
    </div>
  );
}

interface RingtoneModalProps {
  open: boolean;
  track: Track;
  duration: number;
  onClose: () => void;
  onExportRingtone: (startSec: number, lengthSec: number) => Promise<void>;
}

export function RingtoneModal({
  open,
  track,
  duration,
  onClose,
  onExportRingtone,
}: RingtoneModalProps) {
  const safeDur = Math.max(5, Math.floor(duration || track.duration || 30));
  const [startSec, setStartSec] = useState(0);
  const [lengthSec, setLengthSec] = useState(Math.min(30, safeDur));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStartSec(0);
      setLengthSec(Math.min(30, safeDur));
    }
  }, [open, safeDur]);

  if (!open) return null;

  const maxStart = Math.max(0, safeDur - lengthSec);

  const handleSave = async () => {
    setBusy(true);
    try {
      await onExportRingtone(startSec, lengthSec);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ringtone Maker"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-[#1b1b1d] border border-white/10 text-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-400" />
            Ringtone Maker
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-white/60 truncate">{track.title}</p>

        <div className="space-y-3">
          <label className="block space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/70">Start Time</span>
              <span className="font-mono text-white">{formatTime(startSec)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxStart}
              step={1}
              value={Math.min(startSec, maxStart)}
              onChange={(e) => setStartSec(Number(e.target.value))}
              className="sd-slider w-full"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/70">Clip Length (max 30s)</span>
              <span className="font-mono text-white">{lengthSec}s</span>
            </div>
            <input
              type="range"
              min={5}
              max={Math.min(30, safeDur)}
              step={1}
              value={lengthSec}
              onChange={(e) => {
                const next = Number(e.target.value);
                setLengthSec(next);
                if (startSec + next > safeDur) setStartSec(Math.max(0, safeDur - next));
              }}
              className="sd-slider w-full"
            />
          </label>

          <div className="text-center text-xs font-mono text-amber-300 bg-white/[0.06] rounded-xl py-2">
            {formatTime(startSec)} → {formatTime(Math.min(safeDur, startSec + lengthSec))} (with smooth fade)
          </div>
        </div>

        <button
          type="button"
          disabled={busy || !track.isLocal}
          onClick={handleSave}
          className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-black font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          {track.isLocal ? 'Save Ringtone (.WAV)' : 'Available for Local Songs'}
        </button>
      </div>
    </div>
  );
}

interface PlayerSettingsModalProps {
  open: boolean;
  visualizerStyle: VisualizerStyle;
  blurBg: boolean;
  lyricsAutoScroll: boolean;
  onClose: () => void;
  onChangeVisualizer: (style: VisualizerStyle) => void;
  onToggleBlurBg: () => void;
  onToggleAutoScroll: () => void;
  onOpenThemes: () => void;
}

export function PlayerSettingsModal({
  open,
  visualizerStyle,
  blurBg,
  lyricsAutoScroll,
  onClose,
  onChangeVisualizer,
  onToggleBlurBg,
  onToggleAutoScroll,
  onOpenThemes,
}: PlayerSettingsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Player Settings"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-[#1b1b1d] border border-white/10 text-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Player Settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-white/60 uppercase tracking-wider">
            Visualizer Style
          </span>
          <div className="grid grid-cols-3 gap-2">
            {VISUALIZER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeVisualizer(opt.id)}
                className={`h-9 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  visualizerStyle === opt.id
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.06] text-white/80 border-white/10 hover:bg-white/12'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between py-1">
          <div>
            <div className="text-sm font-medium">Dynamic DP Background</div>
            <div className="text-[11px] text-white/55">Match player color to song cover</div>
          </div>
          <button
            type="button"
            onClick={onToggleBlurBg}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
              blurBg ? 'bg-fuchsia-500' : 'bg-white/20'
            }`}
          >
            <span
              className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: blurBg ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </button>
        </div>

        <div className="flex items-center justify-between py-1">
          <div>
            <div className="text-sm font-medium">Auto-Scroll Synced Lyrics</div>
            <div className="text-[11px] text-white/55">Follow active line while playing</div>
          </div>
          <button
            type="button"
            onClick={onToggleAutoScroll}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
              lyricsAutoScroll ? 'bg-fuchsia-500' : 'bg-white/20'
            }`}
          >
            <span
              className="block w-5 h-5 rounded-full bg-white shadow transition-transform"
              style={{ transform: lyricsAutoScroll ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenThemes();
          }}
          className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
        >
          Open Full Themes &amp; Customization
        </button>
      </div>
    </div>
  );
}
