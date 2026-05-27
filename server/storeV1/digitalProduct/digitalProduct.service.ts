// ============================================================================
// STORE V1 / DIGITAL PRODUCT — Service (all digital-product-domain operations)
// All digital-product-domain rows live in `store-v1-digital-products` with sk
// discriminator: META | WAREHOUSE_BINDING#<id> | AUDIT#<…>.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreateDigitalProductRequest,
    CreateDigitalProductWithDetailsRequest,
    UpdateDigitalProductRequest,
    GetDigitalProductRequest,
    DeleteDigitalProductRequest,
    ListDigitalProductsRequest,
    GetDigitalProductHistoryRequest,
    UpsertDigitalProductWarehouseBindingRequest,
    DeleteDigitalProductWarehouseBindingRequest,
    ListDigitalProductWarehouseBindingsRequest,
    ListDigitalProductBindingsByWarehouseRequest,
    DigitalProductRow,
    DigitalProductWarehouseBindingRow,
    BasicResponse,
} from './digitalProduct.types';
import { getDigitalProductById, isDigitalProductTitleTaken, writeDigitalProductAuditLog } from './digitalProduct.utils';
import { StoreAuditLogRow } from '../common/store.types';
import { SK_META, SK_PREFIX, skWarehouseBinding } from '../common/sk';
import { diffFields } from '../common/store.utils';
import {
    PRICING_PARENT_TYPES,
    STORE_AUDIT_ACTIONS,
    STORE_ENTITY_TYPES,
    STORE_ERROR_MESSAGES,
} from '../common/store.constants';
import { getWarehouseById } from '../warehouse/warehouse.utils';
import { writePermissionPeriodRow, PermissionPeriodRow } from '../common/permissionPeriod.util';
import pricingService from '../pricing/pricing.service';
import { PricingRow } from '../pricing/pricing.types';
import { StoreV1ListItem, toListItemDigital } from '../common/list-item-shape';

const DEFAULT_LIMIT = 50;
const LIST_BINDINGS_BY_WAREHOUSE_DEFAULT_LIMIT = 50;

const DIGITAL_PRODUCT_TRACKED_FIELDS: (keyof DigitalProductRow)[] = [
    'title',
    'description',
    'image',
    'linkedItemId',
    'isActive',
    'validFrom',
    'validTill',
];
const BINDING_TRACKED: (keyof DigitalProductWarehouseBindingRow)[] = ['warehouseId', 'qty', 'validFrom', 'validTill'];

class DigitalProductService {
    // ========================================================================
    // DIGITAL PRODUCT — Master CRUD
    // ========================================================================
    public async create(data: CreateDigitalProductRequest): Promise<BasicResponse<{ digitalProductId: string }>> {
        const fn = 'storeV1.digitalProduct.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, title: data.title });

        // ---- Validation: date range
        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        // ---- Duplicate-title check (per tenant)
        if (await isDigitalProductTitleTaken(data.tenantId, data.title)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_DIGITAL_PRODUCT_TITLE);
        }

