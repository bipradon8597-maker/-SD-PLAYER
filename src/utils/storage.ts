import { EQSettings, FolderItem, Playlist, SortDirection, SortField, ThemeConfig, Track } from '../types/music';

const DB_NAME = 'sd_player_db_v1';
const DB_VERSION = 2;
const BLOB_STORE = 'audio_blobs';
const COVER_STORE = 'cover_blobs';
const LYRICS_STORE = 'lyrics_store';

const STORAGE_KEYS = {
  tracks: 'sd_player_tracks_v1',
  playlists: 'sd_player_playlists_v1',
  folders: 'sd_player_folders_v1',
  theme: 'sd_player_theme_v1',
  eq: 'sd_player_eq_v1',
  lastTrackId: 'sd_player_last_track_v1',
  volume: 'sd_player_volume_v1',
  audioChannel: 'sd_player_channel_v1',
  lyricsAutoScroll: 'sd_player_lyrics_autoscroll_v1',
  sort: 'sd_player_sort_v1',
};

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
      if (!db.objectStoreNames.contains(COVER_STORE)) {
        db.createObjectStore(COVER_STORE);
      }
      if (!db.objectStoreNames.contains(LYRICS_STORE)) {
        db.createObjectStore(LYRICS_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, 'readwrite');
    tx.objectStore(BLOB_STORE).put(blob, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
  });
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(trackId: string): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([BLOB_STORE, COVER_STORE, LYRICS_STORE], 'readwrite');
      tx.objectStore(BLOB_STORE).delete(trackId);
      tx.objectStore(COVER_STORE).delete(trackId);
      tx.objectStore(LYRICS_STORE).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function saveCoverDataUrl(trackId: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COVER_STORE, 'readwrite');
    tx.objectStore(COVER_STORE).put(dataUrl, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getCoverDataUrl(trackId: string): Promise<string | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(COVER_STORE, 'readonly');
      const req = tx.objectStore(COVER_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as string) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteCoverDataUrl(trackId: string): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(COVER_STORE, 'readwrite');
      tx.objectStore(COVER_STORE).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveTrackLyrics(trackId: string, lyrics: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LYRICS_STORE, 'readwrite');
    if (lyrics.trim()) {
      tx.objectStore(LYRICS_STORE).put(lyrics, trackId);
    } else {
      tx.objectStore(LYRICS_STORE).delete(trackId);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getTrackLyrics(trackId: string): Promise<string> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(LYRICS_STORE, 'readonly');
      const req = tx.objectStore(LYRICS_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as string) || '');
      req.onerror = () => reject(req.error);
    });
  } catch {
    return '';
  }
}

export async function clearAllAudioBlobs(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([BLOB_STORE, COVER_STORE, LYRICS_STORE], 'readwrite');
      tx.objectStore(BLOB_STORE).clear();
      tx.objectStore(COVER_STORE).clear();
      tx.objectStore(LYRICS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or private browsing
  }
}

export const storage = {
  getTracks: () => loadStored<Track[] | null>(STORAGE_KEYS.tracks, null),
  setTracks: (tracks: Track[]) => saveStored(STORAGE_KEYS.tracks, tracks),
  getPlaylists: () => loadStored<Playlist[] | null>(STORAGE_KEYS.playlists, null),
  setPlaylists: (playlists: Playlist[]) => saveStored(STORAGE_KEYS.playlists, playlists),
  getFolders: () => loadStored<FolderItem[] | null>(STORAGE_KEYS.folders, null),
  setFolders: (folders: FolderItem[]) => saveStored(STORAGE_KEYS.folders, folders),
  getTheme: (fallback: ThemeConfig) => loadStored<ThemeConfig>(STORAGE_KEYS.theme, fallback),
  setTheme: (theme: ThemeConfig) => saveStored(STORAGE_KEYS.theme, theme),
  getEQ: (fallback: EQSettings) => loadStored<EQSettings>(STORAGE_KEYS.eq, fallback),
  setEQ: (eq: EQSettings) => saveStored(STORAGE_KEYS.eq, eq),
  getLastTrackId: () => loadStored<string | null>(STORAGE_KEYS.lastTrackId, null),
  setLastTrackId: (id: string | null) => saveStored(STORAGE_KEYS.lastTrackId, id),
  getVolume: () => loadStored<number>(STORAGE_KEYS.volume, 0.85),
  setVolume: (v: number) => saveStored(STORAGE_KEYS.volume, v),
  getAudioChannel: () => loadStored<string>(STORAGE_KEYS.audioChannel, 'stereo'),
  setAudioChannel: (mode: string) => saveStored(STORAGE_KEYS.audioChannel, mode),
  getLyricsAutoScroll: () => loadStored<boolean>(STORAGE_KEYS.lyricsAutoScroll, true),
  setLyricsAutoScroll: (v: boolean) => saveStored(STORAGE_KEYS.lyricsAutoScroll, v),
  getSort: () =>
    loadStored<{ field: SortField; dir: SortDirection }>(STORAGE_KEYS.sort, {
      field: 'addedAt',
      dir: 'desc',
    }),
  setSort: (field: SortField, dir: SortDirection) =>
    saveStored(STORAGE_KEYS.sort, { field, dir }),
  clearAllMetadata: () => {
    Object.values(STORAGE_KEYS).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // Ignore
      }
    });
  },
};
