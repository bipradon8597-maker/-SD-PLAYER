import { useEffect, useRef } from 'react';
import { RotateCcw, Power, Volume2 } from 'lucide-react';
import { EQSettings, VisualizerStyle } from '../types/music';
import { DEFAULT_EQ, EQ_LABELS, EQ_PRESETS } from '../utils/defaults';
import { VisualizerCanvas } from './VisualizerCanvas';

interface EqualizerViewProps {
  eq: EQSettings;
  onChange: (next: EQSettings) => void;
  isPlaying: boolean;
  visualizerStyle: VisualizerStyle;
  accent: string;
  accentSoft: string;
  onResetToast?: () => void;
}

function VerticalFader({
  value,
  label,
  disabled,
  onChange,
}: {
  value: number;
  label: string;
  disabled: boolean;
  onChange: (nextVal: number) => void;
}) {
  // Normalize -12..+12 to 0..100%
  const pct = ((value + 12) / 24) * 100;
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const handlePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    cleanupRef.current?.();
    const target = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // Ignore unsupported pointer capture
    }

    const updateFromClientY = (clientY: number) => {
      const rect = target.getBoundingClientRect();
      const rel = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const db = Math.round((rel * 24 - 12) * 2) / 2;
      onChange(db);
    };

    updateFromClientY(e.clientY);

    const onMove = (ev: PointerEvent) => updateFromClientY(ev.clientY);
    const cleanup = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', cleanup);
      target.removeEventListener('pointercancel', cleanup);
      try {
        if (target.hasPointerCapture(pointerId)) {
          target.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore
      }
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
    };
    cleanupRef.current = cleanup;
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', cleanup);
    target.addEventListener('pointercancel', cleanup);
  };

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <span
        className="text-[11px] font-mono-num"
        style={{ color: disabled ? 'var(--text-muted)' : value !== 0 ? 'var(--accent)' : 'var(--text-secondary)' }}
      >
        {value > 0 ? `+${value}` : value}
      </span>

      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label} Hz gain`}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={value}
        onPointerDown={handlePointer}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(Math.min(12, value + 1));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(Math.max(-12, value - 1));
          }
        }}
        className={`relative w-8 h-36 sm:h-44 flex items-center justify-center touch-none ${
          disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-ns-resize'
        }`}
      >
        {/* Rail */}
        <div
          className="w-1.5 h-full rounded-full relative overflow-hidden"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          {/* Zero center marker */}
          <div
            className="absolute left-0 right-0 h-[1.5px] opacity-40"
            style={{ top: '50%', backgroundColor: 'var(--text-secondary)' }}
          />
          {/* Fill from center to thumb */}
          <div
            className="absolute left-0 right-0 rounded-full transition-colors"
            style={{
              backgroundColor: 'var(--accent)',
              bottom: value >= 0 ? '50%' : `${pct}%`,
              top: value >= 0 ? `${100 - pct}%` : '50%',
            }}
          />
        </div>
        {/* Thumb */}
        <div
          className="w-5 h-5 rounded-full absolute shadow-md border-2 transition-transform"
          style={{
            bottom: `calc(${pct}% - 10px)`,
            backgroundColor: disabled ? 'var(--text-muted)' : 'var(--accent)',
            borderColor: 'var(--bg-surface)',
          }}
        />
      </div>

      <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">{label}</span>
    </div>
  );
}

export function EqualizerView({
  eq,
  onChange,
  isPlaying,
  visualizerStyle,
  accent,
  accentSoft,
  onResetToast,
}: EqualizerViewProps) {
  const applyPreset = (name: string) => {
    if (name === 'Normal') {
      onChange({
        ...DEFAULT_EQ,
        enabled: false,
        presetName: 'Normal',
      });
      return;
    }
    const p = EQ_PRESETS[name];
    if (!p) return;
    onChange({
      ...eq,
      enabled: true,
      presetName: name,
      bands: [...p.bands],
      bassBoost: p.bassBoost,
      trebleBoost: p.trebleBoost,
      preamp: 0,
      balance: 0,
    });
  };

  const handleBandChange = (idx: number, val: number) => {
    const bands = [...eq.bands];
    bands[idx] = val;
    onChange({
      ...eq,
      presetName: 'Custom',
      bands,
    });
  };

  const handleReset = () => {
    onChange({ ...DEFAULT_EQ, enabled: false, presetName: 'Normal' });
    onResetToast?.();
  };

  return (
    <div className="space-y-6 pb-8 animate-fade-in">
      {/* Header row with EQ Power & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Equalizer & Audio Effects
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            10-band studio graphic EQ with real-time frequency response
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[42px] px-4 rounded-full text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            type="button"
            onClick={() =>
              onChange(
                eq.enabled
                  ? { ...eq, enabled: false }
                  : {
                      ...eq,
                      enabled: true,
                      presetName: eq.presetName === 'Normal' ? 'Custom' : eq.presetName,
                    }
              )
            }
            className="min-h-[42px] px-4 rounded-full text-sm font-semibold flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
            style={{
              backgroundColor: eq.enabled ? 'var(--accent)' : 'var(--bg-elevated)',
              color: eq.enabled ? 'var(--accent-ink)' : 'var(--text-secondary)',
            }}
          >
            <Power className="w-4 h-4" />
            {eq.enabled ? 'EQ On' : 'EQ Off'}
          </button>
        </div>
      </div>

      {/* Live Spectrum Visualizer Card */}
      <div
        className="rounded-3xl p-4 sm:p-5 border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Live Output Spectrum
          </span>
          <span className="text-xs font-mono-num text-[var(--text-secondary)]">
            {eq.enabled && eq.presetName !== 'Normal' ? eq.presetName : 'Normal (Bypassed)'}
          </span>
        </div>
        <VisualizerCanvas
          isPlaying={isPlaying}
          style={visualizerStyle}
          accent={accent}
          accentSoft={accentSoft}
          height={108}
        />
      </div>

      {/* Presets Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-[var(--text-secondary)]">Presets</h3>
          <span className="text-xs font-mono-num text-[var(--text-muted)]">
            {eq.presetName}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.keys(EQ_PRESETS).map((name) => {
            const active =
              name === 'Normal'
                ? !eq.enabled || eq.presetName === 'Normal'
                : eq.enabled && eq.presetName === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => applyPreset(name)}
                className="min-h-[38px] px-4 rounded-full text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 10-Band Vertical Graphic Equalizer */}
      <div
        className="rounded-3xl p-4 sm:p-6 border overflow-x-auto no-scrollbar"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between mb-4 text-xs text-[var(--text-muted)]">
          <span>+12 dB</span>
          <span>
            {!eq.enabled || eq.presetName === 'Normal'
              ? 'Original File Audio (Normal — Bypassed)'
              : 'Hz Frequency Bands'}
          </span>
          <span>-12 dB</span>
        </div>
        <div className="grid grid-cols-10 gap-1 sm:gap-3 min-w-[320px]">
          {EQ_LABELS.map((label, i) => (
            <VerticalFader
              key={label}
              label={label}
              value={eq.enabled && eq.presetName !== 'Normal' ? (eq.bands[i] ?? 0) : 0}
              disabled={!eq.enabled}
              onChange={(val) => handleBandChange(i, val)}
            />
          ))}
        </div>
      </div>

      {/* Tone Shaping Controls */}
      <div
        aria-disabled={!eq.enabled}
        className={`rounded-3xl p-5 border grid grid-cols-1 sm:grid-cols-2 gap-6 transition-opacity ${
          !eq.enabled ? 'opacity-40 pointer-events-none select-none' : ''
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Bass Boost */}
        <label className={`space-y-2.5 block ${!eq.enabled ? 'cursor-not-allowed' : ''}`}>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[var(--text-primary)]">Bass Boost</span>
            <span
              className="font-mono-num text-xs"
              style={{ color: eq.enabled ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              +{eq.enabled && eq.presetName !== 'Normal' ? eq.bassBoost : 0} dB
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={0.5}
            disabled={!eq.enabled}
            value={eq.enabled && eq.presetName !== 'Normal' ? eq.bassBoost : 0}
            onChange={(e) =>
              onChange({ ...eq, bassBoost: parseFloat(e.target.value), presetName: 'Custom' })
            }
            className="sd-slider w-full"
            style={{
              background: eq.enabled
                ? `linear-gradient(to right, var(--accent) ${((eq.presetName !== 'Normal' ? eq.bassBoost : 0) / 12) * 100}%, var(--bg-elevated) ${((eq.presetName !== 'Normal' ? eq.bassBoost : 0) / 12) * 100}%)`
                : 'var(--bg-elevated)',
              height: 4,
              borderRadius: 9999,
            }}
          />
        </label>

        {/* Treble Clarity */}
        <label className={`space-y-2.5 block ${!eq.enabled ? 'cursor-not-allowed' : ''}`}>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[var(--text-primary)]">Treble Clarity</span>
            <span
              className="font-mono-num text-xs"
              style={{ color: eq.enabled ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              {(() => {
                const v = eq.enabled && eq.presetName !== 'Normal' ? eq.trebleBoost : 0;
                return `${v > 0 ? `+${v}` : v} dB`;
              })()}
            </span>
          </div>
          <input
            type="range"
            min={-6}
            max={12}
            step={0.5}
            disabled={!eq.enabled}
            value={eq.enabled && eq.presetName !== 'Normal' ? eq.trebleBoost : 0}
            onChange={(e) =>
              onChange({ ...eq, trebleBoost: parseFloat(e.target.value), presetName: 'Custom' })
            }
            className="sd-slider w-full"
            style={{
              background: eq.enabled
                ? `linear-gradient(to right, var(--accent) ${(((eq.presetName !== 'Normal' ? eq.trebleBoost : 0) + 6) / 18) * 100}%, var(--bg-elevated) ${(((eq.presetName !== 'Normal' ? eq.trebleBoost : 0) + 6) / 18) * 100}%)`
                : 'var(--bg-elevated)',
              height: 4,
              borderRadius: 9999,
            }}
          />
        </label>

        {/* Preamp */}
        <label className={`space-y-2.5 block ${!eq.enabled ? 'cursor-not-allowed' : ''}`}>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-[var(--text-secondary)]" />
              Preamp Gain
            </span>
            <span
              className="font-mono-num text-xs"
              style={{ color: eq.enabled ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              {(() => {
                const v = eq.enabled && eq.presetName !== 'Normal' ? eq.preamp : 0;
                return `${v > 0 ? `+${v}` : v} dB`;
              })()}
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={0.5}
            disabled={!eq.enabled}
            value={eq.enabled && eq.presetName !== 'Normal' ? eq.preamp : 0}
            onChange={(e) =>
              onChange({ ...eq, preamp: parseFloat(e.target.value), presetName: 'Custom' })
            }
            className="sd-slider w-full"
            style={{
              background: eq.enabled
                ? `linear-gradient(to right, var(--accent) ${(((eq.presetName !== 'Normal' ? eq.preamp : 0) + 12) / 24) * 100}%, var(--bg-elevated) ${(((eq.presetName !== 'Normal' ? eq.preamp : 0) + 12) / 24) * 100}%)`
                : 'var(--bg-elevated)',
              height: 4,
              borderRadius: 9999,
            }}
          />
        </label>

        {/* Stereo Balance */}
        <label className={`space-y-2.5 block ${!eq.enabled ? 'cursor-not-allowed' : ''}`}>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[var(--text-primary)]">Stereo Balance</span>
            <span
              className="font-mono-num text-xs"
              style={{ color: eq.enabled ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              {(() => {
                const b = eq.enabled && eq.presetName !== 'Normal' ? eq.balance : 0;
                return b === 0 ? 'Center' : b < 0 ? `L ${Math.round(Math.abs(b) * 100)}%` : `R ${Math.round(b * 100)}%`;
              })()}
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.05}
            disabled={!eq.enabled}
            value={eq.enabled && eq.presetName !== 'Normal' ? eq.balance : 0}
            onChange={(e) =>
              onChange({ ...eq, balance: parseFloat(e.target.value), presetName: 'Custom' })
            }
            className="sd-slider w-full"
            style={{
              background: eq.enabled
                ? `linear-gradient(to right, var(--accent) ${(((eq.presetName !== 'Normal' ? eq.balance : 0) + 1) / 2) * 100}%, var(--bg-elevated) ${(((eq.presetName !== 'Normal' ? eq.balance : 0) + 1) / 2) * 100}%)`
                : 'var(--bg-elevated)',
              height: 4,
              borderRadius: 9999,
            }}
          />
        </label>
      </div>
    </div>
  );
}
