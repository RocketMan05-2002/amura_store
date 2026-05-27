// ============================================================================
// STORE V1 — Parent resolver for cross-cutting modules (permissions, pricing)
// Given a parentType, validates the parent and writes audit to its log.
// Supported parentTypes: PHYSICAL_PRODUCT, DIGITAL_PRODUCT, DIGITAL_SERVICE, STORE_ITEM.
// ============================================================================

import { PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import { PRICING_PARENT_TYPES, STORE_ERROR_MESSAGES } from './store.constants';
import { StoreFieldChange } from './store.types';

import { getPhysicalProductById, writePhysicalProductAuditLog } from '../physicalProduct/physicalProduct.utils';
import { getDigitalProductById, writeDigitalProductAuditLog } from '../digitalProduct/digitalProduct.utils';
import { getDigitalServiceById, writeDigitalServiceAuditLog } from '../digitalService/digitalService.utils';
// StoreItem audit lives on the Store audit log (rootId = storeId).
import { getStoreItemById } from '../storeItem/storeItem.utils';
import { writeStoreEntityAuditLog } from '../store/store.utils';

export interface ParentAuditParams {
    parentType: string;
    parentId: string;
    childEntityType: string; // e.g. PERMISSION_PERIOD / PRICING
    childEntityId: string; // recordId of the cross-cutting row
    actionType: string;
    changedBy: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}

// Verify parent exists and belongs to tenant. Returns void on success.
export const verifyParentForTenant = async (parentType: string, parentId: string, tenantId: string): Promise<void> => {
    if (parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT) {
        const p = await getPhysicalProductById(parentId);
        if (!p || p.tenantId !== tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }
        return;
    }
    if (parentType === PRICING_PARENT_TYPES.DIGITAL_PRODUCT) {
        const dp = await getDigitalProductById(parentId);
        if (!dp || dp.tenantId !== tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }
        return;
    }
    if (parentType === PRICING_PARENT_TYPES.DIGITAL_SERVICE) {
        const ds = await getDigitalServiceById(parentId);
        if (!ds || ds.tenantId !== tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_SERVICE_NOT_FOUND);
        }
        return;
    }
    if (parentType === PRICING_PARENT_TYPES.STORE_ITEM) {
        const si = await getStoreItemById(parentId);
        if (!si || si.tenantId !== tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_ITEM_NOT_FOUND);
        }
        return;
    }
    throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.UNSUPPORTED_PARENT_TYPE);
};

// Route the audit log write to the parent's log.
// For STORE_ITEM, audit goes to the Store audit log with rootId = storeId.
export const writeParentAudit = async (params: ParentAuditParams): Promise<void> => {
    const {
        parentType,
        parentId,
        childEntityType,
        childEntityId,
        actionType,
        changedBy,
        changes,
        snapshotBefore,
        snapshotAfter,
    } = params;

    if (parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT) {
        await writePhysicalProductAuditLog({
            physicalProductId: parentId,
            entityId: childEntityId,
            entityType: childEntityType,
            actionType,
            changedBy,
            changes,
            snapshotBefore,
            snapshotAfter,
        });
        return;
    }
    if (parentType === PRICING_PARENT_TYPES.DIGITAL_PRODUCT) {
        await writeDigitalProductAuditLog({
            digitalProductId: parentId,
            entityId: childEntityId,
            entityType: childEntityType,
            actionType,
            changedBy,
            changes,
            snapshotBefore,
            snapshotAfter,
        });
        return;
    }
    if (parentType === PRICING_PARENT_TYPES.DIGITAL_SERVICE) {
        await writeDigitalServiceAuditLog({
            digitalServiceId: parentId,
            entityId: childEntityId,
            entityType: childEntityType,
            actionType,
            changedBy,
            changes,
            snapshotBefore,
            snapshotAfter,
        });
        return;
    }
    if (parentType === PRICING_PARENT_TYPES.STORE_ITEM) {
        // For storeItem, audit goes to its parent Store's log
        const si = await getStoreItemById(parentId);
        if (!si) return; // already deleted; skip
        await writeStoreEntityAuditLog({
            storeId: si.storeId,
            entityId: childEntityId,
            entityType: childEntityType,
            actionType,
            changedBy,
            changes,
            snapshotBefore,
            snapshotAfter,
        });
        return;
    }
    throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.UNSUPPORTED_PARENT_TYPE);
};
