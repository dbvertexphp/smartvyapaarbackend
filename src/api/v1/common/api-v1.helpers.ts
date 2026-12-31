import { existsSync } from 'fs';
import { join } from 'path';
import { UserAccessTokenService } from '../../../user/auth/V1/token/user-access-token.service';

export const APP_BASE_URL = process.env.APP_URL || 'http://localhost:5000';

export function apiError(code: string, message: string) {
  return { errors: [{ code, message }] };
}

export function parseJson<T>(val: any, fallback: T): T {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val !== 'string') return val as T;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

export function parseZoneIds(headerVal?: string | string[]): bigint[] {
  if (!headerVal) return [];
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((z) => String(z).trim())
        .filter((z) => /^\d+$/.test(z))
        .map((z) => BigInt(z));
    }
    if (/^\d+$/.test(String(parsed))) return [BigInt(parsed)];
  } catch {
    const parts = String(raw)
      .replace(/[\[\]\s]/g, '')
      .split(',')
      .filter((z) => /^\d+$/.test(z));
    return parts.map((z) => BigInt(z));
  }
  return [];
}

export function parseModuleId(headerVal?: string | string[], fallbackQuery?: string): bigint | undefined {
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal || fallbackQuery;
  if (!raw || !/^\d+$/.test(String(raw).trim())) return undefined;
  return BigInt(String(raw).trim());
}

export function fullUrl(folder: string, filename?: string | null): string | null {
  if (!filename) return null;
  if (/^https?:\/\//i.test(filename)) return filename;
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  const cleanFile = String(filename).replace(/^\/+/, '');
  const upPath = join(process.cwd(), 'uploads', cleanFolder, cleanFile);
  if (existsSync(upPath)) {
    return `${APP_BASE_URL}/uploads/${cleanFolder}/${cleanFile}`;
  }
  return `${APP_BASE_URL}/storage/${cleanFolder}/${cleanFile}`;
}

export function formatTimeOnly(val?: Date | string | null): string | null {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{2}:\d{2}/.test(val)) return val.slice(0, 8);
  const dt = val instanceof Date ? val : new Date(val);
  if (isNaN(dt.getTime())) return null;
  return `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}:${String(dt.getUTCSeconds()).padStart(2, '0')}`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Parses PostgreSQL PostGIS GeoJSON / WKT polygon string into array of { lat, lng }
 */
export function extractPolygonFromGeoJson(geoJsonOrWkt: any): LatLng[] {
  if (!geoJsonOrWkt) return [];
  try {
    const obj = typeof geoJsonOrWkt === 'string' ? JSON.parse(geoJsonOrWkt) : geoJsonOrWkt;
    const ring =
      obj?.type === 'Polygon'
        ? obj.coordinates?.[0]
        : obj?.type === 'MultiPolygon'
          ? obj.coordinates?.[0]?.[0]
          : Array.isArray(obj)
            ? obj
            : null;
    if (Array.isArray(ring)) {
      return ring
        .map((pt: any) => {
          if (Array.isArray(pt) && pt.length >= 2) {
            return { lat: Number(pt[1]), lng: Number(pt[0]) };
          }
          if (pt && typeof pt.lat !== 'undefined' && typeof pt.lng !== 'undefined') {
            return { lat: Number(pt.lat), lng: Number(pt.lng) };
          }
          return null;
        })
        .filter((x): x is LatLng => x !== null && !isNaN(x.lat) && !isNaN(x.lng));
    }
  } catch {
    const str = String(geoJsonOrWkt);
    const m = str.match(/\(\(([^)]+)\)\)/);
    if (m) {
      return m[1]
        .split(',')
        .map((pair) => {
          const [lng, lat] = pair.trim().split(/\s+/).map(Number);
          return !isNaN(lat) && !isNaN(lng) ? { lat, lng } : null;
        })
        .filter((x): x is LatLng => x !== null);
    }
  }
  return [];
}

/** Ray-casting point-in-polygon check */
export function pointInPolygon(lat: number, lng: number, polygon: LatLng[]): boolean {
  if (!polygon.length) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export async function extractOptionalUserId(
  req: any,
  tokenService: UserAccessTokenService,
): Promise<bigint | null> {
  const auth = req?.headers?.authorization;
  if (!auth || typeof auth !== 'string' || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  try {
    const payload = await tokenService.verifyAccessToken(token);
    if (payload?.sub && /^\d+$/.test(payload.sub)) return BigInt(payload.sub);
  } catch {
    return null;
  }
  return null;
}

export function formatItemForApi(item: any, store?: any, unit?: any, moduleType?: string) {
  const imagesRaw = parseJson<any[]>(item.images, []);
  const imagesFull = imagesRaw.map((img) => {
    const name = typeof img === 'string' ? img : img?.img || '';
    return fullUrl('product', name);
  });
  return {
    ...item,
    price: Number(item.price || 0),
    tax: Number(item.tax || 0),
    discount: Number(item.discount || 0),
    avg_rating: Number(item.avg_rating || 0),
    image_full_url: fullUrl('product', item.image),
    images_full_url: imagesFull,
    category_ids: parseJson(item.category_ids, []),
    variations: parseJson(item.variations, []),
    food_variations: parseJson(item.food_variations, []),
    add_ons: parseJson(item.add_ons, []),
    attributes: parseJson(item.attributes, []),
    choice_options: parseJson(item.choice_options, []),
    available_time_starts: formatTimeOnly(item.available_time_starts),
    available_time_ends: formatTimeOnly(item.available_time_ends),
    store_name: store?.name ?? item.store_name ?? null,
    store_discount: store?.discount ?? 0,
    zone_id: store?.zone_id ?? item.zone_id ?? null,
    unit_type: unit?.unit ?? item.unit_type ?? null,
    module_type: moduleType ?? item.module_type ?? null,
  };
}

export function formatStoreForApi(store: any, lat?: number, lng?: number) {
  const sLat = Number(store.latitude || 0);
  const sLng = Number(store.longitude || 0);
  const distance =
    lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) && sLat && sLng
      ? Number((haversineKm(lat, lng, sLat, sLng) * 1000).toFixed(2))
      : undefined;
  return {
    ...store,
    minimum_order: Number(store.minimum_order || 0),
    delivery_charge: Number(store.delivery_charge || 0),
    tax: Number(store.tax || 0),
    logo_full_url: fullUrl('store', store.logo),
    cover_photo_full_url: fullUrl('store/cover', store.cover_photo),
    open: store.active === 1 ? 1 : 0,
    ...(distance !== undefined ? { distance } : {}),
  };
}
