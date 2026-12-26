export interface ParsedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  coverDataUrl?: string;
  lyrics?: string;
  dominantColor?: string;
}

export interface ArtworkPalette {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  accent: string;
  accentSoft: string;
  dominant: string;
}

export interface LyricLine {
  time: number | null; // seconds if synced LRC, null if plain text
  text: string;
}

const DEFAULT_PALETTE: ArtworkPalette = {
  bgTop: '#26211d',
  bgMid: '#1f1b18',
  bgBottom: '#141210',
  accent: '#f24405',
  accentSoft: '#ff8a5b',
  dominant: '#2a241f',
};

function readUint24BE(bytes: Uint8Array, off: number): number {
  return (bytes[off] << 16) | (bytes[off + 1] << 8) | bytes[off + 2];
}

function readUint32BE(bytes: Uint8Array, off: number): number {
  return (
    ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0
  );
}

function readUint32LE(bytes: Uint8Array, off: number): number {
  return (
    (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0
  );
}

function readSynchsafe32(bytes: Uint8Array, off: number): number {
  return (
    ((bytes[off] & 0x7f) << 21) |
    ((bytes[off + 1] & 0x7f) << 14) |
    ((bytes[off + 2] & 0x7f) << 7) |
    (bytes[off + 3] & 0x7f)
  );
}

function decodeText(bytes: Uint8Array, encodingByte: number): string {
  try {
    if (encodingByte === 1 || encodingByte === 2) {
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        return new TextDecoder('utf-16le').decode(bytes.subarray(2));
      }
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        return new TextDecoder('utf-16be').decode(bytes.subarray(2));
      }
      return new TextDecoder(encodingByte === 2 ? 'utf-16be' : 'utf-16le').decode(bytes);
    }
    if (encodingByte === 3) {
      return new TextDecoder('utf-8').decode(bytes);
    }
    return new TextDecoder('iso-8859-1').decode(bytes);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }
}

function findNullTerminator(bytes: Uint8Array, start: number, encodingByte: number): number {
  if (encodingByte === 1 || encodingByte === 2) {
    for (let i = start; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
    }
    return bytes.length;
  }
  const idx = bytes.indexOf(0, start);
  return idx === -1 ? bytes.length : idx;
}

function stripNulls(s: string): string {
  return s.replace(/\0/g, '').trim();
}

function parseAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (x: number) =>
    Math.round(Math.max(0, Math.min(255, x * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function buildPaletteFromHex(hex?: string | null): ArtworkPalette {
  if (!hex || !/^#?[0-9a-f]{3,6}$/i.test(hex)) return DEFAULT_PALETTE;
  const [r, g, b] = hexToRgb(hex);
  const [h, s] = rgbToHsl(r, g, b);
  const clampedSat = Math.min(0.46, Math.max(0.14, s * 0.72));
  const accentSat = Math.min(0.92, Math.max(0.55, s * 1.15 + 0.18));
  return {
    bgTop: hslToHex(h, clampedSat, 0.25),
    bgMid: hslToHex(h, Math.min(0.42, clampedSat * 0.92), 0.19),
    bgBottom: hslToHex(h, Math.min(0.36, clampedSat * 0.8), 0.12),
    accent: hslToHex(h, accentSat, 0.6),
    accentSoft: hslToHex((h + 0.06) % 1, accentSat, 0.74),
    dominant: hslToHex(h, clampedSat, 0.22),
  };
}

export async function extractPaletteFromImage(imageUrl: string): Promise<ArtworkPalette> {
  if (!imageUrl) return DEFAULT_PALETTE;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 28;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(DEFAULT_PALETTE);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Weighted average favoring mid-tone colorful pixels while falling back gracefully
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let totalWeight = 0;
        let avgR = 0;
        let avgG = 0;
        let avgB = 0;
        let pxCount = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          avgR += r;
          avgG += g;
          avgB += b;
          pxCount++;

          const [, sat, lum] = rgbToHsl(r, g, b);
          if (lum < 0.08 || lum > 0.92) continue;
          const w = 0.25 + sat * 2.4 + (1 - Math.abs(lum - 0.45) * 1.4);
          sumR += r * w;
          sumG += g * w;
          sumB += b * w;
          totalWeight += w;
        }

        const r = totalWeight > 0 ? sumR / totalWeight : pxCount > 0 ? avgR / pxCount : 48;
        const g = totalWeight > 0 ? sumG / totalWeight : pxCount > 0 ? avgG / pxCount : 42;
        const b = totalWeight > 0 ? sumB / totalWeight : pxCount > 0 ? avgB / pxCount : 38;
        const [h, s] = rgbToHsl(r, g, b);

        // Craft rich atmospheric dark-muted backdrop matching Maaye / Desh Mere / Heer Aasmani / Aarambh / Animal
        const bgSat = Math.min(0.46, Math.max(0.12, s * 0.72));
        const accSat = Math.min(0.9, Math.max(0.5, s * 1.1 + 0.16));
        const palette: ArtworkPalette = {
          bgTop: hslToHex(h, bgSat, 0.26),
          bgMid: hslToHex(h, Math.min(0.42, bgSat * 0.9), 0.19),
          bgBottom: hslToHex(h, Math.min(0.35, bgSat * 0.78), 0.11),
          accent: hslToHex(h, accSat, 0.62),
          accentSoft: hslToHex((h + 0.07) % 1, accSat, 0.76),
          dominant: hslToHex(h, bgSat, 0.22),
        };
        resolve(palette);
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = imageUrl;
  });
}

export async function compressImageToDataUrl(
  blobOrFile: Blob,
  maxDim = 512,
  quality = 0.84
): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blobOrFile);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function rawBytesToCoverDataUrl(bytes: Uint8Array, mime: string): Promise<string | undefined> {
  if (!bytes || bytes.length < 64) return undefined;
  try {
    const safeMime = mime && mime.startsWith('image/') ? mime : 'image/jpeg';
    const blob = new Blob([bytes as BlobPart], { type: safeMime });
    return await compressImageToDataUrl(blob, 512, 0.84);
  } catch {
    return undefined;
  }
}

