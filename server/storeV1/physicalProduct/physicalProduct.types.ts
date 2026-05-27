// ============================================================================
// STORE V1 / PHYSICAL_PRODUCT — Zod schemas + TS interfaces
// One file holds the validation schema (request shape) and the persisted shape.
// ============================================================================

import { z } from 'zod';
import { DIMENSION_UNITS, WEIGHT_UNITS } from '../common/store.constants';

// ----------------------------------------------------------------------------
// Persisted shapes (DynamoDB rows)
// ----------------------------------------------------------------------------

export interface PhysicalProductImageRef {
    key?: string;
}

// All physical-product-domain rows live in store-v1-physical-products.
// PK = physicalProductId, SK = sk (META | TEXT_ATTR#… | IMAGE#… | MEASUREMENT#… | WAREHOUSE_BINDING#… | AUDIT#…)
export interface PhysicalProductRow {
    physicalProductId: string; // PK
    sk: 'META'; // SK
    tenantId: string; // GSI PK (tenantId-title-index) — only on META
    title: string; // GSI SK
    description?: string;
    profileImage?: PhysicalProductImageRef;
    isActive: boolean;
    isReturnable: boolean;
    isCancellable: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface PhysicalProductTextAttributeRow {
    physicalProductId: string; // PK
    sk: string; // SK = `TEXT_ATTR#${attributeId}`
    attributeId: string;
    title: string;
    content: string;
    sortOrder: number;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface PhysicalProductImageRow {
    physicalProductId: string; // PK
    sk: string; // SK = `IMAGE#${imageId}`
    imageId: string;
    tagName: string;
    imageKey: string;
    altText?: string;
    sortOrder: number;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface PhysicalProductMeasurementRow {
    physicalProductId: string; // PK
    sk: string; // SK = `MEASUREMENT#DIMENSION` | `MEASUREMENT#WEIGHT`
    measurementType: 'DIMENSION' | 'WEIGHT';
    unit: string;
    // Dimension fields (all optional)
    height?: number;
    length?: number;
    breadth?: number;
    diameter?: number;
    depth?: number;
    // Weight field
    value?: number;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----------------------------------------------------------------------------
// Physical Product ↔ Warehouse binding row
// One row per (physicalProduct × warehouse × period). Multiple rows per warehouse
// allowed (different validity windows).
// Note: Available/Cancellable/Returnable flags moved to the cross-cutting
//       permission-periods table (parentType=PHYSICAL_PRODUCT) — they are NOT
//       per warehouse; they're physical-product-level period rules.
// ----------------------------------------------------------------------------
export interface PhysicalProductWarehouseBindingRow {
    physicalProductId: string; // PK
    sk: string; // SK = `WAREHOUSE_BINDING#${bindingId}`
    bindingId: string;
    warehouseId: string; // GSI PK (warehouseId-physicalProductId-index)
    qty: number;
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

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

// Inline image shape — used by both the dedicated /image/upsert endpoint and
// the `images[]` arrays on Create/Update Physical Product.
// `imageId` auto-generated server-side when omitted.
export const physicalProductImageInputSchema = z.object({
    tagName: z.string().min(1).optional(),
    imageKey: z.string().min(1).optional(),
    altText: z.string().optional(),
    sortOrder: z.number().int().nonnegative().default(0),
});
export type PhysicalProductImageInput = z.infer<typeof physicalProductImageInputSchema>;

// --- Create / Update / Get / Delete / List Physical Product (summary fields) --
export const createPhysicalProductSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    profileImage: z.object({ key: z.string().min(1) }).optional(),
    isActive: z.boolean().default(true),
    isReturnable: z.boolean().default(false),
    isCancellable: z.boolean().default(false),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
    // Optional gallery images attached at creation time
    images: z.array(physicalProductImageInputSchema).optional(),
    // Optional measurement sub-rows. When present, persisted as MEASUREMENT#DIMENSION /
    // MEASUREMENT#WEIGHT sk-rows by the service. Same shapes used by createWithDetails.
    dimension: z
        .object({
            unit: z.enum(DIMENSION_UNITS),
            height: z.number().positive().optional(),
            length: z.number().positive().optional(),
            breadth: z.number().positive().optional(),
            diameter: z.number().positive().optional(),
            depth: z.number().positive().optional(),
        })
        .optional(),
    weight: z
        .object({
            unit: z.enum(WEIGHT_UNITS).optional(),
            value: z.number().positive().optional(),
        })
        .optional(),
});
export type CreatePhysicalProductRequest = z.infer<typeof createPhysicalProductSchema>;

// --- One-shot Create Physical Product With Details ----------------------------
// Single API that writes the master row plus every sub-entity from the wireframe:
// shipping (dimension/weight) + permissions[] + warehouseBindings[] + pricing[].
// Fail-fast: master + any successful sub-writes are persisted; caller cleans up.
export const createPhysicalProductWithDetailsSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    profileImage: z.object({ key: z.string().min(1) }).optional(),
    // Shipping — both optional; if present, gets written as MEASUREMENT#DIMENSION / MEASUREMENT#WEIGHT.
    dimension: z
        .object({
            unit: z.enum(DIMENSION_UNITS),
            height: z.number().positive().optional(),
            length: z.number().positive().optional(),
            breadth: z.number().positive().optional(),
            diameter: z.number().positive().optional(),
            depth: z.number().positive().optional(),
        })
        .optional(),
    weight: z
        .object({
            unit: z.enum(WEIGHT_UNITS).optional(),
            value: z.number().positive().optional(),
        })
        .optional(),
    permissions: z
        .array(
            z.object({
                isAvailable: z.boolean().optional(),
                isCancellable: z.boolean().optional(),
                isReturnable: z.boolean().optional(),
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
export type CreatePhysicalProductWithDetailsRequest = z.infer<typeof createPhysicalProductWithDetailsSchema>;

export const updatePhysicalProductSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    profileImage: z.object({ key: z.string().min(1) }).optional(),
    deleteProfileImage: z.boolean().optional(),
    isActive: z.boolean().optional(),
    isReturnable: z.boolean().optional(),
    isCancellable: z.boolean().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
    // Optional images to ADD to the physical product (existing rows untouched).
    // For per-image edit / delete, use /storeV1/physicalProduct/image/{upsert,delete}.
    images: z.array(physicalProductImageInputSchema).optional(),
});
export type UpdatePhysicalProductRequest = z.infer<typeof updatePhysicalProductSchema>;

export const getPhysicalProductSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetPhysicalProductRequest = z.infer<typeof getPhysicalProductSchema>;

export const deletePhysicalProductSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeletePhysicalProductRequest = z.infer<typeof deletePhysicalProductSchema>;

export const listPhysicalProductsSchema = z.object({
    tenantId: z.string().min(1),
    titlePrefix: z.string().optional(),
    activeOnly: z.boolean().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListPhysicalProductsRequest = z.infer<typeof listPhysicalProductsSchema>;

// --- Text attributes -------------------------------------------------------
export const upsertTextAttributeSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    attributeId: z.string().uuid().optional(), // present → update, absent → create
    title: z.string().min(1).optional(),
    content: z.string().min(1).optional(),
    sortOrder: z.number().int().nonnegative().default(0),
});
export type UpsertTextAttributeRequest = z.infer<typeof upsertTextAttributeSchema>;

export const deleteTextAttributeSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    attributeId: z.string().uuid(),
});
export type DeleteTextAttributeRequest = z.infer<typeof deleteTextAttributeSchema>;

export const listTextAttributesSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    title: z.string().optional(), // exact title filter
});
export type ListTextAttributesRequest = z.infer<typeof listTextAttributesSchema>;

