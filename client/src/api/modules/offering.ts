// storeV1 / offering — an offering IS a room-config card. Provides the offering
// dropdown plus the physical/digital product, digital service and physical
// service bindings under an offering.
import { post } from '../http';
import type { ListResult } from '../types';
import type {
    OfferingDigitalProductBinding,
    OfferingDigitalServiceBinding,
    OfferingDropdownItem,
    OfferingPhysicalProductBinding,
} from './offering.bindings';

export interface ListOfferingsInput {
    offeringNamePrefix?: string;
    limit?: number;
    nextToken?: string;
}

// Denormalised offering view returned by POST /storeV1/offering/get.
export interface OfferingDetail {
    offering: { offeringId: string; offeringName: string; description: string; tenantId: string };
    services: unknown[];
    physicalProducts: OfferingPhysicalProductBinding[];
    digitalProducts: OfferingDigitalProductBinding[];
    digitalServices: OfferingDigitalServiceBinding[];
}

export const offeringApi = {
    // Populate the offering dropdown (DRP / Alpha / HIC / HEC, ...).
    listOfferings: (input: ListOfferingsInput = {}) =>
        post<ListResult<OfferingDropdownItem>>('/storeV1/offerings/list', { ...input }),

    // Denormalised offering view (master + bindings).
    get: (offeringId: string) => post<OfferingDetail>('/storeV1/offering/get', { offeringId }),

    // Physical services attached to an offering ("physical services" list).
    listPhysicalServices: (input: { namePrefix?: string; activeOnly?: boolean; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<unknown>>('/storeV1/offering/physicalServices/list', { ...input }),

    physicalProduct: {
        upsert: (input: { offeringId: string; bindingId?: string; physicalProductId: string; qty?: number; isActive?: boolean }) =>
            post<{ bindingId: string }>('/storeV1/offering/physicalProduct/upsert', { ...input }),
        remove: (offeringId: string, bindingId: string) =>
            post<unknown>('/storeV1/offering/physicalProduct/delete', { offeringId, bindingId }),
        list: (offeringId: string) =>
            post<ListResult<OfferingPhysicalProductBinding>>('/storeV1/offering/physicalProduct/list', { offeringId }),
    },
    digitalProduct: {
        upsert: (input: { offeringId: string; bindingId?: string; digitalProductId: string; qty?: number; isActive?: boolean }) =>
            post<{ bindingId: string }>('/storeV1/offering/digitalProduct/upsert', { ...input }),
        remove: (offeringId: string, bindingId: string) =>
            post<unknown>('/storeV1/offering/digitalProduct/delete', { offeringId, bindingId }),
        list: (offeringId: string) =>
            post<ListResult<OfferingDigitalProductBinding>>('/storeV1/offering/digitalProduct/list', { offeringId }),
    },
    digitalService: {
        upsert: (input: { offeringId: string; bindingId?: string; digitalServiceId: string; isActive?: boolean }) =>
            post<{ bindingId: string }>('/storeV1/offering/digitalService/upsert', { ...input }),
        remove: (offeringId: string, bindingId: string) =>
            post<unknown>('/storeV1/offering/digitalService/delete', { offeringId, bindingId }),
        list: (offeringId: string) =>
            post<ListResult<OfferingDigitalServiceBinding>>('/storeV1/offering/digitalService/list', { offeringId }),
    },
};
