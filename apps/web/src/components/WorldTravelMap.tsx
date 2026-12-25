import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { DecryptedTrip, DecryptedTripStop } from '../context/DataContext';
import { ALPHA2_TO_ISO_NUMERIC } from './travel-geo';
import { useTheme } from '../context/ThemeContext';

interface WorldTravelMapProps {
  trips: DecryptedTrip[];
  stops: DecryptedTripStop[];
  selectedTripId: string | null;
  pickMode?: boolean;
  onSelectStop?: (stop: DecryptedTripStop) => void;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
}

const WIDTH = 960;
const HEIGHT = 480;

interface CountryProps {
  name?: string;
}

const topo = worldAtlas as unknown as Topology<{
  countries: GeometryCollection<CountryProps>;
}>;

const countriesGeo = feature(topo, topo.objects.countries) as FeatureCollection<
  Geometry,
  CountryProps
>;

export function WorldTravelMap({
  trips,
  stops,
  selectedTripId,
  pickMode = false,
  onSelectStop,
  onPickCoords,
}: WorldTravelMapProps) {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);

  const projection = useMemo(
    () =>
      geoNaturalEarth1()
        .scale(172)
        .translate([WIDTH / 2, HEIGHT / 2 + 12]),
    [],
  );

  const pathGen = useMemo(() => geoPath(projection), [projection]);

  const countryPaths = useMemo(
    () =>
      countriesGeo.features.map((f) => ({
        id: String(f.id ?? ''),
        name: f.properties?.name ?? 'Unknown',
        d: pathGen(f) ?? '',
      })),
    [pathGen],
  );

  const visitedCountryIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of stops) {
      const numeric = ALPHA2_TO_ISO_NUMERIC[s.payload.countryCode.toUpperCase()];
      if (numeric) set.add(numeric);
    }
    return set;
  }, [stops]);

  const tripById = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);

  const routePaths = useMemo(() => {
    const byTrip = new Map<string, DecryptedTripStop[]>();
    for (const s of stops) {
      const arr = byTrip.get(s.tripId) ?? [];
      arr.push(s);
      byTrip.set(s.tripId, arr);
    }
    const routes: Array<{ tripId: string; color: string; d: string; highlighted: boolean }> = [];
    for (const [tripId, tripStops] of byTrip.entries()) {
      if (tripStops.length < 2) continue;
      const ordered = [...tripStops].sort((a, b) => a.stopOrder - b.stopOrder);
      const line: GeoJSON.LineString = {
        type: 'LineString',
        coordinates: ordered.map((s) => [s.payload.lng, s.payload.lat]),
      };
      const d = pathGen(line);
      if (!d) continue;
      routes.push({
        tripId,
        color: tripById.get(tripId)?.payload.color ?? '#34d399',
        d,
        highlighted: selectedTripId === null || selectedTripId === tripId,
      });
    }
    return routes;
  }, [stops, pathGen, tripById, selectedTripId]);

  const projectedStops = useMemo(() => {
    return stops
      .map((stop) => {
        const pt = projection([stop.payload.lng, stop.payload.lat]);
        if (!pt) return null;
        return {
          stop,
          x: pt[0],
          y: pt[1],
          color: tripById.get(stop.tripId)?.payload.color ?? '#34d399',
          highlighted: selectedTripId === null || selectedTripId === stop.tripId,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [stops, projection, tripById, selectedTripId]);

  function clampPan(nextX: number, nextY: number, z: number) {
    const maxOffsetX = (WIDTH * (z - 1)) / 2;
    const maxOffsetY = (HEIGHT * (z - 1)) / 2;
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nextX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nextY)),
    };
  }

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onNativeWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.2 : 1 / 1.2;
      setZoom((prev) => {
        const next = Math.min(8, Math.max(1, Number((prev * factor).toFixed(2))));
        setPan((p) => {
          const maxOffsetX = (WIDTH * (next - 1)) / 2;
          const maxOffsetY = (HEIGHT * (next - 1)) / 2;
          return {
            x: Math.max(-maxOffsetX, Math.min(maxOffsetX, p.x)),
            y: Math.max(-maxOffsetY, Math.min(maxOffsetY, p.y)),
          };
        });
        return next;
      });
    };
    const onResize = () => setHoverLabel(null);
    svg.addEventListener('wheel', onNativeWheel, { passive: false });
    window.addEventListener('resize', onResize);
    return () => {
      svg.removeEventListener('wheel', onNativeWheel);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  function handleMouseDown(event: MouseEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
  }

  function handleMouseMove(event: MouseEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dx = ((event.clientX - drag.startX) / rect.width) * WIDTH;
    const dy = ((event.clientY - drag.startY) / rect.height) * HEIGHT;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
    setPan(clampPan(drag.origX + dx, drag.origY + dy, zoom));
  }

  function handleMouseUp(event: MouseEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved || !pickMode || !onPickCoords || !svgRef.current || !projection.invert) {
      return;
    }
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const svgY = ((event.clientY - rect.top) / rect.height) * HEIGHT;
    const worldX = (svgX - WIDTH / 2 - pan.x) / zoom + WIDTH / 2;
    const worldY = (svgY - HEIGHT / 2 - pan.y) / zoom + HEIGHT / 2;
    const lonLat = projection.invert([worldX, worldY]);
    if (lonLat) {
      const [lng, lat] = lonLat;
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        onPickCoords({
          lat: Number(lat.toFixed(4)),
          lng: Number(lng.toFixed(4)),
        });
      }
    }
  }

  const transform = `translate(${WIDTH / 2 + pan.x}, ${HEIGHT / 2 + pan.y}) scale(${zoom}) translate(${-WIDTH / 2}, ${-HEIGHT / 2})`;
  const pinRadius = Math.max(2.2, 5.2 / Math.sqrt(zoom));

  return (
    <div className="surface-map relative overflow-hidden rounded-2xl border border-white/[0.08]">
      <div className="surface-map-chrome flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2 text-xs">
        <div className="flex items-center gap-2 text-zinc-400">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          <span className="truncate">
            {pickMode
              ? 'Click anywhere on the map to set stop coordinates'
              : hoverLabel ?? 'Offline Natural Earth map · Zero external tile requests'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom in map"
            onClick={() =>
              setZoom((prev) => {
                const next = Math.min(8, Number((prev * 1.35).toFixed(2)));
                setPan((p) => clampPan(p.x, p.y, next));
                return next;
              })
            }
            className="btn-secondary p-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom out map"
            onClick={() =>
              setZoom((prev) => {
                const next = Math.max(1, Number((prev / 1.35).toFixed(2)));
                setPan((p) => clampPan(p.x, p.y, next));
                return next;
              })
            }
            className="btn-secondary p-1.5"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset map view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="btn-secondary p-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className={`block h-[360px] w-full select-none sm:h-[440px] ${
          pickMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current = null;
          setHoverLabel(null);
        }}
        role="img"
        aria-label="World travel history map"
      >
        <g transform={transform}>
          {/* Country land masses */}
          {countryPaths.map((country) => {
            const visited = visitedCountryIds.has(country.id);
            return (
              <path
                key={`${country.id}-${country.name}`}
                d={country.d}
                fill={
                  visited
                    ? isLight
                      ? 'rgba(16, 185, 129, 0.26)'
                      : 'rgba(16, 185, 129, 0.28)'
                    : isLight
                      ? '#d5dde7'
                      : '#171c24'
                }
                stroke={
                  visited
                    ? isLight
                      ? 'rgba(4, 120, 87, 0.55)'
                      : 'rgba(52, 211, 153, 0.55)'
                    : isLight
                      ? 'rgba(100, 116, 139, 0.36)'
                      : 'rgba(255, 255, 255, 0.08)'
                }
                strokeWidth={0.6 / Math.sqrt(zoom)}
                onMouseEnter={() =>
                  setHoverLabel(
                    visited ? `${country.name} · Visited` : country.name,
                  )
                }
                className="transition-colors duration-150"
              />
            );
          })}

          {/* Great-circle route arcs */}
          {routePaths.map((route) => (
            <path
              key={route.tripId}
              d={route.d}
              fill="none"
              stroke={route.color}
              strokeOpacity={route.highlighted ? 0.85 : 0.2}
              strokeWidth={(route.highlighted ? 2.1 : 1.1) / Math.sqrt(zoom)}
              strokeDasharray={`${4 / Math.sqrt(zoom)} ${3 / Math.sqrt(zoom)}`}
              strokeLinecap="round"
            />
          ))}

          {/* Stop pins */}
          {projectedStops.map(({ stop, x, y, color, highlighted }) => (
            <g
              key={stop.id}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              onMouseEnter={() => {
                const tripTitle = tripById.get(stop.tripId)?.payload.title;
                setHoverLabel(
                  `${stop.payload.placeName}${stop.payload.city ? `, ${stop.payload.city}` : ''} (${stop.payload.countryCode})${tripTitle ? ` · ${tripTitle}` : ''}`,
                );
              }}
              onClick={(event) => {
                event.stopPropagation();
                onSelectStop?.(stop);
              }}
            >
              {highlighted && (
                <circle
                  r={pinRadius * 1.9}
                  fill={color}
                  fillOpacity={0.22}
                />
              )}
              <circle
                r={pinRadius}
                fill={color}
                fillOpacity={highlighted ? 0.95 : 0.35}
                stroke={isLight ? '#ffffff' : '#0a0d12'}
                strokeWidth={1.2 / Math.sqrt(zoom)}
              />
            </g>
          ))}
        </g>
      </svg>

      <div className="surface-map-chrome flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2 text-[11px] text-zinc-500">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/35 ring-1 ring-emerald-400/50" />
            Visited country
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            Stop pin
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t border-dashed border-emerald-400" />
            Route leg
          </span>
        </div>
        <span>Scroll to zoom · Drag to pan · 100% local &amp; encrypted</span>
      </div>
    </div>
  );
}
