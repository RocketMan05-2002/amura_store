// storeV1 / warehouse — warehouses + region bindings.
import { post } from '../http';
import type { ListResult } from '../types';
import type { StoreAuditLogRow, WarehouseRegionBindingRow, WarehouseRow } from '../models';

export interface WarehouseWriteInput {
    warehouseId?: string;
    name: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
}
export interface WarehouseRegionBindingInput {
    warehouseId: string;
    bindingId?: string;
    regionId: string;
    isActive?: boolean;
    validFrom?: string;
    validTill?: string;
}

export const warehouseApi = {
    list: (input: { namePrefix?: string; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<WarehouseRow>>('/storeV1/warehouse/list', { ...input }),
    get: (warehouseId: string) => post<{ warehouse: WarehouseRow }>('/storeV1/warehouse/get', { warehouseId }),
    getById: (warehouseId: string) => post<unknown>('/storeV1/warehouse/getWarehouseById', { warehouseId }),
    create: (input: WarehouseWriteInput) => post<{ warehouseId: string }>('/storeV1/warehouse/create', { ...input }),
    update: (input: WarehouseWriteInput & { warehouseId: string }) =>
        post<{ warehouseId: string }>('/storeV1/warehouse/update', { ...input }),
    remove: (warehouseId: string) => post<unknown>('/storeV1/warehouse/delete', { warehouseId }),
    history: (warehouseId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/warehouse/history', { warehouseId, limit }),

    region: {
        upsert: (input: WarehouseRegionBindingInput) =>
            post<{ bindingId: string }>('/storeV1/warehouse/region/upsert', { ...input }),
        remove: (warehouseId: string, bindingId: string) =>
            post<unknown>('/storeV1/warehouse/region/delete', { warehouseId, bindingId }),
        list: (input: { warehouseId: string; regionId?: string; activeOnly?: boolean }) =>
            post<ListResult<WarehouseRegionBindingRow>>('/storeV1/warehouse/region/list', { ...input }),
        listByRegion: (input: { regionId: string; limit?: number; nextToken?: string }) =>
            post<ListResult<WarehouseRegionBindingRow>>('/storeV1/warehouse/region/listByRegion', { ...input }),
    },
};
