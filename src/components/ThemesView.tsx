import { Check, EyeOff, RotateCcw } from 'lucide-react';
import {
  ArtworkShape,
  EmblemStyle,
  RowDensity,
  ThemeConfig,
  VisualizerStyle,
} from '../types/music';
import { ACCENT_SWATCHES, THEME_PRESETS } from '../utils/defaults';
import { EmblemLogo } from './EmblemLogo';

interface ThemesViewProps {
  theme: ThemeConfig;
  activeAccent: string;
  hiddenCount: number;
  onChange: (next: ThemeConfig) => void;
  onOpenHiddenManager: () => void;
  onResetLibrary: () => void;
}

export function ThemesView({
  theme,
  activeAccent,
  hiddenCount,
  onChange,
  onOpenHiddenManager,
  onResetLibrary,
}: ThemesViewProps) {
  return (
    <div className="space-y-6 pb-8 animate-fade-in">
      <div>
        <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Themes & Customization
        </h2>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Personalize colors, emblem badges, artwork shapes, and visualizer style
        </p>
      </div>

      {/* Color Theme Presets */}
      <section className="space-y-3">
        <h3 className="text-sm font-medium text-[var(--text-secondary)]">Color Theme</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {THEME_PRESETS.map((preset) => {
            const isSelected = theme.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...theme,
                    presetId: preset.id,
                    customAccent: null,
                  })
                }
                className="text-left rounded-2xl p-4 border transition-all flex items-center gap-3.5 relative"
                style={{
                  backgroundColor: preset.bgSurface,
                  borderColor: isSelected ? preset.accent : 'var(--border-subtle)',
                  boxShadow: isSelected ? `0 0 0 1px ${preset.accent}` : undefined,
                }}
              >
                <div
                  className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center relative overflow-hidden border"
                  style={{
                    backgroundColor: preset.bgCanvas,
                    borderColor: preset.borderSubtle,
                  }}
                >
                  <div
                    className="w-6 h-6 rounded-lg"
                    style={{ backgroundColor: preset.accent }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="font-display font-semibold text-sm truncate"
                    style={{ color: preset.textPrimary }}
                  >
                    {preset.name}
                  </div>
                  <div
                    className="text-xs mt-0.5 truncate"
                    style={{ color: preset.textSecondary }}
                  >
                    {preset.subtitle}
                  </div>
                </div>
                {isSelected && (
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: preset.accent, color: preset.accentInk }}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Custom Accent Swatches */}
      <section
        className="rounded-3xl p-5 border space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Accent Color</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Override the active highlight color across tabs, badges, and controls
            </p>
          </div>
          {theme.customAccent && (
            <button
              type="button"
              onClick={() => onChange({ ...theme, customAccent: null })}
              className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {ACCENT_SWATCHES.map((hex) => {
            const active = activeAccent.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => onChange({ ...theme, customAccent: hex })}
                aria-label={`Set accent color ${hex}`}
                className="w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-105"
                style={{
                  backgroundColor: hex,
                  boxShadow: active ? `0 0 0 3px var(--bg-surface), 0 0 0 5px ${hex}` : undefined,
                }}
              >
                {active && <Check className="w-4 h-4 text-white stroke-[3]" />}
              </button>
            );
          })}
          <label
            className="w-10 h-10 rounded-full border-2 flex items-center justify-center cursor-pointer overflow-hidden text-xs font-medium"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
            title="Pick custom color"
          >
            +
            <input
              type="color"
              value={activeAccent}
              onChange={(e) => onChange({ ...theme, customAccent: e.target.value })}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {/* Emblem Logo Picker */}
      <section
        className="rounded-3xl p-5 border space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Header Emblem Badge</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Choose which metallic [SD] PLAYER badge displays in the header
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={theme.autoEmblemByTab}
              onChange={(e) => onChange({ ...theme, autoEmblemByTab: e.target.checked })}
              className="accent-[var(--accent)] w-4 h-4 rounded"
            />
            Match tab automatically
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {(
            [
              { id: 'cassette', label: 'Cassette Shield' },
              { id: 'dual-reel', label: 'Dual Reel' },
              { id: 'folder', label: 'Metal Folder' },
            ] as { id: EmblemStyle; label: string }[]
          ).map((item) => {
            const active = !theme.autoEmblemByTab && theme.emblemStyle === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...theme,
                    autoEmblemByTab: false,
                    emblemStyle: item.id,
                  })
                }
                className="rounded-2xl p-3 flex flex-col items-center gap-2 border transition-colors"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="h-14 flex items-center justify-center">
                  <EmblemLogo style={item.id} accent={activeAccent} size={46} />
                </div>
                <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Player & Layout Preferences */}
      <section
        className="rounded-3xl p-5 border grid grid-cols-1 sm:grid-cols-2 gap-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Artwork Shape */}
        <div className="space-y-2.5">
          <span className="text-sm font-semibold text-[var(--text-primary)] block">
            Artwork Shape
          </span>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-elevated)]">
            {(['rounded', 'circle', 'sharp'] as ArtworkShape[]).map((shape) => {
              const active = theme.artworkShape === shape;
              return (
                <button
                  key={shape}
                  type="button"
                  onClick={() => onChange({ ...theme, artworkShape: shape })}
                  className="flex-1 min-h-[36px] rounded-lg text-xs font-medium capitalize transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                  }}
                >
                  {shape}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visualizer Style */}
        <div className="space-y-2.5">
          <span className="text-sm font-semibold text-[var(--text-primary)] block">
            Visualizer Style
          </span>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-elevated)]">
            {(['bars', 'mirror', 'wave'] as VisualizerStyle[]).map((style) => {
              const active = theme.visualizerStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => onChange({ ...theme, visualizerStyle: style })}
                  className="flex-1 min-h-[36px] rounded-lg text-xs font-medium capitalize transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                  }}
                >
                  {style}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row Density */}
        <div className="space-y-2.5">
          <span className="text-sm font-semibold text-[var(--text-primary)] block">
            Track Row Density
          </span>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-elevated)]">
            {(['comfortable', 'compact'] as RowDensity[]).map((density) => {
              const active = theme.rowDensity === density;
              return (
                <button
                  key={density}
                  type="button"
                  onClick={() => onChange({ ...theme, rowDensity: density })}
                  className="flex-1 min-h-[36px] rounded-lg text-xs font-medium capitalize transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                  }}
                >
                  {density}
                </button>
              );
            })}
          </div>
        </div>

        {/* Now Playing Ambient Blur */}
        <div className="flex items-center justify-between gap-4 pt-1">
          <div>
            <span className="text-sm font-semibold text-[var(--text-primary)] block">
              Ambient Backdrop Glow
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              Soft accent glow behind the Now Playing screen
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={theme.blurNowPlayingBg}
            onClick={() => onChange({ ...theme, blurNowPlayingBg: !theme.blurNowPlayingBg })}
            className="w-12 h-7 rounded-full p-0.5 transition-colors shrink-0"
            style={{
              backgroundColor: theme.blurNowPlayingBg ? 'var(--accent)' : 'var(--bg-elevated)',
            }}
          >
            <span
              className="block w-6 h-6 rounded-full bg-white shadow transition-transform"
              style={{
                transform: theme.blurNowPlayingBg ? 'translateX(20px)' : 'translateX(0)',
              }}
            />
          </button>
        </div>
      </section>

      {/* Library Utilities */}
      <section className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOpenHiddenManager}
          className="min-h-[44px] px-4 rounded-xl border text-sm font-medium flex items-center gap-2 transition-colors"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <EyeOff className="w-4 h-4 text-[var(--text-secondary)]" />
          Filtered Out Tracks ({hiddenCount})
        </button>

        <button
          type="button"
          onClick={onResetLibrary}
          className="min-h-[44px] px-4 rounded-xl border text-sm font-medium flex items-center gap-2 transition-colors"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <RotateCcw className="w-4 h-4" />
          Clear Library
        </button>
      </section>
    </div>
  );
}
