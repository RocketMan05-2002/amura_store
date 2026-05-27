// ============================================================================
// STORE V1 / DIGITAL PRODUCT — Zod schemas + TS interfaces
//
// A Digital Product is intentionally minimal compared to PhysicalProduct:
//   - master fields (title/description/isActive/validity)
//   - warehouse bindings (qty + validity)
// Permissions and pricing live in the cross-cutting tables, referenced via
// parentType = DIGITAL_PRODUCT.
// All digital-product-domain rows live in `store-v1-digital-products`.
// ============================================================================

import { z } from 'zod';

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

// ----------------------------------------------------------------------------
// Persisted shapes (DDB rows)
// ----------------------------------------------------------------------------

// S3-key wrapper for the master image (UI uploads to S3 first, then sends us
// the key string). Mirrors physicalProduct's `ProfileImage` shape.
export interface DigitalProductImageRef {
    key?: string;
}

export interface DigitalProductRow {
    digitalProductId: string; // PK
    sk: 'META'; // SK
    tenantId: string; // GSI PK (tenantId-title-index, sparse — META only)
    title: string; // GSI SK
    description?: string;
    image?: DigitalProductImageRef;
    linkedItemId?: string; // opaque "Type and Select (item name)" reference
    isActive: boolean;
    validFrom?: string; // ISO date
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface DigitalProductWarehouseBindingRow {
    digitalProductId: string; // PK
    sk: string; // SK = `WAREHOUSE_BINDING#${bindingId}`
    bindingId: string;
    warehouseId: string; // GSI PK (warehouseId-digitalProductId-index, sparse)
    qty: number;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----------------------------------------------------------------------------
// Request schemas — Master CRUD
// ----------------------------------------------------------------------------
export const createDigitalProductSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    linkedItemId: z.string().min(1).optional(),
    isActive: z.boolean().default(true),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type CreateDigitalProductRequest = z.infer<typeof createDigitalProductSchema>;

export const updateDigitalProductSchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
    linkedItemId: z.string().min(1).optional(),
    isActive: z.boolean().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpdateDigitalProductRequest = z.infer<typeof updateDigitalProductSchema>;

export const getDigitalProductSchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetDigitalProductRequest = z.infer<typeof getDigitalProductSchema>;

export const deleteDigitalProductSchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteDigitalProductRequest = z.infer<typeof deleteDigitalProductSchema>;

export const listDigitalProductsSchema = z.object({
    tenantId: z.string().min(1),
    titlePrefix: z.string().optional(),
    activeOnly: z.boolean().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListDigitalProductsRequest = z.infer<typeof listDigitalProductsSchema>;

export const getDigitalProductHistorySchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    entityType: z.string().optional(),
    entityId: z.string().optional(),
});
export type GetDigitalProductHistoryRequest = z.infer<typeof getDigitalProductHistorySchema>;

// ----------------------------------------------------------------------------
// Request schemas — Warehouse bindings
// ----------------------------------------------------------------------------
export const upsertDigitalProductWarehouseBindingSchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid().optional(), // present → update, absent → create
    warehouseId: z.string().uuid(),
    qty: z.number().int().nonnegative().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpsertDigitalProductWarehouseBindingRequest = z.infer<typeof upsertDigitalProductWarehouseBindingSchema>;

export const deleteDigitalProductWarehouseBindingSchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid(),
});
export type DeleteDigitalProductWarehouseBindingRequest = z.infer<typeof deleteDigitalProductWarehouseBindingSchema>;

export const listDigitalProductWarehouseBindingsSchema = z.object({
    digitalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    warehouseId: z.string().uuid().optional(),
});
export type ListDigitalProductWarehouseBindingsRequest = z.infer<typeof listDigitalProductWarehouseBindingsSchema>;

export const listDigitalProductBindingsByWarehouseSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListDigitalProductBindingsByWarehouseRequest = z.infer<typeof listDigitalProductBindingsByWarehouseSchema>;

// ----------------------------------------------------------------------------
// Request schema — One-shot Create With Details
// Mirrors the wireframe: master + permissions + warehouse bindings + pricing
// in a single API call. The service fans out to the cross-cutting modules.
// ----------------------------------------------------------------------------
export const createDigitalProductWithDetailsSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    linkedItemId: z.string().min(1).optional(),
    permissions: z
        .array(
            z.object({
                isAvailable: z.boolean().optional().default(true),
                hasMoneyBack: z.boolean().optional(),
                validFrom: isoDate.optional(),
                validTill: isoDate.optional(),
                campaignId: z.string().uuid().optional(),
            }),
        )
        .optional(),
    warehouseBindings: z
        .array(
            z.object({
                warehouseId: z.string().uuid(),
                qty: z.number().int().nonnegative().optional(),
                validFrom: isoDate.optional(),
                validTill: isoDate.optional(),
            }),
        )
        .optional(),
    pricing: z
        .array(
            z.object({
                regionId: z.string().uuid(),
                amount: z.number().nonnegative().optional(),
                taxPercent: z.number().min(0).max(100).optional(),
                currencyCode: z.string().min(1).optional(),
                couponId: z.string().uuid().optional(),
                validFrom: isoDate.optional(),
                validTill: isoDate.optional(),
                campaignId: z.string().uuid().optional(),
            }),
        )
        .optional(),
});
export type CreateDigitalProductWithDetailsRequest = z.infer<typeof createDigitalProductWithDetailsSchema>;

// ----------------------------------------------------------------------------
// Common response shape
// ----------------------------------------------------------------------------
export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
