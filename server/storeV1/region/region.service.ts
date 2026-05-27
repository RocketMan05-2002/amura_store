// ============================================================================
// STORE V1 / REGION — Service (all region-domain operations)
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreateRegionRequest,
    UpdateRegionRequest,
    GetRegionRequest,
    DeleteRegionRequest,
    ListRegionsRequest,
    GetRegionHistoryRequest,
    UpsertRegionCountryBindingRequest,
    DeleteRegionCountryBindingRequest,
    ListRegionCountryBindingsRequest,
    ListBindingsByCountryRequest,
    RegionRow,
    RegionCountryBindingRow,
    RegionByIdView,
    RegionByIdWarehouseView,
    RegionByIdProductView,
    BasicResponse,
} from './region.types';
import { getRegionById, isRegionNameTaken, writeRegionAuditLog } from './region.utils';
import { getWarehouseById } from '../warehouse/warehouse.utils';
import { WarehouseRow, WarehouseRegionBindingRow } from '../warehouse/warehouse.types';
import { getPhysicalProductById } from '../physicalProduct/physicalProduct.utils';
import { PhysicalProductRow, PhysicalProductWarehouseBindingRow } from '../physicalProduct/physicalProduct.types';
import { getDigitalProductById } from '../digitalProduct/digitalProduct.utils';
import { DigitalProductRow, DigitalProductWarehouseBindingRow } from '../digitalProduct/digitalProduct.types';
import { PricingRow } from '../pricing/pricing.types';
import { StoreAuditLogRow } from '../common/store.types';
import { SK_META, SK_PREFIX, skCountryBinding } from '../common/sk';
import { diffFields } from '../common/store.utils';
import {
    STORE_AUDIT_ACTIONS,
    STORE_ENTITY_TYPES,
    STORE_ERROR_MESSAGES,
    PRICING_PARENT_TYPES,
} from '../common/store.constants';

const DEFAULT_LIMIT = 50;
const TRACKED_FIELDS: (keyof RegionRow)[] = ['name', 'description', 'image'];
const TRACKED_BINDING: (keyof RegionCountryBindingRow)[] = ['country', 'isActive', 'validFrom', 'validTill'];

class RegionService {
    // ------------------------------------------------------------------------
    // Master CRUD
    // ------------------------------------------------------------------------
    public async create(data: CreateRegionRequest): Promise<BasicResponse<{ regionId: string }>> {
        const fn = 'storeV1.region.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, name: data.name });

        // ---- Duplicate-name check (per tenant)
        if (await isRegionNameTaken(data.tenantId, data.name)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_REGION_NAME);
        }

