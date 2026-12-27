import { AudioChannelMode, EQSettings } from '../types/music';
import { EQ_FREQUENCIES } from './defaults';

/**
 * Real Web Audio API graph attached to a singleton HTMLAudioElement.
 * Pipeline: audio -> source -> preamp -> 10 BiquadFilters -> bassShelf -> trebleShelf -> panner -> channelMatrix -> limiter -> analyser -> destination
 */
class AudioEngine {
  public audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private preamp: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassShelf: BiquadFilterNode | null = null;
  private trebleShelf: BiquadFilterNode | null = null;
  private panner: StereoPannerNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private gainLL: GainNode | null = null;
  private gainLR: GainNode | null = null;
  private gainRL: GainNode | null = null;
  private gainRR: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  public analyser: AnalyserNode | null = null;
  private initialized = false;
  private currentEQ: EQSettings | null = null;
  private currentChannel: AudioChannelMode = 'stereo';

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.crossOrigin = 'anonymous';
  }

  public ensureInitialized(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.source = this.ctx.createMediaElementSource(this.audio);

      this.preamp = this.ctx.createGain();
      this.preamp.gain.value = 1;

      this.filters = EQ_FREQUENCIES.map((freq, index) => {
        const filter = this.ctx!.createBiquadFilter();
        if (index === 0) {
          filter.type = 'lowshelf';
        } else if (index === EQ_FREQUENCIES.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
          filter.Q.value = 1.4;
        }
        filter.frequency.value = freq;
        filter.gain.value = 0;
        return filter;
      });

      this.bassShelf = this.ctx.createBiquadFilter();
      this.bassShelf.type = 'lowshelf';
      this.bassShelf.frequency.value = 90;
      this.bassShelf.gain.value = 0;

      this.trebleShelf = this.ctx.createBiquadFilter();
      this.trebleShelf.type = 'highshelf';
      this.trebleShelf.frequency.value = 6500;
      this.trebleShelf.gain.value = 0;

      this.panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

      // Transparent soft limiter prevents clipping/crackling when EQ boosts bass or preamp
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.5;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.15;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.80;

      this.splitter = this.ctx.createChannelSplitter(2);
      this.merger = this.ctx.createChannelMerger(2);
      this.gainLL = this.ctx.createGain();
      this.gainLR = this.ctx.createGain();
      this.gainRL = this.ctx.createGain();
      this.gainRR = this.ctx.createGain();

      // Connect chain
      let node: AudioNode = this.source;
      node.connect(this.preamp);
      node = this.preamp;

      for (const f of this.filters) {
        node.connect(f);
        node = f;
      }

      node.connect(this.bassShelf);
      this.bassShelf.connect(this.trebleShelf);

      if (this.panner) {
        this.trebleShelf.connect(this.panner);
        this.panner.connect(this.splitter);
      } else {
        this.trebleShelf.connect(this.splitter);
      }

      // Channel routing matrix (Stereo / Mono / Swap / Left / Right)
      this.splitter.connect(this.gainLL, 0);
      this.splitter.connect(this.gainLR, 0);
      this.splitter.connect(this.gainRL, 1);
      this.splitter.connect(this.gainRR, 1);
      this.gainLL.connect(this.merger, 0, 0);
      this.gainRL.connect(this.merger, 0, 0);
      this.gainLR.connect(this.merger, 0, 1);
      this.gainRR.connect(this.merger, 0, 1);
      this.merger.connect(this.limiter);
      this.limiter.connect(this.analyser);

      this.analyser.connect(this.ctx.destination);
      this.initialized = true;

      this.applyChannelMode(this.currentChannel);
      if (this.currentEQ) {
        this.applyEQ(this.currentEQ);
      }
    } catch {
      // Fallback: audio still plays through standard HTMLAudioElement
    }
  }

  public applyChannelMode(mode: AudioChannelMode): void {
    this.currentChannel = mode;
    if (!this.ctx || !this.gainLL || !this.gainLR || !this.gainRL || !this.gainRR) return;
    const now = this.ctx.currentTime;
    let ll = 1, lr = 0, rl = 0, rr = 1;
    if (mode === 'mono') {
      ll = 0.5; lr = 0.5; rl = 0.5; rr = 0.5;
    } else if (mode === 'swap') {
      ll = 0; lr = 1; rl = 1; rr = 0;
    } else if (mode === 'left') {
      ll = 1; lr = 1; rl = 0; rr = 0;
    } else if (mode === 'right') {
      ll = 0; lr = 0; rl = 1; rr = 1;
    }
    this.gainLL.gain.setTargetAtTime(ll, now, 0.02);
    this.gainLR.gain.setTargetAtTime(lr, now, 0.02);
    this.gainRL.gain.setTargetAtTime(rl, now, 0.02);
    this.gainRR.gain.setTargetAtTime(rr, now, 0.02);
  }

  public async exportRingtoneWav(
    sourceBlob: Blob,
    startSec: number,
    lengthSec: number
  ): Promise<Blob> {
    const arrayBuf = await sourceBlob.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const decodeCtx = new AudioCtx();
    try {
      const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
      const safeStart = Math.max(0, Math.min(decoded.duration - 0.5, startSec));
      const safeLen = Math.max(1, Math.min(30, lengthSec, decoded.duration - safeStart));
      const sr = decoded.sampleRate;
      const startFrame = Math.floor(safeStart * sr);
      const frameCount = Math.floor(safeLen * sr);
      const numCh = Math.min(2, decoded.numberOfChannels);
      const fadeSamples = Math.min(Math.floor(0.18 * sr), Math.floor(frameCount / 4));

      const dataSize = frameCount * numCh * 2;
      const buffer = new ArrayBuffer(44 + dataSize);
      const view = new DataView(buffer);
      const writeStr = (off: number, s: string) => {
        for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, numCh, true);
      view.setUint32(24, sr, true);
      view.setUint32(28, sr * numCh * 2, true);
      view.setUint16(32, numCh * 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);

      const channels = Array.from({ length: numCh }, (_, c) => decoded.getChannelData(c));
      let pos = 44;
      for (let i = 0; i < frameCount; i++) {
        let env = 1;
        if (fadeSamples > 0 && i < fadeSamples) env = i / fadeSamples;
        else if (fadeSamples > 0 && i >= frameCount - fadeSamples) {
          env = (frameCount - i) / fadeSamples;
        }
        for (let c = 0; c < numCh; c++) {
          const sample = Math.max(-1, Math.min(1, channels[c][startFrame + i] * env));
          view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
          pos += 2;
        }
      }
      return new Blob([buffer], { type: 'audio/wav' });
    } finally {
      decodeCtx.close().catch(() => {});
    }
  }

  public applyEQ(settings: EQSettings): void {
    this.currentEQ = settings;
    if (!this.initialized || !this.ctx || !this.preamp || !this.bassShelf || !this.trebleShelf) {
      return;
    }

    const now = this.ctx.currentTime;
    const isOn = settings.enabled && settings.presetName !== 'Normal';

    // Convert dB preamp to linear gain cleanly
    const preampDb = isOn ? settings.preamp : 0;
    const preampGain = Math.pow(10, preampDb / 20);
    this.preamp.gain.cancelScheduledValues(now);
    this.preamp.gain.setTargetAtTime(preampGain, now, 0.025);

    this.filters.forEach((filter, i) => {
      const targetGain = isOn ? (settings.bands[i] ?? 0) : 0;
      filter.gain.cancelScheduledValues(now);
      filter.gain.setTargetAtTime(targetGain, now, 0.025);
    });

    this.bassShelf.gain.cancelScheduledValues(now);
    this.bassShelf.gain.setTargetAtTime(isOn ? settings.bassBoost : 0, now, 0.025);
    this.trebleShelf.gain.cancelScheduledValues(now);
    this.trebleShelf.gain.setTargetAtTime(isOn ? settings.trebleBoost : 0, now, 0.025);

    if (this.panner) {
      this.panner.pan.cancelScheduledValues(now);
      this.panner.pan.setTargetAtTime(isOn ? settings.balance : 0, now, 0.025);
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }
}

export const audioEngine = new AudioEngine();
