import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Compass,
  Crosshair,
  Edit3,
  MapPin,
  Plane,
  Plus,
  Route,
  TrainFront,
  Car,
  Ship,
  Bus,
  Bike,
  Footprints,
} from 'lucide-react';
import {
  computeTripDistanceKm,
  dateRangesOverlap,
  expandPartialDate,
  formatTravelDistance,
  getTodayIsoDate,
  type DatePrecision,
  type TransportMode,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { ModalDialog } from '../components/ModalDialog';
import {
  adaptDateForPrecision,
  isValidPartialDate,
  PartialDateInput,
} from '../components/PartialDateInput';
import { WorldTravelMap } from '../components/WorldTravelMap';
import { COLOR_PALETTE, resolvePalette } from '../components/color-palette';
import {
  COMMON_COUNTRIES,
  OFFLINE_CITIES,
  type OfflinePlacePreset,
} from '../components/travel-geo';
import {
  useData,
  type DecryptedTrip,
  type DecryptedTripStop,
} from '../context/DataContext';
import { useVault } from '../context/VaultContext';

const TRANSPORT_OPTIONS: Array<{
  id: TransportMode;
  label: string;
  icon: typeof Plane;
}> = [
  { id: 'flight', label: 'Flight', icon: Plane },
  { id: 'train', label: 'Train', icon: TrainFront },
  { id: 'car', label: 'Car / Drive', icon: Car },
  { id: 'bus', label: 'Bus', icon: Bus },
  { id: 'ship', label: 'Ship / Ferry', icon: Ship },
  { id: 'bike', label: 'Bike / Motorcycle', icon: Bike },
  { id: 'walk', label: 'Walk / Trek', icon: Footprints },
  { id: 'other', label: 'Other', icon: Compass },
];

const TRANSPORT_ICON = new Map(TRANSPORT_OPTIONS.map((t) => [t.id, t.icon]));

export function TravelPage() {
  const { profile } = useVault();
  const {
    eras,
    trips,
    tripStops,
    saveTrip,
    deleteTrip,
    saveTripStop,
    deleteTripStop,
    reorderTripStops,
  } = useData();

  const today = getTodayIsoDate();
  const units = profile?.units ?? 'metric';

  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState(false);

  // Trip modal state
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<DecryptedTrip | null>(null);
  const [tripTitle, setTripTitle] = useState('');
  const [tripPrecision, setTripPrecision] = useState<DatePrecision>('EXACT');
  const [tripStart, setTripStart] = useState(today);
  const [tripEnd, setTripEnd] = useState(today);
  const [tripCompanions, setTripCompanions] = useState('');
  const [tripSummary, setTripSummary] = useState('');
  const [tripColor, setTripColor] = useState(COLOR_PALETTE[0]!.hex);
  const [tripBusy, setTripBusy] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);

  // Stop modal state
  const [stopModalOpen, setStopModalOpen] = useState(false);
  const [stopTargetTripId, setStopTargetTripId] = useState<string | null>(null);
  const [editingStop, setEditingStop] = useState<DecryptedTripStop | null>(null);
  const [cityQuery, setCityQuery] = useState('');
  const [stopPlace, setStopPlace] = useState('');
  const [stopCity, setStopCity] = useState('');
  const [stopRegion, setStopRegion] = useState('');
  const [stopCountryCode, setStopCountryCode] = useState('IN');
  const [stopCountryName, setStopCountryName] = useState('India');
  const [stopLat, setStopLat] = useState('28.6139');
  const [stopLng, setStopLng] = useState('77.2090');
  const [stopPrecision, setStopPrecision] = useState<DatePrecision>('EXACT');
  const [stopArrival, setStopArrival] = useState(today);
  const [stopTransport, setStopTransport] = useState<TransportMode>('flight');
  const [stopNotes, setStopNotes] = useState('');
  const [stopBusy, setStopBusy] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<number>(trips.map((t) => t.occurredYear));
    return Array.from(years).sort((a, b) => b - a);
  }, [trips]);

  const filteredTrips = useMemo(() => {
    if (scopeFilter === 'all') return trips;
    if (scopeFilter.startsWith('year:')) {
      const y = Number(scopeFilter.slice(5));
      return trips.filter((t) => t.occurredYear === y);
    }
    if (scopeFilter.startsWith('era:')) {
      const era = eras.find((e) => e.id === scopeFilter.slice(4));
      if (!era) return trips;
      const eStart = expandPartialDate(era.payload.startDate, 'start');
      const eEnd = era.payload.endDate ? expandPartialDate(era.payload.endDate, 'end') : '2200-12-31';
      return trips.filter((t) => {
        const tStart = expandPartialDate(t.payload.startDate, 'start');
        const tEnd = expandPartialDate(t.payload.endDate ?? t.payload.startDate, 'end');
        return dateRangesOverlap(tStart, tEnd, eStart, eEnd);
      });
    }
    return trips;
  }, [trips, scopeFilter, eras]);

  const visibleTripIds = useMemo(() => new Set(filteredTrips.map((t) => t.id)), [filteredTrips]);

  const visibleStops = useMemo(
    () => tripStops.filter((s) => visibleTripIds.has(s.tripId)),
    [tripStops, visibleTripIds],
  );

  const stopsByTripId = useMemo(() => {
    const map = new Map<string, DecryptedTripStop[]>();
    for (const s of tripStops) {
      const arr = map.get(s.tripId) ?? [];
      arr.push(s);
      map.set(s.tripId, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.stopOrder - b.stopOrder);
    }
    return map;
  }, [tripStops]);

  const activeTrip = useMemo(
    () =>
      (selectedTripId && filteredTrips.find((t) => t.id === selectedTripId)) ||
      filteredTrips[0] ||
      null,
    [selectedTripId, filteredTrips],
  );

  const activeTripStops = activeTrip ? stopsByTripId.get(activeTrip.id) ?? [] : [];

  const stats = useMemo(() => {
    const countries = new Set<string>();
    for (const s of visibleStops) {
      countries.add(s.payload.countryCode.toUpperCase());
    }
    let totalKm = 0;
    for (const trip of filteredTrips) {
      const ts = stopsByTripId.get(trip.id) ?? [];
      totalKm += computeTripDistanceKm(ts.map((s) => ({ lat: s.payload.lat, lng: s.payload.lng })));
    }
    return {
      tripsCount: filteredTrips.length,
      stopsCount: visibleStops.length,
      countriesCount: countries.size,
      totalKm,
    };
  }, [filteredTrips, visibleStops, stopsByTripId]);

  const matchingPresets = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return OFFLINE_CITIES.slice(0, 8);
    return OFFLINE_CITIES.filter(
      (c) =>
        c.city.toLowerCase().includes(q) ||
        c.countryName.toLowerCase().includes(q) ||
        (c.region ?? '').toLowerCase().includes(q),
    ).slice(0, 8);
  }, [cityQuery]);

  function openNewTrip() {
    setEditingTrip(null);
    setTripTitle('');
    setTripPrecision('EXACT');
    setTripStart(today);
    setTripEnd(today);
    setTripCompanions('');
    setTripSummary('');
    setTripColor(COLOR_PALETTE[trips.length % COLOR_PALETTE.length]!.hex);
    setTripError(null);
    setTripModalOpen(true);
  }

  function openEditTrip(trip: DecryptedTrip) {
    setEditingTrip(trip);
    setTripTitle(trip.payload.title);
    setTripPrecision(trip.datePrecision);
    setTripStart(adaptDateForPrecision(trip.payload.startDate, trip.datePrecision, today));
    setTripEnd(
      trip.payload.endDate
        ? adaptDateForPrecision(trip.payload.endDate, trip.datePrecision)
        : '',
    );
    setTripCompanions(trip.payload.companions ?? '');
    setTripSummary(trip.payload.summary ?? '');
    setTripColor(trip.payload.color);
    setTripError(null);
    setTripModalOpen(true);
  }

  function openNewStop(tripId: string) {
    setPickMode(false);
    setEditingStop(null);
    setStopTargetTripId(tripId);
    setCityQuery('');
    setStopPlace('');
    setStopCity('');
    setStopRegion('');
    setStopCountryCode('IN');
    setStopCountryName('India');
    setStopLat('28.6139');
    setStopLng('77.2090');
    const targetTrip = trips.find((t) => t.id === tripId);
    setStopPrecision(targetTrip?.datePrecision ?? 'EXACT');
    setStopArrival(
      adaptDateForPrecision(
        targetTrip?.payload.startDate ?? today,
        targetTrip?.datePrecision ?? 'EXACT',
        today,
      ),
    );
    setStopTransport('flight');
    setStopNotes('');
    setStopError(null);
    setStopModalOpen(true);
  }

  function openEditStop(stop: DecryptedTripStop) {
    setPickMode(false);
    setEditingStop(stop);
    setStopTargetTripId(stop.tripId);
    setCityQuery('');
    setStopPlace(stop.payload.placeName);
    setStopCity(stop.payload.city ?? '');
    setStopRegion(stop.payload.region ?? '');
    setStopCountryCode(stop.payload.countryCode);
    setStopCountryName(stop.payload.countryName);
    setStopLat(String(stop.payload.lat));
    setStopLng(String(stop.payload.lng));
    setStopPrecision(stop.datePrecision);
    setStopArrival(stop.payload.arrivalDate ?? '');
    setStopTransport(stop.payload.transportMode);
    setStopNotes(stop.payload.notes ?? '');
    setStopError(null);
    setStopModalOpen(true);
  }

  function applyCityPreset(preset: OfflinePlacePreset) {
    setStopPlace(preset.city);
    setStopCity(preset.city);
    setStopRegion(preset.region ?? '');
    setStopCountryCode(preset.countryCode);
    setStopCountryName(preset.countryName);
    setStopLat(String(preset.lat));
    setStopLng(String(preset.lng));
    setCityQuery('');
  }

  async function handleSaveTrip(event: FormEvent) {
    event.preventDefault();
    setTripError(null);
    const start = tripStart.trim();
    const end = tripEnd.trim();
    if (!isValidPartialDate(start)) {
      setTripError('Pick a valid start date.');
      return;
    }
    if (end && !isValidPartialDate(end)) {
      setTripError('Pick a valid end date (or leave blank).');
      return;
    }
    if (end && expandPartialDate(end, 'end') < expandPartialDate(start, 'start')) {
      setTripError('End date cannot be earlier than start date.');
      return;
    }

    const periodKey = start.length >= 7 ? start.slice(0, 7) : start.slice(0, 4);
    const occurredYear = Number(start.slice(0, 4));

    setTripBusy(true);
    try {
      const saved = await saveTrip({
        id: editingTrip?.id,
        expectedVersion: editingTrip?.version,
        periodKey,
        occurredYear,
        datePrecision: tripPrecision,
        payload: {
          title: tripTitle.trim(),
          startDate: start,
          endDate: end || null,
          companions: tripCompanions.trim() || undefined,
          summary: tripSummary.trim() || undefined,
          color: tripColor,
        },
      });
      setSelectedTripId(saved.id);
      setTripModalOpen(false);
    } catch (err) {
      setTripError(err instanceof Error ? err.message : 'Failed to save trip');
    } finally {
      setTripBusy(false);
    }
  }

  async function handleSaveStop(event: FormEvent) {
    event.preventDefault();
    if (!stopTargetTripId) return;
    setStopError(null);

    const lat = Number(stopLat);
    const lng = Number(stopLng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setStopError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setStopError('Longitude must be between -180 and 180.');
      return;
    }
    const cleanArrival = stopArrival.trim();
    if (cleanArrival && !isValidPartialDate(cleanArrival)) {
      setStopError('Pick a valid arrival date.');
      return;
    }

    const parentTrip = trips.find((t) => t.id === stopTargetTripId);
    const occurredYear = cleanArrival
      ? Number(cleanArrival.slice(0, 4))
      : parentTrip?.occurredYear ?? Number(today.slice(0, 4));
    const existingStops = stopsByTripId.get(stopTargetTripId) ?? [];

    setStopBusy(true);
    try {
      await saveTripStop({
        id: editingStop?.id,
        expectedVersion: editingStop?.version,
        tripId: stopTargetTripId,
        stopOrder: editingStop?.stopOrder ?? existingStops.length,
        occurredYear,
        datePrecision: stopPrecision,
        payload: {
          placeName: stopPlace.trim(),
          city: stopCity.trim() || undefined,
          region: stopRegion.trim() || undefined,
          countryCode: stopCountryCode.trim().toUpperCase(),
          countryName: stopCountryName.trim(),
          lat,
          lng,
          arrivalDate: cleanArrival || null,
          transportMode: stopTransport,
          notes: stopNotes.trim() || undefined,
        },
      });
      setStopModalOpen(false);
    } catch (err) {
      setStopError(err instanceof Error ? err.message : 'Failed to save stop');
    } finally {
      setStopBusy(false);
    }
  }

  async function moveStop(index: number, delta: -1 | 1) {
    if (!activeTrip) return;
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= activeTripStops.length) return;
    const ordered = [...activeTripStops];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(nextIndex, 0, moved!);
    setReorderError(null);
    try {
      await reorderTripStops(
        activeTrip.id,
        ordered.map((s) => s.id),
      );
    } catch (err) {
      setReorderError(err instanceof Error ? err.message : 'Failed to reorder stops');
    }
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-6xl flex-col gap-6 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Explore · Zero-Knowledge Travel
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Travel History
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Coordinates, cities, countries, and trip notes are encrypted before leaving your browser — rendered on an offline Natural Earth map.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter trips by year or era"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="input-base max-w-[200px] text-xs"
          >
            <option value="all">All trips</option>
            {availableYears.map((y) => (
              <option key={y} value={`year:${y}`}>
                Year: {y}
              </option>
            ))}
            {eras.map((era) => (
              <option key={era.id} value={`era:${era.id}`}>
                Era: {era.payload.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={openNewTrip} className="btn-primary">
            <Plus className="h-3.5 w-3.5" />
            New trip
          </button>
        </div>
      </header>

      {/* Summary strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Trips</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            {stats.tripsCount}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Stops Pinned</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-300">
            {stats.stopsCount}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Countries</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-300">
            {stats.countriesCount}{' '}
            <span className="text-xs font-normal text-zinc-500">/ 195</span>
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Distance</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-300">
            {formatTravelDistance(stats.totalKm, units)}
          </p>
        </div>
      </div>

      {/* Offline Interactive World Map */}
      <WorldTravelMap
        trips={filteredTrips}
        stops={visibleStops}
        selectedTripId={pickMode ? null : activeTrip?.id ?? null}
        pickMode={pickMode}
        onSelectStop={(stop) => {
          setSelectedTripId(stop.tripId);
          openEditStop(stop);
        }}
        onPickCoords={({ lat, lng }) => {
          setStopLat(String(lat));
          setStopLng(String(lng));
          setPickMode(false);
          setStopModalOpen(true);
        }}
      />

      {pickMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">
          <span className="inline-flex items-center gap-2">
            <Crosshair className="h-3.5 w-3.5" />
            Map pick mode active — click anywhere on the world map above to capture coordinates.
          </span>
          <button
            type="button"
            onClick={() => {
              setPickMode(false);
              setStopModalOpen(true);
            }}
            className="btn-secondary px-2.5 py-1 text-xs"
          >
            Back to stop form
          </button>
        </div>
      )}

      {/* Trips & Ordered Stops */}
      {filteredTrips.length === 0 ? (
        <div className="card-surface border-dashed p-10 text-center">
          <Compass className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-300">No trips recorded yet.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Add your first trip and pin ordered stops to light up countries and route arcs.
          </p>
          <button type="button" onClick={openNewTrip} className="btn-secondary mt-4">
            <Plus className="h-3.5 w-3.5" /> Log first trip
          </button>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          {/* Trips Rail */}
          <section className="card-surface flex flex-col gap-2 p-4 lg:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold tracking-[0.12em] text-zinc-300 uppercase">
                Trips ({filteredTrips.length})
              </h2>
            </div>
            <ul className="space-y-2">
              {filteredTrips.map((trip) => {
                const p = resolvePalette(trip.payload.color);
                const tStops = stopsByTripId.get(trip.id) ?? [];
                const tKm = computeTripDistanceKm(
                  tStops.map((s) => ({ lat: s.payload.lat, lng: s.payload.lng })),
                );
                const selected = activeTrip?.id === trip.id;
                return (
                  <li key={trip.id}>
                    <div
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition ${
                        selected
                          ? 'border-emerald-400/40 bg-emerald-500/10'
                          : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedTripId(trip.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.dotClass}`} />
                          <span className="truncate text-sm font-medium text-zinc-100">
                            {trip.payload.title}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-zinc-400">
                          {trip.payload.startDate}
                          {trip.payload.endDate && trip.payload.endDate !== trip.payload.startDate
                            ? ` → ${trip.payload.endDate}`
                            : ''}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {tStops.length} stop{tStops.length === 1 ? '' : 's'}
                          {tKm > 0 ? ` · ${formatTravelDistance(tKm, units)}` : ''}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit trip ${trip.payload.title}`}
                        onClick={() => openEditTrip(trip)}
                        className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Active Trip Stops */}
          <section className="card-surface flex flex-col gap-4 p-5 lg:col-span-3">
            {activeTrip && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-50">
                      {activeTrip.payload.title}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-zinc-400">
                      {activeTrip.payload.startDate}
                      {activeTrip.payload.endDate &&
                      activeTrip.payload.endDate !== activeTrip.payload.startDate
                        ? ` → ${activeTrip.payload.endDate}`
                        : ''}
                      {activeTrip.payload.companions
                        ? ` · with ${activeTrip.payload.companions}`
                        : ''}
                    </p>
                    {activeTrip.payload.summary && (
                      <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                        {activeTrip.payload.summary}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewStop(activeTrip.id)}
                    className="btn-primary text-xs"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Add stop
                  </button>
                </div>

                {reorderError && (
                  <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    {reorderError}
                  </p>
                )}

                {activeTripStops.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">
                    <Route className="mx-auto h-6 w-6 text-zinc-600" />
                    <p className="mt-2 text-xs text-zinc-400">
                      No stops pinned for this trip yet.
                    </p>
                  </div>
                ) : (
                  <ol className="space-y-2">
                    {activeTripStops.map((stop, idx) => {
                      const ModeIcon = TRANSPORT_ICON.get(stop.payload.transportMode) ?? Compass;
                      return (
                        <li
                          key={stop.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0b0c0e]/75 px-3.5 py-3"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] font-semibold text-emerald-300">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-zinc-100">
                                  {stop.payload.placeName}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] capitalize text-zinc-300">
                                  <ModeIcon className="h-3 w-3 text-emerald-300" />
                                  {stop.payload.transportMode}
                                </span>
                              </div>
                              <p className="font-mono text-[11px] text-zinc-500">
                                {stop.payload.city ? `${stop.payload.city}, ` : ''}
                                {stop.payload.countryName} ({stop.payload.countryCode}) ·{' '}
                                {stop.payload.lat.toFixed(2)}, {stop.payload.lng.toFixed(2)}
                                {stop.payload.arrivalDate ? ` · ${stop.payload.arrivalDate}` : ''}
                              </p>
                              {stop.payload.notes && (
                                <p className="text-xs text-zinc-400">{stop.payload.notes}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label={`Move ${stop.payload.placeName} up`}
                              onClick={() => void moveStop(idx, -1)}
                              className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeTripStops.length - 1}
                              aria-label={`Move ${stop.payload.placeName} down`}
                              onClick={() => void moveStop(idx, 1)}
                              className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Edit stop ${stop.payload.placeName}`}
                              onClick={() => openEditStop(stop)}
                              className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <ConfirmDeleteButton
                              compact
                              ariaLabel={`Delete stop ${stop.payload.placeName}`}
                              onConfirm={() => deleteTripStop(stop)}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Trip Modal */}
      {tripModalOpen && (
        <ModalDialog
          title={editingTrip ? 'Edit Trip' : 'New Trip'}
          subtitle="Trip titles, companions, and notes are encrypted before sync."
          icon={<Compass className="h-4 w-4 text-emerald-300" />}
          onClose={() => setTripModalOpen(false)}
        >
          <form onSubmit={(e) => void handleSaveTrip(e)} className="space-y-3.5">
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Trip title</span>
              <input
                value={tripTitle}
                onChange={(e) => setTripTitle(e.target.value)}
                placeholder="e.g. Rajasthan Roadtrip, Japan Autumn"
                className="input-base"
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Precision</span>
                <select
                  value={tripPrecision}
                  onChange={(e) => {
                    const next = e.target.value as DatePrecision;
                    setTripPrecision(next);
                    setTripStart((prev) => adaptDateForPrecision(prev, next, today));
                    setTripEnd((prev) => (prev ? adaptDateForPrecision(prev, next) : ''));
                  }}
                  className="input-base"
                >
                  <option value="EXACT">Exact day</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Companions (optional)</span>
                <input
                  value={tripCompanions}
                  onChange={(e) => setTripCompanions(e.target.value)}
                  placeholder="Solo, Family, Friends"
                  className="input-base"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="trip-start" className="block text-xs font-medium text-zinc-300">
                  Start
                </label>
                <PartialDateInput
                  id="trip-start"
                  value={tripStart}
                  precision={tripPrecision}
                  onChange={setTripStart}
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="trip-end" className="block text-xs font-medium text-zinc-300">
                  End (optional)
                </label>
                <PartialDateInput
                  id="trip-end"
                  value={tripEnd}
                  precision={tripPrecision}
                  onChange={setTripEnd}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Route color</span>
              <div className="flex flex-wrap gap-2">
                {COLOR_PALETTE.map((option) => (
                  <button
                    key={option.hex}
                    type="button"
                    aria-label={option.label}
                    onClick={() => setTripColor(option.hex)}
                    className={`h-7 w-7 rounded-full ${option.swatchClass} transition ${
                      tripColor.toLowerCase() === option.hex
                        ? 'ring-2 ring-zinc-100 ring-offset-2 ring-offset-[#12151a]'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Summary / Memories (encrypted)</span>
              <textarea
                rows={3}
                value={tripSummary}
                onChange={(e) => setTripSummary(e.target.value)}
                className="input-base"
              />
            </label>
            {tripError && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {tripError}
              </p>
            )}
            <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
              {editingTrip ? (
                <ConfirmDeleteButton
                  disabled={tripBusy}
                  ariaLabel={`Delete trip ${editingTrip.payload.title}`}
                  onConfirm={async () => {
                    await deleteTrip(editingTrip);
                    if (selectedTripId === editingTrip.id) setSelectedTripId(null);
                    setTripModalOpen(false);
                  }}
                />
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setTripModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={tripBusy} className="btn-primary">
                  {tripBusy ? 'Encrypting…' : editingTrip ? 'Update trip' : 'Save trip'}
                </button>
              </div>
            </div>
          </form>
        </ModalDialog>
      )}

      {/* Stop Modal */}
      {stopModalOpen && (
        <ModalDialog
          title={editingStop ? 'Edit Stop' : 'Add Trip Stop'}
          subtitle="Search our offline city list or pick coordinates straight from the map — zero IP leakage."
          icon={<MapPin className="h-4 w-4 text-emerald-300" />}
          maxWidthClass="max-w-lg"
          onClose={() => setStopModalOpen(false)}
        >
          <div className="mb-4 space-y-2 rounded-xl border border-white/[0.08] bg-[#0b0c0e]/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-zinc-400">
                Offline city preset
              </span>
              <button
                type="button"
                onClick={() => {
                  setStopModalOpen(false);
                  setPickMode(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 hover:underline"
              >
                <Crosshair className="h-3 w-3" /> Pick on map
              </button>
            </div>
            <input
              aria-label="Search offline city presets"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Search city or country (e.g. Jaipur, Tokyo, Paris)…"
              className="input-base text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              {matchingPresets.map((preset) => (
                <button
                  key={`${preset.countryCode}-${preset.city}`}
                  type="button"
                  onClick={() => applyCityPreset(preset)}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-300 transition hover:border-emerald-400/50 hover:text-emerald-200"
                >
                  {preset.city}, {preset.countryCode}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveStop(e)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Place name</span>
                <input
                  value={stopPlace}
                  onChange={(e) => setStopPlace(e.target.value)}
                  placeholder="e.g. Hawa Mahal, Shibuya"
                  className="input-base"
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>City (optional)</span>
                <input
                  value={stopCity}
                  onChange={(e) => setStopCity(e.target.value)}
                  className="input-base"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Country</span>
                <select
                  value={stopCountryCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    setStopCountryCode(code);
                    const match = COMMON_COUNTRIES.find((c) => c.code === code);
                    if (match) setStopCountryName(match.name);
                  }}
                  className="input-base"
                >
                  {!COMMON_COUNTRIES.some((c) => c.code === stopCountryCode) && (
                    <option value={stopCountryCode}>
                      {stopCountryName || stopCountryCode}
                    </option>
                  )}
                  {COMMON_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Transport mode</span>
                <select
                  value={stopTransport}
                  onChange={(e) => setStopTransport(e.target.value as TransportMode)}
                  className="input-base"
                >
                  {TRANSPORT_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Latitude</span>
                <input
                  type="number"
                  step="any"
                  value={stopLat}
                  onChange={(e) => setStopLat(e.target.value)}
                  className="input-base font-mono"
                  required
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Longitude</span>
                <input
                  type="number"
                  step="any"
                  value={stopLng}
                  onChange={(e) => setStopLng(e.target.value)}
                  className="input-base font-mono"
                  required
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="stop-date" className="block text-xs font-medium text-zinc-300">
                  Arrival date (optional)
                </label>
                <PartialDateInput
                  id="stop-date"
                  value={stopArrival}
                  precision={stopPrecision}
                  onChange={setStopArrival}
                />
              </div>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Precision</span>
                <select
                  value={stopPrecision}
                  onChange={(e) => {
                    const next = e.target.value as DatePrecision;
                    setStopPrecision(next);
                    setStopArrival((prev) => (prev ? adaptDateForPrecision(prev, next, today) : ''));
                  }}
                  className="input-base"
                >
                  <option value="EXACT">Exact day</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Notes (encrypted)</span>
              <textarea
                rows={2}
                value={stopNotes}
                onChange={(e) => setStopNotes(e.target.value)}
                className="input-base"
              />
            </label>
            {stopError && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {stopError}
              </p>
            )}
            <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
              {editingStop ? (
                <ConfirmDeleteButton
                  disabled={stopBusy}
                  ariaLabel={`Delete stop ${editingStop.payload.placeName}`}
                  onConfirm={async () => {
                    await deleteTripStop(editingStop);
                    setStopModalOpen(false);
                  }}
                />
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setStopModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={stopBusy} className="btn-primary">
                  {stopBusy ? 'Encrypting…' : editingStop ? 'Update stop' : 'Save stop'}
                </button>
              </div>
            </div>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
