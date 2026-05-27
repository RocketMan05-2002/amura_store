// storeV1 / digitalService — time-bound digital services.
import { post } from '../http';
import type { ListResult } from '../types';
import type {
    DigitalServiceLengthUnit,
    DigitalServiceLinkedItemType,
    DigitalServiceRow,
    StoreAuditLogRow,
} from '../models';

export interface DigitalServiceWriteInput {
    digitalServiceId?: string;
    title: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
    linkedItemType?: DigitalServiceLinkedItemType;
    linkedItemId?: string;
    length?: number;
    lengthUnit?: DigitalServiceLengthUnit;
    isActive?: boolean;
    validFrom?: string;
    validTill?: string;
}

export const digitalServiceApi = {
    list: (input: { titlePrefix?: string; activeOnly?: boolean; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<DigitalServiceRow>>('/storeV1/digitalService/list', { ...input }),
    get: (digitalServiceId: string) =>
        post<{ digitalService: DigitalServiceRow }>('/storeV1/digitalService/get', { digitalServiceId }),
    create: (input: DigitalServiceWriteInput) =>
        post<{ digitalServiceId: string }>('/storeV1/digitalService/create', { ...input }),
    update: (input: DigitalServiceWriteInput & { digitalServiceId: string }) =>
        post<{ digitalServiceId: string }>('/storeV1/digitalService/update', { ...input }),
    remove: (digitalServiceId: string) => post<unknown>('/storeV1/digitalService/delete', { digitalServiceId }),
    history: (digitalServiceId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/digitalService/history', { digitalServiceId, limit }),
};
