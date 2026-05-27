// ============================================================================
// STORE V1 / STORE — Service
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreateStoreRequest,
    UpdateStoreRequest,
    GetStoreRequest,
    DeleteStoreRequest,
    ListStoresRequest,
    GetStoreHistoryRequest,
    GetDefaultStoreRequest,
    SetDefaultStoreRequest,
    StoreRow,
    BasicResponse,
} from './store.types';
import { getStoreById, isStoreNameTaken, findCurrentDefaultStore, writeStoreEntityAuditLog } from './store.utils';
import { StoreAuditLogRow } from '../common/store.types';
import { diffFields } from '../common/store.utils';
import { SK_META, SK_PREFIX } from '../common/sk';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';

const TRACKED_FIELDS: (keyof StoreRow)[] = ['name', 'description', 'image', 'isDefault'];
const DEFAULT_LIMIT = 50;

class StoreService {
    public async create(data: CreateStoreRequest): Promise<BasicResponse<{ storeId: string }>> {
        const fn = 'storeV1.store.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, name: data.name });

        // ---- Duplicate-name check (per tenant)
        if (await isStoreNameTaken(data.tenantId, data.name)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_STORE_NAME);
        }

        // ---- If marking this new store as default, clear the previous one first
        const isDefault = data.isDefault === true;
        if (isDefault) {
            await this.clearCurrentDefaultStore(data.tenantId, data.userId);
        }

