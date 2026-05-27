// ============================================================================
// STORE V1 / WAREHOUSE — Service (all warehouse-domain operations)
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreateWarehouseRequest,
    UpdateWarehouseRequest,
    GetWarehouseRequest,
    DeleteWarehouseRequest,
    ListWarehousesRequest,
    GetWarehouseHistoryRequest,
    UpsertWarehouseRegionBindingRequest,
    DeleteWarehouseRegionBindingRequest,
    ListWarehouseRegionBindingsRequest,
    ListBindingsByRegionRequest,
    WarehouseRow,
    WarehouseRegionBindingRow,
    WarehouseByIdView,
    WarehouseByIdRegionView,
    WarehouseByIdProductView,
    WarehouseByIdPricingView,
    BasicResponse,
} from './warehouse.types';
import { getWarehouseById, isWarehouseNameTaken, writeWarehouseAuditLog } from './warehouse.utils';
import { getRegionById } from '../region/region.utils';
import { RegionCountryBindingRow } from '../region/region.types';
import { getPhysicalProductById } from '../physicalProduct/physicalProduct.utils';
import { PhysicalProductRow, PhysicalProductWarehouseBindingRow } from '../physicalProduct/physicalProduct.types';
import { getDigitalProductById } from '../digitalProduct/digitalProduct.utils';
import { DigitalProductRow, DigitalProductWarehouseBindingRow } from '../digitalProduct/digitalProduct.types';
import { PricingRow } from '../pricing/pricing.types';
import { StoreAuditLogRow } from '../common/store.types';
import { SK_META, SK_PREFIX, skRegionBinding } from '../common/sk';
import { diffFields } from '../common/store.utils';
import {
    STORE_AUDIT_ACTIONS,
    STORE_ENTITY_TYPES,
    STORE_ERROR_MESSAGES,
    PRICING_PARENT_TYPES,
} from '../common/store.constants';

const DEFAULT_LIMIT = 50;
const TRACKED_FIELDS: (keyof WarehouseRow)[] = ['name', 'description', 'image'];
const TRACKED_BINDING: (keyof WarehouseRegionBindingRow)[] = ['regionId', 'isActive', 'validFrom', 'validTill'];

class WarehouseService {
    // ------------------------------------------------------------------------
    // Master CRUD
    // ------------------------------------------------------------------------
    public async create(data: CreateWarehouseRequest): Promise<BasicResponse<{ warehouseId: string }>> {
        const fn = 'storeV1.warehouse.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, name: data.name });

        // ---- Duplicate-name check (per tenant)
        if (await isWarehouseNameTaken(data.tenantId, data.name)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_WAREHOUSE_NAME);
        }

