// ============================================================================
// STORE V1 / COUPON — DB helpers (single-table layout: META + AUDIT)
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META } from '../common/sk';
import { CouponRow } from './coupon.types';

export const COUPON_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_COUPONS,
    pkName: 'couponId',
};

export const writeCouponAuditLog = (params: {
    couponId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: COUPON_AUDIT_TARGET,
        rootId: params.couponId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

export const getCouponById = async (couponId: string): Promise<CouponRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS,
        Key: { couponId, sk: SK_META },
    });
    return (res as { Item?: CouponRow })?.Item ?? null;
};

export const isCouponNameTaken = async (tenantId: string, name: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_COUPON_TENANT_NAME_INDEX,
        KeyConditionExpression: 'tenantId = :t AND #n = :n',
        ExpressionAttributeNames: { '#n': 'name' },
        ExpressionAttributeValues: { ':t': tenantId, ':n': name },
        Limit: 1,
    });
    const items = (res as { Items?: CouponRow[] })?.Items ?? (res as unknown as CouponRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
