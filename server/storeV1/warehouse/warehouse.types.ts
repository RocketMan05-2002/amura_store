// ============================================================================
// STORE V1 / WAREHOUSE — Zod schemas + TS interfaces
// ============================================================================

import { z } from 'zod';

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

// ----------------------------------------------------------------------------
// Persisted shapes (DDB rows)
// ----------------------------------------------------------------------------

export interface WarehouseImageRef {
    key?: string;
}

// All warehouse-domain rows live in store-v1-warehouses.
export interface WarehouseRow {
    warehouseId: string; // PK
    sk: 'META';
    tenantId: string; // GSI PK (tenantId-name-index, sparse — META only)
    name: string;
    description?: string;
    image?: WarehouseImageRef;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface WarehouseRegionBindingRow {
    warehouseId: string; // PK
    sk: string; // SK = `REGION_BINDING#${bindingId}`
    bindingId: string;
    regionId: string; // GSI PK (regionId-warehouseId-index, sparse — REGION_BINDING only)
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
export const createWarehouseSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
});
export type CreateWarehouseRequest = z.infer<typeof createWarehouseSchema>;

export const updateWarehouseSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
});
export type UpdateWarehouseRequest = z.infer<typeof updateWarehouseSchema>;

export const getWarehouseSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetWarehouseRequest = z.infer<typeof getWarehouseSchema>;

export const deleteWarehouseSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteWarehouseRequest = z.infer<typeof deleteWarehouseSchema>;

export const listWarehousesSchema = z.object({
    tenantId: z.string().min(1),
    namePrefix: z.string().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListWarehousesRequest = z.infer<typeof listWarehousesSchema>;

export const getWarehouseHistorySchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
});
export type GetWarehouseHistoryRequest = z.infer<typeof getWarehouseHistorySchema>;

// --- Warehouse ↔ Region bindings -------------------------------------------
export const upsertWarehouseRegionBindingSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid().optional(), // present → update, absent → create
    regionId: z.string().uuid(),
    isActive: z.boolean().default(true),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpsertWarehouseRegionBindingRequest = z.infer<typeof upsertWarehouseRegionBindingSchema>;

export const deleteWarehouseRegionBindingSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid(),
});
export type DeleteWarehouseRegionBindingRequest = z.infer<typeof deleteWarehouseRegionBindingSchema>;

export const listWarehouseRegionBindingsSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    regionId: z.string().uuid().optional(),
    activeOnly: z.boolean().optional(),
});
export type ListWarehouseRegionBindingsRequest = z.infer<typeof listWarehouseRegionBindingsSchema>;

export const listBindingsByRegionSchema = z.object({
    regionId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListBindingsByRegionRequest = z.infer<typeof listBindingsByRegionSchema>;

// ----------------------------------------------------------------------------
// Common response shape
// ----------------------------------------------------------------------------
export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}

// ----------------------------------------------------------------------------
// Denormalised view returned by POST /storeV1/warehouse/getWarehouseById.
// One call → warehouse master + the regions it serves (active bindings) + the
// products stocked in it (physical + digital) + each product's pricings filtered
// to the served regions. Two parallel collections under warehouse (regions[]
// and products[]), not nested.
// ----------------------------------------------------------------------------
export interface WarehouseByIdPricingView {
    pricingId: string;
    regionId: string;
    amount: number;
    taxPercent?: number;
    currencyCode?: string;
    couponId?: string;
    campaignId?: string;
    validFrom?: string;
    validTill?: string;
}

export interface WarehouseByIdProductView {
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
    pricings: WarehouseByIdPricingView[];
}

export interface WarehouseByIdRegionView {
    regionId: string;
    name: string;
    description?: string;
    image?: { key?: string };
    countries: string[];
    regionBindingId: string;
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
}

export interface WarehouseByIdView {
    tenantId: string;
    warehouse: {
        warehouseId: string;
        name: string;
        description?: string;
        image?: WarehouseImageRef;
        createdBy: string;
        createdOn: string;
        updatedBy?: string;
        updatedOn?: string;
        regions: WarehouseByIdRegionView[];
        products: WarehouseByIdProductView[];
    };
}
