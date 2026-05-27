// storeV1 / coupon — discount masters.
import { post } from '../http';
import type { ListResult } from '../types';
import type { CouponRow, StoreAuditLogRow } from '../models';

export interface CouponWriteInput {
    couponId?: string;
    name: string;
    description?: string;
    image?: { key: string };
    deleteImage?: boolean;
    discountPercent?: number;
    isAvailable?: boolean;
}

export const couponApi = {
    list: (input: { namePrefix?: string; availableOnly?: boolean; limit?: number; nextToken?: string } = {}) =>
        post<ListResult<CouponRow>>('/storeV1/coupon/list', { ...input }),
    get: (couponId: string) => post<{ coupon: CouponRow }>('/storeV1/coupon/get', { couponId }),
    create: (input: CouponWriteInput) => post<{ couponId: string }>('/storeV1/coupon/create', { ...input }),
    update: (input: CouponWriteInput & { couponId: string }) =>
        post<{ couponId: string }>('/storeV1/coupon/update', { ...input }),
    remove: (couponId: string) => post<unknown>('/storeV1/coupon/delete', { couponId }),
    history: (couponId: string, limit?: number) =>
        post<ListResult<StoreAuditLogRow>>('/storeV1/coupon/history', { couponId, limit }),
};