async function parseID3v2(bytes: Uint8Array): Promise<ParsedAudioMetadata> {
  const result: ParsedAudioMetadata = {};
  if (bytes.length < 10 || parseAscii(bytes, 0, 3) !== 'ID3') return result;

  const major = bytes[3];
  if (major !== 3 && major !== 4 && major !== 2) return result;
  const tagSize = readSynchsafe32(bytes, 6);
  const tagEnd = Math.min(bytes.length, 10 + tagSize);
  const flags = bytes[5];
  let offset = 10;

  // Skip extended header if present
  if (flags & 0x40) {
    if (offset + 4 > tagEnd) return result;
    const extSize = major === 4 ? readSynchsafe32(bytes, offset) : readUint32BE(bytes, offset);
    offset += major === 4 ? extSize : 4 + extSize;
  }

  while (offset + (major === 2 ? 6 : 10) <= tagEnd) {
    let frameId = '';
    let frameSize = 0;
    let headerLen = 10;

    if (major === 2) {
      frameId = parseAscii(bytes, offset, 3);
      frameSize = readUint24BE(bytes, offset + 3);
      headerLen = 6;
    } else {
      frameId = parseAscii(bytes, offset, 4);
      frameSize = major === 4 ? readSynchsafe32(bytes, offset + 4) : readUint32BE(bytes, offset + 4);
      headerLen = 10;
    }

    if (!frameId || frameId.charCodeAt(0) === 0 || frameSize <= 0) break;
    const dataStart = offset + headerLen;
    const dataEnd = Math.min(tagEnd, dataStart + frameSize);
    if (dataEnd <= dataStart) break;
    const frame = bytes.subarray(dataStart, dataEnd);

    if (frameId === 'TIT2' || frameId === 'TT2') {
      const txt = stripNulls(decodeText(frame.subarray(1), frame[0]));
      if (txt) result.title = txt;
    } else if (frameId === 'TPE1' || frameId === 'TP1') {
      const txt = stripNulls(decodeText(frame.subarray(1), frame[0]));
      if (txt) result.artist = txt;
    } else if ((frameId === 'TPE2' || frameId === 'TP2') && !result.artist) {
      const txt = stripNulls(decodeText(frame.subarray(1), frame[0]));
      if (txt) result.artist = txt;
    } else if (frameId === 'TALB' || frameId === 'TAL') {
      const txt = stripNulls(decodeText(frame.subarray(1), frame[0]));
      if (txt) result.album = txt;
    } else if (frameId === 'USLT' || frameId === 'ULT') {
      if (frame.length > 5 && !result.lyrics) {
        const enc = frame[0];
        const descEnd = findNullTerminator(frame, 4, enc);
        const step = enc === 1 || enc === 2 ? 2 : 1;
        const textStart = Math.min(frame.length, descEnd + step);
        const lyrics = stripNulls(decodeText(frame.subarray(textStart), enc));
        if (lyrics.length > 3) result.lyrics = lyrics;
      }
    } else if ((frameId === 'APIC' || frameId === 'PIC') && !result.coverDataUrl) {
      const enc = frame[0];
      if (frameId === 'PIC') {
        const fmt = parseAscii(frame, 1, 3).toUpperCase();
        const mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
        const descEnd = findNullTerminator(frame, 5, enc);
        const step = enc === 1 || enc === 2 ? 2 : 1;
        const imgBytes = frame.subarray(Math.min(frame.length, descEnd + step));
        result.coverDataUrl = await rawBytesToCoverDataUrl(imgBytes, mime);
      } else {
        const mimeEnd = frame.indexOf(0, 1);
        if (mimeEnd > 1) {
          const mime = parseAscii(frame, 1, mimeEnd - 1) || 'image/jpeg';
          const descStart = mimeEnd + 2; // skip picture type byte
          const descEnd = findNullTerminator(frame, descStart, enc);
          const step = enc === 1 || enc === 2 ? 2 : 1;
          const imgBytes = frame.subarray(Math.min(frame.length, descEnd + step));
          result.coverDataUrl = await rawBytesToCoverDataUrl(imgBytes, mime);
        }
      }
    }

    offset = dataEnd;
  }

  return result;
}

