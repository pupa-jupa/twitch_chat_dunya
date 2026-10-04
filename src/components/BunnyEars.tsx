/**
 * BunnyEarsSvg — cute kawaii bunny ears SVG component.
 * Pure vector, transparent background, scales cleanly at any size.
 * Left-facing by default; mirror with CSS transform: scaleX(-1) for right side.
 */
export function BunnyEarsSvg({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 80 90"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {/* Drop shadow filter */}
      <defs>
        <filter id="ear-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="rgba(0,0,0,0.18)" />
        </filter>
      </defs>

      {/* ── Left ear (outer white shape) ── */}
      <ellipse
        cx="24" cy="40" rx="13" ry="36"
        transform="rotate(-14 24 40)"
        fill="#f5f5f5"
        filter="url(#ear-shadow)"
      />
      {/* Left ear inner pink */}
      <ellipse
        cx="24" cy="42" rx="7" ry="26"
        transform="rotate(-14 24 42)"
        fill="#ffb6c9"
        opacity="0.88"
      />

      {/* ── Right ear (outer white shape) ── */}
      <ellipse
        cx="56" cy="38" rx="13" ry="36"
        transform="rotate(14 56 38)"
        fill="#f5f5f5"
        filter="url(#ear-shadow)"
      />
      {/* Right ear inner pink */}
      <ellipse
        cx="56" cy="40" rx="7" ry="26"
        transform="rotate(14 56 40)"
        fill="#ffb6c9"
        opacity="0.88"
      />
    </svg>
  );
}
