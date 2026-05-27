// ============================================================================
// STORE V1 / DIGITAL SERVICE — DB helpers (single-table layout)
//
// All digital-service-domain rows live in `store-v1-digital-services`:
//   META                              — digital service master
//   AUDIT#<isoTs>#<entityType>#<uuid> — audit history
//
// Note: digital services have NO warehouse bindings (no physical inventory).
// Only META + AUDIT rows live in this table.
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { DigitalServiceRow } from './digitalService.types';

export const DIGITAL_SERVICE_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES,
    pkName: 'digitalServiceId',
};

export const writeDigitalServiceAuditLog = (params: {
    digitalServiceId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: DIGITAL_SERVICE_AUDIT_TARGET,
        rootId: params.digitalServiceId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getDigitalServiceById = async (digitalServiceId: string): Promise<DigitalServiceRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES,
        Key: { digitalServiceId, sk: SK_META },
    });
    return (res as { Item?: DigitalServiceRow })?.Item ?? null;
};

export const isDigitalServiceTitleTaken = async (tenantId: string, title: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DIGITAL_SERVICE_TENANT_TITLE_INDEX,
        KeyConditionExpression: 'tenantId = :t AND title = :n',
        ExpressionAttributeValues: { ':t': tenantId, ':n': title },
        Limit: 1,
    });
    const items = (res as { Items?: DigitalServiceRow[] })?.Items ?? (res as unknown as DigitalServiceRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