        // ---- Persist
        const now = new Date().toISOString();
        const regionId = uuidv4();
        const row: RegionRow = {
            regionId,
            sk: SK_META,
            tenantId: data.tenantId,
            name: data.name,
            description: data.description,
            image: data.image,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS, Item: row });

        // ---- Audit
        await writeRegionAuditLog({
            regionId,
            entityType: STORE_ENTITY_TYPES.REGION,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - created`, { regionId });
        return { message: 'Region created successfully', body: { regionId } };
    }

    public async update(
        data: UpdateRegionRequest,
    ): Promise<BasicResponse<{ regionId: string; updatedFields: string[] }>> {
        const fn = 'storeV1.region.update';
        logger.info(`${fn} - started`, { regionId: data.regionId });

        const existing = await getRegionById(data.regionId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }

        // ---- Build patch
        const patch: Partial<RegionRow> = {};
        if (data.name !== undefined && data.name !== existing.name) {
            if (await isRegionNameTaken(data.tenantId, data.name)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_REGION_NAME);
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
        const after: RegionRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS, Item: after });

        // ---- Audit
        const changes = diffFields<RegionRow>(existing, after, TRACKED_FIELDS);
        await writeRegionAuditLog({
            regionId: data.regionId,
            entityType: STORE_ENTITY_TYPES.REGION,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - updated`, { regionId: data.regionId, fields: changes.map((c) => c.field) });
        return {
            message: 'Region updated successfully',
            body: { regionId: data.regionId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetRegionRequest): Promise<BasicResponse<RegionRow>> {
        const fn = 'storeV1.region.get';
        logger.info(`${fn} - started`, { regionId: data.regionId });

        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }
        return { message: 'Region retrieved successfully', body: region };
    }

    // ------------------------------------------------------------------------
    // One-shot read: region master + countries + warehouses serving this region
    // (active bindings) + every product (physical + digital) stocked in those
    // warehouses + pricing for each (product, region). Pricing is region-scoped
    // so a product has at most one pricing row in this view; the same row is
    // attached under every warehouse stocking that product.
    // ------------------------------------------------------------------------
    public async getRegionWithDetails(data: GetRegionRequest): Promise<BasicResponse<RegionByIdView>> {
        const fn = 'storeV1.region.getRegionWithDetails';
        logger.info(`${fn} - started`, { regionId: data.regionId });

        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }

        // 1. Parallel: countries, warehouse-region bindings (GSI), pricing rows (GSI).
        const [countriesRes, warehouseBindingsRes, pricingRowsRes] = await Promise.all([
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
                KeyConditionExpression: 'regionId = :r AND begins_with(sk, :pfx)',
                ExpressionAttributeValues: { ':r': data.regionId, ':pfx': SK_PREFIX.COUNTRY_BINDING },
            }) as Promise<{ Items?: RegionCountryBindingRow[] } | unknown>,
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
                IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_WRB_REGION_WAREHOUSE_INDEX,
                KeyConditionExpression: 'regionId = :r',
                ExpressionAttributeValues: { ':r': data.regionId },
            }) as Promise<{ Items?: WarehouseRegionBindingRow[] } | unknown>,
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PRICING_REGION_PARENT_INDEX,
                KeyConditionExpression: 'regionId = :r',
                ExpressionAttributeValues: { ':r': data.regionId },
            }) as Promise<{ Items?: PricingRow[] } | unknown>,
        ]);

        const countryBindings =
            (countriesRes as { Items?: RegionCountryBindingRow[] })?.Items ??
            (Array.isArray(countriesRes) ? (countriesRes as RegionCountryBindingRow[]) : []);
        const countries = Array.from(new Set(countryBindings.filter((cb) => cb.isActive).map((cb) => cb.country)));

        const allRegionBindings =
            (warehouseBindingsRes as { Items?: WarehouseRegionBindingRow[] })?.Items ??
            (Array.isArray(warehouseBindingsRes) ? (warehouseBindingsRes as WarehouseRegionBindingRow[]) : []);
        const activeRegionBindings = allRegionBindings.filter((b) => b.isActive);
        const distinctWarehouseIds = Array.from(new Set(activeRegionBindings.map((b) => b.warehouseId)));

        const pricingRows =
            (pricingRowsRes as { Items?: PricingRow[] })?.Items ??
            (Array.isArray(pricingRowsRes) ? (pricingRowsRes as PricingRow[]) : []);
        const pricingByPhysicalParentId = new Map<string, PricingRow>(
            pricingRows
                .filter((p) => p.parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT)
                .map((p) => [p.parentId, p]),
        );
        const pricingByDigitalParentId = new Map<string, PricingRow>(
            pricingRows
                .filter((p) => p.parentType === PRICING_PARENT_TYPES.DIGITAL_PRODUCT)
                .map((p) => [p.parentId, p]),
        );

        // 2. Per warehouse: master + physical product bindings + digital product bindings (parallel).
        const warehouseDetails = await Promise.all(
            distinctWarehouseIds.map(async (warehouseId) => {
                const [master, physBindingsRes, digiBindingsRes] = await Promise.all([
                    getWarehouseById(warehouseId),
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PHYSICAL_PRODUCT_WAREHOUSE_INDEX,
                        KeyConditionExpression: 'warehouseId = :w',
                        ExpressionAttributeValues: { ':w': warehouseId },
                    }) as Promise<{ Items?: PhysicalProductWarehouseBindingRow[] } | unknown>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_PRODUCTS,
                        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DPWB_WAREHOUSE_INDEX,
                        KeyConditionExpression: 'warehouseId = :w',
                        ExpressionAttributeValues: { ':w': warehouseId },
                    }) as Promise<{ Items?: DigitalProductWarehouseBindingRow[] } | unknown>,
                ]);
                const physicalBindings =
                    (physBindingsRes as { Items?: PhysicalProductWarehouseBindingRow[] })?.Items ??
                    (Array.isArray(physBindingsRes) ? (physBindingsRes as PhysicalProductWarehouseBindingRow[]) : []);
                const digitalBindings =
                    (digiBindingsRes as { Items?: DigitalProductWarehouseBindingRow[] })?.Items ??
                    (Array.isArray(digiBindingsRes) ? (digiBindingsRes as DigitalProductWarehouseBindingRow[]) : []);
                return { warehouseId, master: master ?? null, physicalBindings, digitalBindings };
            }),
        );

        // 3. Resolve master rows for every distinct product referenced.
        const distinctPhysicalIds = Array.from(
            new Set(warehouseDetails.flatMap((wd) => wd.physicalBindings.map((b) => b.physicalProductId))),
        );
        const distinctDigitalIds = Array.from(
            new Set(warehouseDetails.flatMap((wd) => wd.digitalBindings.map((b) => b.digitalProductId))),
        );

        const [physicalMasters, digitalMasters] = await Promise.all([
            Promise.all(distinctPhysicalIds.map((id) => getPhysicalProductById(id))),
            Promise.all(distinctDigitalIds.map((id) => getDigitalProductById(id))),
        ]);
        const physicalById = new Map<string, PhysicalProductRow>(
            physicalMasters.flatMap((m) =>
                m ? ([[m.physicalProductId, m]] as Array<[string, PhysicalProductRow]>) : [],
            ),
        );
        const digitalById = new Map<string, DigitalProductRow>(
            digitalMasters.flatMap((m) => (m ? ([[m.digitalProductId, m]] as Array<[string, DigitalProductRow]>) : [])),
        );

        // 4. Assemble.
        const regionBindingByWarehouseId = new Map<string, WarehouseRegionBindingRow>(
            activeRegionBindings.map((b) => [b.warehouseId, b]),
        );
        const warehouses: RegionByIdWarehouseView[] = [];
        for (const wd of warehouseDetails) {
            if (!wd.master || wd.master.tenantId !== data.tenantId) continue;
            const rb = regionBindingByWarehouseId.get(wd.warehouseId);
            if (!rb) continue;

            const products: RegionByIdProductView[] = [];

            for (const binding of wd.physicalBindings) {
                const master = physicalById.get(binding.physicalProductId);
                if (!master || master.tenantId !== data.tenantId) continue;
                const pricing = pricingByPhysicalParentId.get(binding.physicalProductId);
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
                    pricing: pricing
                        ? {
                              pricingId: pricing.pricingId,
                              amount: pricing.amount,
                              taxPercent: pricing.taxPercent,
                              currencyCode: pricing.currencyCode,
                              couponId: pricing.couponId,
                              campaignId: pricing.campaignId,
                              validFrom: pricing.validFrom,
                              validTill: pricing.validTill,
                          }
                        : null,
                });
            }

            for (const binding of wd.digitalBindings) {
                const master = digitalById.get(binding.digitalProductId);
                if (!master || master.tenantId !== data.tenantId) continue;
                const pricing = pricingByDigitalParentId.get(binding.digitalProductId);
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
                    pricing: pricing
                        ? {
                              pricingId: pricing.pricingId,
                              amount: pricing.amount,
                              taxPercent: pricing.taxPercent,
                              currencyCode: pricing.currencyCode,
                              couponId: pricing.couponId,
                              campaignId: pricing.campaignId,
                              validFrom: pricing.validFrom,
                              validTill: pricing.validTill,
                          }
                        : null,
                });
            }

            warehouses.push({
                warehouseId: wd.master.warehouseId,
                name: wd.master.name,
                description: wd.master.description,
                image: wd.master.image,
                regionBindingId: rb.bindingId,
                isActive: rb.isActive,
                validFrom: rb.validFrom,
                validTill: rb.validTill,
                products,
            });
        }

        const view: RegionByIdView = {
            tenantId: region.tenantId,
            region: {
                regionId: region.regionId,
                name: region.name,
                description: region.description,
                image: region.image,
                createdBy: region.createdBy,
                createdOn: region.createdOn,
                updatedBy: region.updatedBy,
                updatedOn: region.updatedOn,
                countries,
                warehouses,
            },
        };

        return { message: 'Region retrieved with full details', body: view };
    }

    public async delete(data: DeleteRegionRequest): Promise<BasicResponse<{ regionId: string }>> {
        const existing = await getRegionById(data.regionId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }

        await writeRegionAuditLog({
            regionId: data.regionId,
            entityType: STORE_ENTITY_TYPES.REGION,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            KeyConditionExpression: 'regionId = :p',
            ExpressionAttributeValues: { ':p': data.regionId },
        })) as unknown as { Items?: { regionId: string; sk: string }[] };
        const rows = (res?.Items ?? []).filter((r) => !r.sk.startsWith(SK_PREFIX.AUDIT));
        for (let i = 0; i < rows.length; i += 25) {
            const batch = rows.slice(i, i + 25).map((r) => ({
                DeleteRequest: { Key: { regionId: r.regionId, sk: r.sk } },
            }));
            await PMS_DB.batchWrite({
                RequestItems: { [dbConstants.TABLENAMES.STORE_V1_REGIONS]: batch },
            });
        }

        logger.info('storeV1.region.delete - ok', { regionId: data.regionId, deletedRows: rows.length });
        return { message: 'Region deleted successfully', body: { regionId: data.regionId } };
    }

    public async list(data: ListRegionsRequest): Promise<BasicResponse<{ items: RegionRow[]; nextToken?: string }>> {
        const fn = 'storeV1.region.list';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_REGION_TENANT_NAME_INDEX,
            KeyConditionExpression: data.namePrefix ? 'tenantId = :t AND begins_with(#n, :p)' : 'tenantId = :t',
            ExpressionAttributeValues: data.namePrefix
                ? { ':t': data.tenantId, ':p': data.namePrefix }
                : { ':t': data.tenantId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.namePrefix) {
            // 'name' is a DDB reserved word — only declare alias when actually used.
            params.ExpressionAttributeNames = { '#n': 'name' };
        }
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }

        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: RegionRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: RegionRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as RegionRow[]) : []);

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Regions listed successfully', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------
    // Region ↔ Country bindings
    // ------------------------------------------------------------------------
    public async upsertCountryBinding(
        data: UpsertRegionCountryBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        const fn = 'storeV1.region.upsertCountryBinding';
        logger.info(`${fn} - started`, {
            regionId: data.regionId,
            bindingId: data.bindingId,
            country: data.country,
        });

        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }
        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        const isCreate = !data.bindingId;
        const bindingId = data.bindingId ?? uuidv4();
        const sk = skCountryBinding(bindingId);
        const now = new Date().toISOString();

        let existing: RegionCountryBindingRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
                Key: { regionId: data.regionId, sk },
            })) as { Item?: RegionCountryBindingRow };
            existing = res?.Item;
            if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.COUNTRY_BINDING_NOT_FOUND);
        }

        const row: RegionCountryBindingRow = {
            regionId: data.regionId,
            sk,
            bindingId,
            country: data.country,
            isActive: data.isActive,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: isCreate ? undefined : data.userId,
            updatedOn: isCreate ? undefined : now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS, Item: row });

        await writeRegionAuditLog({
            regionId: data.regionId,
            entityId: bindingId,
            entityType: STORE_ENTITY_TYPES.REGION_COUNTRY_BINDING,
            actionType: isCreate ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: isCreate ? undefined : diffFields(existing, row, TRACKED_BINDING),
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return {
            message: isCreate ? 'Country binding added' : 'Country binding updated',
            body: { bindingId, created: isCreate },
        };
    }

    public async deleteCountryBinding(
        data: DeleteRegionCountryBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const fn = 'storeV1.region.deleteCountryBinding';
        logger.info(`${fn} - started`, { regionId: data.regionId, bindingId: data.bindingId });

        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }
        const sk = skCountryBinding(data.bindingId);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            Key: { regionId: data.regionId, sk },
        })) as { Item?: RegionCountryBindingRow };
        const existing = res?.Item;
        if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.COUNTRY_BINDING_NOT_FOUND);

        await writeRegionAuditLog({
            regionId: data.regionId,
            entityId: data.bindingId,
            entityType: STORE_ENTITY_TYPES.REGION_COUNTRY_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            Key: { regionId: data.regionId, sk },
        });
        return { message: 'Country binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listCountryBindings(
        data: ListRegionCountryBindingsRequest,
    ): Promise<BasicResponse<{ items: RegionCountryBindingRow[] }>> {
        const fn = 'storeV1.region.listCountryBindings';
        logger.info(`${fn} - started`, { regionId: data.regionId });

        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            KeyConditionExpression: 'regionId = :r AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':r': data.regionId, ':pfx': SK_PREFIX.COUNTRY_BINDING },
        })) as unknown as { Items?: RegionCountryBindingRow[] };
        let items: RegionCountryBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as RegionCountryBindingRow[]) : []);
        if (data.country) items = items.filter((b) => b.country === data.country);
        if (data.activeOnly) items = items.filter((b) => b.isActive);
        return { message: 'Country bindings retrieved', body: { items } };
    }

    // "Which regions cover country X?" — country-regionId-index, only COUNTRY_BINDING rows.
    // Tenant filter resolved via parent region (cheap N+1 ok for small N).
    public async listBindingsByCountry(
        data: ListBindingsByCountryRequest,
    ): Promise<BasicResponse<{ items: RegionCountryBindingRow[]; nextToken?: string }>> {
        const fn = 'storeV1.region.listBindingsByCountry';
        logger.info(`${fn} - started`, { country: data.country, tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_RCB_COUNTRY_REGION_INDEX,
            KeyConditionExpression: 'country = :c',
            ExpressionAttributeValues: { ':c': data.country },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: RegionCountryBindingRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const raw: RegionCountryBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as RegionCountryBindingRow[]) : []);

        const items: RegionCountryBindingRow[] = [];
        for (const row of raw) {
            const region = await getRegionById(row.regionId);
            if (region?.tenantId === data.tenantId) items.push(row);
        }

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Country bindings retrieved', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------
    // History
    // ------------------------------------------------------------------------
    public async getHistory(data: GetRegionHistoryRequest): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const fn = 'storeV1.region.getHistory';
        logger.info(`${fn} - started`, { regionId: data.regionId });

        const region = await getRegionById(data.regionId);
        if (region && region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
            KeyConditionExpression: 'regionId = :r AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':r': data.regionId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false,
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };

        const items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);

        return { message: 'History retrieved', body: { items } };
    }
}

export default new RegionService();
