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

export function VisualizerCanvas({
  isPlaying,
  style,
  accent,
  accentSoft,
  height = 128,
  className = '',
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const freqBuffer = new Uint8Array(new ArrayBuffer(128));
    const waveBuffer = new Uint8Array(new ArrayBuffer(128));
    let phase = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(10, Math.floor(rect.width * dpr));
      canvas.height = Math.max(10, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w < 4 || h < 4) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      ctx.clearRect(0, 0, w, h);

      phase += 0.04;
      const hasReal = isPlaying && audioEngine.analyser && audioEngine.getFrequencyData(freqBuffer);
      const hasWave = isPlaying && audioEngine.analyser && audioEngine.getTimeDomainData(waveBuffer);

      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, accent);
      grad.addColorStop(1, accentSoft);

      if (style === 'wave') {
        ctx.beginPath();
        const slices = 64;
        const step = w / (slices - 1);
        for (let i = 0; i < slices; i++) {
          let val = 0;
          if (hasWave) {
            const idx = Math.floor((i / slices) * waveBuffer.length);
            val = (waveBuffer[idx] - 128) / 128;
          } else if (isPlaying) {
            val = Math.sin(phase * 1.8 + i * 0.25) * 0.35;
          } else {
            val = Math.sin(phase * 0.6 + i * 0.22) * 0.06;
          }
          const x = i * step;
          const y = h / 2 + val * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Subtle shadow line
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        const gap = 4;
        const maxBarsFit = Math.max(1, Math.floor((w + gap) / (gap + 2)));
        const barCount = Math.min(48, maxBarsFit, Math.max(1, Math.floor(w / 10)));
        const barWidth = Math.max(1, (w - gap * (barCount - 1)) / barCount);
        const topRadius = Math.max(0, Math.min(4, barWidth / 2));
        const bottomRadius = Math.max(0, Math.min(2, barWidth / 2));

        ctx.fillStyle = grad;
        for (let i = 0; i < barCount; i++) {
          let norm = 0.08;
          if (hasReal) {
            const bin = Math.floor((i / barCount) * (freqBuffer.length * 0.78));
            norm = Math.max(0.06, freqBuffer[bin] / 255);
          } else if (isPlaying) {
            norm =
              0.18 +
              0.42 *
                Math.abs(Math.sin(phase * 1.4 + i * 0.35)) *
                (0.65 + 0.35 * Math.cos(phase + i * 0.12));
          } else {
            norm = 0.06 + 0.05 * Math.abs(Math.sin(phase * 0.5 + i * 0.3));
          }

          const x = i * (barWidth + gap);
          if (style === 'mirror') {
            const barH = Math.max(4, norm * h * 0.9);
            const y = (h - barH) / 2;
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barH, topRadius);
            ctx.fill();
          } else {
            const barH = Math.max(4, norm * h * 0.92);
            ctx.beginPath();
            ctx.roundRect(x, h - barH, barWidth, barH, [topRadius, topRadius, bottomRadius, bottomRadius]);
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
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
