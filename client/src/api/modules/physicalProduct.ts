// storeV1 / physicalProduct — tangible goods (master + attrs/images/measurement/warehouse bindings).
import { post } from '../http';
import type { ListResult } from '../types';
import type { PhysicalProductRow, StoreAuditLogRow } from '../models';

export interface PhysicalProductWriteInput {
    physicalProductId?: string;
    title: string;
    description?: string;
    profileImage?: { key: string };
    isActive?: boolean;
    isReturnable?: boolean;
    isCancellable?: boolean;
    validFrom?: string;
    validTill?: string;
}

export const physicalProductApi = {
    list: (input: { titlePrefix?: string; activeOnly?: boolean; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<PhysicalProductRow>>('/storeV1/physicalProduct/list', { ...input }),
    get: (physicalProductId: string) =>
        post<{ product: PhysicalProductRow }>('/storeV1/physicalProduct/get', { physicalProductId }),
    getById: (physicalProductId: string) =>
        post<unknown>('/storeV1/physicalProduct/getProductById', { physicalProductId }),
    create: (input: PhysicalProductWriteInput) =>
        post<{ physicalProductId: string }>('/storeV1/physicalProduct/create', { ...input }),
    createWithDetails: (input: Record<string, unknown>) =>
        post<{ physicalProductId: string }>('/storeV1/physicalProduct/createWithDetails', { ...input }),
    update: (input: PhysicalProductWriteInput & { physicalProductId: string }) =>
        post<{ physicalProductId: string }>('/storeV1/physicalProduct/update', { ...input }),
    remove: (physicalProductId: string) =>
        post<unknown>('/storeV1/physicalProduct/delete', { physicalProductId }),
    history: (physicalProductId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/physicalProduct/history', { physicalProductId, limit }),

    textAttribute: {
        upsert: (input: Record<string, unknown>) =>
            post<{ attributeId: string }>('/storeV1/physicalProduct/textAttribute/upsert', { ...input }),
        remove: (physicalProductId: string, attributeId: string) =>
            post<unknown>('/storeV1/physicalProduct/textAttribute/delete', { physicalProductId, attributeId }),
        list: (physicalProductId: string) =>
            post<ListResult<unknown>>('/storeV1/physicalProduct/textAttribute/list', { physicalProductId }),
    },
    image: {
        upsert: (input: Record<string, unknown>) =>
            post<{ imageId: string }>('/storeV1/physicalProduct/image/upsert', { ...input }),
        remove: (physicalProductId: string, imageId: string) =>
            post<unknown>('/storeV1/physicalProduct/image/delete', { physicalProductId, imageId }),
        list: (physicalProductId: string) =>
            post<ListResult<unknown>>('/storeV1/physicalProduct/image/list', { physicalProductId }),
    },
    measurement: {
        upsertDimension: (input: Record<string, unknown>) =>
            post<unknown>('/storeV1/physicalProduct/measurement/dimension/upsert', { ...input }),
        upsertWeight: (input: Record<string, unknown>) =>
            post<unknown>('/storeV1/physicalProduct/measurement/weight/upsert', { ...input }),
        get: (physicalProductId: string) =>
            post<unknown>('/storeV1/physicalProduct/measurement/get', { physicalProductId }),
    },
    warehouse: {
        upsert: (input: Record<string, unknown>) =>
            post<{ bindingId: string }>('/storeV1/physicalProduct/warehouse/upsert', { ...input }),
        remove: (physicalProductId: string, bindingId: string) =>
            post<unknown>('/storeV1/physicalProduct/warehouse/delete', { physicalProductId, bindingId }),
        list: (physicalProductId: string) =>
            post<ListResult<unknown>>('/storeV1/physicalProduct/warehouse/list', { physicalProductId }),
        listByWarehouse: (input: { warehouseId: string; limit?: number; nextToken?: string }) =>
            post<ListResult<unknown>>('/storeV1/physicalProduct/warehouse/listByWarehouse', { ...input }),
    },
};
