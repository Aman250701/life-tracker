import { describe, expect, it } from 'vitest';
import {
  computeDistanceKm,
  computeTripDistanceKm,
  formatTravelDistance,
  kmToMiles,
} from './travel.js';

describe('travel geo helpers', () => {
  it('returns 0 km for identical coordinates', () => {
    expect(computeDistanceKm({ lat: 28.6139, lng: 77.209 }, { lat: 28.6139, lng: 77.209 })).toBeCloseTo(0, 6);
  });

  it('computes realistic great-circle distance (Delhi -> Bengaluru ~1740 km)', () => {
    const dist = computeDistanceKm(
      { lat: 28.6139, lng: 77.209 },
      { lat: 12.9716, lng: 77.5946 },
    );
    expect(dist).toBeGreaterThan(1720);
    expect(dist).toBeLessThan(1760);
  });

  it('sums ordered multi-stop trip distances and converts units', () => {
    const km = computeTripDistanceKm([
      { lat: 28.6139, lng: 77.209 }, // Delhi
      { lat: 19.076, lng: 72.8777 }, // Mumbai
      { lat: 12.9716, lng: 77.5946 }, // Bengaluru
    ]);
    expect(km).toBeGreaterThan(1950);
    expect(km).toBeLessThan(2050);
    expect(kmToMiles(100)).toBeCloseTo(62.137, 2);
    expect(formatTravelDistance(1234.6, 'metric')).toBe('1,235 km');
    expect(formatTravelDistance(1000, 'imperial')).toBe('621 mi');
  });

  it('returns 0 km for trips with 0 or 1 stops', () => {
    expect(computeTripDistanceKm([])).toBe(0);
    expect(computeTripDistanceKm([{ lat: 35.6762, lng: 139.6503 }])).toBe(0);
  });
});
