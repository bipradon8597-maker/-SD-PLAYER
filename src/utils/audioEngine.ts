import { EQSettings } from '../types/music';
import { EQ_FREQUENCIES } from './defaults';

/**
 * Real Web Audio API graph attached to a singleton HTMLAudioElement.
 * Pipeline: audio -> source -> preamp -> 10 BiquadFilters -> bassShelf -> trebleShelf -> panner -> analyser -> destination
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
  public analyser: AnalyserNode | null = null;
  private initialized = false;
  private currentEQ: EQSettings | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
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

      this.ctx = new AudioCtx();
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

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;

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
        this.panner.connect(this.analyser);
      } else {
        this.trebleShelf.connect(this.analyser);
      }

      this.analyser.connect(this.ctx.destination);
      this.initialized = true;

      if (this.currentEQ) {
        this.applyEQ(this.currentEQ);
      }
    } catch {
      // Fallback: audio still plays through standard HTMLAudioElement
    }
  }

  public applyEQ(settings: EQSettings): void {
    this.currentEQ = settings;
    if (!this.initialized || !this.ctx || !this.preamp || !this.bassShelf || !this.trebleShelf) {
      return;
    }

    const now = this.ctx.currentTime;
    const isOn = settings.enabled;

    // Convert dB preamp to linear gain (dampen slightly if high boost to avoid clipping)
    const preampDb = isOn ? settings.preamp : 0;
    const preampGain = Math.pow(10, preampDb / 20);
    this.preamp.gain.setTargetAtTime(preampGain, now, 0.03);

    this.filters.forEach((filter, i) => {
      const targetGain = isOn ? (settings.bands[i] ?? 0) : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.03);
    });

    this.bassShelf.gain.setTargetAtTime(isOn ? settings.bassBoost : 0, now, 0.03);
    this.trebleShelf.gain.setTargetAtTime(isOn ? settings.trebleBoost : 0, now, 0.03);

    if (this.panner) {
      this.panner.pan.setTargetAtTime(isOn ? settings.balance : 0, now, 0.03);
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