// --- Images ----------------------------------------------------------------
export const upsertImageSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    imageId: z.string().uuid().optional(),
    tagName: z.string().min(1).optional(),
    imageKey: z.string().min(1).optional(),
    altText: z.string().optional(),
    sortOrder: z.number().int().nonnegative().default(0),
});
export type UpsertImageRequest = z.infer<typeof upsertImageSchema>;

export const deleteImageSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    imageId: z.string().uuid(),
});
export type DeleteImageRequest = z.infer<typeof deleteImageSchema>;

export const listImagesSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    tagName: z.string().optional(),
});
export type ListImagesRequest = z.infer<typeof listImagesSchema>;

// --- Measurements ----------------------------------------------------------
export const upsertDimensionSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    unit: z.enum(DIMENSION_UNITS).optional(),
    height: z.number().positive().optional(),
    length: z.number().positive().optional(),
    breadth: z.number().positive().optional(),
    diameter: z.number().positive().optional(),
    depth: z.number().positive().optional(),
});
export type UpsertDimensionRequest = z.infer<typeof upsertDimensionSchema>;

export const upsertWeightSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    unit: z.enum(WEIGHT_UNITS).optional(),
    value: z.number().positive().optional(),
});
export type UpsertWeightRequest = z.infer<typeof upsertWeightSchema>;