        // ---- Persist
        const now = new Date().toISOString();
        const digitalProductId = uuidv4();
        const row: DigitalProductRow = {
            digitalProductId,
            sk: SK_META,
            tenantId: data.tenantId,
            title: data.title,
            description: data.description,
            image: data.image,
            linkedItemId: data.linkedItemId,
            isActive: data.isActive,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS, Item: row });

        // ---- Audit
        await writeDigitalProductAuditLog({
            digitalProductId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_PRODUCT,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - created`, { digitalProductId });
        return { message: 'Digital product created successfully', body: { digitalProductId } };
    }

    public async update(
        data: UpdateDigitalProductRequest,
    ): Promise<BasicResponse<{ digitalProductId: string; updatedFields: string[] }>> {
        const fn = 'storeV1.digitalProduct.update';
        logger.info(`${fn} - started`, { digitalProductId: data.digitalProductId });

        const existing = await getDigitalProductById(data.digitalProductId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }

        // ---- Build patch
        const patch: Partial<DigitalProductRow> = {};
        if (data.title !== undefined && data.title !== existing.title) {
            if (await isDigitalProductTitleTaken(data.tenantId, data.title)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_DIGITAL_PRODUCT_TITLE);
            }
            patch.title = data.title;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteImage) patch.image = undefined;
        else if (data.image) patch.image = data.image;
        if (data.linkedItemId !== undefined) patch.linkedItemId = data.linkedItemId;
        if (data.isActive !== undefined) patch.isActive = data.isActive;
        if (data.validFrom !== undefined) patch.validFrom = data.validFrom;
        if (data.validTill !== undefined) patch.validTill = data.validTill;

        const finalValidFrom = patch.validFrom ?? existing.validFrom;
        const finalValidTill = patch.validTill ?? existing.validTill;
        if (finalValidFrom && finalValidTill && Date.parse(finalValidTill) < Date.parse(finalValidFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        if (Object.keys(patch).length === 0) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }

        const now = new Date().toISOString();
        const after: DigitalProductRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS, Item: after });

        // ---- Audit
        const changes = diffFields<DigitalProductRow>(existing, after, DIGITAL_PRODUCT_TRACKED_FIELDS);
        await writeDigitalProductAuditLog({
            digitalProductId: data.digitalProductId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_PRODUCT,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - updated`, {
            digitalProductId: data.digitalProductId,
            fields: changes.map((c) => c.field),
        });
        return {
            message: 'Digital product updated successfully',
            body: { digitalProductId: data.digitalProductId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetDigitalProductRequest): Promise<BasicResponse<DigitalProductRow>> {
        const fn = 'storeV1.digitalProduct.get';
        logger.info(`${fn} - started`, { digitalProductId: data.digitalProductId });

        const dp = await getDigitalProductById(data.digitalProductId);
        if (!dp || dp.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }
        return { message: 'Digital product retrieved successfully', body: dp };
    }

    public async delete(data: DeleteDigitalProductRequest): Promise<BasicResponse<{ digitalProductId: string }>> {
        const fn = 'storeV1.digitalProduct.delete';
        logger.info(`${fn} - started`, { digitalProductId: data.digitalProductId });

        const existing = await getDigitalProductById(data.digitalProductId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }

        // ---- Audit BEFORE delete
        await writeDigitalProductAuditLog({
            digitalProductId: data.digitalProductId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_PRODUCT,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        // ---- Cascade delete every non-AUDIT row sharing the same digitalProductId
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            KeyConditionExpression: 'digitalProductId = :p',
            ExpressionAttributeValues: { ':p': data.digitalProductId },
        })) as unknown as { Items?: { digitalProductId: string; sk: string }[] };
        const rows = res?.Items ?? [];
        const toDelete = rows.filter((r) => !r.sk.startsWith(SK_PREFIX.AUDIT));

        // BatchWrite up to 25 at a time
        for (let i = 0; i < toDelete.length; i += 25) {
            const batch = toDelete.slice(i, i + 25).map((r) => ({
                DeleteRequest: { Key: { digitalProductId: r.digitalProductId, sk: r.sk } },
            }));
            await PMS_DB.batchWrite({
                RequestItems: { [dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS]: batch },
            });
        }

        logger.info(`${fn} - deleted`, {
            digitalProductId: data.digitalProductId,
            deletedRows: toDelete.length,
        });
        return { message: 'Digital product deleted successfully', body: { digitalProductId: data.digitalProductId } };
    }

    public async list(
        data: ListDigitalProductsRequest,
    ): Promise<BasicResponse<{ items: StoreV1ListItem[]; nextToken?: string }>> {
        const fn = 'storeV1.digitalProduct.list';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DIGITAL_PRODUCT_TENANT_TITLE_INDEX,
            KeyConditionExpression: data.titlePrefix ? 'tenantId = :t AND begins_with(title, :p)' : 'tenantId = :t',
            ExpressionAttributeValues: data.titlePrefix
                ? { ':t': data.tenantId, ':p': data.titlePrefix }
                : { ':t': data.tenantId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }

        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: DigitalProductRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        let metaItems: DigitalProductRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as DigitalProductRow[]) : []);
        if (data.activeOnly) metaItems = metaItems.filter((p) => p.isActive);

        // Fan out: warehouse bindings + pricing + permissions in parallel.
        const items = await Promise.all(
            metaItems.map(async (meta) => {
                const [whRes, prRes, permRes] = await Promise.all([
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
                        KeyConditionExpression: 'digitalProductId = :p AND begins_with(sk, :pfx)',
                        ExpressionAttributeValues: {
                            ':p': meta.digitalProductId,
                            ':pfx': SK_PREFIX.WAREHOUSE_BINDING,
                        },
                    }) as unknown as Promise<{ Items?: DigitalProductWarehouseBindingRow[] }>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                        KeyConditionExpression: 'parentId = :p',
                        ExpressionAttributeValues: { ':p': meta.digitalProductId },
                    }) as unknown as Promise<{ Items?: PricingRow[] }>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PERMISSION_PERIODS,
                        KeyConditionExpression: 'parentId = :p',
                        ExpressionAttributeValues: { ':p': meta.digitalProductId },
                    }) as unknown as Promise<{ Items?: PermissionPeriodRow[] }>,
                ]);
                return toListItemDigital({
                    meta,
                    warehouseBindings: whRes?.Items ?? [],
                    pricingRows: (prRes?.Items ?? []).filter(
                        (p) => p.parentType === PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
                    ),
                    permissionRows: (permRes?.Items ?? []).filter(
                        (p) => p.parentType === PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
                    ),
                });
            }),
        );

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Digital products listed successfully', body: { items, nextToken } };
    }

    // ========================================================================
    // ONE-SHOT CREATE WITH DETAILS
    // Creates the master row, then fans out to permission-period, warehouse-
    // binding and pricing services. Fail-fast: caller can clean up via delete.
    // ========================================================================
    public async createWithDetails(data: CreateDigitalProductWithDetailsRequest): Promise<
        BasicResponse<{
            digitalProductId: string;
            permissionPeriodIds: string[];
            warehouseBindingIds: string[];
            pricingIds: string[];
        }>
    > {
        const fn = 'storeV1.digitalProduct.createWithDetails';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, title: data.title });

        // ---- 1. Master row
        const createRes = await this.create({
            tenantId: data.tenantId,
            userId: data.userId,
            title: data.title,
            description: data.description,
            image: data.image,
            linkedItemId: data.linkedItemId,
            isActive: true,
        });
        const digitalProductId = createRes.body.digitalProductId;

        // ---- 2. Permission periods
        const permissionPeriodIds: string[] = [];
        for (const p of data.permissions ?? []) {
            const r = await writePermissionPeriodRow({
                tenantId: data.tenantId,
                userId: data.userId,
                parentType: PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
                parentId: digitalProductId,
                isAvailable: p.isAvailable ?? true,
                isCancellable: false,
                isReturnable: false,
                hasMoneyBack: p.hasMoneyBack,
                validFrom: p.validFrom,
                validTill: p.validTill,
                campaignId: p.campaignId,
            });
            permissionPeriodIds.push(r.periodId);
        }

        // ---- 3. Warehouse bindings
        const warehouseBindingIds: string[] = [];
        for (const b of data.warehouseBindings ?? []) {
            const r = await this.upsertWarehouseBinding({
                tenantId: data.tenantId,
                userId: data.userId,
                digitalProductId,
                warehouseId: b.warehouseId,
                qty: b.qty,
                validFrom: b.validFrom,
                validTill: b.validTill,
            });
            warehouseBindingIds.push(r.body.bindingId);
        }

        // ---- 4. Pricing
        const pricingIds: string[] = [];
        for (const pr of data.pricing ?? []) {
            const r = await pricingService.upsert({
                tenantId: data.tenantId,
                userId: data.userId,
                parentType: PRICING_PARENT_TYPES.DIGITAL_PRODUCT,
                parentId: digitalProductId,
                regionId: pr.regionId,
                amount: pr.amount,
                taxPercent: pr.taxPercent,
                currencyCode: pr.currencyCode,
                couponId: pr.couponId,
                validFrom: pr.validFrom,
                validTill: pr.validTill,
                campaignId: pr.campaignId,
            });
            pricingIds.push(r.body.pricingId);
        }

        logger.info(`${fn} - done`, {
            digitalProductId,
            permissionPeriodCount: permissionPeriodIds.length,
            warehouseBindingCount: warehouseBindingIds.length,
            pricingCount: pricingIds.length,
        });

        return {
            message: 'Digital product created with details',
            body: { digitalProductId, permissionPeriodIds, warehouseBindingIds, pricingIds },
        };
    }

    // ========================================================================
    // DIGITAL PRODUCT ↔ WAREHOUSE BINDINGS
    // ========================================================================
    public async upsertWarehouseBinding(
        data: UpsertDigitalProductWarehouseBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        const fn = 'storeV1.digitalProduct.upsertWarehouseBinding';
        logger.info(`${fn} - started`, {
            digitalProductId: data.digitalProductId,
            bindingId: data.bindingId,
            warehouseId: data.warehouseId,
        });

        const dp = await getDigitalProductById(data.digitalProductId);
        if (!dp || dp.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }
        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        const isCreate = !data.bindingId;
        const bindingId = data.bindingId ?? uuidv4();
        const sk = skWarehouseBinding(bindingId);
        const now = new Date().toISOString();

        let existing: DigitalProductWarehouseBindingRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
                Key: { digitalProductId: data.digitalProductId, sk },
            })) as { Item?: DigitalProductWarehouseBindingRow };
            existing = res?.Item;
            if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_BINDING_NOT_FOUND);
        }

        const row: DigitalProductWarehouseBindingRow = {
            digitalProductId: data.digitalProductId,
            sk,
            bindingId,
            warehouseId: data.warehouseId,
            qty: data.qty,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: isCreate ? undefined : data.userId,
            updatedOn: isCreate ? undefined : now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS, Item: row });

        await writeDigitalProductAuditLog({
            digitalProductId: data.digitalProductId,
            entityId: bindingId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_PRODUCT_WAREHOUSE_BINDING,
            actionType: isCreate ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: isCreate ? undefined : diffFields(existing, row, BINDING_TRACKED),
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return {
            message: isCreate ? 'Binding added' : 'Binding updated',
            body: { bindingId, created: isCreate },
        };
    }

    public async deleteWarehouseBinding(
        data: DeleteDigitalProductWarehouseBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const fn = 'storeV1.digitalProduct.deleteWarehouseBinding';
        logger.info(`${fn} - started`, { digitalProductId: data.digitalProductId, bindingId: data.bindingId });

        const dp = await getDigitalProductById(data.digitalProductId);
        if (!dp || dp.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }

        const sk = skWarehouseBinding(data.bindingId);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            Key: { digitalProductId: data.digitalProductId, sk },
        })) as { Item?: DigitalProductWarehouseBindingRow };
        const existing = res?.Item;
        if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_BINDING_NOT_FOUND);

        await writeDigitalProductAuditLog({
            digitalProductId: data.digitalProductId,
            entityId: data.bindingId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_PRODUCT_WAREHOUSE_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            Key: { digitalProductId: data.digitalProductId, sk },
        });

        return { message: 'Binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listWarehouseBindings(
        data: ListDigitalProductWarehouseBindingsRequest,
    ): Promise<BasicResponse<{ items: DigitalProductWarehouseBindingRow[] }>> {
        const fn = 'storeV1.digitalProduct.listWarehouseBindings';
        logger.info(`${fn} - started`, {
            digitalProductId: data.digitalProductId,
            warehouseId: data.warehouseId,
        });

        const dp = await getDigitalProductById(data.digitalProductId);
        if (!dp || dp.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            KeyConditionExpression: 'digitalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.digitalProductId, ':pfx': SK_PREFIX.WAREHOUSE_BINDING },
        })) as unknown as { Items?: DigitalProductWarehouseBindingRow[] };
        let items: DigitalProductWarehouseBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as DigitalProductWarehouseBindingRow[]) : []);
        if (data.warehouseId) items = items.filter((b) => b.warehouseId === data.warehouseId);

        return { message: 'Bindings retrieved', body: { items } };
    }

    public async listBindingsByWarehouse(
        data: ListDigitalProductBindingsByWarehouseRequest,
    ): Promise<BasicResponse<{ items: DigitalProductWarehouseBindingRow[]; nextToken?: string }>> {
        const fn = 'storeV1.digitalProduct.listBindingsByWarehouse';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DPWB_WAREHOUSE_INDEX,
            KeyConditionExpression: 'warehouseId = :w',
            ExpressionAttributeValues: { ':w': data.warehouseId },
            Limit: data.limit ?? LIST_BINDINGS_BY_WAREHOUSE_DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }

        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: DigitalProductWarehouseBindingRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: DigitalProductWarehouseBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as DigitalProductWarehouseBindingRow[]) : []);

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Bindings retrieved', body: { items, nextToken } };
    }

    // ========================================================================
    // HISTORY (audit log read)
    // ========================================================================
    public async getHistory(
        data: GetDigitalProductHistoryRequest,
    ): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const fn = 'storeV1.digitalProduct.getHistory';
        logger.info(`${fn} - started`, {
            digitalProductId: data.digitalProductId,
            entityType: data.entityType,
        });

        const dp = await getDigitalProductById(data.digitalProductId);
        if (!dp || dp.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_PRODUCT_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
            KeyConditionExpression: 'digitalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.digitalProductId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false, // newest first
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };

        let items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);
        if (data.entityType) items = items.filter((r) => r.entityType === data.entityType);
        if (data.entityId) items = items.filter((r) => r.entityId === data.entityId);

        return { message: 'History retrieved', body: { items } };
    }
}

export default new DigitalProductService();
