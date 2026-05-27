// ============================================================================
// STORE V1 — Shared types
// One audit-log row shape, generic across every consolidated domain table.
// SK = `AUDIT#<isoTs>#<entityType>#<uuid>`.
// ============================================================================

export interface StoreFieldChange {
    field: string;
    action: 'ADDED' | 'UPDATED' | 'REMOVED';
    previousValue?: unknown;
    newValue?: unknown;
}

export interface StoreAuditLogRow {
    sk: string; // `AUDIT#<isoTs>#<entityType>#<uuid>`
    entityType: string; // STORE_ENTITY_TYPES value (PRODUCT | REGION | …)
    entityId?: string; // sub-entity id (textAttr / image / measurement / …)
    actionType: string; // CREATE | UPDATE | DELETE
    changedBy: string;
    changedOn: string;
    changes?: StoreFieldChange[];
    snapshotBefore?: Record<string, unknown>;
    snapshotAfter?: Record<string, unknown>;
    // PK column varies per table — populated dynamically by the writer.
    [pkColumn: string]: unknown;
}

// Per-entity audit-log binding: where to write, and what the PK column is called.
export interface StoreAuditTarget {
    tableName: string;
    pkName: string; // e.g. 'productId' | 'regionId'
}
