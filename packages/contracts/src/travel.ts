const EARTH_RADIUS_KM = 6371.0088;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

/**
 * Great-circle Haversine distance in kilometers between two lat/lng coordinates.
 */
export function computeDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const clamped = Math.min(1, Math.max(0, h));
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clamped));
}

/**
 * Sums consecutive leg distances across ordered stops within a single trip.
 */
export function computeTripDistanceKm(stops: readonly GeoPoint[]): number {
  let total = 0;
  for (let i = 1; i < stops.length; i++) {
    total += computeDistanceKm(stops[i - 1]!, stops[i]!);
  }
  return total;
}

export function kmToMiles(km: number): number {
  return km * 0.6213711922;
}

export function formatTravelDistance(
  km: number,
  units: 'metric' | 'imperial' = 'metric',
): string {
  const val = units === 'imperial' ? kmToMiles(km) : km;
  const unit = units === 'imperial' ? 'mi' : 'km';
  return `${Math.round(val).toLocaleString(units === 'imperial' ? 'en-US' : 'en-IN')} ${unit}`;
}