export const getMeasurementsSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetMeasurementsRequest = z.infer<typeof getMeasurementsSchema>;

// --- Physical Product ↔ Warehouse bindings ---------------------------------
// Stock allocation only. Permissions live in the permission-periods table.
export const upsertPhysicalProductWarehouseBindingSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid().optional(), // present → update, absent → create
    warehouseId: z.string().uuid(),
    qty: z.number().int().nonnegative().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpsertPhysicalProductWarehouseBindingRequest = z.infer<typeof upsertPhysicalProductWarehouseBindingSchema>;

export const deletePhysicalProductWarehouseBindingSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid(),
});
export type DeletePhysicalProductWarehouseBindingRequest = z.infer<typeof deletePhysicalProductWarehouseBindingSchema>;

export const listPhysicalProductWarehouseBindingsSchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    warehouseId: z.string().uuid().optional(), // optional filter
});
export type ListPhysicalProductWarehouseBindingsRequest = z.infer<typeof listPhysicalProductWarehouseBindingsSchema>;

export const listBindingsByWarehouseSchema = z.object({
    warehouseId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListBindingsByWarehouseRequest = z.infer<typeof listBindingsByWarehouseSchema>;

// --- History ---------------------------------------------------------------
export const getPhysicalProductHistorySchema = z.object({
    physicalProductId: z.string().uuid(),
    tenantId: z.string().min(1),
    entityType: z.string().optional(), // PHYSICAL_PRODUCT | PHYSICAL_PRODUCT_TEXT_ATTRIBUTE | PHYSICAL_PRODUCT_IMAGE | PHYSICAL_PRODUCT_MEASUREMENT
    entityId: z.string().optional(),
    limit: z.number().int().positive().max(200).optional(),
});
export type GetPhysicalProductHistoryRequest = z.infer<typeof getPhysicalProductHistorySchema>;

// ----------------------------------------------------------------------------
// Common response shape
// ----------------------------------------------------------------------------
export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}

// ----------------------------------------------------------------------------
// Denormalised view returned by POST /storeV1/physicalProduct/getProductById.
// One call → master + metadata + reachable regions (via warehouse bindings) +
// each warehouse stocking the product in that region + the region's pricing
// row (region-scoped in the schema; duplicated under every warehouse in the
// same region for display convenience).
// ----------------------------------------------------------------------------
export interface PhysicalProductByIdPricingView {
    pricingId: string;
    amount: number;
    taxPercent?: number;
    currencyCode?: string;
    couponId?: string;
    campaignId?: string;
    validFrom?: string;
    validTill?: string;
}

export interface PhysicalProductByIdWarehouseView {
    warehouseId: string;
    name: string;
    description?: string;
    image?: { key?: string };
    bindingId: string;
    qty: number;
    validFrom?: string;
    validTill?: string;
    pricing: PhysicalProductByIdPricingView | null;
}

export interface PhysicalProductByIdRegionView {
    regionId: string;
    name: string;
    description?: string;
    image?: { key?: string };
    countries: string[];
    warehouses: PhysicalProductByIdWarehouseView[];
}

export interface PhysicalProductByIdView {
    tenantId: string;
    product: {
        physicalProductId: string;
        title: string;
        description?: string;
        profileImage?: PhysicalProductImageRef;
        isActive: boolean;
        isReturnable: boolean;
        isCancellable: boolean;
        validFrom?: string;
        validTill?: string;
        createdBy: string;
        createdOn: string;
        updatedBy?: string;
        updatedOn?: string;
        metadata: {
            textAttributes: Array<
                Pick<PhysicalProductTextAttributeRow, 'attributeId' | 'title' | 'content' | 'sortOrder'>
            >;
            images: Array<Pick<PhysicalProductImageRow, 'imageId' | 'tagName' | 'imageKey' | 'altText' | 'sortOrder'>>;
            dimension?: {
                unit: string;
                height?: number;
                length?: number;
                breadth?: number;
                diameter?: number;
                depth?: number;
            };
            weight?: { unit?: string; value?: number };
        };
        regions: PhysicalProductByIdRegionView[];
    };
}
