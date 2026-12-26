export function EqualizerBars({
  playing = true,
  size = 'md',
  color,
}: {
  playing?: boolean;
  size?: 'sm' | 'md';
  color?: string;
}) {
  const height = size === 'sm' ? 14 : 18;
  const width = size === 'sm' ? 2.5 : 3;

  return (
    <span
      className="inline-flex items-end gap-[2.5px] shrink-0"
      style={{ height }}
      aria-hidden="true"
    >
      {[1, 2, 3, 4].map((idx) => (
        <span
          key={idx}
          className={playing ? `eq-bar-${idx}` : ''}
          style={{
            width,
            height: '100%',
            borderRadius: 9999,
            backgroundColor: color || 'var(--accent)',
            transformOrigin: 'bottom',
            transform: playing ? undefined : `scaleY(${[0.35, 0.65, 0.45, 0.55][idx - 1]})`,
          }}
        />
      ))}
    </span>
  );
}
