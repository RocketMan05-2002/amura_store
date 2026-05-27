// ============================================================================
// STORE V1 / CAMPAIGN — Named date-range master (e.g. Diwali campaign)
// Permissions/pricing rows can reference a campaignId instead of raw dates.
// ============================================================================

import { z } from 'zod';

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

export interface CampaignImageRef {
    key?: string;
}

// All campaign-domain rows (META + AUDIT) live in store-v1-campaigns.
export interface CampaignRow {
    campaignId: string; // PK
    sk: 'META';
    tenantId: string; // GSI PK (tenantId-name-index, sparse — META only)
    name: string;
    description?: string;
    image?: CampaignImageRef;
    validFrom: string;
    validTill: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export const createCampaignSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type CreateCampaignRequest = z.infer<typeof createCampaignSchema>;

export const updateCampaignSchema = z.object({
    campaignId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpdateCampaignRequest = z.infer<typeof updateCampaignSchema>;

export const getCampaignSchema = z.object({
    campaignId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetCampaignRequest = z.infer<typeof getCampaignSchema>;

export const deleteCampaignSchema = z.object({
    campaignId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteCampaignRequest = z.infer<typeof deleteCampaignSchema>;

export const listCampaignsSchema = z.object({
    tenantId: z.string().min(1),
    namePrefix: z.string().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListCampaignsRequest = z.infer<typeof listCampaignsSchema>;

export const getCampaignHistorySchema = z.object({
    campaignId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
});
export type GetCampaignHistoryRequest = z.infer<typeof getCampaignHistorySchema>;

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
