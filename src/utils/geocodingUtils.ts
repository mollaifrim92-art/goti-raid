import { sanitizeText } from './securityUtils';

export interface OsmPlaceSuggestion {
  id: string;
  nameBn: string;
  nameEn: string;
  subtitle: string;
  lat: number;
  lng: number;
}

const REVERSE_CACHE_KEY = 'goti_osm_rev_cache_v1';
const SEARCH_CACHE_KEY = 'goti_osm_search_cache_v1';

const reverseMemoryCache = new Map<string, string>();
const searchMemoryCache = new Map<string, OsmPlaceSuggestion[]>();

function readSessionMap<T>(storageKey: string): Record<string, T> {
  try {
    const raw = sessionStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeSessionEntry<T>(storageKey: string, entryKey: string, val: T) {
  try {
    const current = readSessionMap<T>(storageKey);
    const keys = Object.keys(current);
    if (keys.length > 40) {
      delete current[keys[0]];
    }
    current[entryKey] = val;
    sessionStorage.setItem(storageKey, JSON.stringify(current));
  } catch {
    // Ignore sessionStorage quota or privacy mode errors
  }
}

export function detectBrowserGps(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('আপনার ব্রাউজারে GPS লোকেশন সুবিধা সমর্থিত নয়।'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error('লোকেশন অনুমতি বন্ধ রয়েছে। ব্রাউজার সেটিংস থেকে লোকেশন অনুমতি চালু করুন।')
          );
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('GPS লোকেশন নির্ণয়ে সময় বেশি লেগেছে। আবার চেষ্টা করুন।'));
        } else {
          reject(new Error('ডিভাইস GPS থেকে অবস্থান পাওয়া যায়নি।'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  });
}

function formatNominatimAddress(data: {
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}): string {
  const addr = data.address || {};
  const primaryParts = [
    data.name ||
      addr.road ||
      addr.neighbourhood ||
      addr.suburb ||
      addr.hamlet ||
      addr.village,
    addr.village || addr.town || addr.municipality || addr.city_district,
    addr.county || addr.state_district || addr.city,
  ]
    .map((p) => (p ? sanitizeText(p, 48) : ''))
    .filter(Boolean);

  const uniqueParts: string[] = [];
  for (const part of primaryParts) {
    if (!uniqueParts.some((u) => u.toLowerCase() === part.toLowerCase())) {
      uniqueParts.push(part);
    }
  }

  if (uniqueParts.length > 0) {
    return sanitizeText(uniqueParts.slice(0, 3).join(', '), 115);
  }

  if (data.display_name) {
    return sanitizeText(
      data.display_name
        .split(',')
        .slice(0, 3)
        .map((s) => s.trim())
        .join(', '),
      115
    );
  }

  return '';
}

export async function reverseGeocodeNominatim(lat: number, lng: number): Promise<string> {
  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const memHit = reverseMemoryCache.get(cacheKey);
  if (memHit) return memHit;

  const sessionStore = readSessionMap<string>(REVERSE_CACHE_KEY);
  if (sessionStore[cacheKey]) {
    reverseMemoryCache.set(cacheKey, sessionStore[cacheKey]);
    return sessionStore[cacheKey];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&zoom=16&addressdetails=1&accept-language=bn,en`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error('Reverse geocode HTTP error');
    }
    const json = (await res.json()) as {
      name?: string;
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const formatted = formatNominatimAddress(json);
    const label = formatted || `বর্তমান GPS অবস্থান (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    reverseMemoryCache.set(cacheKey, label);
    writeSessionEntry(REVERSE_CACHE_KEY, cacheKey, label);
    return label;
  } catch {
    return `বর্তমান অবস্থান (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOsmLocations(
  rawQuery: string,
  externalSignal?: AbortSignal
): Promise<OsmPlaceSuggestion[]> {
  const clean = sanitizeText(rawQuery, 80).trim();
  if (clean.length < 2) return [];

  const cacheKey = clean.toLowerCase();
  const memHit = searchMemoryCache.get(cacheKey);
  if (memHit) return memHit;

  const sessionStore = readSessionMap<OsmPlaceSuggestion[]>(SEARCH_CACHE_KEY);
  if (sessionStore[cacheKey]) {
    searchMemoryCache.set(cacheKey, sessionStore[cacheKey]);
    return sessionStore[cacheKey];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      return [];
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      clean
    )}&countrycodes=bd&limit=6&addressdetails=1&accept-language=bn,en`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];

    const rows = (await res.json()) as Array<{
      place_id: number | string;
      lat: string;
      lon: string;
      name?: string;
      display_name?: string;
      address?: Record<string, string | undefined>;
    }>;

    const results: OsmPlaceSuggestion[] = [];
    for (const row of rows) {
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const label = formatNominatimAddress(row);
      if (!label) continue;

      const areaParts = [
        row.address?.suburb || row.address?.village || row.address?.town,
        row.address?.county || row.address?.state_district || row.address?.state,
      ]
        .map((x) => (x ? sanitizeText(x, 40) : ''))
        .filter(Boolean);

      results.push({
        id: `osm_${row.place_id}`,
        nameBn: label,
        nameEn: sanitizeText(row.name || label, 100),
        subtitle: areaParts.join(' · ') || 'OpenStreetMap লোকেশন',
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      });
    }

    searchMemoryCache.set(cacheKey, results);
    writeSessionEntry(SEARCH_CACHE_KEY, cacheKey, results);
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const OSRM_DIST_CACHE_KEY = 'goti_osrm_dist_cache_v1';
const osrmDistanceMemoryCache = new Map<string, number>();

export async function fetchOsrmRoadDistanceKm(
  a: [number, number],
  b: [number, number],
  externalSignal?: AbortSignal
): Promise<number | null> {
  if (!Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) {
    return null;
  }
  const cacheKey = `${a[0].toFixed(4)},${a[1].toFixed(4)}->${b[0].toFixed(4)},${b[1].toFixed(4)}`;
  const memHit = osrmDistanceMemoryCache.get(cacheKey);
  if (typeof memHit === 'number') return memHit;

  const sessionStore = readSessionMap<number>(OSRM_DIST_CACHE_KEY);
  if (typeof sessionStore[cacheKey] === 'number' && sessionStore[cacheKey] > 0) {
    osrmDistanceMemoryCache.set(cacheKey, sessionStore[cacheKey]);
    return sessionStore[cacheKey];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      return null;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a[1].toFixed(5)},${a[0].toFixed(
      5
    )};${b[1].toFixed(5)},${b[0].toFixed(5)}?overview=false&alternatives=false&steps=false`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{ distance?: number }>;
    };
    const meters = json.routes?.[0]?.distance;
    if (typeof meters !== 'number' || !Number.isFinite(meters) || meters <= 0) {
      return null;
    }

    const km = Math.max(1.0, Number((meters / 1000).toFixed(1)));
    osrmDistanceMemoryCache.set(cacheKey, km);
    writeSessionEntry(OSRM_DIST_CACHE_KEY, cacheKey, km);
    return km;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
