"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigV1Controller = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../../prisma/prisma.service");
const api_v1_helpers_1 = require("../common/api-v1.helpers");
const LANG_NAME_MAP = {
    en: 'English',
    hi: 'Hindi',
    ar: 'Arabic',
    bn: 'Bengali',
    es: 'Spanish',
    fr: 'French',
};
let ConfigV1Controller = class ConfigV1Controller {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getMapApiKey() {
        const row = await this.prisma.business_settings.findFirst({ where: { key: 'map_api_key_server' } });
        return row?.value || process.env.GOOGLE_MAPS_API_KEY || '';
    }
    async getDataSettingLocalized(key, lang = 'en') {
        const row = await this.prisma.data_settings.findFirst({ where: { key } });
        if (!row)
            return '';
        const tr = await this.prisma.translations.findFirst({
            where: { translationable_type: 'App\\Models\\DataSetting', translationable_id: row.id, locale: lang },
        });
        return tr?.value || row.value || '';
    }
    parsePgPolygon(coordsText) {
        const pts = [];
        const regex = /\(([-\d.]+),([-\d.]+)\)/g;
        let m;
        while ((m = regex.exec(coordsText || '')) !== null) {
            const lng = parseFloat(m[1]);
            const lat = parseFloat(m[2]);
            if (Number.isFinite(lat) && Number.isFinite(lng))
                pts.push({ lat, lng });
        }
        return pts;
    }
    async getAllZonesWithCoords(onlyActive = false) {
        const rows = await this.prisma.$queryRaw `
      SELECT id, name, display_name, status, cash_on_delivery, digital_payment,
             offline_payment, increased_delivery_fee, increased_delivery_fee_status,
             increase_delivery_charge_message, created_at, updated_at,
             CASE WHEN coordinates IS NOT NULL THEN coordinates::text ELSE NULL END AS coords_text
      FROM zones
      ORDER BY id ASC
    `;
        const filtered = onlyActive ? rows.filter((z) => Number(z.status) === 1) : rows;
        return filtered.map((z) => {
            const formated_coordinates = z.coords_text?.trim().startsWith('{')
                ? (0, api_v1_helpers_1.extractPolygonFromGeoJson)(z.coords_text)
                : this.parsePgPolygon(z.coords_text);
            const { coords_text, ...rest } = z;
            return { ...rest, formated_coordinates };
        });
    }
    async getExternalSelfConfig() {
        const keys = [
            'business_name',
            'logo',
            'app_minimum_version_android',
            'app_url_android',
            'app_minimum_version_ios',
            'app_url_ios',
        ];
        const rows = await this.prisma.business_settings.findMany({ where: { key: { in: keys } } });
        const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
        return {
            business_name: map['business_name'] || 'Smart Vyapaar',
            logo: (0, api_v1_helpers_1.fullUrl)('business', map['logo']) || `${api_v1_helpers_1.APP_BASE_URL}/storage/business/${map['logo'] || ''}`,
            app_minimum_version_android: map['app_minimum_version_android'] ?? null,
            app_url_android: map['app_url_android'] ?? null,
            app_minimum_version_ios: map['app_minimum_version_ios'] ?? null,
            app_url_ios: map['app_url_ios'] ?? null,
        };
    }
    async getExternalConfiguration(baseUrl, dmToken, martToken) {
        if (!baseUrl || !dmToken || !martToken)
            return { status: false };
        const rows = await this.prisma.external_configurations.findMany({
            where: { key: { in: ['activation_mode', 'drivemond_base_url', 'drivemond_token', 'system_self_token'] } },
        });
        const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
        const ok = m['activation_mode'] === '1' &&
            baseUrl === m['drivemond_base_url'] &&
            dmToken === m['drivemond_token'] &&
            martToken === m['system_self_token'];
        return { status: ok };
    }
    async updateExternalConfiguration(body) {
        const allowed = [
            'drivemond_business_name',
            'drivemond_business_logo',
            'drivemond_app_url_android',
            'drivemond_app_url_ios',
        ];
        const now = new Date();
        for (const key of allowed) {
            if (body?.[key]) {
                const existing = await this.prisma.external_configurations.findFirst({ where: { key } });
                if (existing) {
                    await this.prisma.external_configurations.update({
                        where: { id: existing.id },
                        data: { value: String(body[key]), updated_at: now },
                    });
                }
                else {
                    await this.prisma.external_configurations.create({
                        data: { key, value: String(body[key]), created_at: now, updated_at: now },
                    });
                }
            }
        }
        return { message: 'Configuration updated successfully.' };
    }
    async terms(lang = 'en') {
        return this.getDataSettingLocalized('terms_and_conditions', lang);
    }
    async aboutUs(lang = 'en') {
        return this.getDataSettingLocalized('about_us', lang);
    }
    async privacyPolicy(lang = 'en') {
        return this.getDataSettingLocalized('privacy_policy', lang);
    }
    async refundPolicy(lang = 'en') {
        return this.getDataSettingLocalized('refund_policy', lang);
    }
    async shippingPolicy(lang = 'en') {
        return this.getDataSettingLocalized('shipping_policy', lang);
    }
    async cancelation(lang = 'en') {
        return this.getDataSettingLocalized('cancellation_policy', lang);
    }
    async getZones() {
        return this.getAllZonesWithCoords(true);
    }
    async zonesCheck(lat, lng, zoneId, res) {
        if (!lat || !lng || !zoneId) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'lat, lng, and zone_id are required.'));
        }
        const zones = await this.getAllZonesWithCoords(false);
        const target = zones.find((z) => String(z.id) === String(zoneId));
        if (!target)
            return res.status(200).json(false);
        const inside = (0, api_v1_helpers_1.pointInPolygon)(Number(lat), Number(lng), target.formated_coordinates);
        return res.status(200).json(inside);
    }
    async getModules(zoneHeader, zoneQuery) {
        const zoneIds = (0, api_v1_helpers_1.parseZoneIds)(zoneHeader);
        if (!zoneIds.length && zoneQuery && /^\d+$/.test(zoneQuery)) {
            zoneIds.push(BigInt(zoneQuery));
        }
        let allowedModuleIds;
        if (zoneIds.length) {
            const links = await this.prisma.module_zone.findMany({
                where: { zone_id: { in: zoneIds } },
                select: { module_id: true },
            });
            allowedModuleIds = [...new Set(links.map((l) => l.module_id))];
        }
        const where = { status: 1 };
        if (allowedModuleIds) {
            where.id = { in: allowedModuleIds };
            if (!zoneHeader && zoneQuery)
                where.module_type = { not: 'parcel' };
        }
        const modules = await this.prisma.modules.findMany({ where, orderBy: { id: 'asc' } });
        const modIds = modules.map((m) => m.id);
        const [itemCounts, storeCounts, mzLinks] = await Promise.all([
            modIds.length
                ? this.prisma.items.groupBy({ by: ['module_id'], where: { module_id: { in: modIds } }, _count: { id: true } })
                : Promise.resolve([]),
            modIds.length
                ? this.prisma.stores.groupBy({
                    by: ['module_id'],
                    where: {
                        module_id: { in: modIds },
                        ...(zoneIds.length ? { zone_id: { in: zoneIds } } : {}),
                    },
                    _count: { id: true },
                })
                : Promise.resolve([]),
            modIds.length
                ? this.prisma.module_zone.findMany({ where: { module_id: { in: modIds } } })
                : Promise.resolve([]),
        ]);
        const itemCountMap = new Map(itemCounts.map((c) => [String(c.module_id), c._count.id]));
        const storeCountMap = new Map(storeCounts.map((c) => [String(c.module_id), c._count.id]));
        return modules.map((m) => ({
            ...m,
            icon_full_url: (0, api_v1_helpers_1.fullUrl)('module', m.icon),
            thumbnail_full_url: (0, api_v1_helpers_1.fullUrl)('module', m.thumbnail),
            items_count: itemCountMap.get(String(m.id)) ?? 0,
            stores_count: storeCountMap.get(String(m.id)) ?? 0,
            zones: mzLinks.filter((l) => String(l.module_id) === String(m.id)),
        }));
    }
    async getTestimonials() {
        const row = await this.prisma.business_settings.findFirst({ where: { key: 'testimonial' } });
        return (0, api_v1_helpers_1.parseJson)(row?.value, []);
    }
    async configuration() {
        const [rows, dataRows, socialMedia, activeModules, paymentAddons] = await Promise.all([
            this.prisma.business_settings.findMany(),
            this.prisma.data_settings.findMany({
                where: {
                    key: {
                        in: [
                            'download_user_app_links',
                            'refund_policy_status',
                            'cancellation_policy_status',
                            'shipping_policy_status',
                        ],
                    },
                },
            }),
            this.prisma.social_media.findMany({ where: { status: 1 } }),
            this.prisma.modules.findMany({ where: { status: 1 }, orderBy: { id: 'asc' } }),
            this.prisma.addon_settings.findMany({ where: { is_active: 1, settings_type: 'payment_config' } }),
        ]);
        const s = {};
        for (const r of rows)
            s[r.key] = r.value;
        const ds = {};
        for (const d of dataRows) {
            if (d.key)
                ds[d.key] = d.value;
        }
        const currencyCode = s['currency'] || 'INR';
        const currRow = await this.prisma.currencies.findFirst({ where: { currency_code: currencyCode } });
        const currencySymbol = currRow?.currency_symbol || '₹';
        const cod = (0, api_v1_helpers_1.parseJson)(s['cash_on_delivery'], { status: 1 });
        const digitalPayment = (0, api_v1_helpers_1.parseJson)(s['digital_payment'], { status: 0 });
        const defaultLoc = (0, api_v1_helpers_1.parseJson)(s['default_location'], { lat: '23.757989', lng: '90.360587' });
        const languages = (0, api_v1_helpers_1.parseJson)(s['language'], ['en']);
        const sysLanguages = (0, api_v1_helpers_1.parseJson)(s['system_language'], [{ code: 'en', direction: 'ltr', default: true }]);
        const socialLogin = (0, api_v1_helpers_1.parseJson)(s['social_login'], []);
        const appleLogin = (0, api_v1_helpers_1.parseJson)(s['apple_login'], []);
        const downloadLinks = (0, api_v1_helpers_1.parseJson)(ds['download_user_app_links'], {});
        const landingPageLinks = {
            ...(0, api_v1_helpers_1.parseJson)(s['landing_page_links'], {}),
            app_url_android_status: downloadLinks?.playstore_url_status ?? null,
            app_url_android: downloadLinks?.playstore_url ?? null,
            app_url_ios_status: downloadLinks?.apple_store_url_status ?? null,
            app_url_ios: downloadLinks?.apple_store_url ?? null,
        };
        const activePaymentList = paymentAddons
            .map((m) => {
            const creds = (0, api_v1_helpers_1.parseJson)(m.live_values || m.test_values, {});
            const add = (0, api_v1_helpers_1.parseJson)(m.additional_data, {});
            if (Number(creds?.status) !== 1)
                return null;
            return {
                gateway: m.key_name,
                gateway_title: add?.gateway_title || m.key_name,
                gateway_image: add?.gateway_image || null,
                gateway_image_full_url: (0, api_v1_helpers_1.fullUrl)('payment_modules/gateway_image', add?.gateway_image),
            };
        })
            .filter(Boolean);
        const bool = (v) => v === '1' || v === 1 || v === true;
        const num = (v, def = 0) => (v !== undefined && v !== null && v !== '' ? Number(v) : def);
        return {
            business_name: s['business_name'] || 'Smart Vyapaar',
            logo: s['logo'] || '',
            logo_full_url: (0, api_v1_helpers_1.fullUrl)('business', s['logo']),
            address: s['address'] || '',
            phone: s['phone'] || '',
            email: s['email_address'] || '',
            country: s['country'] || 'IN',
            default_location: { lat: String(defaultLoc?.lat || '23.757989'), lng: String(defaultLoc?.lng || '90.360587') },
            currency_symbol: currencySymbol,
            currency_symbol_direction: s['currency_symbol_position'] || 'left',
            app_minimum_version_android: num(s['app_minimum_version_android']),
            app_url_android: s['app_url_android'] || null,
            app_url_ios: s['app_url_ios'] || null,
            app_minimum_version_ios: num(s['app_minimum_version_ios']),
            app_minimum_version_android_store: num(s['app_minimum_version_android_store']),
            app_url_android_store: s['app_url_android_store'] || null,
            app_minimum_version_ios_store: num(s['app_minimum_version_ios_store']),
            app_url_ios_store: s['app_url_ios_store'] || null,
            app_minimum_version_android_deliveryman: num(s['app_minimum_version_android_deliveryman']),
            app_url_android_deliveryman: s['app_url_android_deliveryman'] || null,
            app_minimum_version_ios_deliveryman: num(s['app_minimum_version_ios_deliveryman']),
            app_url_ios_deliveryman: s['app_url_ios_deliveryman'] || null,
            customer_verification: bool(s['customer_verification']),
            prescription_order_status: bool(s['prescription_order_status']),
            schedule_order: bool(s['schedule_order']),
            order_delivery_verification: bool(s['order_delivery_verification']),
            cash_on_delivery: Number(cod?.status) === 1,
            digital_payment: Number(digitalPayment?.status) === 1,
            digital_payment_info: {
                digital_payment: Number(digitalPayment?.status) === 1,
                plugin_payment_gateways: false,
                default_payment_gateways: true,
            },
            per_km_shipping_charge: num(s['per_km_shipping_charge']),
            minimum_shipping_charge: num(s['minimum_shipping_charge']),
            free_delivery_over: s['free_delivery_over'] !== undefined && s['free_delivery_over'] !== null ? num(s['free_delivery_over']) : null,
            demo: process.env.APP_MODE === 'demo',
            maintenance_mode: bool(s['maintenance_mode']),
            order_confirmation_model: s['order_confirmation_model'] || 'deliveryman',
            show_dm_earning: bool(s['show_dm_earning']),
            canceled_by_deliveryman: bool(s['canceled_by_deliveryman']),
            canceled_by_store: bool(s['canceled_by_store']),
            timeformat: String(s['timeformat'] || '24'),
            language: languages.map((code) => ({ key: code, value: LANG_NAME_MAP[code] || code.toUpperCase() })),
            sys_language: sysLanguages.map((l) => ({
                key: l.code,
                value: LANG_NAME_MAP[l.code] || String(l.code || '').toUpperCase(),
                direction: l.direction || 'ltr',
                default: Boolean(l.default),
            })),
            social_login: socialLogin.map((sl) => ({ login_medium: sl.login_medium, status: Boolean(sl.status) })),
            apple_login: appleLogin.map((al) => ({
                login_medium: al.login_medium,
                status: Boolean(al.status),
                client_id: al.client_id || '',
                client_id_app: al.client_id_app || '',
                redirect_url_flutter: al.redirect_url_flutter || '',
                redirect_url_react: al.redirect_url_react || '',
            })),
            toggle_veg_non_veg: bool(s['toggle_veg_non_veg']),
            toggle_dm_registration: bool(s['toggle_dm_registration']),
            toggle_store_registration: bool(s['toggle_store_registration']),
            refund_active_status: bool(s['refund_active_status']),
            schedule_order_slot_duration: num(s['schedule_order_slot_duration'], 30),
            digit_after_decimal_point: num(s['digit_after_decimal_point'], 2),
            module: activeModules.length === 1 ? activeModules[0] : null,
            parcel_per_km_shipping_charge: num(s['parcel_per_km_shipping_charge']),
            parcel_minimum_shipping_charge: num(s['parcel_minimum_shipping_charge']),
            social_media: socialMedia,
            footer_text: s['footer_text'] || '',
            cookies_text: s['cookies_text'] || '',
            fav_icon: s['icon'] || '',
            fav_icon_full_url: (0, api_v1_helpers_1.fullUrl)('business', s['icon']),
            landing_page_links: landingPageLinks,
            dm_tips_status: num(s['dm_tips_status']),
            loyalty_point_exchange_rate: num(s['loyalty_point_exchange_rate']),
            loyalty_point_item_purchase_point: num(s['loyalty_point_item_purchase_point']),
            loyalty_point_status: num(s['loyalty_point_status']),
            customer_wallet_status: num(s['wallet_status']),
            ref_earning_status: num(s['ref_earning_status']),
            ref_earning_exchange_rate: num(s['ref_earning_exchange_rate']),
            refund_policy: num(ds['refund_policy_status']),
            cancelation_policy: num(ds['cancellation_policy_status']),
            shipping_policy: num(ds['shipping_policy_status']),
            loyalty_point_minimum_point: num(s['loyalty_point_minimum_point']),
            tax_included: num(s['tax_included']),
            home_delivery_status: num(s['home_delivery_status'], 1),
            takeaway_status: num(s['takeaway_status'], 1),
            active_payment_method_list: activePaymentList,
            additional_charge_status: num(s['additional_charge_status']),
            additional_charge_name: s['additional_charge_name'] || 'Service Charge',
            additional_charge: num(s['additional_charge']),
            partial_payment_status: num(s['partial_payment_status']),
            partial_payment_method: s['partial_payment_method'] || '',
            dm_picture_upload_status: num(s['dm_picture_upload_status']),
            add_fund_status: num(s['add_fund_status']),
            offline_payment_status: num(s['offline_payment_status']),
            websocket_status: num(s['websocket_status']),
            websocket_url: s['websocket_url'] || '',
            websocket_port: num(s['websocket_port'], 6001),
            guest_checkout_status: num(s['guest_checkout_status']),
            disbursement_type: s['disbursement_type'] || 'manual',
            restaurant_disbursement_waiting_time: num(s['restaurant_disbursement_waiting_time']),
            dm_disbursement_waiting_time: num(s['dm_disbursement_waiting_time']),
            min_amount_to_pay_store: num(s['min_amount_to_pay_store']),
            min_amount_to_pay_dm: num(s['min_amount_to_pay_dm']),
            new_customer_discount_status: num(s['new_customer_discount_status']),
            new_customer_discount_amount: num(s['new_customer_discount_amount']),
            new_customer_discount_amount_type: s['new_customer_discount_amount_type'] || 'amount',
            new_customer_discount_amount_validity: num(s['new_customer_discount_amount_validity']),
            new_customer_discount_validity_type: s['new_customer_discount_validity_type'] || 'day',
            store_review_reply: num(s['store_review_reply']),
            admin_commission: num(s['admin_commission']),
            subscription_business_model: num(s['subscription_business_model'], 1),
            commission_business_model: num(s['commission_business_model'], 1),
            subscription_deadline_warning_days: num(s['subscription_deadline_warning_days'], 1),
            subscription_deadline_warning_message: s['subscription_deadline_warning_message'] || null,
            subscription_free_trial_days: num(s['subscription_free_trial_days']),
            subscription_free_trial_type: s['subscription_free_trial_type'] || 'day',
            subscription_free_trial_status: num(s['subscription_free_trial_status']),
            country_picker_status: num(s['country_picker_status'], 1),
            external_system: false,
            firebase_otp_verification: num(s['firebase_otp_verification']),
            centralize_login: {
                manual_login_status: num(s['manual_login_status']),
                otp_login_status: num(s['otp_login_status']),
                social_login_status: num(s['social_login_status']),
                google_login_status: num(s['google_login_status']),
                facebook_login_status: num(s['facebook_login_status']),
                apple_login_status: num(s['apple_login_status']),
                email_verification_status: num(s['email_verification_status']),
                phone_verification_status: num(s['phone_verification_status']),
            },
            vehicle_distance_min: 0,
            vehicle_hourly_min: 0,
        };
    }
    async getZone(lat, lng, res) {
        if (!lat || !lng) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('coordinates', 'lat and lng are required.'));
        }
        const zones = await this.getAllZonesWithCoords(false);
        const matched = zones.filter((z) => (0, api_v1_helpers_1.pointInPolygon)(Number(lat), Number(lng), z.formated_coordinates));
        if (!matched.length) {
            return res.status(404).json((0, api_v1_helpers_1.apiError)('coordinates', 'Service not available in this area'));
        }
        const activeMatched = matched.filter((z) => Number(z.status) === 1);
        if (!activeMatched.length) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('coordinates', 'We are temporarily unavailable in this area'));
        }
        const zIds = activeMatched.map((z) => BigInt(z.id));
        const mzLinks = await this.prisma.module_zone.findMany({ where: { zone_id: { in: zIds } } });
        const modIds = [...new Set(mzLinks.map((l) => l.module_id))];
        const mods = modIds.length ? await this.prisma.modules.findMany({ where: { id: { in: modIds } } }) : [];
        const modMap = new Map(mods.map((m) => [String(m.id), m]));
        const zone_data = activeMatched.map((z) => ({
            ...z,
            modules: mzLinks
                .filter((l) => String(l.zone_id) === String(z.id))
                .map((l) => ({
                ...(modMap.get(String(l.module_id)) || {}),
                pivot: l,
            })),
        }));
        return res.status(200).json({
            zone_id: JSON.stringify(activeMatched.map((z) => Number(z.id))),
            zone_data,
        });
    }
    async placeApiAutocomplete(searchText, lang = 'en', res) {
        if (!searchText)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('search_text', 'The search text field is required.'));
        const key = await this.getMapApiKey();
        const r = await fetch(`https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(searchText)}&key=${encodeURIComponent(key)}&language=${encodeURIComponent(lang)}`);
        return res.status(200).json(await r.json());
    }
    async distanceApi(oLat, oLng, dLat, dLng, mode = 'walking', res) {
        if (!oLat || !oLng || !dLat || !dLng) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'origin_lat, origin_lng, destination_lat, destination_lng are required.'));
        }
        const key = await this.getMapApiKey();
        const r = await fetch(`https://maps.googleapis.com/maps/api/distancematrix/json?origins=${oLat},${oLng}&destinations=${dLat},${dLng}&mode=${encodeURIComponent(mode)}&key=${encodeURIComponent(key)}`);
        return res.status(200).json(await r.json());
    }
    async directionApi(oLat, oLng, dLat, dLng, res) {
        if (!oLat || !oLng || !dLat || !dLng) {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'origin_lat, origin_lng, destination_lat, destination_lng are required.'));
        }
        const key = await this.getMapApiKey();
        const r = await fetch(`https://maps.googleapis.com/maps/api/directions/json?origin=${oLat},${oLng}&destination=${dLat},${dLng}&key=${encodeURIComponent(key)}`);
        return res.status(200).json(await r.json());
    }
    async placeApiDetails(placeid, res) {
        if (!placeid)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('placeid', 'The placeid field is required.'));
        const key = await this.getMapApiKey();
        const r = await fetch(`https://maps.googleapis.com/maps/api/place/details/json?placeid=${encodeURIComponent(placeid)}&key=${encodeURIComponent(key)}`);
        return res.status(200).json(await r.json());
    }
    async geocodeApi(lat, lng, res) {
        if (!lat || !lng)
            return res.status(403).json((0, api_v1_helpers_1.apiError)('validation', 'lat and lng are required.'));
        const key = await this.getMapApiKey();
        const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(key)}`);
        return res.status(200).json(await r.json());
    }
    async getPaymentMethods() {
        const methods = await this.prisma.addon_settings.findMany({
            where: { is_active: 1, settings_type: 'payment_config' },
        });
        return methods
            .map((m) => {
            const creds = (0, api_v1_helpers_1.parseJson)(m.live_values || m.test_values, {});
            const add = (0, api_v1_helpers_1.parseJson)(m.additional_data, {});
            if (Number(creds?.status) !== 1)
                return null;
            return {
                gateway: m.key_name,
                gateway_title: add?.gateway_title || m.key_name,
                gateway_image: add?.gateway_image || null,
                gateway_image_full_url: (0, api_v1_helpers_1.fullUrl)('payment_modules/gateway_image', add?.gateway_image),
            };
        })
            .filter(Boolean);
    }
    async offlinePaymentMethodList() {
        const data = await this.prisma.offline_payment_methods.findMany({ where: { status: 1 } });
        return data.length > 0 ? data : null;
    }
    async landingPage() {
        const keys = [
            'react_header_banner',
            'banner_section_full',
            'banner_section_half',
            'footer_logo',
            'app_section_image',
            'react_feature',
            'app_download_button',
            'discount_banner',
            'landing_page_links',
            'delivery_service_section',
            'hero_section',
            'download_app_section',
            'landing_page_text',
        ];
        const rows = await this.prisma.business_settings.findMany({ where: { key: { in: keys } } });
        const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
        return {
            react_header_banner: s['react_header_banner'] ?? null,
            app_section_image: s['app_section_image'] ?? null,
            footer_logo: s['footer_logo'] ?? null,
            banner_section_full: (0, api_v1_helpers_1.parseJson)(s['banner_section_full'], null),
            banner_section_half: (0, api_v1_helpers_1.parseJson)(s['banner_section_half'], []),
            react_feature: (0, api_v1_helpers_1.parseJson)(s['react_feature'], []),
            app_download_button: (0, api_v1_helpers_1.parseJson)(s['app_download_button'], []),
            discount_banner: (0, api_v1_helpers_1.parseJson)(s['discount_banner'], null),
            landing_page_links: (0, api_v1_helpers_1.parseJson)(s['landing_page_links'], null),
            hero_section: (0, api_v1_helpers_1.parseJson)(s['hero_section'], null),
            delivery_service_section: (0, api_v1_helpers_1.parseJson)(s['delivery_service_section'], null),
            download_app_section: (0, api_v1_helpers_1.parseJson)(s['download_app_section'], null),
            landing_page_text: (0, api_v1_helpers_1.parseJson)(s['landing_page_text'], null),
        };
    }
    async reactLandingPage() {
        const [datas, reviews, zones] = await Promise.all([
            this.prisma.data_settings.findMany({
                where: { type: { in: ['react_landing_page', 'module_home_page_data', 'module_vendor_registration_data'] } },
            }),
            this.prisma.react_testimonials.findMany(),
            this.prisma.zones.findMany({ where: { status: 1 }, select: { id: true, name: true, display_name: true } }),
        ]);
        const s = Object.fromEntries(datas.map((d) => [d.key, d.value]));
        const promoBanners = (0, api_v1_helpers_1.parseJson)(s['promotion_banner'], []);
        return {
            base_urls: {
                header_icon_url: `${api_v1_helpers_1.APP_BASE_URL}/storage/header_icon`,
                header_banner_url: `${api_v1_helpers_1.APP_BASE_URL}/storage/header_banner`,
                testimonial_image_url: `${api_v1_helpers_1.APP_BASE_URL}/storage/reviewer_image`,
                promotional_banner_url: `${api_v1_helpers_1.APP_BASE_URL}/storage/promotional_banner`,
                business_image_url: `${api_v1_helpers_1.APP_BASE_URL}/storage/business_image`,
            },
            header_title: s['header_title'] ?? null,
            header_sub_title: s['header_sub_title'] ?? null,
            header_tag_line: s['header_tag_line'] ?? null,
            header_icon: s['header_icon'] ?? null,
            header_icon_full_url: (0, api_v1_helpers_1.fullUrl)('header_icon', s['header_icon']),
            header_banner: s['header_banner'] ?? null,
            header_banner_full_url: (0, api_v1_helpers_1.fullUrl)('header_banner', s['header_banner']),
            company_title: s['company_title'] ?? null,
            company_sub_title: s['company_sub_title'] ?? null,
            company_description: s['company_description'] ?? null,
            company_button_name: s['company_button_name'] ?? null,
            company_button_url: s['company_button_url'] ?? null,
            download_user_app_title: s['download_user_app_title'] ?? null,
            download_user_app_sub_title: s['download_user_app_sub_title'] ?? null,
            earning_title: s['earning_title'] ?? null,
            earning_sub_title: s['earning_sub_title'] ?? null,
            earning_seller_title: s['earning_seller_title'] ?? null,
            earning_seller_sub_title: s['earning_seller_sub_title'] ?? null,
            earning_seller_button_name: s['earning_seller_button_name'] ?? null,
            earning_seller_status: Number(s['join_seller_react_status'] || 0),
            earning_dm_title: s['earning_dm_title'] ?? null,
            earning_dm_sub_title: s['earning_dm_sub_title'] ?? null,
            earning_dm_button_name: s['earning_dm_button_name'] ?? null,
            earning_dm_status: Number(s['join_DM_react_status'] || 0),
            business_title: s['business_title'] ?? null,
            business_sub_title: s['business_sub_title'] ?? null,
            business_image: s['business_image'] ?? null,
            business_image_full_url: (0, api_v1_helpers_1.fullUrl)('business_image', s['business_image']),
            testimonial_title: s['testimonial_title'] ?? null,
            testimonial_list: reviews,
            fixed_newsletter_title: s['fixed_newsletter_title'] ?? null,
            fixed_newsletter_sub_title: s['fixed_newsletter_sub_title'] ?? null,
            fixed_footer_description: s['fixed_footer_description'] ?? null,
            fixed_promotional_banner: s['fixed_promotional_banner'] ?? null,
            fixed_promotional_banner_full_url: (0, api_v1_helpers_1.fullUrl)('promotional_banner', s['fixed_promotional_banner']),
            promotion_banners: promoBanners,
            promotion_banners_full_url: promoBanners.map((b) => (0, api_v1_helpers_1.fullUrl)('promotional_banner', b?.img)),
            download_user_app_links: (0, api_v1_helpers_1.parseJson)(s['download_user_app_links'], null),
            download_business_app_links: (0, api_v1_helpers_1.parseJson)(s['download_business_app_links'], null),
            available_zone_status: Number(s['available_zone_status'] || 0),
            available_zone_title: s['available_zone_title'] ?? null,
            available_zone_short_description: s['available_zone_short_description'] ?? null,
            available_zone_image: s['available_zone_image'] ?? null,
            available_zone_image_full_url: (0, api_v1_helpers_1.fullUrl)('available_zone_image', s['available_zone_image']),
            available_zone_list: zones,
        };
    }
    async flutterLandingPage() {
        const [datas, criterias, zones] = await Promise.all([
            this.prisma.data_settings.findMany({ where: { type: 'flutter_landing_page' } }),
            this.prisma.flutter_special_criterias.findMany({ where: { status: 1 } }),
            this.prisma.zones.findMany({ where: { status: 1 }, select: { id: true, name: true, display_name: true } }),
        ]);
        const s = Object.fromEntries(datas.map((d) => [d.key, d.value]));
        return {
            base_urls: {
                fixed_header_image: `${api_v1_helpers_1.APP_BASE_URL}/storage/fixed_header_image`,
                special_criteria_image: `${api_v1_helpers_1.APP_BASE_URL}/storage/special_criteria`,
                download_user_app_image: `${api_v1_helpers_1.APP_BASE_URL}/storage/download_user_app_image`,
            },
            fixed_header_title: s['fixed_header_title'] ?? null,
            fixed_header_sub_title: s['fixed_header_sub_title'] ?? null,
            fixed_header_image: s['fixed_header_image'] ?? null,
            fixed_header_image_full_url: (0, api_v1_helpers_1.fullUrl)('fixed_header_image', s['fixed_header_image']),
            fixed_module_title: s['fixed_module_title'] ?? null,
            fixed_module_sub_title: s['fixed_module_sub_title'] ?? null,
            fixed_location_title: s['fixed_location_title'] ?? null,
            join_seller_title: s['join_seller_title'] ?? null,
            join_seller_sub_title: s['join_seller_sub_title'] ?? null,
            join_seller_button_name: s['join_seller_button_name'] ?? null,
            join_seller_status: Number(s['join_seller_flutter_status'] || 0),
            join_delivery_man_title: s['join_delivery_man_title'] ?? null,
            join_delivery_man_sub_title: s['join_delivery_man_sub_title'] ?? null,
            join_delivery_man_button_name: s['join_delivery_man_button_name'] ?? null,
            join_delivery_man_status: Number(s['join_DM_flutter_status'] || 0),
            download_user_app_title: s['download_user_app_title'] ?? null,
            download_user_app_sub_title: s['download_user_app_sub_title'] ?? null,
            download_user_app_image: s['download_user_app_image'] ?? null,
            download_user_app_image_full_url: (0, api_v1_helpers_1.fullUrl)('download_user_app_image', s['download_user_app_image']),
            special_criterias: criterias.map((c) => ({
                ...c,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('special_criteria', c.image),
            })),
            download_user_app_links: (0, api_v1_helpers_1.parseJson)(s['download_user_app_links'], null),
            available_zone_status: Number(s['available_zone_status'] || 0),
            available_zone_title: s['available_zone_title'] ?? null,
            available_zone_short_description: s['available_zone_short_description'] ?? null,
            available_zone_image: s['available_zone_image'] ?? null,
            available_zone_image_full_url: (0, api_v1_helpers_1.fullUrl)('available_zone_image', s['available_zone_image']),
            available_zone_list: zones,
        };
    }
    async adminLandingHome() {
        const [dataRows, bizRows, modules, promos, features, criterias, testimonials, socials, zones, mzLinks,] = await Promise.all([
            this.prisma.data_settings.findMany({ where: { type: 'admin_landing_page' } }),
            this.prisma.business_settings.findMany({
                where: {
                    key: {
                        in: [
                            'business_name',
                            'logo',
                            'icon',
                            'email_address',
                            'phone',
                            'address',
                            'footer_text',
                            'system_language',
                            'backgroundChange',
                            'toggle_store_registration',
                            'toggle_dm_registration',
                        ],
                    },
                },
            }),
            this.prisma.modules.findMany({ where: { status: 1 }, orderBy: { id: 'asc' } }),
            this.prisma.admin_promotional_banners.findMany({ where: { status: 1 }, orderBy: { id: 'desc' } }),
            this.prisma.admin_features.findMany({ where: { status: 1 }, orderBy: { id: 'desc' } }),
            this.prisma.admin_special_criterias.findMany({ where: { status: 1 }, orderBy: { id: 'desc' } }),
            this.prisma.admin_testimonials.findMany({ where: { status: 1 }, orderBy: { id: 'desc' } }),
            this.prisma.social_media.findMany({ where: { status: 1 }, orderBy: { id: 'asc' } }),
            this.prisma.zones.findMany({ where: { status: 1 }, select: { id: true, name: true, display_name: true }, orderBy: { name: 'asc' } }),
            this.prisma.module_zone.findMany({ select: { zone_id: true, module_id: true } }),
        ]);
        const s = {};
        for (const r of dataRows)
            if (r.key)
                s[r.key] = r.value ?? '';
        const b = {};
        for (const r of bizRows)
            if (r.key)
                b[r.key] = r.value ?? '';
        const modNameMap = new Map(modules.map((m) => [String(m.id), m.module_name]));
        const availableZoneList = zones.map((z) => ({
            id: Number(z.id),
            name: z.name,
            display_name: z.display_name || z.name,
            modules: mzLinks
                .filter((l) => String(l.zone_id) === String(z.id))
                .map((l) => modNameMap.get(String(l.module_id)))
                .filter(Boolean),
        }));
        return {
            business_name: b['business_name'] || 'Smart Vyapaar',
            logo_full_url: (0, api_v1_helpers_1.fullUrl)('business', b['logo']),
            icon_full_url: (0, api_v1_helpers_1.fullUrl)('business', b['icon']),
            email: b['email_address'] || '',
            phone: b['phone'] || '',
            address: b['address'] || '',
            footer_text: b['footer_text'] || 'Copyright ©2025 Bizops Smart Solutions Pvt Ltd. All rights reserved.',
            toggle_store_registration: Number(b['toggle_store_registration'] ?? 1),
            toggle_dm_registration: Number(b['toggle_dm_registration'] ?? 1),
            refund_policy_status: Number(s['refund_policy_status'] ?? 0),
            shipping_policy_status: Number(s['shipping_policy_status'] ?? 0),
            cancellation_policy_status: Number(s['cancellation_policy_status'] ?? 0),
            background_colors: (0, api_v1_helpers_1.parseJson)(s['backgroundChange'] || b['backgroundChange'], { primary_1_hex: '#291c8d', primary_1_rgb: '41, 28, 141', primary_2_hex: '#e0b230', primary_2_rgb: '224, 178, 48' }),
            languages: (0, api_v1_helpers_1.parseJson)(b['system_language'], [{ code: 'en', status: 1, default: true }]),
            fixed_header_title: s['fixed_header_title'] || 'Apka Apna Smart Business Expert',
            fixed_header_sub_title: s['fixed_header_sub_title'] || 'More than just a reliable eCommerce platform',
            fixed_module_title: s['fixed_module_title'] || 'Your eCommerce venture starts here !',
            fixed_module_sub_title: s['fixed_module_sub_title'] || 'Enjoy all services in one platform',
            fixed_referal_title: s['fixed_referal_title'] || 'Earn point by',
            fixed_referal_sub_title: s['fixed_referal_sub_title'] || 'Refer Your Friend',
            fixed_newsletter_title: s['fixed_newsletter_title'] || 'Sign Up to Our Newsletter',
            fixed_newsletter_sub_title: s['fixed_newsletter_sub_title'] || 'Receive Latest News, Updates and Many Other News Every Week',
            fixed_footer_article_title: s['fixed_footer_article_title'] || 'Smart Vyapaar is a complete multivendor eCommerce solution.',
            fixed_link: (0, api_v1_helpers_1.parseJson)(s['fixed_link'], null),
            feature_title: s['feature_title'] || 'Why Choose Smart Vyapaar',
            feature_short_description: s['feature_short_description'] || '',
            earning_title: s['earning_title'] || '',
            earning_sub_title: s['earning_sub_title'] || '',
            earning_seller_image_full_url: (0, api_v1_helpers_1.fullUrl)('earning', s['earning_seller_image']),
            earning_delivery_image_full_url: (0, api_v1_helpers_1.fullUrl)('earning', s['earning_delivery_image']),
            seller_app_earning_links: (0, api_v1_helpers_1.parseJson)(s['seller_app_earning_links'], null),
            dm_app_earning_links: (0, api_v1_helpers_1.parseJson)(s['dm_app_earning_links'], null),
            why_choose_title: s['why_choose_title'] || '',
            available_zone_status: Number(s['available_zone_status'] || 0),
            available_zone_title: s['available_zone_title'] || 'Available Delivery Areas / Zones',
            available_zone_short_description: s['available_zone_short_description'] || '',
            available_zone_image_full_url: (0, api_v1_helpers_1.fullUrl)('available_zone_image', s['available_zone_image']),
            available_zone_list: availableZoneList,
            counter_section: (0, api_v1_helpers_1.parseJson)(s['counter_section'], null),
            download_user_app_title: s['download_user_app_title'] || 'Download User App',
            download_user_app_sub_title: s['download_user_app_sub_title'] || '',
            download_user_app_image_full_url: (0, api_v1_helpers_1.fullUrl)('download_user_app_image', s['download_user_app_image']),
            download_user_app_links: (0, api_v1_helpers_1.parseJson)(s['download_user_app_links'], null),
            testimonial_title: s['testimonial_title'] || 'What Our Customers Say',
            contact_us_title: s['contact_us_title'] || 'Contact Us',
            contact_us_sub_title: s['contact_us_sub_title'] || '',
            contact_us_image_full_url: (0, api_v1_helpers_1.fullUrl)('contact_us_image', s['contact_us_image']),
            opening_time: s['opening_time'] || '',
            closing_time: s['closing_time'] || '',
            opening_day: s['opening_day'] || '',
            closing_day: s['closing_day'] || '',
            modules: modules.map((m) => ({
                ...m,
                icon_full_url: (0, api_v1_helpers_1.fullUrl)('module', m.icon),
                thumbnail_full_url: (0, api_v1_helpers_1.fullUrl)('module', m.thumbnail),
            })),
            promotional_banners: promos.map((p) => ({
                ...p,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('promotional_banner', p.image),
            })),
            features: features.map((f) => ({
                ...f,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('admin_feature', f.image),
            })),
            criterias: criterias.map((c) => ({
                ...c,
                image_full_url: (0, api_v1_helpers_1.fullUrl)('special_criteria', c.image),
            })),
            testimonials: testimonials.map((t) => ({
                ...t,
                reviewer_image_full_url: (0, api_v1_helpers_1.fullUrl)('reviewer_image', t.reviewer_image),
                company_image_full_url: (0, api_v1_helpers_1.fullUrl)('reviewer_company_image', t.company_image),
            })),
            social_media: socials,
        };
    }
    async extraCharge(distance, res) {
        if (distance === undefined || distance === '') {
            return res.status(403).json((0, api_v1_helpers_1.apiError)('distance', 'The distance field is required.'));
        }
        const dist = Number(distance || 1);
        const vehicle = await this.prisma.d_m_vehicles.findFirst({
            where: {
                status: 1,
                OR: [
                    { starting_coverage_area: { lte: dist }, maximum_coverage_area: { gte: dist } },
                    { starting_coverage_area: { gte: dist } },
                ],
            },
            orderBy: { starting_coverage_area: 'asc' },
        });
        return res.status(200).json(Number(vehicle?.extra_charges ?? 0));
    }
    async getVehicles() {
        return this.prisma.d_m_vehicles.findMany({
            where: { status: 1 },
            select: { id: true, type: true },
        });
    }
};
exports.ConfigV1Controller = ConfigV1Controller;
__decorate([
    (0, common_1.Get)('configurations'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getExternalSelfConfig", null);
__decorate([
    (0, common_1.Get)('configurations/get-external'),
    __param(0, (0, common_1.Query)('drivemond_base_url')),
    __param(1, (0, common_1.Query)('drivemond_token')),
    __param(2, (0, common_1.Query)('mart_token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getExternalConfiguration", null);
__decorate([
    (0, common_1.Post)('configurations/store'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "updateExternalConfiguration", null);
__decorate([
    (0, common_1.Get)('terms-and-conditions'),
    __param(0, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "terms", null);
__decorate([
    (0, common_1.Get)('about-us'),
    __param(0, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "aboutUs", null);
__decorate([
    (0, common_1.Get)('privacy-policy'),
    __param(0, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "privacyPolicy", null);
__decorate([
    (0, common_1.Get)('refund-policy'),
    __param(0, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "refundPolicy", null);
__decorate([
    (0, common_1.Get)('shipping-policy'),
    __param(0, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "shippingPolicy", null);
__decorate([
    (0, common_1.Get)('cancelation'),
    __param(0, (0, common_1.Headers)('x-localization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "cancelation", null);
__decorate([
    (0, common_1.Get)('zone/list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getZones", null);
__decorate([
    (0, common_1.Get)('zone/check'),
    __param(0, (0, common_1.Query)('lat')),
    __param(1, (0, common_1.Query)('lng')),
    __param(2, (0, common_1.Query)('zone_id')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "zonesCheck", null);
__decorate([
    (0, common_1.Get)('module'),
    __param(0, (0, common_1.Headers)('zoneid')),
    __param(1, (0, common_1.Query)('zone_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getModules", null);
__decorate([
    (0, common_1.Get)('testimonial'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getTestimonials", null);
__decorate([
    (0, common_1.Get)('config'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "configuration", null);
__decorate([
    (0, common_1.Get)('config/get-zone-id'),
    __param(0, (0, common_1.Query)('lat')),
    __param(1, (0, common_1.Query)('lng')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getZone", null);
__decorate([
    (0, common_1.Get)('config/place-api-autocomplete'),
    __param(0, (0, common_1.Query)('search_text')),
    __param(1, (0, common_1.Headers)('x-localization')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "placeApiAutocomplete", null);
__decorate([
    (0, common_1.Get)('config/distance-api'),
    __param(0, (0, common_1.Query)('origin_lat')),
    __param(1, (0, common_1.Query)('origin_lng')),
    __param(2, (0, common_1.Query)('destination_lat')),
    __param(3, (0, common_1.Query)('destination_lng')),
    __param(4, (0, common_1.Query)('mode')),
    __param(5, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "distanceApi", null);
__decorate([
    (0, common_1.Get)('config/direction-api'),
    __param(0, (0, common_1.Query)('origin_lat')),
    __param(1, (0, common_1.Query)('origin_lng')),
    __param(2, (0, common_1.Query)('destination_lat')),
    __param(3, (0, common_1.Query)('destination_lng')),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "directionApi", null);
__decorate([
    (0, common_1.Get)('config/place-api-details'),
    __param(0, (0, common_1.Query)('placeid')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "placeApiDetails", null);
__decorate([
    (0, common_1.Get)('config/geocode-api'),
    __param(0, (0, common_1.Query)('lat')),
    __param(1, (0, common_1.Query)('lng')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "geocodeApi", null);
__decorate([
    (0, common_1.Get)('config/get-PaymentMethods'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getPaymentMethods", null);
__decorate([
    (0, common_1.Get)('offline_payment_method_list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "offlinePaymentMethodList", null);
__decorate([
    (0, common_1.Get)('landing-page'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "landingPage", null);
__decorate([
    (0, common_1.Get)('react-landing-page'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "reactLandingPage", null);
__decorate([
    (0, common_1.Get)('flutter-landing-page'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "flutterLandingPage", null);
__decorate([
    (0, common_1.Get)('admin-landing-home'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "adminLandingHome", null);
__decorate([
    (0, common_1.Get)('vehicle/extra_charge'),
    __param(0, (0, common_1.Query)('distance')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "extraCharge", null);
__decorate([
    (0, common_1.Get)('get-vehicles'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ConfigV1Controller.prototype, "getVehicles", null);
exports.ConfigV1Controller = ConfigV1Controller = __decorate([
    (0, common_1.Controller)('v1'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ConfigV1Controller);
//# sourceMappingURL=config-v1.controller.js.map