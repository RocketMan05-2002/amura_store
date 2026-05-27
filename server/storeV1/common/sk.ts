// ============================================================================
// STORE V1 — Sort-key helpers for the single-table-per-domain layout.
//
// Every consolidated table uses a `sk` attribute as its sort key. The format
// of `sk` discriminates the row type:
//
//   META                                       — the master row
//   TEXT_ATTR#<attributeId>                    — product text attribute
//   IMAGE#<imageId>                            — product image
//   MEASUREMENT#DIMENSION | MEASUREMENT#WEIGHT — product measurement
//   WAREHOUSE_BINDING#<bindingId>              — product↔warehouse stock
//   COUNTRY_BINDING#<bindingId>                — region↔country binding
//   REGION_BINDING#<bindingId>                 — warehouse↔region binding
//   STORE_ITEM#<storeItemId>                   — store↔offering link (master).
//                                                Holds offeringId == roomConfigCardId.
//   OFFERING_PP_BIND#<offeringId>#<bindingId>  — offering↔physicalProduct binding
//   OFFERING_DP_BIND#<offeringId>#<bindingId>  — offering↔digitalProduct binding
//   OFFERING_DS_BIND#<offeringId>#<bindingId>  — offering↔digitalService binding
//   AUDIT#<isoTs>#<entityType>#<uuid>          — audit row
//
// Partition convention:
//   - Store-scoped rows (META, STORE_ITEM#…, AUDIT) live under storeId = real store UUID.
//   - Tenant-scoped offering bindings (OFFERING_*_BIND#…, their AUDIT trail) live
//     under storeId = `OFFERING_LIB#<tenantId>` — the sentinel returned by
//     `offeringPartitionKey(tenantId)`. The offering itself is a roomConfigCard
//     (managed by the room-config module), so storeV1 doesn't persist a separate
//     offering master row.
//
// Sub-entity rows do NOT carry tenantId (or other parent-only attributes) —
// this keeps the per-tenant GSIs sparse and only indexes META rows.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';

export const SK_META = 'META' as const;

// Sentinel storeId value for the per-tenant Offering Library — see header.
export const offeringPartitionKey = (tenantId: string): string => `OFFERING_LIB#${tenantId}`;

// ----- Product children
export const skTextAttr = (attributeId: string): string => `TEXT_ATTR#${attributeId}`;
export const skImage = (imageId: string): string => `IMAGE#${imageId}`;
export const skMeasurement = (kind: 'DIMENSION' | 'WEIGHT'): string => `MEASUREMENT#${kind}`;
export const skWarehouseBinding = (bindingId: string): string => `WAREHOUSE_BINDING#${bindingId}`;

// ----- Region children
export const skCountryBinding = (bindingId: string): string => `COUNTRY_BINDING#${bindingId}`;

// ----- Warehouse children
export const skRegionBinding = (bindingId: string): string => `REGION_BINDING#${bindingId}`;

// ----- Store children
export const skStoreItem = (storeItemId: string): string => `STORE_ITEM#${storeItemId}`;

// ----- Offering children (product/service bindings)
export const skOfferingPhysicalProductBinding = (offeringId: string, bindingId: string): string =>
    `OFFERING_PP_BIND#${offeringId}#${bindingId}`;
export const skOfferingDigitalProductBinding = (offeringId: string, bindingId: string): string =>
    `OFFERING_DP_BIND#${offeringId}#${bindingId}`;
export const skOfferingDigitalServiceBinding = (offeringId: string, bindingId: string): string =>
    `OFFERING_DS_BIND#${offeringId}#${bindingId}`;

// ----- Cart children (rows live under PK=cartId in store-v1-carts)
export const skCartLine = (lineId: string): string => `LINE#${lineId}`;

// ----- Order children (rows live under PK=orderId in store-v1-orders)
export const skOrderLine = (lineId: string): string => `LINE#${lineId}`;
export const skOrderStatus = (isoTs: string): string => `STATUS#${isoTs}`;
export const skOrderPayment = (isoTs: string): string => `PAYMENT#${isoTs}`;

// ----- Audit
export const skAudit = (isoTs: string, entityType: string): string => `AUDIT#${isoTs}#${entityType}#${uuidv4()}`;

// ----- begins_with prefixes (for Query)
export const SK_PREFIX = {
    TEXT_ATTR: 'TEXT_ATTR#',
    IMAGE: 'IMAGE#',
    MEASUREMENT: 'MEASUREMENT#',
    WAREHOUSE_BINDING: 'WAREHOUSE_BINDING#',
    COUNTRY_BINDING: 'COUNTRY_BINDING#',
    REGION_BINDING: 'REGION_BINDING#',
    STORE_ITEM: 'STORE_ITEM#',
    OFFERING_PP_BIND: 'OFFERING_PP_BIND#',
    OFFERING_DP_BIND: 'OFFERING_DP_BIND#',
    OFFERING_DS_BIND: 'OFFERING_DS_BIND#',
    LINE: 'LINE#',
    STATUS: 'STATUS#',
    PAYMENT: 'PAYMENT#',
    AUDIT: 'AUDIT#',
} as const;

// Per-offering prefix builders (for begins_with on a specific parent).
export const SK_PREFIX_FOR_OFFERING = {
    PP_BIND: (offeringId: string): string => `OFFERING_PP_BIND#${offeringId}#`,
    DP_BIND: (offeringId: string): string => `OFFERING_DP_BIND#${offeringId}#`,
    DS_BIND: (offeringId: string): string => `OFFERING_DS_BIND#${offeringId}#`,
} as const;
