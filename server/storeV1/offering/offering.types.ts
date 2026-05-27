// ============================================================================
// STORE V1 / OFFERING — Types
//
// An "offering" in storeV1 IS a room-config card (created via /roomConfig/*).
// We do not create or persist a separate OfferingRow. The user picks a
// roomConfigCardId from /storeV1/offerings/list and uses it as the
// `offeringId` everywhere — for bindings under it, and for the storeItem
// reference.
//
// Offering↔product/service binding rows live in `store-v1-stores` under the
// sentinel partition `offeringPartitionKey(tenantId)`. The sk encodes which
// offering they belong to: `OFFERING_PP_BIND#<roomConfigCardId>#<bindingId>`.
// ============================================================================

import { z } from 'zod';

// ----- Offering ↔ Product / Service binding rows ----

// NOTE: `title` is a read-time enrichment populated by OfferingService.get
// (it looks up the master row's `title` for FE convenience). It is NOT
// persisted on the binding row, and binding upserts ignore it.

export interface OfferingPhysicalProductBindingRow {
    storeId: string; // PK = offeringPartitionKey(tenantId)
    sk: string; // SK = `OFFERING_PP_BIND#${offeringId}#${bindingId}`
    bindingId: string;
    offeringId: string; // = roomConfigCardId
    physicalProductId: string;
    title?: string; // denormalised at read time; undefined for orphan bindings
    qty?: number;
    isActive?: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface OfferingDigitalProductBindingRow {
    storeId: string;
    sk: string; // SK = `OFFERING_DP_BIND#${offeringId}#${bindingId}`
    bindingId: string;
    offeringId: string;
    digitalProductId: string;
    title?: string; // denormalised at read time; undefined for orphan bindings
    qty?: number;
    isActive?: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface OfferingDigitalServiceBindingRow {
    storeId: string;
    sk: string; // SK = `OFFERING_DS_BIND#${offeringId}#${bindingId}`
    bindingId: string;
    offeringId: string;
    digitalServiceId: string;
    title?: string; // denormalised at read time; undefined for orphan bindings
    isActive?: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----- Request schemas -----

export const getOfferingSchema = z.object({
    offeringId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetOfferingRequest = z.infer<typeof getOfferingSchema>;

const upsertBindingCommon = {
    offeringId: z.string().uuid(), // = roomConfigCardId
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid().optional(),
    isActive: z.boolean().optional(),
};

const deleteBindingCommon = {
    offeringId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    bindingId: z.string().uuid(),
};

const listBindingsCommon = {
    offeringId: z.string().uuid(),
    tenantId: z.string().min(1),
};

// physicalProduct
export const upsertOfferingPhysicalProductSchema = z.object({
    ...upsertBindingCommon,
    physicalProductId: z.string().uuid(),
    qty: z.number().int().nonnegative().optional(),
});
export type UpsertOfferingPhysicalProductRequest = z.infer<typeof upsertOfferingPhysicalProductSchema>;

export const deleteOfferingPhysicalProductSchema = z.object(deleteBindingCommon);
export type DeleteOfferingPhysicalProductRequest = z.infer<typeof deleteOfferingPhysicalProductSchema>;

export const listOfferingPhysicalProductsSchema = z.object(listBindingsCommon);
export type ListOfferingPhysicalProductsRequest = z.infer<typeof listOfferingPhysicalProductsSchema>;

// digitalProduct
export const upsertOfferingDigitalProductSchema = z.object({
    ...upsertBindingCommon,
    digitalProductId: z.string().uuid(),
    qty: z.number().int().nonnegative().optional(),
});
export type UpsertOfferingDigitalProductRequest = z.infer<typeof upsertOfferingDigitalProductSchema>;

export const deleteOfferingDigitalProductSchema = z.object(deleteBindingCommon);
export type DeleteOfferingDigitalProductRequest = z.infer<typeof deleteOfferingDigitalProductSchema>;

export const listOfferingDigitalProductsSchema = z.object(listBindingsCommon);
export type ListOfferingDigitalProductsRequest = z.infer<typeof listOfferingDigitalProductsSchema>;

// digitalService
export const upsertOfferingDigitalServiceSchema = z.object({
    ...upsertBindingCommon,
    digitalServiceId: z.string().uuid(),
});
export type UpsertOfferingDigitalServiceRequest = z.infer<typeof upsertOfferingDigitalServiceSchema>;

export const deleteOfferingDigitalServiceSchema = z.object(deleteBindingCommon);
export type DeleteOfferingDigitalServiceRequest = z.infer<typeof deleteOfferingDigitalServiceSchema>;

export const listOfferingDigitalServicesSchema = z.object(listBindingsCommon);
export type ListOfferingDigitalServicesRequest = z.infer<typeof listOfferingDigitalServicesSchema>;

// listOfferings — dropdown of available roomConfigCards (= offerings)
export const listOfferingsSchema = z.object({
    tenantId: z.string().min(1),
    offeringNamePrefix: z.string().min(1).optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListOfferingsRequest = z.infer<typeof listOfferingsSchema>;

export interface OfferingDropdownItem {
    offeringId: string; // roomConfigCardId
    offeringName: string; // cardName
    description: string;
}

// listPhysicalServices — paginated tenant-scoped list of offering-service-card
// rows (FE calls them "physical services"). Sourced from the offering-service
// module via ListOfferingServiceCards.
export const listPhysicalServicesSchema = z.object({
    tenantId: z.string().min(1),
    namePrefix: z.string().min(1).optional(),
    activeOnly: z.boolean().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListPhysicalServicesRequest = z.infer<typeof listPhysicalServicesSchema>;

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
