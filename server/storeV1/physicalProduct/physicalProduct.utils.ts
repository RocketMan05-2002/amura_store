// ============================================================================
// STORE V1 / PHYSICAL_PRODUCT — DB helpers (single-table layout)
//
// All physical-product-domain rows live in `store-v1-physical-products`:
//   META                                    — physical product master
//   TEXT_ATTR#<id>                          — physical product text attribute
//   IMAGE#<id>                              — physical product image
//   MEASUREMENT#DIMENSION | WEIGHT          — physical product measurements
//   WAREHOUSE_BINDING#<id>                  — physical product↔warehouse stock binding
//   AUDIT#<isoTs>#<entityType>#<uuid>       — audit history
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { writeStoreAuditLog } from '../common/store.utils';
import { StoreAuditTarget, StoreFieldChange } from '../common/store.types';
import { SK_META, skImage } from '../common/sk';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES } from '../common/store.constants';
import { PhysicalProductRow, PhysicalProductImageInput, PhysicalProductImageRow } from './physicalProduct.types';

// All physical-product-domain audit rows go to the same table.
export const PHYSICAL_PRODUCT_AUDIT_TARGET: StoreAuditTarget = {
    tableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
    pkName: 'physicalProductId',
};

export const writePhysicalProductAuditLog = (params: {
    physicalProductId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> =>
    writeStoreAuditLog({
        target: PHYSICAL_PRODUCT_AUDIT_TARGET,
        rootId: params.physicalProductId,
        entityType: params.entityType,
        actionType: params.actionType,
        changedBy: params.changedBy,
        entityId: params.entityId,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    });

// ----------------------------------------------------------------------------
// Reads — META row only
// ----------------------------------------------------------------------------
export const getPhysicalProductById = async (physicalProductId: string): Promise<PhysicalProductRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
        Key: { physicalProductId, sk: SK_META },
    });
    return (res as { Item?: PhysicalProductRow })?.Item ?? null;
};

// Write a single IMAGE# row + its CREATE audit. Returns the generated imageId.
// Used by Create/Update Physical Product when an `images[]` array is supplied inline.
export const addPhysicalProductImageRow = async (
    physicalProductId: string,
    input: PhysicalProductImageInput,
    userId: string,
): Promise<string> => {
    const imageId = uuidv4();
    const now = new Date().toISOString();
    const row: PhysicalProductImageRow = {
        physicalProductId,
        sk: skImage(imageId),
        imageId,
        tagName: input.tagName,
        imageKey: input.imageKey,
        altText: input.altText,
        sortOrder: input.sortOrder,
        createdBy: userId,
        createdOn: now,
    };
    await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });
    await writePhysicalProductAuditLog({
        physicalProductId,
        entityId: imageId,
        entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_IMAGE,
        actionType: STORE_AUDIT_ACTIONS.CREATE,
        changedBy: userId,
        snapshotAfter: row as unknown as Record<string, unknown>,
    });
    return imageId;
};

export const isPhysicalProductTitleTaken = async (tenantId: string, title: string): Promise<boolean> => {
    const res = await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PHYSICAL_PRODUCT_TENANT_TITLE_INDEX,
        KeyConditionExpression: 'tenantId = :t AND title = :n',
        ExpressionAttributeValues: { ':t': tenantId, ':n': title },
        Limit: 1,
    });
    const items = (res as { Items?: PhysicalProductRow[] })?.Items ?? (res as unknown as PhysicalProductRow[]) ?? [];
    return Array.isArray(items) && items.length > 0;
};