async function parseFlac(bytes: Uint8Array): Promise<ParsedAudioMetadata> {
  const result: ParsedAudioMetadata = {};
  if (bytes.length < 8 || parseAscii(bytes, 0, 4) !== 'fLaC') return result;

  let offset = 4;
  let isLast = false;
  while (!isLast && offset + 4 <= bytes.length) {
    const header = bytes[offset];
    isLast = (header & 0x80) !== 0;
    const type = header & 0x7f;
    const len = readUint24BE(bytes, offset + 1);
    const start = offset + 4;
    const end = Math.min(bytes.length, start + len);
    if (end <= start) break;

    if (type === 4) {
      // VORBIS_COMMENT
      let p = start;
      if (p + 4 > end) break;
      const vendorLen = readUint32LE(bytes, p);
      p += 4 + vendorLen;
      if (p + 4 > end) break;
      const count = readUint32LE(bytes, p);
      p += 4;
      for (let i = 0; i < count && p + 4 <= end; i++) {
        const cLen = readUint32LE(bytes, p);
        p += 4;
        if (p + cLen > end) break;
        const entry = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(p, p + cLen));
        p += cLen;
        const eq = entry.indexOf('=');
        if (eq > 0) {
          const key = entry.slice(0, eq).toUpperCase();
          const val = entry.slice(eq + 1).trim();
          if (key === 'TITLE' && val) result.title = val;
          else if ((key === 'ARTIST' || key === 'ALBUMARTIST') && val && !result.artist) {
            result.artist = val;
          } else if (key === 'ALBUM' && val) result.album = val;
          else if ((key === 'LYRICS' || key === 'UNSYNCEDLYRICS') && val && !result.lyrics) {
            result.lyrics = val;
          }
        }
      }
    } else if (type === 6 && !result.coverDataUrl) {
      // PICTURE
      let p = start + 4; // skip picture type
      if (p + 4 <= end) {
        const mimeLen = readUint32BE(bytes, p);
        p += 4;
        const mime = parseAscii(bytes, p, mimeLen);
        p += mimeLen;
        if (p + 4 <= end) {
          const descLen = readUint32BE(bytes, p);
          p += 4 + descLen + 16; // skip width/height/depth/colors
          if (p + 4 <= end) {
            const picLen = readUint32BE(bytes, p);
            p += 4;
            if (p + picLen <= end) {
              result.coverDataUrl = await rawBytesToCoverDataUrl(bytes.subarray(p, p + picLen), mime);
            }
          }
        }
      }
    }

    offset = end;
  }
  return result;
}

function findBox(
  bytes: Uint8Array,
  start: number,
  end: number,
  name: string
): { start: number; end: number; dataStart: number } | null {
  let p = start;
  while (p + 8 <= end) {
    let size = readUint32BE(bytes, p);
    const boxType = parseAscii(bytes, p + 4, 4);
    let headerLen = 8;
    if (size === 1 && p + 16 <= end) {
      size = readUint32BE(bytes, p + 12);
      headerLen = 16;
    } else if (size === 0) {
      size = end - p;
    }
    if (size < headerLen || p + size > end + 8) break;
    const boxEnd = Math.min(end, p + size);
    if (boxType === name) return { start: p, end: boxEnd, dataStart: p + headerLen };
    p = boxEnd;
  }
  return null;
}

