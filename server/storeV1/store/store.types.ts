// ============================================================================
// STORE V1 / STORE — Zod schemas + TS interfaces
// The Store is the top-level container that gets populated with StoreItems
// (Offering × Warehouse × Region × DateRange — see diagram-1, intersection 6).
// ============================================================================

import { z } from 'zod';

// ----------------------------------------------------------------------------
// Persisted shape (DDB row)
// ----------------------------------------------------------------------------

export interface StoreImageRef {
    key?: string;
}

// All store-domain rows (META + STORE_ITEM#<id> + AUDIT) live in store-v1-stores.
export interface StoreRow {
    storeId: string; // PK
    sk: 'META';
    tenantId: string; // GSI PK (tenantId-name-index, sparse — META only)
    name: string;
    description?: string;
    image?: StoreImageRef;
    // At most one store per tenant has isDefault=true. The server enforces this
    // by auto-clearing the previous default whenever a new one is set.
    isDefault: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----------------------------------------------------------------------------
// Request schemas
// ----------------------------------------------------------------------------
export const createStoreSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    isDefault: z.boolean().optional(),
});
export type CreateStoreRequest = z.infer<typeof createStoreSchema>;

export const updateStoreSchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
    isDefault: z.boolean().optional(),
});
export type UpdateStoreRequest = z.infer<typeof updateStoreSchema>;

export const getDefaultStoreSchema = z.object({
    tenantId: z.string().min(1),
});
export type GetDefaultStoreRequest = z.infer<typeof getDefaultStoreSchema>;

export const getStoreSchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetStoreRequest = z.infer<typeof getStoreSchema>;

export const deleteStoreSchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteStoreRequest = z.infer<typeof deleteStoreSchema>;

export const listStoresSchema = z.object({
    tenantId: z.string().min(1),
    namePrefix: z.string().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListStoresRequest = z.infer<typeof listStoresSchema>;

export const getStoreHistorySchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
});
export type GetStoreHistoryRequest = z.infer<typeof getStoreHistorySchema>;

export const setDefaultStoreSchema = z.object({
    storeId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type SetDefaultStoreRequest = z.infer<typeof setDefaultStoreSchema>;

// ----------------------------------------------------------------------------
// Common response shape
// ----------------------------------------------------------------------------
export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
