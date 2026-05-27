// ============================================================================
// STORE V1 / STORE — DB helpers (single-table layout)
//   META | STORE_ITEM#<id> | AUDIT#<…>
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { StoreRow } from './store.types';

export const STORE_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_STORES,
    pkName: 'storeId',
};

export const writeStoreEntityAuditLog = (params: {
    storeId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: STORE_AUDIT_TARGET,
        rootId: params.storeId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getStoreById = async (storeId: string): Promise<StoreRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        Key: { storeId, sk: SK_META },
    });
    return (res as { Item?: StoreRow })?.Item ?? null;
};

export const isStoreNameTaken = async (tenantId: string, name: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_STORE_TENANT_NAME_INDEX,
        KeyConditionExpression: 'tenantId = :t AND #n = :n',
        ExpressionAttributeNames: { '#n': 'name' },
        ExpressionAttributeValues: { ':t': tenantId, ':n': name },
        Limit: 1,
    });
    const items = (res as { Items?: StoreRow[] })?.Items ?? (res as unknown as StoreRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};

// Returns the (at-most-one) store with isDefault=true for the tenant, or null.
// No GSI on isDefault — the tenantId-name-index is the cheapest scan path
// (sparse, META rows only). FilterExpression skips rows where isDefault!=true.
export const findCurrentDefaultStore = async (tenantId: string): Promise<StoreRow | null> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_STORE_TENANT_NAME_INDEX,
        KeyConditionExpression: 'tenantId = :t',
        FilterExpression: 'isDefault = :true',
        ExpressionAttributeValues: { ':t': tenantId, ':true': true },
        Limit: 1,
    })) as unknown as { Items?: StoreRow[] };
    const items = res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreRow[]) : []);
    return items[0] ?? null;
};
