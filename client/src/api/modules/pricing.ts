// storeV1 / pricing — cross-cutting, region-scoped pricing for products /
// services / store items. Pricing is per 3-month window (e.g. INR 36,000 / 3mo)
// expressed via validFrom/validTill or a campaign reference.
import { post } from '../http';
import type { ListResult } from '../types';
import type { PricingParentType, PricingRow } from '../models';

export interface PricingUpsertInput {
    parentType: PricingParentType;
    parentId: string;
    pricingId?: string;
    regionId: string;
    amount?: number;
    taxPercent?: number;
    currencyCode?: string;
    couponId?: string;
    campaignId?: string;
    validFrom?: string;
    validTill?: string;
}

export const pricingApi = {
    upsert: (input: PricingUpsertInput) => post<{ pricingId: string }>('/storeV1/pricing/upsert', { ...input }),
    remove: (input: { parentType: PricingParentType; parentId: string; pricingId: string }) =>
        post<unknown>('/storeV1/pricing/delete', { ...input }),
    list: (input: { parentType: PricingParentType; parentId: string; regionId?: string }) =>
        post<ListResult<PricingRow>>('/storeV1/pricing/list', { ...input }),
    listByRegion: (input: { regionId: string; limit?: number; nextToken?: string }) =>
        post<ListResult<PricingRow>>('/storeV1/pricing/listByRegion', { ...input }),
};
