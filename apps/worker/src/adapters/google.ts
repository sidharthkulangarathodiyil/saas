/** Google Geocoding API → the shape @keyline/core expects. Canada only. */
import type { Geocoded } from '@keyline/core';
import { trackApi } from '@keyline/db';

interface GResult {
  place_id: string;
  formatted_address: string;
  geometry: { location: { lat: number; lng: number } };
  address_components: { long_name: string; short_name: string; types: string[] }[];
  partial_match?: boolean;
}

export async function geocode(q: string): Promise<Geocoded | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) throw new Error('GOOGLE_MAPS_API_KEY is not set');
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address', q);
  url.searchParams.set('components', 'country:CA');
  url.searchParams.set('key', key);
  const body = await trackApi('google', 'geocode', 1, async () => {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Google geocode HTTP ${res.status}`);
    const b = (await res.json()) as { status: string; results: GResult[]; error_message?: string };
    if (b.status !== 'OK' && b.status !== 'ZERO_RESULTS') throw new Error(`Google geocode ${b.status}: ${b.error_message ?? ''}`);
    return b;
  });
  if (body.status === 'ZERO_RESULTS') return null;
  if (body.status !== 'OK') throw new Error(`Google geocode ${body.status}: ${body.error_message ?? ''}`);
  const r = body.results[0];
  if (!r || r.partial_match) return null; // don't guess: a partial match means the address is uncertain
  const part = (t: string) => r.address_components.find((c) => c.types.includes(t));
  const postal = part('postal_code')?.long_name?.toUpperCase().replace(/^([A-Z]\d[A-Z])\s*(\d[A-Z]\d)$/, '$1 $2');
  const streetNumber = part('street_number');
  if (!postal || !streetNumber) return null; // need a full street address, not just a city or postal area
  return {
    placeId: r.place_id,
    latitude: r.geometry.location.lat,
    longitude: r.geometry.location.lng,
    postalCode: postal,
    city: part('locality')?.long_name ?? part('sublocality')?.long_name ?? '',
    province: part('administrative_area_level_1')?.short_name ?? '',
    formatted: r.formatted_address,
  };
}
