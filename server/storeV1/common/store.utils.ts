// ============================================================================
// STORE V1 — Shared utilities
// - writeStoreAuditLog: generic audit writer for any consolidated domain table
// - diffFields:         field-by-field diff helper
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import logger from '../../../common/logger';
import { StoreFieldChange, StoreAuditTarget } from './store.types';
import { skAudit } from './sk';

// ----------------------------------------------------------------------------
// Generic audit-log writer for the consolidated single-table layout.
// Each domain (Product/Region/...) passes its own (tableName, pkName) target
// and the parent rootId. The SK becomes `AUDIT#<isoTs>#<entityType>#<uuid>`.
// ----------------------------------------------------------------------------
export const writeStoreAuditLog = async (params: {
    target: StoreAuditTarget;
    rootId: string;
    entityType: string;
    actionType: string;
    changedBy: string;
    entityId?: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
}): Promise<void> => {
    const changedOn = new Date().toISOString();

    const row: Record<string, unknown> = {
        [params.target.pkName]: params.rootId,
        sk: skAudit(changedOn, params.entityType),
        entityType: params.entityType,
        entityId: params.entityId,
        actionType: params.actionType,
        changedBy: params.changedBy,
        changedOn,
        changes: params.changes,
        snapshotBefore: params.snapshotBefore,
        snapshotAfter: params.snapshotAfter,
    };

    try {
        await PMS_DB.put({ TableName: params.target.tableName, Item: row });
    } catch (err) {
        // Audit failure must not block the user-facing mutation; just log loudly.
        logger.error('writeStoreAuditLog - failed', { err: (err as Error).message, row });
    }
};

// ----------------------------------------------------------------------------
// Compute a diff between two flat objects → list of field changes.
// ----------------------------------------------------------------------------
export const diffFields = <T extends object>(
    before: Partial<T> | undefined,
    after: Partial<T>,
    fields: (keyof T)[],
): StoreFieldChange[] => {
    const changes: StoreFieldChange[] = [];

    for (const field of fields) {
        const prev = before?.[field];
        const next = after[field];
        const hadPrev = prev !== undefined && prev !== null && prev !== '';
        const hasNext = next !== undefined && next !== null && next !== '';

        if (!hadPrev && hasNext) {
            changes.push({ field: String(field), action: 'ADDED', newValue: next });
        } else if (hadPrev && !hasNext) {
            changes.push({ field: String(field), action: 'REMOVED', previousValue: prev });
        } else if (hadPrev && hasNext && JSON.stringify(prev) !== JSON.stringify(next)) {
            changes.push({ field: String(field), action: 'UPDATED', previousValue: prev, newValue: next });
        }
    }

    return changes;
};
