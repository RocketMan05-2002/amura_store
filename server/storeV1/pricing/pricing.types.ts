// ============================================================================
// STORE V1 / PRICING — Cross-cutting region-scoped pricing
// Polymorphic on parentType: PRODUCT | OFFERING | STORE_ITEM.
// Each row: regionId + amount + tax + (couponId?) + (campaignId? OR raw dates).
// Audit rolls up to parent's audit log via parent-resolver.
// ============================================================================

import { z } from 'zod';
import { PRICING_PARENT_TYPES } from '../common/store.constants';

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

export interface PricingRow {
    parentId: string; // PK
    pricingId: string; // SK
    parentType: string; // PRODUCT | OFFERING | STORE_ITEM
    regionId: string; // GSI PK (regionId-parentId-index)
    amount: number;
    taxPercent?: number;
    currencyCode?: string; // e.g. 'INR'
    couponId?: string;
    validFrom?: string;
    validTill?: string;
    campaignId?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export const upsertPricingSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    parentType: z.enum([
        PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
        PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
        PRICING_PARENT_TYPES.DIGITAL_SERVICE,
        PRICING_PARENT_TYPES.STORE_ITEM,
    ]),
    parentId: z.string().uuid(),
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
export type UpsertPricingRequest = z.infer<typeof upsertPricingSchema>;

export const deletePricingSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    parentType: z.enum([
        PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
        PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
        PRICING_PARENT_TYPES.DIGITAL_SERVICE,
        PRICING_PARENT_TYPES.STORE_ITEM,
    ]),
    parentId: z.string().uuid(),
    pricingId: z.string().uuid(),
});
export type DeletePricingRequest = z.infer<typeof deletePricingSchema>;

export const listPricingSchema = z.object({
    tenantId: z.string().min(1),
    parentType: z.enum([
        PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
        PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
        PRICING_PARENT_TYPES.DIGITAL_SERVICE,
        PRICING_PARENT_TYPES.STORE_ITEM,
    ]),
    parentId: z.string().uuid(),
    regionId: z.string().uuid().optional(),
});
export type ListPricingRequest = z.infer<typeof listPricingSchema>;

export const listPricingByRegionSchema = z.object({
    tenantId: z.string().min(1),
    regionId: z.string().uuid(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListPricingByRegionRequest = z.infer<typeof listPricingByRegionSchema>;

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
