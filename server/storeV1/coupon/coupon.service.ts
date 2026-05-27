// ============================================================================
// STORE V1 / COUPON — Service
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import {
    CreateCouponRequest,
    UpdateCouponRequest,
    GetCouponRequest,
    DeleteCouponRequest,
    ListCouponsRequest,
    GetCouponHistoryRequest,
    CouponRow,
    BasicResponse,
} from './coupon.types';
import { getCouponById, isCouponNameTaken, writeCouponAuditLog } from './coupon.utils';
import { StoreAuditLogRow } from '../common/store.types';
import { diffFields } from '../common/store.utils';
import { SK_META, SK_PREFIX } from '../common/sk';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';

const TRACKED: (keyof CouponRow)[] = ['name', 'description', 'image', 'discountPercent', 'isAvailable'];
const DEFAULT_LIMIT = 50;

class CouponService {
    public async create(data: CreateCouponRequest): Promise<BasicResponse<{ couponId: string }>> {
        if (await isCouponNameTaken(data.tenantId, data.name)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_COUPON_NAME);
        }
        const now = new Date().toISOString();
        const couponId = uuidv4();
        const row: CouponRow = {
            couponId,
            sk: SK_META,
            tenantId: data.tenantId,
            name: data.name,
            description: data.description,
            image: data.image,
            discountPercent: data.discountPercent,
            isAvailable: data.isAvailable,
            createdBy: data.userId,
            createdOn: now,
        };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS, Item: row });
        await writeCouponAuditLog({
            couponId,
            entityType: STORE_ENTITY_TYPES.COUPON,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });
        return { message: 'Coupon created successfully', body: { couponId } };
    }

    public async update(
        data: UpdateCouponRequest,
    ): Promise<BasicResponse<{ couponId: string; updatedFields: string[] }>> {
        const existing = await getCouponById(data.couponId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.COUPON_NOT_FOUND);
        }
        const patch: Partial<CouponRow> = {};
        if (data.name !== undefined && data.name !== existing.name) {
            if (await isCouponNameTaken(data.tenantId, data.name)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_COUPON_NAME);
            }
            patch.name = data.name;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteImage) patch.image = undefined;
        else if (data.image) patch.image = data.image;
        if (data.discountPercent !== undefined) patch.discountPercent = data.discountPercent;
        if (data.isAvailable !== undefined) patch.isAvailable = data.isAvailable;
        if (Object.keys(patch).length === 0) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }
        const now = new Date().toISOString();
        const after: CouponRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS, Item: after });
        const changes = diffFields<CouponRow>(existing, after, TRACKED);
        await writeCouponAuditLog({
            couponId: data.couponId,
            entityType: STORE_ENTITY_TYPES.COUPON,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });
        return {
            message: 'Coupon updated successfully',
            body: { couponId: data.couponId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetCouponRequest): Promise<BasicResponse<CouponRow>> {
        const c = await getCouponById(data.couponId);
        if (!c || c.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.COUPON_NOT_FOUND);
        }
        return { message: 'Coupon retrieved successfully', body: c };
    }

    public async delete(data: DeleteCouponRequest): Promise<BasicResponse<{ couponId: string }>> {
        const existing = await getCouponById(data.couponId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.COUPON_NOT_FOUND);
        }
        await writeCouponAuditLog({
            couponId: data.couponId,
            entityType: STORE_ENTITY_TYPES.COUPON,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS,
            Key: { couponId: data.couponId, sk: SK_META },
        });
        return { message: 'Coupon deleted successfully', body: { couponId: data.couponId } };
    }

    public async list(data: ListCouponsRequest): Promise<BasicResponse<{ items: CouponRow[]; nextToken?: string }>> {
        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_COUPON_TENANT_NAME_INDEX,
            KeyConditionExpression: data.namePrefix ? 'tenantId = :t AND begins_with(#n, :p)' : 'tenantId = :t',
            ExpressionAttributeValues: data.namePrefix
                ? { ':t': data.tenantId, ':p': data.namePrefix }
                : { ':t': data.tenantId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.namePrefix) {
            params.ExpressionAttributeNames = { '#n': 'name' };
        }
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: CouponRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        let items: CouponRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as CouponRow[]) : []);
        if (data.availableOnly) items = items.filter((c) => c.isAvailable);
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Coupons listed successfully', body: { items, nextToken } };
    }

    public async getHistory(data: GetCouponHistoryRequest): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const c = await getCouponById(data.couponId);
        if (c && c.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.COUPON_NOT_FOUND);
        }
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_COUPONS,
            KeyConditionExpression: 'couponId = :c AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':c': data.couponId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false,
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };
        const items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);
        return { message: 'History retrieved', body: { items } };
    }
}

export default new CouponService();
