// ============================================================================
// STORE V1 / DIGITAL SERVICE — Zod schemas + TS interfaces
//
// A Digital Service is a non-physical service (no warehouse / inventory) that
// can optionally point at an Offering or Service master via a free reference.
//   - master fields (title / description / image / linkedItem / length+unit)
//   - isActive + validity
// Permissions and pricing live in the cross-cutting tables, referenced via
// parentType = DIGITAL_SERVICE.
// All digital-service-domain rows live in `store-v1-digital-services`.
// ============================================================================

import { z } from 'zod';

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

// ----------------------------------------------------------------------------
// Persisted shapes (DDB rows)
// ----------------------------------------------------------------------------

// S3-key wrapper for the master image (UI uploads to S3 first, then sends us
// the key string). Mirrors physicalProduct's `ProfileImage` shape.
export interface DigitalServiceImageRef {
    key?: string;
}

export type DigitalServiceLinkedItemType = 'OFFERING' | 'SERVICE';
export type DigitalServiceLengthUnit = 'Days' | 'Weeks' | 'Months' | 'Years';

export interface DigitalServiceRow {
    digitalServiceId: string; // PK
    sk: 'META'; // SK
    tenantId: string; // GSI PK (tenantId-title-index, sparse — META only)
    title: string; // GSI SK
    description?: string;
    image?: DigitalServiceImageRef;
    // Free reference — caller is responsible. Not validated server-side.
    linkedItemType?: DigitalServiceLinkedItemType;
    linkedItemId?: string;
    length: number; // 0 = continuous, ≥ 0
    lengthUnit: DigitalServiceLengthUnit;
    isActive: boolean;
    validFrom?: string; // ISO date
    validTill?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ----------------------------------------------------------------------------
// Request schemas — Master CRUD
// ----------------------------------------------------------------------------
export const createDigitalServiceSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    linkedItemType: z.enum(['OFFERING', 'SERVICE']).optional(),
    linkedItemId: z.string().min(1).optional(),
    length: z.number().int().nonnegative().optional(),
    lengthUnit: z.enum(['Days', 'Weeks', 'Months', 'Years']).default('Days'),
    isActive: z.boolean().default(true),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type CreateDigitalServiceRequest = z.infer<typeof createDigitalServiceSchema>;

export const updateDigitalServiceSchema = z.object({
    digitalServiceId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    title: z.string().min(1, 'title is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
    linkedItemType: z.enum(['OFFERING', 'SERVICE']).optional(),
    linkedItemId: z.string().min(1).optional(),
    length: z.number().int().nonnegative().optional(),
    lengthUnit: z.enum(['Days', 'Weeks', 'Months', 'Years']).optional(),
    isActive: z.boolean().optional(),
    validFrom: isoDate.optional(),
    validTill: isoDate.optional(),
});
export type UpdateDigitalServiceRequest = z.infer<typeof updateDigitalServiceSchema>;

export const getDigitalServiceSchema = z.object({
    digitalServiceId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetDigitalServiceRequest = z.infer<typeof getDigitalServiceSchema>;

export const deleteDigitalServiceSchema = z.object({
    digitalServiceId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteDigitalServiceRequest = z.infer<typeof deleteDigitalServiceSchema>;

export const listDigitalServicesSchema = z.object({
    tenantId: z.string().min(1),
    titlePrefix: z.string().optional(),
    activeOnly: z.boolean().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListDigitalServicesRequest = z.infer<typeof listDigitalServicesSchema>;

export const getDigitalServiceHistorySchema = z.object({
    digitalServiceId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    entityType: z.string().optional(),
    entityId: z.string().optional(),
});
export type GetDigitalServiceHistoryRequest = z.infer<typeof getDigitalServiceHistorySchema>;

// ----------------------------------------------------------------------------
// Common response shape
// ----------------------------------------------------------------------------
export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
