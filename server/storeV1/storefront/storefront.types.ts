// ============================================================================
// STORE V1 / STOREFRONT — Types
//
// Patient-facing list of storeItems from the tenant's default store. Each item
// is a "lean card" shape suitable for a storefront grid. Pricing rows are
// inlined; binding presence is a boolean (FE clicks-into storeItem/get for the
// full tree).
// ============================================================================

import { z } from 'zod';
import { PricingRow } from '../pricing/pricing.types';

export const listStorefrontSchema = z.object({
    tenantId: z.string().min(1),
    regionId: z.string().uuid().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListStorefrontRequest = z.infer<typeof listStorefrontSchema>;

export interface StorefrontStartingPrice {
    amount: number;
    currencyCode?: string;
}

export interface StorefrontItem {
    storeItemId: string;
    offeringId: string;
    offeringName: string;
    description: string;
    image: null; // no source today; reserved for a future cache-on-write
    qty: number;
    startingPrice: StorefrontStartingPrice | null;
    pricings: PricingRow[];
    hasPhysicalProduct: boolean;
    hasDigitalProduct: boolean;
    hasDigitalService: boolean;
}

export interface StorefrontListBody {
    store: { storeId: string; name: string } | null;
    items: StorefrontItem[];
    nextToken?: string;
}

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
