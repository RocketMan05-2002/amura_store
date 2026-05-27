// ============================================================================
// STORE V1 / CART — Types
//
// One open cart per (storeId, patientId). All rows for a cart share
// PK=cartId; sk discriminator distinguishes header (META), line items
// (LINE#<lineId>) and audit (AUDIT#…). Open-cart lookup goes through the
// storeId-patientId-index GSI (sparse on META).
//
// Prices are NOT locked in the cart — `cart/get` reads live pricing from
// the pricing module each request. Snapshot semantics happen at
// order/create.
// ============================================================================

import { z } from 'zod';

export type CartStatus = 'OPEN' | 'CONVERTED' | 'ABANDONED';

export interface CartRow {
    cartId: string; // PK
    sk: 'META'; // SK
    storeId: string; // GSI PK (storeId-patientId-index) — sparse on META only
    patientId: string; // GSI SK
    tenantId: string;
    status: CartStatus;
    itemCount: number;
    convertedOn?: string; // set when webhook flips status to CONVERTED
    convertedOrderId?: string; // the order that consumed this cart
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface CartLineRow {
    cartId: string; // PK
    sk: string; // SK = `LINE#${lineId}`
    lineId: string;
    storeItemId: string;
    qty: number;
    addedBy?: { userId: string; name?: string };
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Request schemas ------------------------------------------------------

export const getCartSchema = z.object({
    tenantId: z.string().min(1),
    patientId: z.string().min(1),
    storeId: z.string().uuid().optional(),
});
export type GetCartRequest = z.infer<typeof getCartSchema>;

const upsertCartItemInput = z.object({
    storeItemId: z.string().uuid(),
    qty: z.number().int().positive(),
    replaceQty: z.boolean().optional(),
});
export type UpsertCartItemInput = z.infer<typeof upsertCartItemInput>;

export const upsertCartItemsSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    patientId: z.string().min(1),
    storeId: z.string().uuid().optional(),
    items: z.array(upsertCartItemInput).min(1),
});
export type UpsertCartItemsRequest = z.infer<typeof upsertCartItemsSchema>;

export const removeCartItemsSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    patientId: z.string().min(1),
    storeId: z.string().uuid().optional(),
    storeItemIds: z.array(z.string().uuid()).min(1),
});
export type RemoveCartItemsRequest = z.infer<typeof removeCartItemsSchema>;

export const clearCartSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    patientId: z.string().min(1),
    storeId: z.string().uuid().optional(),
});
export type ClearCartRequest = z.infer<typeof clearCartSchema>;

// ----- Response shapes ------------------------------------------------------

export interface CartLineResponse extends CartLineRow {
    // Offering enrichment (live lookup at cart/get time). `offeringId` here
    // is the storeItem's offeringId — the roomConfigCardId — so the FE
    // never has to do a separate storeItem→offering lookup to render the
    // cart row. `null` fields signal the underlying storeItem/offering has
    // been deleted (orphan line).
    offeringId?: string;
    offeringName?: string;
    offeringDescription?: string;
    // live pricing rows pulled from the pricing module at read time
    pricings: Array<{
        pricingId: string;
        regionId: string;
        amount?: number;
        taxPercent?: number;
        currencyCode?: string;
    }>;
}

export interface CartResponseBody {
    cart: CartRow | null; // null when no cart exists yet for the (storeId, patientId) pair
    store: { storeId: string; name: string } | null; // null when tenant has no default store
    items: CartLineResponse[];
}

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
