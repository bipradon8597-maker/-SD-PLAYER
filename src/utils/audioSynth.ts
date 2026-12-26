/**
 * Offline Web Audio synthesizer that generates crisp, musical WAV audio blobs
 * for starter tracks so every player feature (seek, spectrum analyzer, 10-band EQ)
 * works immediately out-of-the-box with zero external URL dependencies.
 */

const wavCache = new Map<string, string>();

function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const length = buffer.length * numChannels * (bitDepth / 8);
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true);
  view.setUint16(32, numChannels * (bitDepth / 8), true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

interface PresetMusic {
  bpm: number;
  chords: number[][];
  bass: number[];
  arp: number[];
  leadWave: OscillatorType;
  padFilter: number;
  duration: number;
}

const PRESETS: Record<string, PresetMusic> = {
  sunset: {
    bpm: 92,
    chords: [
      [220, 261.63, 329.63, 392], // Am7
      [174.61, 220, 261.63, 329.63], // Fmaj7
      [196, 246.94, 293.66, 392], // G6
      [164.81, 196, 246.94, 329.63], // Em7
    ],
    bass: [110, 87.31, 98, 82.41],
    arp: [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88],
    leadWave: 'triangle',
    padFilter: 1100,
    duration: 24,
  },
  groove: {
    bpm: 112,
    chords: [
      [246.94, 293.66, 369.99, 440], // Bm7
      [196, 246.94, 293.66, 369.99], // Gmaj7
      [220, 277.18, 329.63, 440], // A
      [185, 220, 277.18, 369.99], // F#m7
    ],
    bass: [123.47, 98, 110, 92.5],
    arp: [493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440, 554.37],
    leadWave: 'sawtooth',
    padFilter: 1500,
    duration: 20,
  },
  electric: {
    bpm: 120,
    chords: [
      [261.63, 311.13, 392, 466.16], // Cm7
      [207.65, 261.63, 311.13, 392], // Abmaj7
      [233.08, 293.66, 349.23, 466.16], // Bb
      [196, 233.08, 293.66, 392], // Gm7
    ],
    bass: [65.41, 51.91, 58.27, 49],
    arp: [523.25, 622.25, 783.99, 698.46, 622.25, 587.33, 523.25, 392],
    leadWave: 'triangle',
    padFilter: 1800,
    duration: 22,
  },
  synthwave: {
    bpm: 104,
    chords: [
      [293.66, 349.23, 440, 523.25], // Dm7
      [233.08, 293.66, 349.23, 440], // Bbmaj7
      [196, 261.63, 329.63, 392], // C/G
      [220, 261.63, 329.63, 440], // Am7
    ],
    bass: [73.42, 58.27, 65.41, 55],
    arp: [587.33, 698.46, 880, 698.46, 523.25, 659.25, 783.99, 659.25],
    leadWave: 'sawtooth',
    padFilter: 1300,
    duration: 26,
  },
  lofi: {
    bpm: 78,
    chords: [
      [261.63, 329.63, 392, 493.88], // Cmaj7
      [220, 261.63, 329.63, 392], // Am7
      [174.61, 220, 261.63, 329.63], // Fmaj7
      [196, 246.94, 293.66, 349.23], // G7
    ],
    bass: [130.81, 110, 87.31, 98],
    arp: [523.25, 493.88, 392, 440, 329.63, 392, 440, 523.25],
    leadWave: 'sine',
    padFilter: 850,
    duration: 24,
  },
  orbit: {
    bpm: 96,
    chords: [
      [196, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196, 246.94, 329.63], // Em7
      [220, 261.63, 329.63, 392], // Am7
      [146.83, 220, 261.63, 329.63], // D9
    ],
    bass: [98, 82.41, 110, 73.42],
    arp: [392, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440],
    leadWave: 'triangle',
    padFilter: 1050,
    duration: 20,
  },
  amber: {
    bpm: 86,
    chords: [
      [174.61, 220, 261.63, 349.23], // F
      [164.81, 196, 261.63, 329.63], // C/E
      [146.83, 174.61, 220, 261.63], // Dm7
      [196, 233.08, 293.66, 349.23], // Gm7
    ],
    bass: [87.31, 82.41, 73.42, 98],
    arp: [349.23, 440, 523.25, 440, 329.63, 392, 440, 392],
    leadWave: 'sine',
    padFilter: 960,
    duration: 22,
  },
  arpeggio: {
    bpm: 126,
    chords: [
      [164.81, 196, 246.94, 329.63], // Em
      [261.63, 329.63, 392, 493.88], // Cmaj7
      [196, 246.94, 293.66, 392], // G
      [293.66, 369.99, 440, 587.33], // D
    ],
    bass: [82.41, 65.41, 98, 73.42],
    arp: [659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 523.25, 587.33],
    leadWave: 'triangle',
    padFilter: 1700,
    duration: 24,
  },
};

export async function getSynthAudioUrl(presetKey = 'sunset'): Promise<string> {
  if (wavCache.has(presetKey)) {
    return wavCache.get(presetKey)!;
  }

  const preset = PRESETS[presetKey] || PRESETS.sunset;
  const sampleRate = 22050; // Crisp & super fast offline render
  const duration = preset.duration;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;

  const ctx = new OfflineCtx(2, sampleRate * duration, sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(0.42, 0.35);
  master.gain.setValueAtTime(0.42, duration - 1.2);
  master.gain.linearRampToValueAtTime(0.001, duration);
  master.connect(ctx.destination);

  const beatDur = 60 / preset.bpm;
  const barDur = beatDur * 4;
  const numBars = Math.ceil(duration / barDur);

  // Warm pad filter
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = preset.padFilter;
  padFilter.Q.value = 1.2;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.22;
  padFilter.connect(padGain);
  padGain.connect(master);

  // Subtle melodic pluck filter
  const arpFilter = ctx.createBiquadFilter();
  arpFilter.type = 'lowpass';
  arpFilter.frequency.value = 2400;
  const arpGain = ctx.createGain();
  arpGain.gain.value = 0.14;
  arpFilter.connect(arpGain);
  arpGain.connect(master);

  for (let bar = 0; bar < numBars; bar++) {
    const startTime = bar * barDur;
    if (startTime >= duration) break;

    const chord = preset.chords[bar % preset.chords.length];
    const bassFreq = preset.bass[bar % preset.bass.length];

    // Pad chord
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime((idx - 1.5) * 4, startTime);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, startTime);
      env.gain.linearRampToValueAtTime(0.32 / chord.length, startTime + 0.35);
      env.gain.setValueAtTime(0.26 / chord.length, startTime + barDur - 0.35);
      env.gain.linearRampToValueAtTime(0.001, Math.min(duration, startTime + barDur));
      osc.connect(env);
      env.connect(padFilter);
      osc.start(startTime);
      osc.stop(Math.min(duration, startTime + barDur + 0.05));
    });

    // Warm sub bass pulse on beats 1 and 3
    for (let b = 0; b < 4; b += 2) {
      const bt = startTime + b * beatDur;
      if (bt >= duration) break;
      const bassOsc = ctx.createOscillator();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(bassFreq, bt);
      const bassEnv = ctx.createGain();
      bassEnv.gain.setValueAtTime(0.001, bt);
      bassEnv.gain.linearRampToValueAtTime(0.36, bt + 0.04);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, Math.min(duration, bt + beatDur * 1.9));
      bassOsc.connect(bassEnv);
      bassEnv.connect(master);
      bassOsc.start(bt);
      bassOsc.stop(Math.min(duration, bt + beatDur * 1.95));
    }

    // Kick drum on every beat
    for (let b = 0; b < 4; b++) {
      const bt = startTime + b * beatDur;
      if (bt >= duration) break;
      const kick = ctx.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(125, bt);
      kick.frequency.exponentialRampToValueAtTime(42, bt + 0.14);
      const kickGain = ctx.createGain();
      kickGain.gain.setValueAtTime(0.45, bt);
      kickGain.gain.exponentialRampToValueAtTime(0.001, bt + 0.24);
      kick.connect(kickGain);
      kickGain.connect(master);
      kick.start(bt);
      kick.stop(bt + 0.26);
    }

    // Crisp soft hi-hat on off-beats
    for (let s = 0; s < 8; s++) {
      const st = startTime + s * (beatDur / 2) + (s % 2 === 1 ? 0.012 : 0);
      if (st >= duration) break;
      const hatSize = Math.floor(sampleRate * 0.045);
      const hatBuf = ctx.createBuffer(1, hatSize, sampleRate);
      const data = hatBuf.getChannelData(0);
      for (let i = 0; i < hatSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.012));
      }
      const hatSrc = ctx.createBufferSource();
      hatSrc.buffer = hatBuf;
      const hatFilter = ctx.createBiquadFilter();
      hatFilter.type = 'highpass';
      hatFilter.frequency.value = 6500;
      const hatGain = ctx.createGain();
      hatGain.gain.value = s % 2 === 1 ? 0.09 : 0.04;
      hatSrc.connect(hatFilter);
      hatFilter.connect(hatGain);
      hatGain.connect(master);
      hatSrc.start(st);
    }

    // Arpeggio / melody notes
    for (let step = 0; step < 8; step++) {
      const nt = startTime + step * (beatDur / 2);
      if (nt >= duration) break;
      const noteFreq = preset.arp[(step + bar * 2) % preset.arp.length];
      const osc = ctx.createOscillator();
      osc.type = preset.leadWave;
      osc.frequency.setValueAtTime(noteFreq, nt);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, nt);
      env.gain.linearRampToValueAtTime(0.28, nt + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, Math.min(duration, nt + beatDur * 0.65));
      osc.connect(env);
      env.connect(arpFilter);
      osc.start(nt);
      osc.stop(Math.min(duration, nt + beatDur * 0.7));
    }
  }

  const rendered = await ctx.startRendering();
  const wavBlob = encodeWav(rendered);
  const url = URL.createObjectURL(wavBlob);
  wavCache.set(presetKey, url);
  return url;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getAudioDurationFromFile(file: File): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    const url = URL.createObjectURL(file);
    audio.preload = 'metadata';
    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.removeAttribute('src');
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}
