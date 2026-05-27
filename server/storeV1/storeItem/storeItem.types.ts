// ============================================================================
// STORE V1 / STORE-ITEM — Store ↔ StoreItem ↔ Offering
//
// storeItem is the store-facing row (qty, pricing). Holds `offeringId` as a
// FK — equal to the roomConfigCardId, which is the offering identity in
// storeV1. The offering and its product/service bindings live under the
// offering library partition (see offering module) and are not owned by the
// storeItem.
// Cross-cutting Pricing rows live in `store-v1-pricing` (parentType=STORE_ITEM,
// parentId=storeItemId).
// ============================================================================

import { z } from 'zod';

// StoreItems live in `store-v1-stores` with sk = `STORE_ITEM#<storeItemId>`.
// `tenantId` is needed for cross-tenant filtering on the offeringId-storeId GSI.
export interface StoreItemRow {
    storeId: string; // PK
    sk: string; // SK = `STORE_ITEM#${storeItemId}`
    storeItemId: string;
    offeringId: string; // FK pointing to OFFERING#<offeringId> row; used for GSI query
    qty: number;
    tenantId: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Request schemas -----------------------------------------------------

// Pricing rows submitted inline at create-time. Mirrors UpsertPricingRequest
// shape minus the fields the storeItem-create service will fill in
// (tenantId, userId, parentType=STORE_ITEM, parentId=storeItemId).
const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

export const createStoreItemPricingItemSchema = z.object({
    pricingId: z.string().uuid().optional(),
    regionId: z.string().uuid(),
    amount: z.number().nonnegative().optional(),
    taxPercent: z.number().min(0).max(100).optional(),
    currencyCode: z.string().min(1).optional(),
    couponId: z.string().uuid().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
    campaignId: z.string().uuid().optional(),
});
export type CreateStoreItemPricingItem = z.infer<typeof createStoreItemPricingItemSchema>;

export const createStoreItemSchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    offeringId: z.string().uuid(), // = roomConfigCardId (the offering identity in storeV1)
    qty: z.number().int().nonnegative().optional(),
    pricing: z.array(createStoreItemPricingItemSchema).optional(),
});
export type CreateStoreItemRequest = z.infer<typeof createStoreItemSchema>;

export const updateStoreItemSchema = z.object({
    storeItemId: z.string().uuid(),
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    qty: z.number().int().nonnegative().optional(),
});
export type UpdateStoreItemRequest = z.infer<typeof updateStoreItemSchema>;

export const getStoreItemSchema = z.object({
    storeItemId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetStoreItemRequest = z.infer<typeof getStoreItemSchema>;

export const deleteStoreItemSchema = z.object({
    storeItemId: z.string().uuid(),
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteStoreItemRequest = z.infer<typeof deleteStoreItemSchema>;

export const listStoreItemsSchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type ListStoreItemsRequest = z.infer<typeof listStoreItemsSchema>;

export const listStoresByOfferingSchema = z.object({
    offeringId: z.string().min(1),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListStoresByOfferingRequest = z.infer<typeof listStoresByOfferingSchema>;

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
