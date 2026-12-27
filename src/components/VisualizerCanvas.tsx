import { useEffect, useRef } from 'react';
import { VisualizerStyle } from '../types/music';
import { audioEngine } from '../utils/audioEngine';

interface VisualizerCanvasProps {
  isPlaying: boolean;
  style: VisualizerStyle;
  accent: string;
  accentSoft: string;
  height?: number;
  className?: string;
}

interface Spark {
  angle: number;
  dist: number;
  speed: number;
  size: number;
  alpha: number;
}

function withAlpha(color: string, alphaHex: string): string {
  if (/^#[0-9a-f]{8}$/i.test(color)) return color.slice(0, 7) + alphaHex;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color + alphaHex;
  return color;
}

export function VisualizerCanvas({
  isPlaying,
  style,
  accent,
  accentSoft,
  height = 128,
  className = '',
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Float32Array>(new Float32Array(64));
  const peaksRef = useRef<Float32Array>(new Float32Array(64));
  const sparksRef = useRef<Spark[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (sparksRef.current.length === 0) {
      for (let i = 0; i < 24; i++) {
        sparksRef.current.push({
          angle: Math.random() * Math.PI * 2,
          dist: 0.3 + Math.random() * 0.7,
          speed: 0.004 + Math.random() * 0.009,
          size: 1.2 + Math.random() * 2.2,
          alpha: 0.35 + Math.random() * 0.55,
        });
      }
    }

    let rafId = 0;
    const freqBuffer = new Uint8Array(new ArrayBuffer(128));
    const waveBuffer = new Uint8Array(new ArrayBuffer(128));
    const smoothed = smoothedRef.current;
    const peaks = peaksRef.current;
    let phase = 0;

    const sizeRef = { w: 0, h: 0 };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      sizeRef.w = rect.width;
      sizeRef.h = rect.height;
      canvas.width = Math.max(10, Math.floor(rect.width * dpr));
      canvas.height = Math.max(10, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = () => {
      const w = sizeRef.w;
      const h = sizeRef.h;
      if (w < 4 || h < 4) {
        if (isPlaying) rafId = requestAnimationFrame(draw);
        return;
      }
      ctx.clearRect(0, 0, w, h);

      phase += isPlaying ? 0.036 : 0;
      const hasReal = isPlaying && audioEngine.analyser && audioEngine.getFrequencyData(freqBuffer);
      const hasWave = isPlaying && audioEngine.analyser && audioEngine.getTimeDomainData(waveBuffer);

      // Compute average bass energy for glow pulses
      let bassEnergy = 0.08;
      if (hasReal) {
        let sum = 0;
        for (let i = 0; i < 8; i++) sum += freqBuffer[i];
        bassEnergy = Math.min(1, sum / (8 * 255));
      } else if (isPlaying) {
        bassEnergy = 0.35 + 0.2 * Math.sin(phase * 2.1);
      }

      if (style === 'aurora') {
        // Multi-layered glowing silk aurora ribbons + floating energy orbs
        const midY = h * 0.54;
        const points = 38;

        // Soft pulsing energy aura in center
        const aura = ctx.createRadialGradient(w * 0.5, midY, 2, w * 0.5, midY, Math.max(w, h) * 0.48);
        aura.addColorStop(0, withAlpha(accent, Math.round((0.18 + bassEnergy * 0.24) * 255).toString(16).padStart(2, '0')));
        aura.addColorStop(0.55, withAlpha(accentSoft, '18'));
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, w, h);

        const layers = [
          { amp: 0.42, freq: 1.0, offset: 0, colorA: accent, colorB: accentSoft, alpha: 0.9, fillAlpha: 0.26, lw: 2.5 },
          { amp: 0.32, freq: 1.45, offset: 1.8, colorA: accentSoft, colorB: '#ffffff', alpha: 0.72, fillAlpha: 0.14, lw: 1.8 },
          { amp: 0.24, freq: 0.78, offset: 3.4, colorA: '#ffffff', colorB: accent, alpha: 0.45, fillAlpha: 0.08, lw: 1.2 },
        ];

        layers.forEach((layer, li) => {
          const xs: number[] = [];
          const ys: number[] = [];
          for (let i = 0; i <= points; i++) {
            const t = i / points;
            const env = Math.sin(t * Math.PI); // taper smoothly at edges
            let energy = 0.1;
            if (hasReal) {
              const bin = Math.floor(t * (freqBuffer.length * 0.65));
              const raw = freqBuffer[bin] / 255;
              const idx = Math.min(63, i);
              smoothed[idx] = smoothed[idx] * 0.72 + raw * 0.28;
              energy = Math.max(0.06, smoothed[idx]);
            } else if (isPlaying) {
              energy = 0.26 + 0.38 * Math.abs(Math.sin(phase * 1.3 + t * 5.2 + layer.offset));
            } else {
              energy = 0.12 + 0.08 * Math.sin(t * Math.PI * 3 + layer.offset);
            }
            const wave = Math.sin(t * Math.PI * 2 * layer.freq * 2 + phase * (1.2 + li * 0.35) + layer.offset);
            xs.push(t * w);
            ys.push(midY + wave * energy * h * layer.amp * env);
          }

          // Smooth ribbon fill down to baseline
          const grad = ctx.createLinearGradient(0, 0, w, 0);
          grad.addColorStop(0, withAlpha(layer.colorA, '00'));
          grad.addColorStop(0.2, layer.colorA);
          grad.addColorStop(0.5, layer.colorB);
          grad.addColorStop(0.8, layer.colorA);
          grad.addColorStop(1, withAlpha(layer.colorA, '00'));

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i < xs.length; i++) {
            const xc = (xs[i - 1] + xs[i]) / 2;
            const yc = (ys[i - 1] + ys[i]) / 2;
            ctx.quadraticCurveTo(xs[i - 1], ys[i - 1], xc, yc);
          }
          ctx.lineTo(xs[xs.length - 1], ys[ys.length - 1]);
          ctx.strokeStyle = grad;
          ctx.lineCap = 'round';
          // Fast GPU-friendly glow pass (avoids slow software shadowBlur in iframes)
          if (isPlaying) {
            ctx.globalAlpha = layer.alpha * 0.28;
            ctx.lineWidth = layer.lw + 5;
            ctx.stroke();
          }
          ctx.globalAlpha = layer.alpha;
          ctx.lineWidth = layer.lw;
          ctx.stroke();

          // Soft mirror shadow fill
          ctx.lineTo(w, midY);
          ctx.lineTo(0, midY);
          ctx.closePath();
          ctx.globalAlpha = layer.fillAlpha;
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.restore();
        });

        // Floating reactive star beads
        const beadCount = 12;
        for (let i = 0; i < beadCount; i++) {
          const t = (i + 0.5) / beadCount;
          const bx = t * w;
          const bin = Math.floor(t * (freqBuffer.length * 0.6));
          const energy = hasReal ? freqBuffer[bin] / 255 : isPlaying ? 0.35 + 0.3 * Math.sin(phase * 1.9 + i) : 0.08;
          const by = midY - Math.sin(t * Math.PI) * (energy * h * 0.38 + 6 + Math.sin(phase * 2 + i * 1.4) * 5);
          ctx.beginPath();
          ctx.arc(bx, by, 1.5 + energy * 2.8, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 === 0 ? '#ffffff' : accentSoft;
          ctx.globalAlpha = Math.min(0.95, 0.3 + energy * 0.65);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (style === 'orbital') {
        // Unique circular vinyl-halo spectrum with orbiting spark particles
        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * (0.23 + bassEnergy * 0.05);
        const maxBar = Math.min(w, h) * 0.24;
        const count = 48;

        // Inner pulsing core halo
        const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseR * 1.15);
        coreGrad.addColorStop(0, withAlpha(accentSoft, '66'));
        coreGrad.addColorStop(0.6, withAlpha(accent, '24'));
        coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 1.15, 0, Math.PI * 2);
        ctx.fill();

        // Crisp glowing ring
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Radial spectrum rays
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + phase * 0.28;
          let raw = 0.08;
          if (hasReal) {
            const bin = Math.floor(((i < count / 2 ? i : count - i) / (count / 2)) * (freqBuffer.length * 0.65));
            raw = freqBuffer[bin] / 255;
          } else if (isPlaying) {
            raw = 0.24 + 0.55 * Math.abs(Math.sin(phase * 1.6 + i * 0.32));
          } else {
            raw = 0.1 + 0.06 * Math.abs(Math.sin(i * 0.5));
          }
          smoothed[i] = smoothed[i] * 0.7 + raw * 0.3;
          const barLen = Math.max(4, smoothed[i] * maxBar);
          const x1 = cx + Math.cos(angle) * (baseR + 2);
          const y1 = cy + Math.sin(angle) * (baseR + 2);
          const x2 = cx + Math.cos(angle) * (baseR + 2 + barLen);
          const y2 = cy + Math.sin(angle) * (baseR + 2 + barLen);

          const rayGrad = ctx.createLinearGradient(x1, y1, x2, y2);
          rayGrad.addColorStop(0, accent);
          rayGrad.addColorStop(0.7, accentSoft);
          rayGrad.addColorStop(1, '#ffffff');
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = rayGrad;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        // Orbiting spark particles
        for (const sp of sparksRef.current) {
          if (isPlaying) sp.angle += sp.speed * (0.8 + bassEnergy * 1.8);
          const r = baseR + 10 + sp.dist * maxBar * (0.65 + bassEnergy * 0.6);
          const sx = cx + Math.cos(sp.angle) * r;
          const sy = cy + Math.sin(sp.angle) * r;
          ctx.beginPath();
          ctx.arc(sx, sy, sp.size * (0.75 + bassEnergy * 0.5), 0, Math.PI * 2);
          ctx.fillStyle = sp.dist > 0.6 ? '#ffffff' : accentSoft;
          ctx.globalAlpha = isPlaying ? sp.alpha : sp.alpha * 0.35;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (style === 'wave') {
        const midY = h / 2;
        const traces = [
          { alpha: 0.95, lw: 2.8, phaseOff: 0, color: '#ffffff' },
          { alpha: 0.72, lw: 2.2, phaseOff: 1.4, color: accentSoft },
          { alpha: 0.52, lw: 1.8, phaseOff: 2.8, color: accent },
        ];
        traces.forEach((tr) => {
          ctx.save();
          ctx.beginPath();
          const slices = 72;
          const step = w / (slices - 1);
          for (let i = 0; i < slices; i++) {
            const t = i / (slices - 1);
            const env = Math.sin(t * Math.PI);
            let val = 0;
            if (hasWave) {
              const idx = Math.floor(t * (waveBuffer.length - 1));
              val = ((waveBuffer[idx] - 128) / 128) * 1.15;
            } else if (isPlaying) {
              val = Math.sin(phase * 2.2 + i * 0.22 + tr.phaseOff) * 0.38;
            } else {
              val = Math.sin(i * 0.18 + tr.phaseOff) * 0.08;
            }
            const x = i * step;
            const y = midY + val * (h * 0.44) * (0.4 + env * 0.6);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = tr.color;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (isPlaying) {
            ctx.globalAlpha = tr.alpha * 0.26;
            ctx.lineWidth = tr.lw + 4.5;
            ctx.stroke();
          }
          ctx.globalAlpha = tr.alpha;
          ctx.lineWidth = tr.lw;
          ctx.stroke();
          ctx.restore();
        });
      } else if (style === 'mirror') {
        const gap = 3.5;
        const maxBarsFit = Math.max(1, Math.floor((w + gap) / (gap + 3)));
        const barCount = Math.min(44, maxBarsFit, Math.max(1, Math.floor(w / 8)));
        const barWidth = Math.max(2, (w - gap * (barCount - 1)) / barCount);

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, accentSoft);
        grad.addColorStop(0.5, accent);
        grad.addColorStop(0.72, accentSoft);
        grad.addColorStop(1, '#ffffff');

        ctx.fillStyle = grad;
        for (let i = 0; i < barCount; i++) {
          const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2 || 1);
          const bin = Math.floor(distFromCenter * (freqBuffer.length * 0.68));
          let raw = 0.08;
          if (hasReal) {
            raw = Math.max(0.06, freqBuffer[bin] / 255);
          } else if (isPlaying) {
            raw = 0.22 + 0.56 * Math.abs(Math.sin(phase * 1.6 + distFromCenter * 4.5));
          } else {
            raw = 0.08 + 0.08 * (1 - distFromCenter);
          }
          smoothed[i] = smoothed[i] * 0.68 + raw * 0.32;
          const barH = Math.max(6, smoothed[i] * h * 0.88);
          const x = i * (barWidth + gap);
          const y = (h - barH) / 2;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
          ctx.fill();
        }
      } else {
        // Upgraded Prism Bars: multi-stop gradient, falling peak-hold caps, soft floor reflection!
        const gap = 4;
        const maxBarsFit = Math.max(1, Math.floor((w + gap) / (gap + 3)));
        const barCount = Math.min(42, maxBarsFit, Math.max(1, Math.floor(w / 9)));
        const barWidth = Math.max(2, (w - gap * (barCount - 1)) / barCount);
        const floorY = h * 0.78;
        const maxBarH = floorY - 8;

        const barGrad = ctx.createLinearGradient(0, floorY, 0, 4);
        barGrad.addColorStop(0, accent);
        barGrad.addColorStop(0.65, accentSoft);
        barGrad.addColorStop(1, '#ffffff');

        for (let i = 0; i < barCount; i++) {
          let raw = 0.06;
          if (hasReal) {
            const bin = Math.floor((i / barCount) * (freqBuffer.length * 0.75));
            raw = Math.max(0.05, freqBuffer[bin] / 255);
          } else if (isPlaying) {
            raw =
              0.2 +
              0.48 *
                Math.abs(Math.sin(phase * 1.5 + i * 0.34)) *
                (0.65 + 0.35 * Math.cos(phase + i * 0.14));
          } else {
            raw = 0.06 + 0.07 * Math.abs(Math.sin(i * 0.38));
          }

          smoothed[i] = smoothed[i] * 0.68 + raw * 0.32;
          if (smoothed[i] >= peaks[i]) {
            peaks[i] = smoothed[i];
          } else {
            peaks[i] = Math.max(smoothed[i], peaks[i] - 0.012);
          }

          const barH = Math.max(4, smoothed[i] * maxBarH);
          const peakY = floorY - Math.max(6, peaks[i] * maxBarH) - 4;
          const x = i * (barWidth + gap);

          // Main bar
          ctx.fillStyle = barGrad;
          ctx.beginPath();
          ctx.roundRect(x, floorY - barH, barWidth, barH, [barWidth / 2, barWidth / 2, 2, 2]);
          ctx.fill();

          // Glowing floating peak-hold cap
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.roundRect(x, Math.max(2, peakY), barWidth, 2.5, 1.5);
          ctx.fill();

          // Subtle floor mirror reflection
          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.18;
          const reflH = Math.min(h - floorY - 2, barH * 0.28);
          ctx.beginPath();
          ctx.roundRect(x, floorY + 2, barWidth, Math.max(2, reflH), [1, 1, 2, 2]);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [isPlaying, style, accent, accentSoft]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height, width: '100%' }}
      className={`block ${className}`}
      aria-label="Live audio spectrum visualizer"
    />
  );
}
