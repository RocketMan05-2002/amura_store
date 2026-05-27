// TypeScript mirrors of the storeV1 persisted rows and request payloads.
// Kept in sync with server/storeV1/**/*.types.ts (the Zod schemas). The client
// auto-injects tenantId/userId, so request types below mark them optional via
// WithSessionIds at the call sites.

export interface ImageRef {
    key?: string;
}

// ----- Store ---------------------------------------------------------------
export interface StoreRow {
    storeId: string;
    sk: 'META';
    tenantId: string;
    name: string;
    description?: string;
    image?: ImageRef;
    isDefault: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface CreateStoreRequest {
    tenantId: string;
    userId: string;
    name: string;
    description?: string;
    image?: ImageRef;
    isDefault?: boolean;
}
export interface UpdateStoreRequest extends CreateStoreRequest {
    storeId: string;
    deleteImage?: boolean;
}

// ----- Region --------------------------------------------------------------
export interface RegionRow {
    regionId: string;
    sk: 'META';
    tenantId: string;
    name: string;
    description?: string;
    image?: ImageRef;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}
export interface RegionCountryBindingRow {
    regionId: string;
    sk: string;
    bindingId: string;
    country: string;
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Warehouse -----------------------------------------------------------
export interface WarehouseRow {
    warehouseId: string;
    sk: 'META';
    tenantId: string;
    name: string;
    description?: string;
    image?: ImageRef;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}
export interface WarehouseRegionBindingRow {
    warehouseId: string;
    sk: string;
    bindingId: string;
    regionId: string;
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Campaign ------------------------------------------------------------
export interface CampaignRow {
    campaignId: string;
    sk: 'META';
    tenantId: string;
    name: string;
    description?: string;
    image?: ImageRef;
    validFrom: string;
    validTill: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Coupon --------------------------------------------------------------
export interface CouponRow {
    couponId: string;
    sk: 'META';
    tenantId: string;
    name: string;
    description?: string;
    image?: ImageRef;
    discountPercent: number;
    isAvailable: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Physical product ----------------------------------------------------
export interface PhysicalProductRow {
    physicalProductId: string;
    sk: 'META';
    tenantId: string;
    title: string;
    description?: string;
    profileImage?: ImageRef;
    isActive: boolean;
    isReturnable: boolean;
    isCancellable: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Digital product -----------------------------------------------------
export interface DigitalProductRow {
    digitalProductId: string;
    sk: 'META';
    tenantId: string;
    title: string;
    description?: string;
    image?: ImageRef;
    linkedItemId?: string;
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Digital service -----------------------------------------------------
export type DigitalServiceLinkedItemType = 'OFFERING' | 'SERVICE';
export type DigitalServiceLengthUnit = 'Days' | 'Weeks' | 'Months' | 'Years';
export interface DigitalServiceRow {
    digitalServiceId: string;
    sk: 'META';
    tenantId: string;
    title: string;
    description?: string;
    image?: ImageRef;
    linkedItemType?: DigitalServiceLinkedItemType;
    linkedItemId?: string;
    length: number;
    lengthUnit: DigitalServiceLengthUnit;
    isActive: boolean;
    validFrom?: string;
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Store item ----------------------------------------------------------
export interface StoreItemRow {
    storeId: string;
    sk: string;
    storeItemId: string;
    offeringId: string;
    offeringName?: string;
    qty: number;
    tenantId: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Pricing -------------------------------------------------------------
export type PricingParentType = 'PHYSICAL_PRODUCT' | 'DIGITAL_PRODUCT' | 'DIGITAL_SERVICE' | 'STORE_ITEM';
export interface PricingRow {
    parentId: string;
    pricingId: string;
    parentType: string;
    regionId: string;
    amount: number;
    taxPercent?: number;
    currencyCode?: string;
    couponId?: string;
    validFrom?: string;
    validTill?: string;
    campaignId?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Audit log -----------------------------------------------------------
export interface StoreFieldChange {
    field: string;
    action: 'ADDED' | 'UPDATED' | 'REMOVED';
    previousValue?: unknown;
    newValue?: unknown;
}
export interface StoreAuditLogRow {
    sk: string;
    entityType: string;
    entityId?: string;
    actionType: string;
    changedBy: string;
    changedOn: string;
    changes?: StoreFieldChange[];
    [k: string]: unknown;
}
