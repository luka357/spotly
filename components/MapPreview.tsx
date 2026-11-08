// A small real map of the place: OpenStreetMap tiles (free, no key, no library) with our pin in the middle.
// Tapping it opens the place in Google Maps. OpenStreetMap asks for the "© OpenStreetMap" credit on the map.
//
// How it works: the world map is cut into square 256-px pictures ("tiles"). At zoom 16 a tile is about
// 600 m wide in Tbilisi. We work out which tile the place is on, load that tile and the 8 around it (3×3),
// and slide the whole block so the place sits right in the middle of the box.

const ZOOM = 16;
const TILE = 256; // pixels

type Props = { href: string; label: string; lat: number; lng: number };

/** Where a point is on the world map at ZOOM, in pixels ("Web Mercator", the projection every web map uses). */
function worldPixel(lat: number, lng: number) {
  const scale = TILE * 2 ** ZOOM;
  const x = ((lng + 180) / 360) * scale;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale;
  return { x, y };
}

export function MapPreview({ href, label, lat, lng }: Props) {
  const point = worldPixel(lat, lng);
  const tileX = Math.floor(point.x / TILE);
  const tileY = Math.floor(point.y / TILE);
  // The place's position inside the 3×3 block (which starts one tile up and left of its own tile)
  const offsetX = point.x - (tileX - 1) * TILE;
  const offsetY = point.y - (tileY - 1) * TILE;
  const tiles = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: tileX + dx, y: tileY + dy, dx, dy })));

  return (
    // Phones: 140 px tall (was 92; Luka: tall enough to see at a glance where it is)
    <div className="relative h-[140px] overflow-hidden rounded-2xl bg-map @2xl:h-[196px]">
      <a href={href} data-track="map" target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} in Google Maps`} className="absolute inset-0">
        <span
          aria-hidden="true"
          className="absolute [filter:var(--map-filter)]"
          style={{ width: TILE * 3, height: TILE * 3, left: `calc(50% - ${offsetX}px)`, top: `calc(50% - ${offsetY}px)` }}
        >
          {tiles.map((t) => (
            // eslint-disable-next-line @next/next/no-img-element -- plain map tiles from OpenStreetMap, no Next image processing
            <img
              key={`${t.x}-${t.y}`}
              src={`https://tile.openstreetmap.org/${ZOOM}/${t.x}/${t.y}.png`}
              alt=""
              width={TILE}
              height={TILE}
              loading="lazy"
              className="absolute max-w-none"
              style={{ left: (t.dx + 1) * TILE, top: (t.dy + 1) * TILE }}
            />
          ))}
        </span>
        <span className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-accent shadow-soft" />
        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium">{label}</span>
      </a>
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-0 right-0 rounded-tl-lg bg-card/80 px-1.5 py-0.5 text-[10px] text-muted"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}