        // ---- Persist
        const now = new Date().toISOString();
        const warehouseId = uuidv4();
        const row: WarehouseRow = {
            warehouseId,
            sk: SK_META,
            tenantId: data.tenantId,
            name: data.name,
            description: data.description,
            image: data.image,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES, Item: row });

        // ---- Audit
        await writeWarehouseAuditLog({
            warehouseId,
            entityType: STORE_ENTITY_TYPES.WAREHOUSE,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - created`, { warehouseId });
        return { message: 'Warehouse created successfully', body: { warehouseId } };
    }

    public async update(
        data: UpdateWarehouseRequest,
    ): Promise<BasicResponse<{ warehouseId: string; updatedFields: string[] }>> {
        const fn = 'storeV1.warehouse.update';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const existing = await getWarehouseById(data.warehouseId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        // ---- Build patch
        const patch: Partial<WarehouseRow> = {};
        if (data.name !== undefined && data.name !== existing.name) {
            if (await isWarehouseNameTaken(data.tenantId, data.name)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_WAREHOUSE_NAME);
            }
            patch.name = data.name;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteImage) patch.image = undefined;
        else if (data.image) patch.image = data.image;

        if (Object.keys(patch).length === 0) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }

        const now = new Date().toISOString();
        const after: WarehouseRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES, Item: after });

        // ---- Audit
        const changes = diffFields<WarehouseRow>(existing, after, TRACKED_FIELDS);
        await writeWarehouseAuditLog({
            warehouseId: data.warehouseId,
            entityType: STORE_ENTITY_TYPES.WAREHOUSE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - updated`, { warehouseId: data.warehouseId, fields: changes.map((c) => c.field) });
        return {
            message: 'Warehouse updated successfully',
            body: { warehouseId: data.warehouseId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetWarehouseRequest): Promise<BasicResponse<WarehouseRow>> {
        const fn = 'storeV1.warehouse.get';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }
        return { message: 'Warehouse retrieved successfully', body: warehouse };
    }

    // ------------------------------------------------------------------------
    // One-shot read: warehouse master + regions[] (the regions this warehouse
    // serves, with country bindings) + products[] (physical + digital stocked
    // here, each with pricings[] scoped to the served regions). regions[] and
    // products[] are parallel collections under warehouse — not nested.
    // ------------------------------------------------------------------------
    public async getWarehouseWithDetails(data: GetWarehouseRequest): Promise<BasicResponse<WarehouseByIdView>> {
        const fn = 'storeV1.warehouse.getWarehouseWithDetails';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        // 1. Parallel: warehouse's region bindings, physical + digital product bindings (by GSI).
        const [regionBindingsRes, physBindingsRes, digiBindingsRes] = await Promise.all([
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
                KeyConditionExpression: 'warehouseId = :w AND begins_with(sk, :pfx)',
                ExpressionAttributeValues: { ':w': data.warehouseId, ':pfx': SK_PREFIX.REGION_BINDING },
            }) as Promise<{ Items?: WarehouseRegionBindingRow[] } | unknown>,
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PHYSICAL_PRODUCT_WAREHOUSE_INDEX,
                KeyConditionExpression: 'warehouseId = :w',
                ExpressionAttributeValues: { ':w': data.warehouseId },
            }) as Promise<{ Items?: PhysicalProductWarehouseBindingRow[] } | unknown>,
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
                IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DPWB_WAREHOUSE_INDEX,
                KeyConditionExpression: 'warehouseId = :w',
                ExpressionAttributeValues: { ':w': data.warehouseId },
            }) as Promise<{ Items?: DigitalProductWarehouseBindingRow[] } | unknown>,
        ]);

        const allRegionBindings =
            (regionBindingsRes as { Items?: WarehouseRegionBindingRow[] })?.Items ??
            (Array.isArray(regionBindingsRes) ? (regionBindingsRes as WarehouseRegionBindingRow[]) : []);
        const activeRegionBindings = allRegionBindings.filter((b) => b.isActive);
        const servedRegionIds = Array.from(new Set(activeRegionBindings.map((b) => b.regionId)));

        const physicalBindings =
            (physBindingsRes as { Items?: PhysicalProductWarehouseBindingRow[] })?.Items ??
            (Array.isArray(physBindingsRes) ? (physBindingsRes as PhysicalProductWarehouseBindingRow[]) : []);
        const digitalBindings =
            (digiBindingsRes as { Items?: DigitalProductWarehouseBindingRow[] })?.Items ??
            (Array.isArray(digiBindingsRes) ? (digiBindingsRes as DigitalProductWarehouseBindingRow[]) : []);
        const distinctPhysicalIds = Array.from(new Set(physicalBindings.map((b) => b.physicalProductId)));
        const distinctDigitalIds = Array.from(new Set(digitalBindings.map((b) => b.digitalProductId)));

        // 2. Parallel: per served region (master + country bindings + pricing GSI) + per product (master).
        const servedRegionsSet = new Set(servedRegionIds);
        const [regionDetails, pricingPerRegion, physicalMasters, digitalMasters] = await Promise.all([
            Promise.all(
                servedRegionIds.map(async (rid) => {
                    const [master, countriesRes] = await Promise.all([
                        getRegionById(rid),
                        PMS_DB.query({
                            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
                            KeyConditionExpression: 'regionId = :r AND begins_with(sk, :pfx)',
                            ExpressionAttributeValues: { ':r': rid, ':pfx': SK_PREFIX.COUNTRY_BINDING },
                        }) as Promise<{ Items?: RegionCountryBindingRow[] } | unknown>,
                    ]);
                    const countryBindings =
                        (countriesRes as { Items?: RegionCountryBindingRow[] })?.Items ??
                        (Array.isArray(countriesRes) ? (countriesRes as RegionCountryBindingRow[]) : []);
                    return { regionId: rid, master: master ?? null, countryBindings };
                }),
            ),
            Promise.all(
                servedRegionIds.map(async (rid) => {
                    const res = (await PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PRICING_REGION_PARENT_INDEX,
                        KeyConditionExpression: 'regionId = :r',
                        ExpressionAttributeValues: { ':r': rid },
                    })) as { Items?: PricingRow[] } | unknown;
                    const items =
                        (res as { Items?: PricingRow[] })?.Items ?? (Array.isArray(res) ? (res as PricingRow[]) : []);
                    return items;
                }),
            ),
            Promise.all(distinctPhysicalIds.map((id) => getPhysicalProductById(id))),
            Promise.all(distinctDigitalIds.map((id) => getDigitalProductById(id))),
        ]);

        // 3. Bucket pricing by (parentType, parentId) — limited to served regions.
        const flatPricing: PricingRow[] = pricingPerRegion.flat();
        const pricingByPhysicalParentId = new Map<string, PricingRow[]>();
        const pricingByDigitalParentId = new Map<string, PricingRow[]>();
        for (const p of flatPricing) {
            if (!servedRegionsSet.has(p.regionId)) continue;
            if (p.parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT) {
                const arr = pricingByPhysicalParentId.get(p.parentId) ?? [];
                arr.push(p);
                pricingByPhysicalParentId.set(p.parentId, arr);
            } else if (p.parentType === PRICING_PARENT_TYPES.DIGITAL_PRODUCT) {
                const arr = pricingByDigitalParentId.get(p.parentId) ?? [];
                arr.push(p);
                pricingByDigitalParentId.set(p.parentId, arr);
            }
        }

        const physicalById = new Map<string, PhysicalProductRow>(
            physicalMasters.flatMap((m) =>
                m ? ([[m.physicalProductId, m]] as Array<[string, PhysicalProductRow]>) : [],
            ),
        );
        const digitalById = new Map<string, DigitalProductRow>(
            digitalMasters.flatMap((m) => (m ? ([[m.digitalProductId, m]] as Array<[string, DigitalProductRow]>) : [])),
        );

        const toPricingView = (p: PricingRow): WarehouseByIdPricingView => ({
            pricingId: p.pricingId,
            regionId: p.regionId,
            amount: p.amount,
            taxPercent: p.taxPercent,
            currencyCode: p.currencyCode,
            couponId: p.couponId,
            campaignId: p.campaignId,
            validFrom: p.validFrom,
            validTill: p.validTill,
        });

        // 4. Assemble regions[].
        const regionBindingByRegionId = new Map<string, WarehouseRegionBindingRow>(
            activeRegionBindings.map((b) => [b.regionId, b]),
        );
        const regions: WarehouseByIdRegionView[] = [];
        for (const rd of regionDetails) {
            if (!rd.master || rd.master.tenantId !== data.tenantId) continue;
            const rb = regionBindingByRegionId.get(rd.regionId);
            if (!rb) continue;
            regions.push({
                regionId: rd.master.regionId,
                name: rd.master.name,
                description: rd.master.description,
                image: rd.master.image,
                countries: Array.from(new Set(rd.countryBindings.filter((cb) => cb.isActive).map((cb) => cb.country))),
                regionBindingId: rb.bindingId,
                isActive: rb.isActive,
                validFrom: rb.validFrom,
                validTill: rb.validTill,
            });
        }
        regions.sort((a, b) => a.name.localeCompare(b.name));

        // 5. Assemble products[] — physical first, then digital.
        const products: WarehouseByIdProductView[] = [];
        for (const binding of physicalBindings) {
            const master = physicalById.get(binding.physicalProductId);
            if (!master || master.tenantId !== data.tenantId) continue;
            products.push({
                productId: master.physicalProductId,
                productType: 'physical',
                title: master.title,
                description: master.description,
                image: master.profileImage,
                isActive: master.isActive,
                bindingId: binding.bindingId,
                qty: binding.qty,
                validFrom: binding.validFrom,
                validTill: binding.validTill,
                pricings: (pricingByPhysicalParentId.get(binding.physicalProductId) ?? []).map(toPricingView),
            });
        }
        for (const binding of digitalBindings) {
            const master = digitalById.get(binding.digitalProductId);
            if (!master || master.tenantId !== data.tenantId) continue;
            products.push({
                productId: master.digitalProductId,
                productType: 'digital',
                title: master.title,
                description: master.description,
                image: master.image,
                isActive: master.isActive,
                bindingId: binding.bindingId,
                qty: binding.qty,
                validFrom: binding.validFrom,
                validTill: binding.validTill,
                pricings: (pricingByDigitalParentId.get(binding.digitalProductId) ?? []).map(toPricingView),
            });
        }

        const view: WarehouseByIdView = {
            tenantId: warehouse.tenantId,
            warehouse: {
                warehouseId: warehouse.warehouseId,
                name: warehouse.name,
                description: warehouse.description,
                image: warehouse.image,
                createdBy: warehouse.createdBy,
                createdOn: warehouse.createdOn,
                updatedBy: warehouse.updatedBy,
                updatedOn: warehouse.updatedOn,
                regions,
                products,
            },
        };

        return { message: 'Warehouse retrieved with full details', body: view };
    }

    public async delete(data: DeleteWarehouseRequest): Promise<BasicResponse<{ warehouseId: string }>> {
        const existing = await getWarehouseById(data.warehouseId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        await writeWarehouseAuditLog({
            warehouseId: data.warehouseId,
            entityType: STORE_ENTITY_TYPES.WAREHOUSE,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            KeyConditionExpression: 'warehouseId = :p',
            ExpressionAttributeValues: { ':p': data.warehouseId },
        })) as unknown as { Items?: { warehouseId: string; sk: string }[] };
        const rows = (res?.Items ?? []).filter((r) => !r.sk.startsWith(SK_PREFIX.AUDIT));
        for (let i = 0; i < rows.length; i += 25) {
            const batch = rows.slice(i, i + 25).map((r) => ({
                DeleteRequest: { Key: { warehouseId: r.warehouseId, sk: r.sk } },
            }));
            await PMS_DB.batchWrite({
                RequestItems: { [dbConstants.TABLENAMES.STORE_V1_WAREHOUSES]: batch },
            });
        }

        logger.info('storeV1.warehouse.delete - ok', { warehouseId: data.warehouseId, deletedRows: rows.length });
        return { message: 'Warehouse deleted successfully', body: { warehouseId: data.warehouseId } };
    }

    public async list(
        data: ListWarehousesRequest,
    ): Promise<BasicResponse<{ items: WarehouseRow[]; nextToken?: string }>> {
        const fn = 'storeV1.warehouse.list';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_WAREHOUSE_TENANT_NAME_INDEX,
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
            Items?: WarehouseRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: WarehouseRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as WarehouseRow[]) : []);

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Warehouses listed successfully', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------
    // Warehouse ↔ Region bindings
    // ------------------------------------------------------------------------
    public async upsertRegionBinding(
        data: UpsertWarehouseRegionBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        const fn = 'storeV1.warehouse.upsertRegionBinding';
        logger.info(`${fn} - started`, {
            warehouseId: data.warehouseId,
            bindingId: data.bindingId,
            regionId: data.regionId,
        });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }
        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }
        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        const isCreate = !data.bindingId;
        const bindingId = data.bindingId ?? uuidv4();
        const sk = skRegionBinding(bindingId);
        const now = new Date().toISOString();

        let existing: WarehouseRegionBindingRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
                Key: { warehouseId: data.warehouseId, sk },
            })) as { Item?: WarehouseRegionBindingRow };
            existing = res?.Item;
            if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_REGION_BINDING_NOT_FOUND);
        }

        const row: WarehouseRegionBindingRow = {
            warehouseId: data.warehouseId,
            sk,
            bindingId,
            regionId: data.regionId,
            isActive: data.isActive,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: isCreate ? undefined : data.userId,
            updatedOn: isCreate ? undefined : now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES, Item: row });

        await writeWarehouseAuditLog({
            warehouseId: data.warehouseId,
            entityId: bindingId,
            entityType: STORE_ENTITY_TYPES.WAREHOUSE_REGION_BINDING,
            actionType: isCreate ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: isCreate ? undefined : diffFields(existing, row, TRACKED_BINDING),
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return {
            message: isCreate ? 'Region binding added' : 'Region binding updated',
            body: { bindingId, created: isCreate },
        };
    }

    public async deleteRegionBinding(
        data: DeleteWarehouseRegionBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const fn = 'storeV1.warehouse.deleteRegionBinding';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId, bindingId: data.bindingId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }
        const sk = skRegionBinding(data.bindingId);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            Key: { warehouseId: data.warehouseId, sk },
        })) as { Item?: WarehouseRegionBindingRow };
        const existing = res?.Item;
        if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_REGION_BINDING_NOT_FOUND);

        await writeWarehouseAuditLog({
            warehouseId: data.warehouseId,
            entityId: data.bindingId,
            entityType: STORE_ENTITY_TYPES.WAREHOUSE_REGION_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            Key: { warehouseId: data.warehouseId, sk },
        });
        return { message: 'Region binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listRegionBindings(
        data: ListWarehouseRegionBindingsRequest,
    ): Promise<BasicResponse<{ items: WarehouseRegionBindingRow[] }>> {
        const fn = 'storeV1.warehouse.listRegionBindings';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            KeyConditionExpression: 'warehouseId = :w AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':w': data.warehouseId, ':pfx': SK_PREFIX.REGION_BINDING },
        })) as unknown as { Items?: WarehouseRegionBindingRow[] };
        let items: WarehouseRegionBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as WarehouseRegionBindingRow[]) : []);
        if (data.regionId) items = items.filter((b) => b.regionId === data.regionId);
        if (data.activeOnly) items = items.filter((b) => b.isActive);
        return { message: 'Region bindings retrieved', body: { items } };
    }

    public async listBindingsByRegion(
        data: ListBindingsByRegionRequest,
    ): Promise<BasicResponse<{ items: WarehouseRegionBindingRow[]; nextToken?: string }>> {
        const fn = 'storeV1.warehouse.listBindingsByRegion';
        logger.info(`${fn} - started`, { regionId: data.regionId });

        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_WRB_REGION_WAREHOUSE_INDEX,
            KeyConditionExpression: 'regionId = :r',
            ExpressionAttributeValues: { ':r': data.regionId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: WarehouseRegionBindingRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: WarehouseRegionBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as WarehouseRegionBindingRow[]) : []);
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Region bindings retrieved', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------
    // History
    // ------------------------------------------------------------------------
    public async getHistory(data: GetWarehouseHistoryRequest): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const fn = 'storeV1.warehouse.getHistory';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (warehouse && warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
            KeyConditionExpression: 'warehouseId = :w AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':w': data.warehouseId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false,
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };

        const items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);

        return { message: 'History retrieved', body: { items } };
    }
}

export default new WarehouseService();
