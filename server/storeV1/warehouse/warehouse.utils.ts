// ============================================================================
// STORE V1 / WAREHOUSE — DB helpers (single-table layout)
//   META | REGION_BINDING#<id> | AUDIT#<…>
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { WarehouseRow } from './warehouse.types';

export const WAREHOUSE_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
    pkName: 'warehouseId',
};

export const writeWarehouseAuditLog = (params: {
    warehouseId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: WAREHOUSE_AUDIT_TARGET,
        rootId: params.warehouseId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getWarehouseById = async (warehouseId: string): Promise<WarehouseRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
        Key: { warehouseId, sk: SK_META },
    });
    return (res as { Item?: WarehouseRow })?.Item ?? null;
};

export const isWarehouseNameTaken = async (tenantId: string, name: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_WAREHOUSE_TENANT_NAME_INDEX,
        KeyConditionExpression: 'tenantId = :t AND #n = :n',
        ExpressionAttributeNames: { '#n': 'name' },
        ExpressionAttributeValues: { ':t': tenantId, ':n': name },
        Limit: 1,
    });
    const items = (res as { Items?: WarehouseRow[] })?.Items ?? (res as unknown as WarehouseRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
