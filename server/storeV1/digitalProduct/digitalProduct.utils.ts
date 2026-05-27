// ============================================================================
// STORE V1 / DIGITAL PRODUCT — DB helpers (single-table layout)
//
// All digital-product-domain rows live in `store-v1-digital-products`:
//   META                              — digital product master
//   WAREHOUSE_BINDING#<id>            — warehouse stock binding
//   AUDIT#<isoTs>#<entityType>#<uuid> — audit history
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { DigitalProductRow } from './digitalProduct.types';

export const DIGITAL_PRODUCT_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
    pkName: 'digitalProductId',
};

export const writeDigitalProductAuditLog = (params: {
    digitalProductId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: DIGITAL_PRODUCT_AUDIT_TARGET,
        rootId: params.digitalProductId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getDigitalProductById = async (digitalProductId: string): Promise<DigitalProductRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
        Key: { digitalProductId, sk: SK_META },
    });
    return (res as { Item?: DigitalProductRow })?.Item ?? null;
};

export const isDigitalProductTitleTaken = async (tenantId: string, title: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DIGITAL_PRODUCT_TENANT_TITLE_INDEX,
        KeyConditionExpression: 'tenantId = :t AND title = :n',
        ExpressionAttributeValues: { ':t': tenantId, ':n': title },
        Limit: 1,
    });
    const items = (res as { Items?: DigitalProductRow[] })?.Items ?? (res as unknown as DigitalProductRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
