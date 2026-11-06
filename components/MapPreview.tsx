// A drawn "map" (grid + river + pin) that opens the real place in Google Maps.
// Placeholder until we decide on a real map (would need a library, e.g. Leaflet).
export function MapPreview({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${label} in Google Maps`}
      className="relative block h-[92px] overflow-hidden rounded-2xl bg-map @2xl:h-[196px]"
    >
      <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <pattern id="map-grid" width="22" height="22" patternUnits="userSpaceOnUse">
            <path d="M22 0H0V22" fill="none" stroke="var(--color-map-line)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#map-grid)" />
        {/* The Mtkvari river, roughly */}
        <path d="M-10 85 L 500 30" stroke="var(--color-map-river)" strokeWidth="14" fill="none"
          className="@2xl:[transform:translateY(80px)]" />
      </svg>
      <span className="absolute left-[56%] top-[28%] size-5 rounded-full border-[3px] border-card bg-accent shadow-soft @2xl:top-[38%]" />
      <span className="absolute bottom-2.5 left-2.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium">
        {label}
      </span>
    </a>
  );
}
