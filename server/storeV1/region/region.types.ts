// ============================================================================
// STORE V1 / REGION — Zod schemas + TS interfaces
// ============================================================================

import { z } from 'zod';

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

// ----------------------------------------------------------------------------
// Persisted shapes (DDB rows)
// ----------------------------------------------------------------------------

export interface RegionImageRef {
    key?: string;
}

// All region-domain rows live in store-v1-regions.
export interface RegionRow {
    regionId: string; // PK
    sk: 'META';
    tenantId: string; // GSI PK (tenantId-name-index, sparse — META only)
    name: string;
    description?: string;
    image?: RegionImageRef;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface RegionCountryBindingRow {
    regionId: string; // PK
    sk: string; // SK = `COUNTRY_BINDING#${bindingId}`
    bindingId: string;
    country: string; // GSI PK (country-regionId-index, sparse — COUNTRY_BINDING only)
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----------------------------------------------------------------------------
// Request schemas
// ----------------------------------------------------------------------------
export const createRegionSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
});
export type CreateRegionRequest = z.infer<typeof createRegionSchema>;

export const updateRegionSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
});
export type UpdateRegionRequest = z.infer<typeof updateRegionSchema>;

export const getRegionSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetRegionRequest = z.infer<typeof getRegionSchema>;

export const deleteRegionSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteRegionRequest = z.infer<typeof deleteRegionSchema>;

export const listRegionsSchema = z.object({
    tenantId: z.string().min(1),
    namePrefix: z.string().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListRegionsRequest = z.infer<typeof listRegionsSchema>;

export const getRegionHistorySchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
});
export type GetRegionHistoryRequest = z.infer<typeof getRegionHistorySchema>;

// --- Region ↔ Country bindings ---------------------------------------------
export const upsertRegionCountryBindingSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid().optional(), // present → update, absent → create
    country: z.string().min(1, 'country is required'),
    isActive: z.boolean().default(true),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpsertRegionCountryBindingRequest = z.infer<typeof upsertRegionCountryBindingSchema>;

export const deleteRegionCountryBindingSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid(),
});
export type DeleteRegionCountryBindingRequest = z.infer<typeof deleteRegionCountryBindingSchema>;

export const listRegionCountryBindingsSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    country: z.string().optional(),
    activeOnly: z.boolean().optional(),
});
export type ListRegionCountryBindingsRequest = z.infer<typeof listRegionCountryBindingsSchema>;

export const listBindingsByCountrySchema = z.object({
    country: z.string().min(1),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListBindingsByCountryRequest = z.infer<typeof listBindingsByCountrySchema>;

// ----------------------------------------------------------------------------
// Common response shape
// ----------------------------------------------------------------------------
export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}

// ----------------------------------------------------------------------------
// Denormalised view returned by POST /storeV1/region/getRegionById.
// One call → region master + countries + warehouses serving the region (active
// bindings) + products stocked in each warehouse (physical + digital) + pricing
// per (product, region). Pricing is region-scoped so a product has at most one
// pricing object in this view; the same row is duplicated under every warehouse
// stocking that product in this region.
// ----------------------------------------------------------------------------
export interface RegionByIdPricingView {
    pricingId: string;
    amount: number;
    taxPercent?: number;
    currencyCode?: string;
    couponId?: string;
    campaignId?: string;
    validFrom?: string;
    validTill?: string;
}

export interface RegionByIdProductView {
    productId: string;
    productType: 'physical' | 'digital';
    title: string;
    description?: string;
    image?: { key?: string };
    isActive: boolean;
    bindingId: string;
    qty: number;
    validFrom?: string;
    validTill?: string;
    pricing: RegionByIdPricingView | null;
}

export interface RegionByIdWarehouseView {
    warehouseId: string;
    name: string;
    description?: string;
    image?: { key?: string };
    regionBindingId: string;
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
    products: RegionByIdProductView[];
}

export interface RegionByIdView {
    tenantId: string;
    region: {
        regionId: string;
        name: string;
        description?: string;
        image?: RegionImageRef;
        createdBy: string;
        createdOn: string;
        updatedBy?: string;
        updatedOn?: string;
        countries: string[];
        warehouses: RegionByIdWarehouseView[];
    };
}
