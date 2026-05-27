// ============================================================================
// STORE V1 / REGION — DB helpers (single-table layout)
//
// All region-domain rows live in `store-v1-regions`:
//   META                              — region master
//   COUNTRY_BINDING#<id>              — country binding
//   AUDIT#<isoTs>#<entityType>#<uuid> — audit history
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { RegionRow } from './region.types';

export const REGION_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
    pkName: 'regionId',
};

export const writeRegionAuditLog = (params: {
    regionId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: REGION_AUDIT_TARGET,
        rootId: params.regionId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getRegionById = async (regionId: string): Promise<RegionRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
        Key: { regionId, sk: SK_META },
    });
    return (res as { Item?: RegionRow })?.Item ?? null;
};

export const isRegionNameTaken = async (tenantId: string, name: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_REGION_TENANT_NAME_INDEX,
        KeyConditionExpression: 'tenantId = :t AND #n = :n',
        ExpressionAttributeNames: { '#n': 'name' },
        ExpressionAttributeValues: { ':t': tenantId, ':n': name },
        Limit: 1,
    });
    const items = (res as { Items?: RegionRow[] })?.Items ?? (res as unknown as RegionRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
