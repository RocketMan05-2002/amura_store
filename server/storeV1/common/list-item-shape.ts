// ============================================================================
// STORE V1 / LIST-ITEM SHAPE
// Unified shape returned by /physicalProduct/list and /digitalProduct/list.
// Pure mapping helpers — no DB calls. The list services do the queries and
// pass the row arrays here for shaping.
// ============================================================================

import {
    PhysicalProductRow,
    PhysicalProductWarehouseBindingRow,
    PhysicalProductTextAttributeRow,
    PhysicalProductMeasurementRow,
} from '../physicalProduct/physicalProduct.types';
import { DigitalProductRow, DigitalProductWarehouseBindingRow } from '../digitalProduct/digitalProduct.types';
import { PricingRow } from '../pricing/pricing.types';
import { PermissionPeriodRow } from './permissionPeriod.util';

export type ProductType = 'physical' | 'digital';
export type MoneyBackPolicy = 'none' | 'partial' | 'full';

export interface ListItemDimension {
    unit: string;
    width?: number;
    breadth?: number;
    height?: number;
}

export interface ListItemWeight {
    unit: string;
    value?: number;
}

export interface ListItemWarehouse {
    warehouseId: string;
    qty: number;
    validFrom?: string;
    validTill?: string;
}

export interface ListItemTextAttribute {
    title: string;
    content: string;
    sortOrder: number;
}

export interface ListItemPermission {
    isAvailable: boolean;
    isCancellable: boolean;
    isReturnable: boolean;
    moneyBackPolicy: MoneyBackPolicy;
    validFrom?: string;
    validTill?: string;
    campaignId?: string;
}

export interface ListItemPricing {
    regionId: string;
    currencyCode?: string;
    amount?: number;
    taxPercent?: number;
    validFrom?: string;
    validTill?: string;
    campaignId?: string;
    couponId?: string;
}

export interface StoreV1ListItem {
    id: string;
    productType: ProductType;
    title: string;
    description?: string;
    imageUrl?: string;
    isActive: boolean;
    isReturnable: boolean;
    isCancellable: boolean;
    itemName?: string;
    validFrom?: string;
    validTill?: string;
    createdOn?: string;
    dimension?: ListItemDimension;
    weight?: ListItemWeight;
    warehouses?: ListItemWarehouse[];
    textAttributes?: ListItemTextAttribute[];
    permissions: ListItemPermission[];
    pricings: ListItemPricing[];
}

const mapWarehouse = (
    row: PhysicalProductWarehouseBindingRow | DigitalProductWarehouseBindingRow,
): ListItemWarehouse => ({
    warehouseId: row.warehouseId,
    qty: row.qty,
    validFrom: row.validFrom,
    validTill: row.validTill,
});

const mapPricing = (row: PricingRow): ListItemPricing => ({
    regionId: row.regionId,
    currencyCode: row.currencyCode,
    amount: row.amount,
    taxPercent: row.taxPercent,
    validFrom: row.validFrom,
    validTill: row.validTill,
    campaignId: row.campaignId,
    couponId: row.couponId,
});

const mapTextAttribute = (row: PhysicalProductTextAttributeRow): ListItemTextAttribute => ({
    title: row.title,
    content: row.content,
    sortOrder: row.sortOrder,
});

const mapPermission = (row: PermissionPeriodRow, productType: ProductType): ListItemPermission => {
    let moneyBackPolicy: MoneyBackPolicy = 'none';
    if (productType === 'digital') {
        if (row.moneyBack) {
            moneyBackPolicy = row.moneyBack.toLowerCase() as MoneyBackPolicy;
        } else if (row.hasMoneyBack === true) {
            moneyBackPolicy = 'full';
        }
    }
    return {
        isAvailable: row.isAvailable,
        isCancellable: row.isCancellable,
        isReturnable: row.isReturnable,
        moneyBackPolicy,
        validFrom: row.validFrom,
        validTill: row.validTill,
        campaignId: row.campaignId,
    };
};

const pickMeasurements = (
    rows: PhysicalProductMeasurementRow[] | undefined,
): { dimension?: ListItemDimension; weight?: ListItemWeight } => {
    if (!rows || rows.length === 0) return {};
    let dimension: ListItemDimension | undefined;
    let weight: ListItemWeight | undefined;
    for (const r of rows) {
        if (r.measurementType === 'DIMENSION') {
            dimension = {
                unit: r.unit,
                width: r.length, // DDB stores `length`; UI consumes `width`
                breadth: r.breadth,
                height: r.height,
            };
        } else if (r.measurementType === 'WEIGHT') {
            weight = { unit: r.unit, value: r.value };
        }
    }
    return { dimension, weight };
};

export interface PhysicalListInputs {
    meta: PhysicalProductRow;
    warehouseBindings: PhysicalProductWarehouseBindingRow[];
    pricingRows: PricingRow[];
    permissionRows: PermissionPeriodRow[];
    measurementRows: PhysicalProductMeasurementRow[];
    textAttributeRows: PhysicalProductTextAttributeRow[];
}

export const toListItemPhysical = (inputs: PhysicalListInputs): StoreV1ListItem => {
    const { meta, warehouseBindings, pricingRows, permissionRows, measurementRows, textAttributeRows } = inputs;
    const { dimension, weight } = pickMeasurements(measurementRows);
    return {
        id: meta.physicalProductId,
        productType: 'physical',
        title: meta.title,
        description: meta.description,
        imageUrl: meta.profileImage?.key,
        isActive: meta.isActive,
        isReturnable: meta.isReturnable,
        isCancellable: meta.isCancellable,
        dimension,
        weight,
        warehouses: warehouseBindings.map(mapWarehouse),
        textAttributes: textAttributeRows
            .slice()
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map(mapTextAttribute),
        permissions: permissionRows.map((r) => mapPermission(r, 'physical')),
        pricings: pricingRows.map(mapPricing),
    };
};

export interface DigitalListInputs {
    meta: DigitalProductRow;
    warehouseBindings: DigitalProductWarehouseBindingRow[];
    pricingRows: PricingRow[];
    permissionRows: PermissionPeriodRow[];
}

export const toListItemDigital = (inputs: DigitalListInputs): StoreV1ListItem => {
    const { meta, warehouseBindings, pricingRows, permissionRows } = inputs;
    return {
        id: meta.digitalProductId,
        productType: 'digital',
        title: meta.title,
        description: meta.description,
        imageUrl: meta.image?.key,
        isActive: meta.isActive,
        isReturnable: false,
        isCancellable: false,
        itemName: meta.linkedItemId,
        validFrom: meta.validFrom,
        validTill: meta.validTill,
        createdOn: meta.createdOn,
        warehouses: warehouseBindings.map(mapWarehouse),
        permissions: permissionRows.map((r) => mapPermission(r, 'digital')),
        pricings: pricingRows.map(mapPricing),
    };
};
