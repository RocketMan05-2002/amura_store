// storeV1 / region — regions + country bindings.
import { post } from '../http';
import type { ListResult } from '../types';
import type { RegionCountryBindingRow, RegionRow, StoreAuditLogRow } from '../models';

export interface RegionWriteInput {
    regionId?: string;
    name: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
}
export interface CountryBindingInput {
    regionId: string;
    bindingId?: string;
    country: string;
    isActive?: boolean;
    validFrom?: string;
    validTill?: string;
}

export const regionApi = {
    list: (input: { namePrefix?: string; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<RegionRow>>('/storeV1/region/list', { ...input }),
    get: (regionId: string) => post<{ region: RegionRow }>('/storeV1/region/get', { regionId }),
    getById: (regionId: string) => post<unknown>('/storeV1/region/getRegionById', { regionId }),
    create: (input: RegionWriteInput) => post<{ regionId: string }>('/storeV1/region/create', { ...input }),
    update: (input: RegionWriteInput & { regionId: string }) =>
        post<{ regionId: string }>('/storeV1/region/update', { ...input }),
    remove: (regionId: string) => post<unknown>('/storeV1/region/delete', { regionId }),
    history: (regionId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/region/history', { regionId, limit }),

    country: {
        upsert: (input: CountryBindingInput) =>
            post<{ bindingId: string }>('/storeV1/region/country/upsert', { ...input }),
        remove: (regionId: string, bindingId: string) =>
            post<unknown>('/storeV1/region/country/delete', { regionId, bindingId }),
        list: (input: { regionId: string; country?: string; activeOnly?: boolean }) =>
            post<ListResult<RegionCountryBindingRow>>('/storeV1/region/country/list', { ...input }),
        listByCountry: (input: { country: string; limit?: number; nextToken?: string }) =>
            post<ListResult<RegionCountryBindingRow>>('/storeV1/region/country/listByCountry', { ...input }),
    },
};
