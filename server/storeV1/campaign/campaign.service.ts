// ============================================================================
// STORE V1 / CAMPAIGN — Service
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreateCampaignRequest,
    UpdateCampaignRequest,
    GetCampaignRequest,
    DeleteCampaignRequest,
    ListCampaignsRequest,
    GetCampaignHistoryRequest,
    CampaignRow,
    BasicResponse,
} from './campaign.types';
import { getCampaignById, isCampaignNameTaken, writeCampaignAuditLog } from './campaign.utils';
import { StoreAuditLogRow } from '../common/store.types';
import { diffFields } from '../common/store.utils';
import { SK_META, SK_PREFIX } from '../common/sk';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';

const TRACKED: (keyof CampaignRow)[] = ['name', 'description', 'image', 'validFrom', 'validTill'];
const DEFAULT_LIMIT = 50;

class CampaignService {
    public async create(data: CreateCampaignRequest): Promise<BasicResponse<{ campaignId: string }>> {
        const fn = 'storeV1.campaign.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, name: data.name });

        if (Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }
        if (await isCampaignNameTaken(data.tenantId, data.name)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_CAMPAIGN_NAME);
        }

        const now = new Date().toISOString();
        const campaignId = uuidv4();
        const row: CampaignRow = {
            campaignId,
            sk: SK_META,
            tenantId: data.tenantId,
            name: data.name,
            description: data.description,
            image: data.image,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS, Item: row });

        await writeCampaignAuditLog({
            campaignId,
            entityType: STORE_ENTITY_TYPES.CAMPAIGN,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return { message: 'Campaign created successfully', body: { campaignId } };
    }

    public async update(
        data: UpdateCampaignRequest,
    ): Promise<BasicResponse<{ campaignId: string; updatedFields: string[] }>> {
        const fn = 'storeV1.campaign.update';
        logger.info(`${fn} - started`, { campaignId: data.campaignId });

        const existing = await getCampaignById(data.campaignId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.CAMPAIGN_NOT_FOUND);
        }

        const patch: Partial<CampaignRow> = {};
        if (data.name !== undefined && data.name !== existing.name) {
            if (await isCampaignNameTaken(data.tenantId, data.name)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_CAMPAIGN_NAME);
            }
            patch.name = data.name;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteImage) patch.image = undefined;
        else if (data.image) patch.image = data.image;
        if (data.validFrom !== undefined) patch.validFrom = data.validFrom;
        if (data.validTill !== undefined) patch.validTill = data.validTill;

        const finalFrom = patch.validFrom ?? existing.validFrom;
        const finalTill = patch.validTill ?? existing.validTill;
        if (Date.parse(finalTill) < Date.parse(finalFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }
        if (Object.keys(patch).length === 0) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }

        const now = new Date().toISOString();
        const after: CampaignRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS, Item: after });

        const changes = diffFields<CampaignRow>(existing, after, TRACKED);
        await writeCampaignAuditLog({
            campaignId: data.campaignId,
            entityType: STORE_ENTITY_TYPES.CAMPAIGN,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        return {
            message: 'Campaign updated successfully',
            body: { campaignId: data.campaignId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetCampaignRequest): Promise<BasicResponse<CampaignRow>> {
        logger.info('storeV1.campaign.get - started', { campaignId: data.campaignId });
        const c = await getCampaignById(data.campaignId);
        if (!c || c.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.CAMPAIGN_NOT_FOUND);
        }
        return { message: 'Campaign retrieved successfully', body: c };
    }

    public async delete(data: DeleteCampaignRequest): Promise<BasicResponse<{ campaignId: string }>> {
        const existing = await getCampaignById(data.campaignId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.CAMPAIGN_NOT_FOUND);
        }
        await writeCampaignAuditLog({
            campaignId: data.campaignId,
            entityType: STORE_ENTITY_TYPES.CAMPAIGN,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS,
            Key: { campaignId: data.campaignId, sk: SK_META },
        });
        logger.info('storeV1.campaign.delete - ok', { campaignId: data.campaignId });
        return { message: 'Campaign deleted successfully', body: { campaignId: data.campaignId } };
    }

    public async list(
        data: ListCampaignsRequest,
    ): Promise<BasicResponse<{ items: CampaignRow[]; nextToken?: string }>> {
        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_CAMPAIGN_TENANT_NAME_INDEX,
            KeyConditionExpression: data.namePrefix ? 'tenantId = :t AND begins_with(#n, :p)' : 'tenantId = :t',
            ExpressionAttributeValues: data.namePrefix
                ? { ':t': data.tenantId, ':p': data.namePrefix }
                : { ':t': data.tenantId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.namePrefix) {
            params.ExpressionAttributeNames = { '#n': 'name' };
        }
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: CampaignRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: CampaignRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as CampaignRow[]) : []);
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Campaigns listed successfully', body: { items, nextToken } };
    }

    public async getHistory(data: GetCampaignHistoryRequest): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const c = await getCampaignById(data.campaignId);
        if (c && c.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.CAMPAIGN_NOT_FOUND);
        }
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS,
            KeyConditionExpression: 'campaignId = :c AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':c': data.campaignId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false,
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };
        const items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);
        return { message: 'History retrieved', body: { items } };
    }
}

export default new CampaignService();
