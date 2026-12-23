// Bespoke specimen-style category picker for the Fig gallery. Each kind gets
// its own miniature hairline mathematical glyph (matching Fig's vector craft)
// and live count, replacing a generic segmented dashboard toggle.
import { cn } from '@/lib/utils';

function KindGlyph({ id, active }) {
  const base = 'size-[18px] shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]';

  switch (id) {
    case 'all':
      // Four specimen index squares around a subtle diamond aperture.
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn(base, active ? 'scale-105' : 'group-hover:scale-105')}>
          <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.5" />
          <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.5" opacity="0.65" />
          <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.5" opacity="0.65" />
          <circle cx="17.25" cy="17.25" r="3.25" />
        </svg>
      );

    case 'shape':
      // Isometric extruded geometric prism standing out of a plane.
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn(base, 'group-hover:rotate-12', active && 'fig-glyph-sway')}>
          <polygon points="12,3 20,7.5 12,12 4,7.5" />
          <polyline points="4,7.5 4,16.5 12,21 20,16.5 20,7.5" />
          <line x1="12" y1="12" x2="12" y2="21" opacity="0.7" />
        </svg>
      );

    case 'orbit':
      // Tilted Keplerian ellipse, central star, and orbiting planet dot.
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" aria-hidden="true" className={cn(base, 'group-hover:rotate-[18deg]', active && 'fig-glyph-spin-slow')}>
          <ellipse cx="12" cy="12" rx="9.5" ry="4.6" transform="rotate(-26 12 12)" opacity="0.7" />
          <ellipse cx="12" cy="12" rx="9.5" ry="4.6" transform="rotate(34 12 12)" strokeDasharray="1.5 2.5" opacity="0.4" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
          <circle cx="19.6" cy="8.3" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'particle':
      // Miniature golden-angle spiral cluster of varying-size particles.
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" className={cn(base, 'group-hover:rotate-45', active && 'fig-glyph-spin-slow')}>
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="15.4" cy="9.7" r="1.45" opacity="0.9" />
          <circle cx="8.9" cy="9.1" r="1.25" opacity="0.82" />
          <circle cx="8.4" cy="14.9" r="1.4" opacity="0.88" />
          <circle cx="15.2" cy="15.8" r="1.15" opacity="0.76" />
          <circle cx="12.6" cy="5.1" r="1.1" opacity="0.68" />
          <circle cx="19.1" cy="12.6" r="1.05" opacity="0.62" />
          <circle cx="5.2" cy="12.1" r="1.0" opacity="0.58" />
          <circle cx="11.4" cy="19.1" r="0.95" opacity="0.55" />
        </svg>
      );

    case 'solid':
      // Three stacked isometric contour terraces / plates.
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn(base, 'group-hover:-translate-y-0.5')}>
          <polygon points="12,3.5 20.5,8 12,12.5 3.5,8" />
          <polyline points="3.5,12 12,16.5 20.5,12" opacity="0.72" />
          <polyline points="3.5,16 12,20.5 20.5,16" opacity="0.45" />
        </svg>
      );

    default:
      // Harmonic Lissajous figure-8 curve with subtle pen dot.
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn(base, 'group-hover:scale-110')}>
          <path d="M4 12C4 7.8 8.2 7.2 12 12C15.8 16.8 20 16.2 20 12C20 7.8 15.8 7.2 12 12C8.2 16.8 4 16.2 4 12Z" />
          <circle cx="19.8" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function KindPicker({ kinds, value, counts, onChange }) {
  return (
    <div
      role="tablist"
      aria-label="Filter collection by diagram kind"
      className="flex flex-wrap items-center gap-2"
    >
      {kinds.map(([id, label]) => {
        const active = value === id;
        const count = counts[id] ?? 0;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={cn(
              'group relative inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-brand/60',
              active
                ? 'border-brand/55 bg-[#0e1011] text-white shadow-[0_0_24px_-8px_rgba(211,23,177,0.55)]'
                : 'border-white/[0.08] bg-white/[0.02] text-[#a0a6ae] hover:border-white/20 hover:bg-white/[0.045] hover:text-white',
            )}
          >
            <span
              className={cn(
                'flex items-center justify-center transition-colors duration-300',
                active ? 'text-brand' : 'text-[#6c737c] group-hover:text-brand/85',
              )}
            >
              <KindGlyph id={id} active={active} />
            </span>
            <span className="tracking-[-0.01em]">{label}</span>
            <span
              className={cn(
                'font-mono text-[11px] tabular-nums transition-colors duration-300',
                active ? 'text-brand/90' : 'text-white/30 group-hover:text-white/55',
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
