"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.APP_BASE_URL = void 0;
exports.apiError = apiError;
exports.parseJson = parseJson;
exports.parseZoneIds = parseZoneIds;
exports.parseModuleId = parseModuleId;
exports.fullUrl = fullUrl;
exports.formatTimeOnly = formatTimeOnly;
exports.haversineKm = haversineKm;
exports.extractPolygonFromGeoJson = extractPolygonFromGeoJson;
exports.pointInPolygon = pointInPolygon;
exports.extractOptionalUserId = extractOptionalUserId;
exports.formatItemForApi = formatItemForApi;
exports.formatStoreForApi = formatStoreForApi;
const fs_1 = require("fs");
const path_1 = require("path");
exports.APP_BASE_URL = process.env.APP_URL || 'http://localhost:5000';
function apiError(code, message) {
    return { errors: [{ code, message }] };
}
function parseJson(val, fallback) {
    if (val === undefined || val === null || val === '')
        return fallback;
    if (typeof val !== 'string')
        return val;
    try {
        return JSON.parse(val);
    }
    catch {
        return fallback;
    }
}
function parseZoneIds(headerVal) {
    if (!headerVal)
        return [];
    const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
    if (!raw)
        return [];
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return parsed
                .map((z) => String(z).trim())
                .filter((z) => /^\d+$/.test(z))
                .map((z) => BigInt(z));
        }
        if (/^\d+$/.test(String(parsed)))
            return [BigInt(parsed)];
    }
    catch {
        const parts = String(raw)
            .replace(/[\[\]\s]/g, '')
            .split(',')
            .filter((z) => /^\d+$/.test(z));
        return parts.map((z) => BigInt(z));
    }
    return [];
}
function parseModuleId(headerVal, fallbackQuery) {
    const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal || fallbackQuery;
    if (!raw || !/^\d+$/.test(String(raw).trim()))
        return undefined;
    return BigInt(String(raw).trim());
}
function fullUrl(folder, filename) {
    if (!filename)
        return null;
    if (/^https?:\/\//i.test(filename))
        return filename;
    const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
    const cleanFile = String(filename).replace(/^\/+/, '');
    const upPath = (0, path_1.join)(process.cwd(), 'uploads', cleanFolder, cleanFile);
    if ((0, fs_1.existsSync)(upPath)) {
        return `${exports.APP_BASE_URL}/uploads/${cleanFolder}/${cleanFile}`;
    }
    return `${exports.APP_BASE_URL}/storage/${cleanFolder}/${cleanFile}`;
}
function formatTimeOnly(val) {
    if (!val)
        return null;
    if (typeof val === 'string' && /^\d{2}:\d{2}/.test(val))
        return val.slice(0, 8);
    const dt = val instanceof Date ? val : new Date(val);
    if (isNaN(dt.getTime()))
        return null;
    return `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}:${String(dt.getUTCSeconds()).padStart(2, '0')}`;
}
function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function extractPolygonFromGeoJson(geoJsonOrWkt) {
    if (!geoJsonOrWkt)
        return [];
    try {
        const obj = typeof geoJsonOrWkt === 'string' ? JSON.parse(geoJsonOrWkt) : geoJsonOrWkt;
        const ring = obj?.type === 'Polygon'
            ? obj.coordinates?.[0]
            : obj?.type === 'MultiPolygon'
                ? obj.coordinates?.[0]?.[0]
                : Array.isArray(obj)
                    ? obj
                    : null;
        if (Array.isArray(ring)) {
            return ring
                .map((pt) => {
                if (Array.isArray(pt) && pt.length >= 2) {
                    return { lat: Number(pt[1]), lng: Number(pt[0]) };
                }
                if (pt && typeof pt.lat !== 'undefined' && typeof pt.lng !== 'undefined') {
                    return { lat: Number(pt.lat), lng: Number(pt.lng) };
                }
                return null;
            })
                .filter((x) => x !== null && !isNaN(x.lat) && !isNaN(x.lng));
        }
    }
    catch {
        const str = String(geoJsonOrWkt);
        const m = str.match(/\(\(([^)]+)\)\)/);
        if (m) {
            return m[1]
                .split(',')
                .map((pair) => {
                const [lng, lat] = pair.trim().split(/\s+/).map(Number);
                return !isNaN(lat) && !isNaN(lng) ? { lat, lng } : null;
            })
                .filter((x) => x !== null);
        }
    }
    return [];
}
function pointInPolygon(lat, lng, polygon) {
    if (!polygon.length)
        return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].lng;
        const yi = polygon[i].lat;
        const xj = polygon[j].lng;
        const yj = polygon[j].lat;
        const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
        if (intersect)
            inside = !inside;
    }
    return inside;
}
async function extractOptionalUserId(req, tokenService) {
    const auth = req?.headers?.authorization;
    if (!auth || typeof auth !== 'string' || !auth.startsWith('Bearer '))
        return null;
    const token = auth.slice(7).trim();
    if (!token)
        return null;
    try {
        const payload = await tokenService.verifyAccessToken(token);
        if (payload?.sub && /^\d+$/.test(payload.sub))
            return BigInt(payload.sub);
    }
    catch {
        return null;
    }
    return null;
}
function formatItemForApi(item, store, unit, moduleType) {
    const imagesRaw = parseJson(item.images, []);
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
function formatStoreForApi(store, lat, lng) {
    const sLat = Number(store.latitude || 0);
    const sLng = Number(store.longitude || 0);
    const distance = lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) && sLat && sLng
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
//# sourceMappingURL=api-v1.helpers.js.map