        // ---- Persist
        const now = new Date().toISOString();
        const storeId = uuidv4();
        const row: StoreRow = {
            storeId,
            sk: SK_META,
            tenantId: data.tenantId,
            name: data.name,
            description: data.description,
            image: data.image,
            isDefault,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: row });

        // ---- Audit
        await writeStoreEntityAuditLog({
            storeId,
            entityType: STORE_ENTITY_TYPES.STORE,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - created`, { storeId });
        return { message: 'Store created successfully', body: { storeId } };
    }

    public async update(
        data: UpdateStoreRequest,
    ): Promise<BasicResponse<{ storeId: string; updatedFields: string[] }>> {
        const fn = 'storeV1.store.update';
        logger.info(`${fn} - started`, { storeId: data.storeId });

        const existing = await getStoreById(data.storeId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }

        // ---- Build patch
        const patch: Partial<StoreRow> = {};
        if (data.name !== undefined && data.name !== existing.name) {
            if (await isStoreNameTaken(data.tenantId, data.name)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_STORE_NAME);
            }
            patch.name = data.name;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteImage) patch.image = undefined;
        else if (data.image) patch.image = data.image;
        if (data.isDefault !== undefined && data.isDefault !== existing.isDefault) {
            patch.isDefault = data.isDefault;
        }

        if (Object.keys(patch).length === 0) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }

        // ---- If flipping isDefault → true, clear any other current default first
        if (patch.isDefault === true) {
            await this.clearCurrentDefaultStore(data.tenantId, data.userId, data.storeId);
        }

        const now = new Date().toISOString();
        const after: StoreRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: after });

        // ---- Audit
        const changes = diffFields<StoreRow>(existing, after, TRACKED_FIELDS);
        await writeStoreEntityAuditLog({
            storeId: data.storeId,
            entityType: STORE_ENTITY_TYPES.STORE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - updated`, { storeId: data.storeId, fields: changes.map((c) => c.field) });
        return {
            message: 'Store updated successfully',
            body: { storeId: data.storeId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetStoreRequest): Promise<BasicResponse<StoreRow>> {
        const fn = 'storeV1.store.get';
        logger.info(`${fn} - started`, { storeId: data.storeId });

        const store = await getStoreById(data.storeId);
        if (!store || store.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }
        return { message: 'Store retrieved successfully', body: store };
    }

    public async delete(data: DeleteStoreRequest): Promise<BasicResponse<{ storeId: string }>> {
        const existing = await getStoreById(data.storeId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }

        await writeStoreEntityAuditLog({
            storeId: data.storeId,
            entityType: STORE_ENTITY_TYPES.STORE,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            KeyConditionExpression: 'storeId = :p',
            ExpressionAttributeValues: { ':p': data.storeId },
        })) as unknown as { Items?: { storeId: string; sk: string }[] };
        const rows = (res?.Items ?? []).filter((r) => !r.sk.startsWith(SK_PREFIX.AUDIT));
        for (let i = 0; i < rows.length; i += 25) {
            const batch = rows.slice(i, i + 25).map((r) => ({
                DeleteRequest: { Key: { storeId: r.storeId, sk: r.sk } },
            }));
            await PMS_DB.batchWrite({
                RequestItems: { [dbConstants.TABLENAMES.STORE_V1_STORES]: batch },
            });
        }

        logger.info('storeV1.store.delete - ok', { storeId: data.storeId, deletedRows: rows.length });
        return { message: 'Store deleted successfully', body: { storeId: data.storeId } };
    }

    public async list(data: ListStoresRequest): Promise<BasicResponse<{ items: StoreRow[]; nextToken?: string }>> {
        const fn = 'storeV1.store.list';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_STORE_TENANT_NAME_INDEX,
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
            Items?: StoreRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: StoreRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreRow[]) : []);

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Stores listed successfully', body: { items, nextToken } };
    }

    public async getDefault(data: GetDefaultStoreRequest): Promise<BasicResponse<{ store: StoreRow | null }>> {
        const fn = 'storeV1.store.getDefault';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });
        const store = await findCurrentDefaultStore(data.tenantId);
        return { message: 'Default store retrieved', body: { store } };
    }

    // Marks `storeId` as the tenant's default store. If another store is
    // currently default, it's cleared first (at most one default per tenant).
    public async setDefault(data: SetDefaultStoreRequest): Promise<BasicResponse<{ storeId: string }>> {
        const target = await getStoreById(data.storeId);
        if (!target || target.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }
        if (target.isDefault === true) {
            return { message: 'Store is already default', body: { storeId: data.storeId } };
        }

        await this.clearCurrentDefaultStore(data.tenantId, data.userId, data.storeId);

        const now = new Date().toISOString();
        const after: StoreRow = { ...target, isDefault: true, updatedBy: data.userId, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: after });

        await writeStoreEntityAuditLog({
            storeId: data.storeId,
            entityType: STORE_ENTITY_TYPES.STORE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: diffFields<StoreRow>(target, after, TRACKED_FIELDS),
            snapshotBefore: target as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        return { message: 'Default store updated', body: { storeId: data.storeId } };
    }

    // Clears `isDefault` on the current default store (if any) for the tenant.
    // Writes an audit row for the unset. Skips if the current default is `excludeStoreId`
    // (i.e. the same store we're about to mark as default — no-op).
    private async clearCurrentDefaultStore(
        tenantId: string,
        changedBy: string,
        excludeStoreId?: string,
    ): Promise<void> {
        const current = await findCurrentDefaultStore(tenantId);
        if (!current || current.storeId === excludeStoreId) return;

        const now = new Date().toISOString();
        const after: StoreRow = { ...current, isDefault: false, updatedBy: changedBy, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: after });

        await writeStoreEntityAuditLog({
            storeId: current.storeId,
            entityType: STORE_ENTITY_TYPES.STORE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy,
            changes: diffFields<StoreRow>(current, after, TRACKED_FIELDS),
            snapshotBefore: current as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });
    }

    public async getHistory(data: GetStoreHistoryRequest): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const fn = 'storeV1.store.getHistory';
        logger.info(`${fn} - started`, { storeId: data.storeId });

        const store = await getStoreById(data.storeId);
        if (store && store.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            KeyConditionExpression: 'storeId = :s AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':s': data.storeId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false,
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };

        const items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);

        return { message: 'History retrieved', body: { items } };
    }
}

export default new StoreService();