async function parseMP4(bytes: Uint8Array): Promise<ParsedAudioMetadata> {
  const result: ParsedAudioMetadata = {};
  if (bytes.length < 16 || parseAscii(bytes, 4, 4) !== 'ftyp') return result;

  const moov = findBox(bytes, 0, bytes.length, 'moov');
  if (!moov) return result;
  const udta = findBox(bytes, moov.dataStart, moov.end, 'udta');
  if (!udta) return result;
  const meta = findBox(bytes, udta.dataStart, udta.end, 'meta');
  if (!meta) return result;
  const ilst = findBox(bytes, meta.dataStart + 4, meta.end, 'ilst');
  if (!ilst) return result;

  let p = ilst.dataStart;
  while (p + 8 <= ilst.end) {
    const size = readUint32BE(bytes, p);
    const atomType = parseAscii(bytes, p + 4, 4);
    if (size < 8 || p + size > ilst.end) break;
    const atomEnd = p + size;
    const dataBox = findBox(bytes, p + 8, atomEnd, 'data');
    if (dataBox && dataBox.dataStart + 8 <= dataBox.end) {
      const dataType = readUint32BE(bytes, dataBox.dataStart);
      const payload = bytes.subarray(dataBox.dataStart + 8, dataBox.end);
      if (atomType === '\xa9nam') {
        result.title = stripNulls(new TextDecoder('utf-8').decode(payload));
      } else if (atomType === '\xa9ART' || atomType === 'aART') {
        if (!result.artist) result.artist = stripNulls(new TextDecoder('utf-8').decode(payload));
      } else if (atomType === '\xa9alb') {
        result.album = stripNulls(new TextDecoder('utf-8').decode(payload));
      } else if (atomType === '\xa9lyr' && !result.lyrics) {
        result.lyrics = stripNulls(new TextDecoder('utf-8').decode(payload));
      } else if (atomType === 'covr' && !result.coverDataUrl) {
        const mime = dataType === 14 ? 'image/png' : 'image/jpeg';
        result.coverDataUrl = await rawBytesToCoverDataUrl(payload, mime);
      }
    }
    p = atomEnd;
  }
  return result;
}

export async function parseAudioMetadata(file: File): Promise<ParsedAudioMetadata> {
  try {
    // Read up to 6 MB prefix (covers almost all ID3v2/FLAC/MP4 tags & high-res embedded album covers)
    const slice = file.slice(0, Math.min(file.size, 6 * 1024 * 1024));
    const buf = await slice.arrayBuffer();
    const bytes = new Uint8Array(buf);

    let meta: ParsedAudioMetadata = {};
    if (parseAscii(bytes, 0, 3) === 'ID3') {
      meta = await parseID3v2(bytes);
    } else if (parseAscii(bytes, 0, 4) === 'fLaC') {
      meta = await parseFlac(bytes);
    } else if (bytes.length > 8 && parseAscii(bytes, 4, 4) === 'ftyp') {
      meta = await parseMP4(bytes);
    }

    // Fallback: parse "Artist - Title" from filename if no artist metadata embedded
    if (!meta.artist) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
      const parts = base.split(/\s+-\s+/);
      if (parts.length >= 2 && parts[0].length <= 48) {
        meta.artist = parts[0].trim();
        if (!meta.title) meta.title = parts.slice(1).join(' - ').trim();
      }
    }

    if (meta.coverDataUrl) {
      const pal = await extractPaletteFromImage(meta.coverDataUrl);
      meta.dominantColor = pal.dominant;
    }

    return meta;
  } catch {
    return {};
  }
}

export function parseLyrics(raw: string): { isSynced: boolean; lines: LyricLine[] } {
  const cleaned = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!cleaned) return { isSynced: false, lines: [] };

  const timeTagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const synced: LyricLine[] = [];
  const rawLines = cleaned.split('\n');

  for (const line of rawLines) {
    const matches = Array.from(line.matchAll(timeTagRegex));
    if (matches.length === 0) continue;
    const text = line.replace(timeTagRegex, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      synced.push({ time: mins * 60 + secs + frac, text });
    }
  }

  if (synced.length >= 2) {
    synced.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    return { isSynced: true, lines: synced };
  }

  const plain: LyricLine[] = rawLines
    .map((l) => l.replace(/\[\w+:[^\]]*\]/g, '').trim())
    .filter((l) => l.length > 0)
    .map((text) => ({ time: null, text }));
  return { isSynced: false, lines: plain };
}
