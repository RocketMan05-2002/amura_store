// ============================================================================
// STORE V1 / COUPON — Discount master (tenant-global)
// ============================================================================

import { z } from 'zod';

export interface CouponImageRef {
    key?: string;
}

// All coupon-domain rows (META + AUDIT) live in store-v1-coupons.
export interface CouponRow {
    couponId: string; // PK
    sk: 'META';
    tenantId: string; // GSI PK (tenantId-name-index, sparse — META only)
    name: string;
    description?: string;
    image?: CouponImageRef;
    discountPercent: number;
    isAvailable: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export const createCouponSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    discountPercent: z.number().min(0).max(100).optional(),
    isAvailable: z.boolean().default(true),
});
export type CreateCouponRequest = z.infer<typeof createCouponSchema>;

export const updateCouponSchema = z.object({
    couponId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    name: z.string().min(1, 'name is required'),
    description: z.string().optional(),
    image: z.object({ key: z.string().min(1) }).optional(),
    deleteImage: z.boolean().optional(),
    discountPercent: z.number().min(0).max(100).optional(),
    isAvailable: z.boolean().optional(),
});
export type UpdateCouponRequest = z.infer<typeof updateCouponSchema>;

export const getCouponSchema = z.object({
    couponId: z.string().uuid(),
    tenantId: z.string().min(1),
});
export type GetCouponRequest = z.infer<typeof getCouponSchema>;

export const deleteCouponSchema = z.object({
    couponId: z.string().uuid(),
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
});
export type DeleteCouponRequest = z.infer<typeof deleteCouponSchema>;

export const listCouponsSchema = z.object({
    tenantId: z.string().min(1),
    namePrefix: z.string().optional(),
    availableOnly: z.boolean().optional(),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListCouponsRequest = z.infer<typeof listCouponsSchema>;

export const getCouponHistorySchema = z.object({
    couponId: z.string().uuid(),
    tenantId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
});
export type GetCouponHistoryRequest = z.infer<typeof getCouponHistorySchema>;

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
