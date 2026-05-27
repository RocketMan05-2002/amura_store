// storeV1 / digitalProduct — downloadable goods (master + warehouse bindings).
import { post } from '../http';
import type { ListResult } from '../types';
import type { DigitalProductRow, StoreAuditLogRow } from '../models';

export interface DigitalProductWriteInput {
    digitalProductId?: string;
    title: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
    linkedItemId?: string;
    isActive?: boolean;
    validFrom?: string;
    validTill?: string;
}

export const digitalProductApi = {
    list: (input: { titlePrefix?: string; activeOnly?: boolean; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<DigitalProductRow>>('/storeV1/digitalProduct/list', { ...input }),
    get: (digitalProductId: string) =>
        post<{ product: DigitalProductRow }>('/storeV1/digitalProduct/get', { digitalProductId }),
    create: (input: DigitalProductWriteInput) =>
        post<{ digitalProductId: string }>('/storeV1/digitalProduct/create', { ...input }),
    createWithDetails: (input: Record<string, unknown>) =>
        post<{ digitalProductId: string }>('/storeV1/digitalProduct/createWithDetails', { ...input }),
    update: (input: DigitalProductWriteInput & { digitalProductId: string }) =>
        post<{ digitalProductId: string }>('/storeV1/digitalProduct/update', { ...input }),
    remove: (digitalProductId: string) => post<unknown>('/storeV1/digitalProduct/delete', { digitalProductId }),
    history: (digitalProductId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/digitalProduct/history', { digitalProductId, limit }),

    warehouse: {
        upsert: (input: Record<string, unknown>) =>
            post<{ bindingId: string }>('/storeV1/digitalProduct/warehouse/upsert', { ...input }),
        remove: (digitalProductId: string, bindingId: string) =>
            post<unknown>('/storeV1/digitalProduct/warehouse/delete', { digitalProductId, bindingId }),
        list: (digitalProductId: string) =>
            post<ListResult<unknown>>('/storeV1/digitalProduct/warehouse/list', { digitalProductId }),
        listByWarehouse: (input: { warehouseId: string; limit?: number; nextToken?: string }) =>
            post<ListResult<unknown>>('/storeV1/digitalProduct/warehouse/listByWarehouse', { ...input }),
    },
};
