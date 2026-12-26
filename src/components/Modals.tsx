import { useState, useEffect } from 'react';
import {
  Check,
  Disc3,
  Eye,
  EyeOff,
  Flame,
  Folder,
  FolderPlus,
  Headphones,
  Heart,
  Info,
  ListPlus,
  Music,
  Play,
  Radio,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  FilterState,
  FolderItem,
  Playlist,
  SortDirection,
  SortField,
  Track,
} from '../types/music';
import { formatFileSize, formatTime } from '../utils/audioSynth';
import { ArtworkTile } from './ArtworkTile';

/* Reusable Sheet Wrapper */
export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border shadow-2xl max-h-[85vh] flex flex-col animate-sheet-up"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3 sm:hidden" />
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border-subtle)]">
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto sd-scroll">{children}</div>
      </div>
    </div>
  );
}

/* Create / Rename Playlist Dialog */
const PLAYLIST_ICONS: { id: Playlist['icon']; Component: React.ComponentType<{ className?: string }> }[] = [
  { id: 'music', Component: Music },
  { id: 'headphones', Component: Headphones },
  { id: 'flame', Component: Flame },
  { id: 'star', Component: Star },
  { id: 'disc', Component: Disc3 },
  { id: 'radio', Component: Radio },
];

export function PlaylistFormModal({
  open,
  initialName = '',
  initialIcon = 'music',
  mode = 'create',
  onClose,
  onSave,
}: {
  open: boolean;
  initialName?: string;
  initialIcon?: Playlist['icon'];
  mode?: 'create' | 'rename';
  onClose: () => void;
  onSave: (name: string, icon: Playlist['icon']) => void;
}) {
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState<Playlist['icon']>(initialIcon);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setIcon(initialIcon);
    }
  }, [open, initialName, initialIcon]);

  return (
    <BottomSheet
      open={open}
      title={mode === 'create' ? 'New Playlist' : 'Edit Playlist'}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim();
          if (!trimmed) return;
          onSave(trimmed, icon);
          onClose();
        }}
        className="space-y-4"
      >
        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            Playlist Name
          </label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Late Night Drives"
            className="w-full min-h-[46px] px-4 rounded-xl text-sm border bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>

        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-2">
            Cover Icon
          </label>
          <div className="grid grid-cols-6 gap-2">
            {PLAYLIST_ICONS.map(({ id, Component }) => {
              const active = icon === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setIcon(id)}
                  className="aspect-square rounded-xl flex items-center justify-center transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                  }}
                >
                  <Component className="w-5 h-5" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="min-h-[42px] px-5 rounded-xl text-sm font-semibold disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {mode === 'create' ? 'Create' : 'Save'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

/* Create / Rename Folder Dialog */
export function FolderFormModal({
  open,
  initialName = '',
  mode = 'create',
  onClose,
  onSave,
}: {
  open: boolean;
  initialName?: string;
  mode?: 'create' | 'rename';
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (open) setName(initialName);
  }, [open, initialName]);

  return (
    <BottomSheet
      open={open}
      title={mode === 'create' ? 'New Folder' : 'Rename Folder'}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim();
          if (!trimmed) return;
          onSave(trimmed);
          onClose();
        }}
        className="space-y-4"
      >
        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            Folder Name
          </label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Gym Mixes, Studio Demos"
            className="w-full min-h-[46px] px-4 rounded-xl text-sm border bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="min-h-[42px] px-5 rounded-xl text-sm font-semibold disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {mode === 'create' ? 'Create Folder' : 'Save'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

/* Add Selected Track(s) to Playlist or Folder */
export function AddToSheet({
  open,
  trackIds,
  playlists,
  folders,
  onClose,
  onAddToPlaylist,
  onMoveToFolder,
  onCreatePlaylist,
  onCreateFolder,
}: {
  open: boolean;
  trackIds: string[];
  playlists: Playlist[];
  folders: FolderItem[];
  onClose: () => void;
  onAddToPlaylist: (playlistId: string, trackIds: string[]) => void;
  onMoveToFolder: (folderId: string, trackIds: string[]) => void;
  onCreatePlaylist: () => void;
  onCreateFolder: () => void;
}) {
  const [section, setSection] = useState<'playlist' | 'folder'>('playlist');
  const customPlaylists = playlists.filter((p) => !p.systemType || p.systemType === 'favorites');

  return (
    <BottomSheet
      open={open}
      title={`Add ${trackIds.length} ${trackIds.length === 1 ? 'song' : 'songs'} to`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={() => setSection('playlist')}
            className="flex-1 min-h-[38px] rounded-lg text-sm font-medium transition-colors"
            style={{
              backgroundColor: section === 'playlist' ? 'var(--accent)' : 'transparent',
              color: section === 'playlist' ? 'var(--accent-ink)' : 'var(--text-secondary)',
            }}
          >
            Playlists
          </button>
          <button
            type="button"
            onClick={() => setSection('folder')}
            className="flex-1 min-h-[38px] rounded-lg text-sm font-medium transition-colors"
            style={{
              backgroundColor: section === 'folder' ? 'var(--accent)' : 'transparent',
              color: section === 'folder' ? 'var(--accent-ink)' : 'var(--text-secondary)',
            }}
          >
            Folders
          </button>
        </div>

        {section === 'playlist' ? (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCreatePlaylist();
              }}
              className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
            >
              <ListPlus className="w-5 h-5" />
              Create New Playlist
            </button>
            {customPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  onAddToPlaylist(pl.id, trackIds);
                  onClose();
                }}
                className="w-full min-h-[48px] px-3 rounded-xl flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {pl.systemType === 'favorites' ? (
                    <Heart className="w-5 h-5 text-[var(--accent)]" />
                  ) : (
                    <Music className="w-5 h-5 text-[var(--text-secondary)]" />
                  )}
                  <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {pl.name}
                  </span>
                </div>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  {pl.trackIds.length}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onCreateFolder();
              }}
              className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
            >
              <FolderPlus className="w-5 h-5" />
              Create New Folder
            </button>
            {folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  onMoveToFolder(folder.id, trackIds);
                  onClose();
                }}
                className="w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 hover:bg-[var(--bg-elevated)] text-left"
              >
                <Folder className="w-5 h-5 text-[var(--accent)]" />
                <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                  {folder.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

/* Track Context Menu (⋮) */
export function TrackMenuSheet({
  track,
  onClose,
  onPlayNow,
  onPlayNext,
  onToggleFavorite,
  onAddTo,
  onSelectMode,
  onToggleFilterOut,
  onShare,
  onShowInfo,
  onDelete,
}: {
  track: Track | null;
  onClose: () => void;
  onPlayNow: (t: Track) => void;
  onPlayNext: (t: Track) => void;
  onToggleFavorite: (id: string) => void;
  onAddTo: (t: Track) => void;
  onSelectMode: (id: string) => void;
  onToggleFilterOut: (id: string) => void;
  onShare: (t: Track) => void;
  onShowInfo: (t: Track) => void;
  onDelete: (id: string) => void;
}) {
  if (!track) return null;

  const actions = [
    { label: 'Play now', icon: Play, onClick: () => onPlayNow(track) },
    { label: 'Play next', icon: ListPlus, onClick: () => onPlayNext(track) },
    {
      label: track.isFavorite ? 'Remove from Favorites' : 'Add to Favorites',
      icon: Heart,
      onClick: () => onToggleFavorite(track.id),
    },
    { label: 'Add to playlist / folder', icon: FolderPlus, onClick: () => onAddTo(track) },
    { label: 'Select multiple', icon: Check, onClick: () => onSelectMode(track.id) },
    {
      label: track.isFilteredOut ? 'Restore to library' : 'Filter out (hide)',
      icon: track.isFilteredOut ? Eye : EyeOff,
      onClick: () => onToggleFilterOut(track.id),
    },
    { label: 'Share track info', icon: Share2, onClick: () => onShare(track) },
    { label: 'Song details', icon: Info, onClick: () => onShowInfo(track) },
    { label: 'Delete track', icon: Trash2, onClick: () => onDelete(track.id), danger: true },
  ];

  return (
    <BottomSheet open={!!track} title={track.title} onClose={onClose}>
      <div className="flex items-center gap-3 pb-4 mb-2 border-b border-[var(--border-subtle)]">
        <ArtworkTile track={track} size={48} showPlayBadge={false} />
        <div className="min-w-0">
          <div className="text-sm font-medium text-[var(--text-primary)] truncate">
            {track.title}
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate">
            {track.artist} · {track.folderName}
          </div>
        </div>
      </div>
      <div className="space-y-1">
        {actions.map(({ label, icon: Icon, onClick, danger }) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              onClose();
              onClick();
            }}
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium hover:bg-[var(--bg-elevated)] transition-colors text-left"
            style={{ color: danger ? '#ef4444' : 'var(--text-primary)' }}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

/* Sort Sheet */
export function SortSheet({
  open,
  sortField,
  sortDir,
  onClose,
  onChange,
}: {
  open: boolean;
  sortField: SortField;
  sortDir: SortDirection;
  onClose: () => void;
  onChange: (field: SortField, dir: SortDirection) => void;
}) {
  const fields: { id: SortField; label: string }[] = [
    { id: 'addedAt', label: 'Date added' },
    { id: 'title', label: 'Title' },
    { id: 'artist', label: 'Artist' },
    { id: 'duration', label: 'Duration' },
    { id: 'folder', label: 'Folder' },
  ];

  return (
    <BottomSheet open={open} title="Sort songs by" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)]">
          {(
            [
              { id: 'asc', label: 'Ascending' },
              { id: 'desc', label: 'Descending' },
            ] as { id: SortDirection; label: string }[]
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onChange(sortField, d.id)}
              className="flex-1 min-h-[38px] rounded-lg text-sm font-medium"
              style={{
                backgroundColor: sortDir === d.id ? 'var(--accent)' : 'transparent',
                color: sortDir === d.id ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          {fields.map((f) => {
            const active = sortField === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onChange(f.id, sortDir);
                  onClose();
                }}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm font-medium hover:bg-[var(--bg-elevated)]"
                style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
              >
                <span>{f.label}</span>
                {active && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}

/* Filter Sheet */
export function FilterSheet({
  open,
  filter,
  onClose,
  onChange,
}: {
  open: boolean;
  filter: FilterState;
  onClose: () => void;
  onChange: (next: FilterState) => void;
}) {
  return (
    <BottomSheet open={open} title="Filter songs" onClose={onClose}>
      <div className="space-y-4">
        <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
          <span className="text-sm font-medium text-[var(--text-primary)]">Favorites only</span>
          <input
            type="checkbox"
            checked={filter.onlyFavorites}
            onChange={(e) => onChange({ ...filter, onlyFavorites: e.target.checked })}
            className="w-5 h-5 accent-[var(--accent)]"
          />
        </label>

        <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
          <span className="text-sm font-medium text-[var(--text-primary)]">Local imported files only</span>
          <input
            type="checkbox"
            checked={filter.onlyLocal}
            onChange={(e) => onChange({ ...filter, onlyLocal: e.target.checked })}
            className="w-5 h-5 accent-[var(--accent)]"
          />
        </label>

        <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
          <span className="text-sm font-medium text-[var(--text-primary)]">Include filtered out tracks</span>
          <input
            type="checkbox"
            checked={filter.showFilteredOut}
            onChange={(e) => onChange({ ...filter, showFilteredOut: e.target.checked })}
            className="w-5 h-5 accent-[var(--accent)]"
          />
        </label>

        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <span className="text-xs font-medium text-[var(--text-secondary)] block">
            Minimum duration
          </span>
          <div className="grid grid-cols-4 gap-2">
            {[
              { val: 0, label: 'All' },
              { val: 20, label: '20s+' },
              { val: 60, label: '1m+' },
              { val: 180, label: '3m+' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => onChange({ ...filter, minDuration: opt.val })}
                className="min-h-[38px] rounded-lg text-xs font-medium"
                style={{
                  backgroundColor:
                    filter.minDuration === opt.val ? 'var(--accent)' : 'var(--bg-elevated)',
                  color:
                    filter.minDuration === opt.val ? 'var(--accent-ink)' : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                onlyFavorites: false,
                onlyLocal: false,
                minDuration: 0,
                showFilteredOut: false,
              })
            }
            className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Clear filters
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl text-sm font-semibold"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Done
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

/* Track Info Details */
export function TrackInfoSheet({
  track,
  onClose,
}: {
  track: Track | null;
  onClose: () => void;
}) {
  if (!track) return null;
  const rows = [
    ['Title', track.title],
    ['Artist', track.artist],
    ['Album', track.album || '—'],
    ['Folder', track.folderName],
    ['Format', track.format],
    ['Duration', formatTime(track.duration)],
    ['File Size', formatFileSize(track.size)],
    ['Source', track.isLocal ? 'Local imported file' : 'Built-in sample audio'],
  ];

  return (
    <BottomSheet open={!!track} title="Song Details" onClose={onClose}>
      <div className="flex flex-col items-center mb-5">
        <ArtworkTile track={track} size={96} showPlayBadge={false} />
      </div>
      <div className="divide-y divide-[var(--border-subtle)]">
        {rows.map(([k, v]) => (
          <div key={k} className="py-2.5 flex items-center justify-between gap-4 text-sm">
            <span className="text-[var(--text-secondary)] shrink-0">{k}</span>
            <span className="text-[var(--text-primary)] font-medium text-right truncate">
              {v}
            </span>
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}

/* Hidden / Filtered Out Tracks Manager */
export function HiddenTracksSheet({
  open,
  tracks,
  onClose,
  onRestore,
  onRestoreAll,
}: {
  open: boolean;
  tracks: Track[];
  onClose: () => void;
  onRestore: (id: string) => void;
  onRestoreAll: () => void;
}) {
  return (
    <BottomSheet open={open} title={`Filtered Out (${tracks.length})`} onClose={onClose}>
      {tracks.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)] text-center py-6">
          No hidden tracks. Use Selection Mode → Filter out to hide songs from your main list.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={onRestoreAll}
              className="text-xs font-medium text-[var(--accent)]"
            >
              Restore all
            </button>
          </div>
          {tracks.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--bg-elevated)]"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                  {t.title}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate">{t.artist}</div>
              </div>
              <button
                type="button"
                onClick={() => onRestore(t.id)}
                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold shrink-0"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                Restore
              </button>
            </div>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}
