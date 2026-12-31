import { UserAccessTokenService } from '../../../user/auth/V1/token/user-access-token.service';
export declare const APP_BASE_URL: string;
export declare function apiError(code: string, message: string): {
    errors: {
        code: string;
        message: string;
    }[];
};
export declare function parseJson<T>(val: any, fallback: T): T;
export declare function parseZoneIds(headerVal?: string | string[]): bigint[];
export declare function parseModuleId(headerVal?: string | string[], fallbackQuery?: string): bigint | undefined;
export declare function fullUrl(folder: string, filename?: string | null): string | null;
export declare function formatTimeOnly(val?: Date | string | null): string | null;
export declare function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number;
export interface LatLng {
    lat: number;
    lng: number;
}
export declare function extractPolygonFromGeoJson(geoJsonOrWkt: any): LatLng[];
export declare function pointInPolygon(lat: number, lng: number, polygon: LatLng[]): boolean;
export declare function extractOptionalUserId(req: any, tokenService: UserAccessTokenService): Promise<bigint | null>;
export declare function formatItemForApi(item: any, store?: any, unit?: any, moduleType?: string): any;
export declare function formatStoreForApi(store: any, lat?: number, lng?: number): any;
