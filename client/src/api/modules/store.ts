// storeV1 / store — top-level store containers.
import { post } from '../http';
import type { ListResult } from '../types';
import type { StoreAuditLogRow, StoreRow } from '../models';

export interface ListStoresInput {
    tenantId?: string;
    namePrefix?: string;
    limit?: number;
    nextToken?: string;
}
export interface StoreWriteInput {
    storeId?: string;
    name: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
    isDefault?: boolean;
}

export const storeApi = {
    list: (input: ListStoresInput = {}) => post<ListResult<StoreRow>>('/storeV1/store/list', { ...input }),
    get: (storeId: string) => post<StoreRow>('/storeV1/store/get', { storeId }),
    getDefault: () => post<{ store: StoreRow | null }>('/storeV1/store/getDefault', {}),
    setDefault: (storeId: string) => post<unknown>('/storeV1/store/setDefault', { storeId }),
    create: (input: StoreWriteInput) => post<{ storeId: string }>('/storeV1/store/create', { ...input }),
    update: (input: StoreWriteInput & { storeId: string }) =>
        post<{ storeId: string }>('/storeV1/store/update', { ...input }),
    remove: (storeId: string) => post<unknown>('/storeV1/store/delete', { storeId }),
    history: (storeId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/store/history', { storeId, limit }),
};
