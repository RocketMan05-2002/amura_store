// storeV1 / campaign — promotional date-range masters.
import { post } from '../http';
import type { ListResult } from '../types';
import type { CampaignRow, StoreAuditLogRow } from '../models';

export interface CampaignWriteInput {
    campaignId?: string;
    name: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
    validFrom?: string;
    validTill?: string;
}

export const campaignApi = {
    list: (input: { namePrefix?: string; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<CampaignRow>>('/storeV1/campaign/list', { ...input }),
    get: (campaignId: string) => post<{ campaign: CampaignRow }>('/storeV1/campaign/get', { campaignId }),
    create: (input: CampaignWriteInput) => post<{ campaignId: string }>('/storeV1/campaign/create', { ...input }),
    update: (input: CampaignWriteInput & { campaignId: string }) =>
        post<{ campaignId: string }>('/storeV1/campaign/update', { ...input }),
    remove: (campaignId: string) => post<unknown>('/storeV1/campaign/delete', { campaignId }),
    history: (campaignId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/campaign/history', { campaignId, limit }),
};
