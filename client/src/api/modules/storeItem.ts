// storeV1 / storeItem — an offering placed into a store (qty + inline pricing).
import { post } from '../http';
import type { ListResult } from '../types';
import type { StoreItemRow } from '../models';

export interface StoreItemPricingInput {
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

export const storeItemApi = {
    create: (input: { storeId: string; offeringId: string; qty?: number; pricing?: StoreItemPricingInput[] }) =>
        post<{ storeItemId: string }>('/storeV1/storeItem/create', { ...input }),
    update: (input: { storeItemId: string; storeId: string; qty?: number }) =>
        post<{ storeItemId: string }>('/storeV1/storeItem/update', { ...input }),
    get: (storeItemId: string) => post<unknown>('/storeV1/storeItem/get', { storeItemId }),
    remove: (input: { storeItemId: string; storeId: string }) =>
        post<unknown>('/storeV1/storeItem/delete', { ...input }),
    list: (storeId: string) => post<ListResult<StoreItemRow>>('/storeV1/storeItem/list', { storeId }),
    listByOffering: (input: { offeringId: string; limit?: number; nextToken?: string }) =>
        post<ListResult<StoreItemRow>>('/storeV1/storeItem/listByOffering', { ...input }),
};
