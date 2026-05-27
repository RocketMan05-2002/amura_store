// ============================================================================
// STORE V1 / CAMPAIGN — DB helpers (single-table layout: META + AUDIT)
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { CampaignRow } from './campaign.types';

export const CAMPAIGN_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS,
    pkName: 'campaignId',
};

export const writeCampaignAuditLog = (params: {
    campaignId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: CAMPAIGN_AUDIT_TARGET,
        rootId: params.campaignId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getCampaignById = async (campaignId: string): Promise<CampaignRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS,
        Key: { campaignId, sk: SK_META },
    });
    return (res as { Item?: CampaignRow })?.Item ?? null;
};

export const isCampaignNameTaken = async (tenantId: string, name: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_CAMPAIGNS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_CAMPAIGN_TENANT_NAME_INDEX,
        KeyConditionExpression: 'tenantId = :t AND #n = :n',
        ExpressionAttributeNames: { '#n': 'name' },
        ExpressionAttributeValues: { ':t': tenantId, ':n': name },
        Limit: 1,
    });
    const items = (res as { Items?: CampaignRow[] })?.Items ?? (res as unknown as CampaignRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
