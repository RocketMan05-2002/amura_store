// ============================================================================
// STORE V1 / PHYSICAL_PRODUCT — Service (all physical-product-domain operations)
// All physical-product-domain rows live in `store-v1-physical-products` with sk discriminator.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreatePhysicalProductRequest,
    CreatePhysicalProductWithDetailsRequest,
    UpdatePhysicalProductRequest,
    GetPhysicalProductRequest,
    DeletePhysicalProductRequest,
    ListPhysicalProductsRequest,
    UpsertTextAttributeRequest,
    DeleteTextAttributeRequest,
    ListTextAttributesRequest,
    UpsertImageRequest,
    DeleteImageRequest,
    ListImagesRequest,
    UpsertDimensionRequest,
    UpsertWeightRequest,
    GetMeasurementsRequest,
    UpsertPhysicalProductWarehouseBindingRequest,
    DeletePhysicalProductWarehouseBindingRequest,
    ListPhysicalProductWarehouseBindingsRequest,
    ListBindingsByWarehouseRequest,
    GetPhysicalProductHistoryRequest,
    PhysicalProductRow,
    PhysicalProductTextAttributeRow,
    PhysicalProductImageRow,
    PhysicalProductMeasurementRow,
    PhysicalProductWarehouseBindingRow,
    PhysicalProductByIdView,
    PhysicalProductByIdRegionView,
    BasicResponse,
} from './physicalProduct.types';
import { PricingRow } from '../pricing/pricing.types';
import { PermissionPeriodRow } from '../common/permissionPeriod.util';
import { StoreV1ListItem, toListItemPhysical } from '../common/list-item-shape';
import {
    addPhysicalProductImageRow,
    getPhysicalProductById,
    isPhysicalProductTitleTaken,
    writePhysicalProductAuditLog,
} from './physicalProduct.utils';
import { PHYSICAL_PRODUCT_DEFAULT_LIMIT } from './physicalProduct.constants';
import { SK_META, SK_PREFIX, skTextAttr, skImage, skMeasurement, skWarehouseBinding } from '../common/sk';
import { diffFields } from '../common/store.utils';
import {
    STORE_AUDIT_ACTIONS,
    STORE_ENTITY_TYPES,
    STORE_ERROR_MESSAGES,
    MEASUREMENT_TYPES,
    PRICING_PARENT_TYPES,
} from '../common/store.constants';
import { StoreAuditLogRow } from '../common/store.types';
import { getWarehouseById } from '../warehouse/warehouse.utils';
import { WarehouseRow, WarehouseRegionBindingRow } from '../warehouse/warehouse.types';
import { getRegionById } from '../region/region.utils';
import { RegionCountryBindingRow } from '../region/region.types';
import { writePermissionPeriodRow } from '../common/permissionPeriod.util';
import pricingService from '../pricing/pricing.service';

// ---- Tracked-field lists for audit diffing
const PHYSICAL_PRODUCT_TRACKED_FIELDS: (keyof PhysicalProductRow)[] = [
    'title',
    'description',
    'profileImage',
    'isActive',
    'isReturnable',
    'isCancellable',
    'validFrom',
    'validTill',
];

const TEXT_ATTR_TRACKED: (keyof PhysicalProductTextAttributeRow)[] = ['title', 'content', 'sortOrder'];
const IMAGE_TRACKED: (keyof PhysicalProductImageRow)[] = ['tagName', 'imageKey', 'altText', 'sortOrder'];
const DIMENSION_TRACKED: (keyof PhysicalProductMeasurementRow)[] = [
    'unit',
    'height',
    'length',
    'breadth',
    'diameter',
    'depth',
];
const WEIGHT_TRACKED: (keyof PhysicalProductMeasurementRow)[] = ['unit', 'value'];
const BINDING_TRACKED: (keyof PhysicalProductWarehouseBindingRow)[] = ['warehouseId', 'qty', 'validFrom', 'validTill'];

const LIST_BINDINGS_BY_WAREHOUSE_DEFAULT_LIMIT = 50;

class PhysicalProductService {
    // ========================================================================
    // PHYSICAL_PRODUCT — Master CRUD
    // ========================================================================
    public async create(
        data: CreatePhysicalProductRequest,
    ): Promise<BasicResponse<{ physicalProductId: string; imageIds?: string[] }>> {
        const fn = 'storeV1.physicalProduct.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, title: data.title });

        // ---- Validation: date range
        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        // ---- Duplicate title check (per tenant)
        if (await isPhysicalProductTitleTaken(data.tenantId, data.title)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_PHYSICAL_PRODUCT_TITLE);
        }

        // ---- Persist
        const now = new Date().toISOString();
        const physicalProductId = uuidv4();
        const row: PhysicalProductRow = {
            physicalProductId,
            sk: SK_META,
            tenantId: data.tenantId,
            title: data.title,
            description: data.description,
            profileImage: data.profileImage,
            isActive: data.isActive,
            isReturnable: data.isReturnable,
            isCancellable: data.isCancellable,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });

        // ---- Audit
        await writePhysicalProductAuditLog({
            physicalProductId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        // ---- Optional shipping (dimension/weight singletons, sk = MEASUREMENT#…)
        if (data.dimension) {
            await this.upsertDimension({
                ...data.dimension,
                physicalProductId,
                tenantId: data.tenantId,
                userId: data.userId,
            });
        }
        if (data.weight) {
            await this.upsertWeight({
                ...data.weight,
                physicalProductId,
                tenantId: data.tenantId,
                userId: data.userId,
            });
        }

        // ---- Inline images (each becomes an IMAGE# row with its own audit entry)
        let imageIds: string[] | undefined;
        if (data.images && data.images.length > 0) {
            imageIds = [];
            for (const img of data.images) {
                imageIds.push(await addPhysicalProductImageRow(physicalProductId, img, data.userId));
            }
        }

        logger.info(`${fn} - created`, { physicalProductId, imageCount: imageIds?.length ?? 0 });
        return {
            message: 'Physical product created successfully',
            body: { physicalProductId, ...(imageIds ? { imageIds } : {}) },
        };
    }

    // ------------------------------------------------------------------------
    // One-shot create: master + dimension + weight + permissions[] +
    // warehouseBindings[] + pricing[] in a single API call.
    // Fail-fast — no rollback. If a sub-write throws, the master + already-
    // written sub-entities remain; caller cleans up via delete.
    // ------------------------------------------------------------------------
    public async createWithDetails(data: CreatePhysicalProductWithDetailsRequest): Promise<
        BasicResponse<{
            physicalProductId: string;
            permissionPeriodIds: string[];
            warehouseBindingIds: string[];
            pricingIds: string[];
        }>
    > {
        const fn = 'storeV1.physicalProduct.createWithDetails';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, title: data.title });

        // 1. Master via existing create() — Zod defaults handle isActive/isReturnable/isCancellable.
        const createRes = await this.create({
            tenantId: data.tenantId,
            userId: data.userId,
            title: data.title,
            description: data.description,
            profileImage: data.profileImage,
            isActive: true,
            isReturnable: false,
            isCancellable: false,
        } as CreatePhysicalProductRequest);
        const physicalProductId = createRes.body.physicalProductId;

        // 2. Shipping (singletons)
        if (data.dimension) {
            await this.upsertDimension({
                ...data.dimension,
                physicalProductId,
                tenantId: data.tenantId,
                userId: data.userId,
            });
        }
        if (data.weight) {
            await this.upsertWeight({
                ...data.weight,
                physicalProductId,
                tenantId: data.tenantId,
                userId: data.userId,
            });
        }

        // 3. Permissions (cross-cutting permissionPeriod rows, parentType=PHYSICAL_PRODUCT)
        const permissionPeriodIds: string[] = [];
        for (const p of data.permissions ?? []) {
            const r = await writePermissionPeriodRow({
                tenantId: data.tenantId,
                userId: data.userId,
                parentType: PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
                parentId: physicalProductId,
                isAvailable: p.isAvailable ?? true,
                isCancellable: p.isCancellable ?? false,
                isReturnable: p.isReturnable ?? false,
                validFrom: p.validFrom,
                validTill: p.validTill,
                campaignId: p.campaignId,
            });
            permissionPeriodIds.push(r.periodId);
        }

        // 4. Warehouse bindings
        const warehouseBindingIds: string[] = [];
        for (const w of data.warehouseBindings ?? []) {
            const r = await this.upsertWarehouseBinding({
                ...w,
                physicalProductId,
                tenantId: data.tenantId,
                userId: data.userId,
            });
            warehouseBindingIds.push(r.body.bindingId);
        }

        // 5. Pricing (cross-cutting pricing rows, parentType=PHYSICAL_PRODUCT)
        const pricingIds: string[] = [];
        for (const pr of data.pricing ?? []) {
            const r = await pricingService.upsert({
                tenantId: data.tenantId,
                userId: data.userId,
                parentType: PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
                parentId: physicalProductId,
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
            physicalProductId,
            permissionCount: permissionPeriodIds.length,
            bindingCount: warehouseBindingIds.length,
            pricingCount: pricingIds.length,
        });
        return {
            message: 'Physical product created with details',
            body: { physicalProductId, permissionPeriodIds, warehouseBindingIds, pricingIds },
        };
    }

    public async update(
        data: UpdatePhysicalProductRequest,
    ): Promise<BasicResponse<{ physicalProductId: string; updatedFields: string[]; addedImageIds?: string[] }>> {
        const fn = 'storeV1.physicalProduct.update';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        const existing = await getPhysicalProductById(data.physicalProductId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        // ---- Build patch
        const patch: Partial<PhysicalProductRow> = {};
        if (data.title !== undefined && data.title !== existing.title) {
            if (await isPhysicalProductTitleTaken(data.tenantId, data.title)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_PHYSICAL_PRODUCT_TITLE);
            }
            patch.title = data.title;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteProfileImage) patch.profileImage = undefined;
        else if (data.profileImage) patch.profileImage = data.profileImage;
        if (data.isActive !== undefined) patch.isActive = data.isActive;
        if (data.isReturnable !== undefined) patch.isReturnable = data.isReturnable;
        if (data.isCancellable !== undefined) patch.isCancellable = data.isCancellable;
        if (data.validFrom !== undefined) patch.validFrom = data.validFrom;
        if (data.validTill !== undefined) patch.validTill = data.validTill;

        const finalValidFrom = patch.validFrom ?? existing.validFrom;
        const finalValidTill = patch.validTill ?? existing.validTill;
        if (finalValidFrom && finalValidTill && Date.parse(finalValidTill) < Date.parse(finalValidFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        const hasFieldChanges = Object.keys(patch).length > 0;
        const hasImageAdds = (data.images?.length ?? 0) > 0;

        if (!hasFieldChanges && !hasImageAdds) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }

        // ---- Persist META (only if any field changed)
        let updatedFields: string[] = [];
        if (hasFieldChanges) {
            const now = new Date().toISOString();
            const after: PhysicalProductRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };
            await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: after });
            const changes = diffFields<PhysicalProductRow>(existing, after, PHYSICAL_PRODUCT_TRACKED_FIELDS);
            updatedFields = changes.map((c) => c.field);
            await writePhysicalProductAuditLog({
                physicalProductId: data.physicalProductId,
                entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT,
                actionType: STORE_AUDIT_ACTIONS.UPDATE,
                changedBy: data.userId,
                changes,
                snapshotBefore: existing as unknown as Record<string, unknown>,
                snapshotAfter: after as unknown as Record<string, unknown>,
            });
        }

        // ---- Inline image additions
        let addedImageIds: string[] | undefined;
        if (hasImageAdds) {
            addedImageIds = [];
            for (const img of data.images!) {
                addedImageIds.push(await addPhysicalProductImageRow(data.physicalProductId, img, data.userId));
            }
        }

        logger.info(`${fn} - updated`, {
            physicalProductId: data.physicalProductId,
            updatedFields,
            addedImageCount: addedImageIds?.length ?? 0,
        });
        return {
            message: 'Physical product updated successfully',
            body: {
                physicalProductId: data.physicalProductId,
                updatedFields,
                ...(addedImageIds ? { addedImageIds } : {}),
            },
        };
    }

    public async get(data: GetPhysicalProductRequest): Promise<BasicResponse<PhysicalProductRow>> {
        const fn = 'storeV1.physicalProduct.get';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }
        return { message: 'Physical product retrieved successfully', body: physicalProduct };
    }

    // ------------------------------------------------------------------------
    // One-shot read: master + metadata (text attrs, images, measurements) +
    // reachable regions (resolved via warehouse → region bindings) + each
    // warehouse stocking the product in that region + pricing for the region.
    // Pricing is region-scoped in the schema; the same row appears under every
    // warehouse in the same region — denorm for caller convenience.
    // ------------------------------------------------------------------------
    public async getProductById(data: GetPhysicalProductRequest): Promise<BasicResponse<PhysicalProductByIdView>> {
        const fn = 'storeV1.physicalProduct.getProductById';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        // 1. One Query returns META + every sub-row for this product (TEXT_ATTR, IMAGE, MEASUREMENT, WAREHOUSE_BINDING, AUDIT).
        const productRowsRes = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p',
            ExpressionAttributeValues: { ':p': data.physicalProductId },
        })) as unknown as { Items?: Array<{ sk: string } & Record<string, unknown>> };
        const productRows =
            productRowsRes?.Items ??
            (Array.isArray(productRowsRes)
                ? (productRowsRes as unknown as Array<{ sk: string } & Record<string, unknown>>)
                : []);

        const masterRow = productRows.find((r) => r.sk === SK_META) as unknown as PhysicalProductRow | undefined;
        if (!masterRow || masterRow.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const textAttrRows = (
            productRows.filter((r) =>
                r.sk.startsWith(SK_PREFIX.TEXT_ATTR),
            ) as unknown as PhysicalProductTextAttributeRow[]
        ).sort((a, b) => a.sortOrder - b.sortOrder);
        const imageRows = (
            productRows.filter((r) => r.sk.startsWith(SK_PREFIX.IMAGE)) as unknown as PhysicalProductImageRow[]
        ).sort((a, b) => a.sortOrder - b.sortOrder);
        const measurementRows = productRows.filter((r) =>
            r.sk.startsWith(SK_PREFIX.MEASUREMENT),
        ) as unknown as PhysicalProductMeasurementRow[];
        const dimensionRow = measurementRows.find((m) => m.measurementType === MEASUREMENT_TYPES.DIMENSION);
        const weightRow = measurementRows.find((m) => m.measurementType === MEASUREMENT_TYPES.WEIGHT);
        const warehouseBindingRows = productRows.filter((r) =>
            r.sk.startsWith(SK_PREFIX.WAREHOUSE_BINDING),
        ) as unknown as PhysicalProductWarehouseBindingRow[];

        const distinctWarehouseIds = Array.from(new Set(warehouseBindingRows.map((b) => b.warehouseId)));

        // 2. Pricing rows + warehouse master/region-bindings (parallel).
        const [pricingRowsRes, warehouseDetails] = await Promise.all([
            PMS_DB.query({
                TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                KeyConditionExpression: 'parentId = :p',
                ExpressionAttributeValues: { ':p': data.physicalProductId },
            }) as Promise<{ Items?: PricingRow[] } | unknown>,
            Promise.all(
                distinctWarehouseIds.map(async (wid) => {
                    const [whMaster, whRegionBindingsRes] = await Promise.all([
                        getWarehouseById(wid),
                        PMS_DB.query({
                            TableName: dbConstants.TABLENAMES.STORE_V1_WAREHOUSES,
                            KeyConditionExpression: 'warehouseId = :w AND begins_with(sk, :pfx)',
                            ExpressionAttributeValues: { ':w': wid, ':pfx': SK_PREFIX.REGION_BINDING },
                        }) as Promise<{ Items?: WarehouseRegionBindingRow[] } | unknown>,
                    ]);
                    const regionBindings =
                        (whRegionBindingsRes as { Items?: WarehouseRegionBindingRow[] })?.Items ??
                        (Array.isArray(whRegionBindingsRes)
                            ? (whRegionBindingsRes as WarehouseRegionBindingRow[])
                            : []);
                    return { warehouseId: wid, master: whMaster ?? null, regionBindings };
                }),
            ),
        ]);

        const pricingItems = (
            (pricingRowsRes as { Items?: PricingRow[] })?.Items ??
            (Array.isArray(pricingRowsRes) ? (pricingRowsRes as PricingRow[]) : [])
        ).filter((p) => p.parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT);
        const pricingByRegionId = new Map<string, PricingRow>(pricingItems.map((p) => [p.regionId, p]));

        // 3. Region masters + country bindings (parallel).
        const distinctRegionIds = Array.from(
            new Set(
                warehouseDetails.flatMap((wd) =>
                    wd.regionBindings.filter((rb) => rb.isActive).map((rb) => rb.regionId),
                ),
            ),
        );
        const regionDetails = await Promise.all(
            distinctRegionIds.map(async (rid) => {
                const [regionMaster, countryBindingsRes] = await Promise.all([
                    getRegionById(rid),
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_REGIONS,
                        KeyConditionExpression: 'regionId = :r AND begins_with(sk, :pfx)',
                        ExpressionAttributeValues: { ':r': rid, ':pfx': SK_PREFIX.COUNTRY_BINDING },
                    }) as Promise<{ Items?: RegionCountryBindingRow[] } | unknown>,
                ]);
                const countryBindings =
                    (countryBindingsRes as { Items?: RegionCountryBindingRow[] })?.Items ??
                    (Array.isArray(countryBindingsRes) ? (countryBindingsRes as RegionCountryBindingRow[]) : []);
                return { regionId: rid, master: regionMaster ?? null, countryBindings };
            }),
        );

        // 4. Assemble. Walk warehouseBindings (preserves original order); for each
        // warehouse's active region bindings, append it to that region's bucket.
        const warehouseDetailsByWarehouseId = new Map(warehouseDetails.map((wd) => [wd.warehouseId, wd]));
        const regionDetailsByRegionId = new Map(regionDetails.map((rd) => [rd.regionId, rd]));
        const warehousesByRegion = new Map<
            string,
            Array<{ binding: PhysicalProductWarehouseBindingRow; warehouseMaster: WarehouseRow }>
        >();
        for (const binding of warehouseBindingRows) {
            const wd = warehouseDetailsByWarehouseId.get(binding.warehouseId);
            if (!wd?.master) continue;
            for (const rb of wd.regionBindings) {
                if (!rb.isActive) continue;
                const arr = warehousesByRegion.get(rb.regionId) ?? [];
                arr.push({ binding, warehouseMaster: wd.master });
                warehousesByRegion.set(rb.regionId, arr);
            }
        }

        const regions: PhysicalProductByIdRegionView[] = [];
        for (const [regionId, entries] of warehousesByRegion) {
            const rd = regionDetailsByRegionId.get(regionId);
            if (!rd?.master) continue;
            const pricingRow = pricingByRegionId.get(regionId);
            regions.push({
                regionId,
                name: rd.master.name,
                description: rd.master.description,
                image: rd.master.image,
                countries: Array.from(new Set(rd.countryBindings.filter((cb) => cb.isActive).map((cb) => cb.country))),
                warehouses: entries.map(({ binding, warehouseMaster }) => ({
                    warehouseId: warehouseMaster.warehouseId,
                    name: warehouseMaster.name,
                    description: warehouseMaster.description,
                    image: warehouseMaster.image,
                    bindingId: binding.bindingId,
                    qty: binding.qty,
                    validFrom: binding.validFrom,
                    validTill: binding.validTill,
                    pricing: pricingRow
                        ? {
                              pricingId: pricingRow.pricingId,
                              amount: pricingRow.amount,
                              taxPercent: pricingRow.taxPercent,
                              currencyCode: pricingRow.currencyCode,
                              couponId: pricingRow.couponId,
                              campaignId: pricingRow.campaignId,
                              validFrom: pricingRow.validFrom,
                              validTill: pricingRow.validTill,
                          }
                        : null,
                })),
            });
        }

        const view: PhysicalProductByIdView = {
            tenantId: masterRow.tenantId,
            product: {
                physicalProductId: masterRow.physicalProductId,
                title: masterRow.title,
                description: masterRow.description,
                profileImage: masterRow.profileImage,
                isActive: masterRow.isActive,
                isReturnable: masterRow.isReturnable,
                isCancellable: masterRow.isCancellable,
                validFrom: masterRow.validFrom,
                validTill: masterRow.validTill,
                createdBy: masterRow.createdBy,
                createdOn: masterRow.createdOn,
                updatedBy: masterRow.updatedBy,
                updatedOn: masterRow.updatedOn,
                metadata: {
                    textAttributes: textAttrRows.map((t) => ({
                        attributeId: t.attributeId,
                        title: t.title,
                        content: t.content,
                        sortOrder: t.sortOrder,
                    })),
                    images: imageRows.map((i) => ({
                        imageId: i.imageId,
                        tagName: i.tagName,
                        imageKey: i.imageKey,
                        altText: i.altText,
                        sortOrder: i.sortOrder,
                    })),
                    dimension: dimensionRow
                        ? {
                              unit: dimensionRow.unit,
                              height: dimensionRow.height,
                              length: dimensionRow.length,
                              breadth: dimensionRow.breadth,
                              diameter: dimensionRow.diameter,
                              depth: dimensionRow.depth,
                          }
                        : undefined,
                    weight: weightRow ? { unit: weightRow.unit, value: weightRow.value } : undefined,
                },
                regions,
            },
        };

        return { message: 'Physical product retrieved with full details', body: view };
    }

    public async delete(data: DeletePhysicalProductRequest): Promise<BasicResponse<{ physicalProductId: string }>> {
        const fn = 'storeV1.physicalProduct.delete';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        const existing = await getPhysicalProductById(data.physicalProductId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        // ---- Audit BEFORE delete
        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        // ---- Cascade delete every non-AUDIT row for this physicalProductId
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p',
            ExpressionAttributeValues: { ':p': data.physicalProductId },
        })) as unknown as { Items?: { physicalProductId: string; sk: string }[] };
        const rows = res?.Items ?? [];
        const toDelete = rows.filter((r) => !r.sk.startsWith(SK_PREFIX.AUDIT));

        // BatchWrite up to 25 at a time
        for (let i = 0; i < toDelete.length; i += 25) {
            const batch = toDelete.slice(i, i + 25).map((r) => ({
                DeleteRequest: { Key: { physicalProductId: r.physicalProductId, sk: r.sk } },
            }));
            await PMS_DB.batchWrite({
                RequestItems: { [dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS]: batch },
            });
        }

        logger.info(`${fn} - deleted`, {
            physicalProductId: data.physicalProductId,
            deletedRows: toDelete.length,
        });
        return {
            message: 'Physical product deleted successfully',
            body: { physicalProductId: data.physicalProductId },
        };
    }

    public async list(
        data: ListPhysicalProductsRequest,
    ): Promise<BasicResponse<{ items: StoreV1ListItem[]; nextToken?: string }>> {
        const fn = 'storeV1.physicalProduct.list';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PHYSICAL_PRODUCT_TENANT_TITLE_INDEX,
            KeyConditionExpression: data.titlePrefix ? 'tenantId = :t AND begins_with(title, :p)' : 'tenantId = :t',
            ExpressionAttributeValues: data.titlePrefix
                ? { ':t': data.tenantId, ':p': data.titlePrefix }
                : { ':t': data.tenantId },
            Limit: data.limit ?? PHYSICAL_PRODUCT_DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }

        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: PhysicalProductRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        let metaItems: PhysicalProductRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as PhysicalProductRow[]) : []);
        if (data.activeOnly) metaItems = metaItems.filter((p) => p.isActive);

        // Fan out: warehouse bindings + pricing + permissions + measurements + textAttrs, in parallel.
        const items = await Promise.all(
            metaItems.map(async (meta) => {
                const [whRes, prRes, permRes, measRes, taRes] = await Promise.all([
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                        KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
                        ExpressionAttributeValues: {
                            ':p': meta.physicalProductId,
                            ':pfx': SK_PREFIX.WAREHOUSE_BINDING,
                        },
                    }) as unknown as Promise<{ Items?: PhysicalProductWarehouseBindingRow[] }>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                        KeyConditionExpression: 'parentId = :p',
                        ExpressionAttributeValues: { ':p': meta.physicalProductId },
                    }) as unknown as Promise<{ Items?: PricingRow[] }>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PERMISSION_PERIODS,
                        KeyConditionExpression: 'parentId = :p',
                        ExpressionAttributeValues: { ':p': meta.physicalProductId },
                    }) as unknown as Promise<{ Items?: PermissionPeriodRow[] }>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                        KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
                        ExpressionAttributeValues: {
                            ':p': meta.physicalProductId,
                            ':pfx': SK_PREFIX.MEASUREMENT,
                        },
                    }) as unknown as Promise<{ Items?: PhysicalProductMeasurementRow[] }>,
                    PMS_DB.query({
                        TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                        KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
                        ExpressionAttributeValues: {
                            ':p': meta.physicalProductId,
                            ':pfx': SK_PREFIX.TEXT_ATTR,
                        },
                    }) as unknown as Promise<{ Items?: PhysicalProductTextAttributeRow[] }>,
                ]);
                return toListItemPhysical({
                    meta,
                    warehouseBindings: whRes?.Items ?? [],
                    pricingRows: (prRes?.Items ?? []).filter(
                        (p) => p.parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
                    ),
                    permissionRows: (permRes?.Items ?? []).filter(
                        (p) => p.parentType === PRICING_PARENT_TYPES.PHYSICAL_PRODUCT,
                    ),
                    measurementRows: measRes?.Items ?? [],
                    textAttributeRows: taRes?.Items ?? [],
                });
            }),
        );

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Physical products listed successfully', body: { items, nextToken } };
    }

    // ========================================================================
    // TEXT ATTRIBUTES
    // ========================================================================
    public async upsertTextAttribute(
        data: UpsertTextAttributeRequest,
    ): Promise<BasicResponse<{ attributeId: string; created: boolean }>> {
        const fn = 'storeV1.physicalProduct.upsertTextAttribute';
        logger.info(`${fn} - started`, {
            physicalProductId: data.physicalProductId,
            attributeId: data.attributeId,
        });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const now = new Date().toISOString();
        const attributeId = data.attributeId ?? uuidv4();
        const sk = skTextAttr(attributeId);
        const isCreate = !data.attributeId;

        let existing: PhysicalProductTextAttributeRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                Key: { physicalProductId: data.physicalProductId, sk },
            })) as { Item?: PhysicalProductTextAttributeRow };
            existing = res?.Item;
            if (!existing) {
                throw new NotFoundError('Text attribute not found');
            }
        }

        const row: PhysicalProductTextAttributeRow = {
            physicalProductId: data.physicalProductId,
            sk,
            attributeId,
            title: data.title,
            content: data.content,
            sortOrder: data.sortOrder,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: isCreate ? undefined : data.userId,
            updatedOn: isCreate ? undefined : now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: attributeId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_TEXT_ATTRIBUTE,
            actionType: isCreate ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: isCreate ? undefined : diffFields(existing, row, TEXT_ATTR_TRACKED),
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - ok`, { attributeId, isCreate });
        return {
            message: isCreate ? 'Text attribute added' : 'Text attribute updated',
            body: { attributeId, created: isCreate },
        };
    }

    public async deleteTextAttribute(
        data: DeleteTextAttributeRequest,
    ): Promise<BasicResponse<{ attributeId: string }>> {
        const fn = 'storeV1.physicalProduct.deleteTextAttribute';
        logger.info(`${fn} - started`, {
            physicalProductId: data.physicalProductId,
            attributeId: data.attributeId,
        });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const sk = skTextAttr(data.attributeId);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        })) as { Item?: PhysicalProductTextAttributeRow };
        const existing = res?.Item;
        if (!existing) {
            throw new NotFoundError('Text attribute not found');
        }

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: data.attributeId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_TEXT_ATTRIBUTE,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        });

        return { message: 'Text attribute deleted', body: { attributeId: data.attributeId } };
    }

    public async listTextAttributes(
        data: ListTextAttributesRequest,
    ): Promise<BasicResponse<{ items: PhysicalProductTextAttributeRow[] }>> {
        const fn = 'storeV1.physicalProduct.listTextAttributes';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId, title: data.title });

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.physicalProductId, ':pfx': SK_PREFIX.TEXT_ATTR },
        })) as unknown as { Items?: PhysicalProductTextAttributeRow[] };

        let items: PhysicalProductTextAttributeRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as PhysicalProductTextAttributeRow[]) : []);
        if (data.title) items = items.filter((i) => i.title === data.title);
        items = items.sort((a, b) => a.sortOrder - b.sortOrder);

        return { message: 'Text attributes retrieved', body: { items } };
    }

    // ========================================================================
    // IMAGES
    // ========================================================================
    public async upsertImage(data: UpsertImageRequest): Promise<BasicResponse<{ imageId: string; created: boolean }>> {
        const fn = 'storeV1.physicalProduct.upsertImage';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId, imageId: data.imageId });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const isCreate = !data.imageId;
        const imageId = data.imageId ?? uuidv4();
        const sk = skImage(imageId);
        const now = new Date().toISOString();

        let existing: PhysicalProductImageRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                Key: { physicalProductId: data.physicalProductId, sk },
            })) as { Item?: PhysicalProductImageRow };
            existing = res?.Item;
            if (!existing) throw new NotFoundError('Image not found');
        }

        const row: PhysicalProductImageRow = {
            physicalProductId: data.physicalProductId,
            sk,
            imageId,
            tagName: data.tagName,
            imageKey: data.imageKey,
            altText: data.altText,
            sortOrder: data.sortOrder,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: isCreate ? undefined : data.userId,
            updatedOn: isCreate ? undefined : now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: imageId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_IMAGE,
            actionType: isCreate ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: isCreate ? undefined : diffFields(existing, row, IMAGE_TRACKED),
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return {
            message: isCreate ? 'Image added' : 'Image updated',
            body: { imageId, created: isCreate },
        };
    }

    public async deleteImage(data: DeleteImageRequest): Promise<BasicResponse<{ imageId: string }>> {
        const fn = 'storeV1.physicalProduct.deleteImage';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId, imageId: data.imageId });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const sk = skImage(data.imageId);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        })) as { Item?: PhysicalProductImageRow };
        const existing = res?.Item;
        if (!existing) throw new NotFoundError('Image not found');

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: data.imageId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_IMAGE,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        });

        return { message: 'Image deleted', body: { imageId: data.imageId } };
    }

    public async listImages(data: ListImagesRequest): Promise<BasicResponse<{ items: PhysicalProductImageRow[] }>> {
        const fn = 'storeV1.physicalProduct.listImages';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId, tagName: data.tagName });

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.physicalProductId, ':pfx': SK_PREFIX.IMAGE },
        })) as unknown as { Items?: PhysicalProductImageRow[] };

        let items: PhysicalProductImageRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as PhysicalProductImageRow[]) : []);
        if (data.tagName) items = items.filter((i) => i.tagName === data.tagName);
        items = items.sort((a, b) => a.sortOrder - b.sortOrder);

        return { message: 'Images retrieved', body: { items } };
    }

    // ========================================================================
    // MEASUREMENTS
    // ========================================================================
    public async upsertDimension(data: UpsertDimensionRequest): Promise<BasicResponse<{ physicalProductId: string }>> {
        const fn = 'storeV1.physicalProduct.upsertDimension';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const sk = skMeasurement(MEASUREMENT_TYPES.DIMENSION);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        })) as { Item?: PhysicalProductMeasurementRow };
        const existing = res?.Item;

        const now = new Date().toISOString();
        const row: PhysicalProductMeasurementRow = {
            physicalProductId: data.physicalProductId,
            sk,
            measurementType: MEASUREMENT_TYPES.DIMENSION,
            unit: data.unit,
            height: data.height,
            length: data.length,
            breadth: data.breadth,
            diameter: data.diameter,
            depth: data.depth,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: existing ? data.userId : undefined,
            updatedOn: existing ? now : undefined,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: MEASUREMENT_TYPES.DIMENSION,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_MEASUREMENT,
            actionType: existing ? STORE_AUDIT_ACTIONS.UPDATE : STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            changes: existing ? diffFields(existing, row, DIMENSION_TRACKED) : undefined,
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return { message: 'Dimensions saved', body: { physicalProductId: data.physicalProductId } };
    }

    public async upsertWeight(data: UpsertWeightRequest): Promise<BasicResponse<{ physicalProductId: string }>> {
        const fn = 'storeV1.physicalProduct.upsertWeight';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const sk = skMeasurement(MEASUREMENT_TYPES.WEIGHT);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        })) as { Item?: PhysicalProductMeasurementRow };
        const existing = res?.Item;

        const now = new Date().toISOString();
        const row: PhysicalProductMeasurementRow = {
            physicalProductId: data.physicalProductId,
            sk,
            measurementType: MEASUREMENT_TYPES.WEIGHT,
            unit: data.unit,
            value: data.value,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: existing ? data.userId : undefined,
            updatedOn: existing ? now : undefined,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: MEASUREMENT_TYPES.WEIGHT,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_MEASUREMENT,
            actionType: existing ? STORE_AUDIT_ACTIONS.UPDATE : STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            changes: existing ? diffFields(existing, row, WEIGHT_TRACKED) : undefined,
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return { message: 'Weight saved', body: { physicalProductId: data.physicalProductId } };
    }

    public async getMeasurements(data: GetMeasurementsRequest): Promise<
        BasicResponse<{
            dimension?: PhysicalProductMeasurementRow;
            weight?: PhysicalProductMeasurementRow;
        }>
    > {
        const fn = 'storeV1.physicalProduct.getMeasurements';
        logger.info(`${fn} - started`, { physicalProductId: data.physicalProductId });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.physicalProductId, ':pfx': SK_PREFIX.MEASUREMENT },
        })) as unknown as { Items?: PhysicalProductMeasurementRow[] };
        const items: PhysicalProductMeasurementRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as PhysicalProductMeasurementRow[]) : []);

        return {
            message: 'Measurements retrieved',
            body: {
                dimension: items.find((m) => m.measurementType === 'DIMENSION'),
                weight: items.find((m) => m.measurementType === 'WEIGHT'),
            },
        };
    }

    // ========================================================================
    // PHYSICAL_PRODUCT ↔ WAREHOUSE BINDINGS
    // ========================================================================
    public async upsertWarehouseBinding(
        data: UpsertPhysicalProductWarehouseBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        const fn = 'storeV1.physicalProduct.upsertWarehouseBinding';
        logger.info(`${fn} - started`, {
            physicalProductId: data.physicalProductId,
            bindingId: data.bindingId,
            warehouseId: data.warehouseId,
        });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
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

        let existing: PhysicalProductWarehouseBindingRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
                Key: { physicalProductId: data.physicalProductId, sk },
            })) as { Item?: PhysicalProductWarehouseBindingRow };
            existing = res?.Item;
            if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.BINDING_NOT_FOUND);
        }

        const row: PhysicalProductWarehouseBindingRow = {
            physicalProductId: data.physicalProductId,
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

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS, Item: row });

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: bindingId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_WAREHOUSE_BINDING,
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
        data: DeletePhysicalProductWarehouseBindingRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const fn = 'storeV1.physicalProduct.deleteWarehouseBinding';
        logger.info(`${fn} - started`, {
            physicalProductId: data.physicalProductId,
            bindingId: data.bindingId,
        });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const sk = skWarehouseBinding(data.bindingId);
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        })) as { Item?: PhysicalProductWarehouseBindingRow };
        const existing = res?.Item;
        if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.BINDING_NOT_FOUND);

        await writePhysicalProductAuditLog({
            physicalProductId: data.physicalProductId,
            entityId: data.bindingId,
            entityType: STORE_ENTITY_TYPES.PHYSICAL_PRODUCT_WAREHOUSE_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            Key: { physicalProductId: data.physicalProductId, sk },
        });

        return { message: 'Binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listWarehouseBindings(
        data: ListPhysicalProductWarehouseBindingsRequest,
    ): Promise<BasicResponse<{ items: PhysicalProductWarehouseBindingRow[] }>> {
        const fn = 'storeV1.physicalProduct.listWarehouseBindings';
        logger.info(`${fn} - started`, {
            physicalProductId: data.physicalProductId,
            warehouseId: data.warehouseId,
        });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: {
                ':p': data.physicalProductId,
                ':pfx': SK_PREFIX.WAREHOUSE_BINDING,
            },
        })) as unknown as { Items?: PhysicalProductWarehouseBindingRow[] };
        let items: PhysicalProductWarehouseBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as PhysicalProductWarehouseBindingRow[]) : []);
        if (data.warehouseId) items = items.filter((b) => b.warehouseId === data.warehouseId);

        return { message: 'Bindings retrieved', body: { items } };
    }

    public async listBindingsByWarehouse(
        data: ListBindingsByWarehouseRequest,
    ): Promise<BasicResponse<{ items: PhysicalProductWarehouseBindingRow[]; nextToken?: string }>> {
        const fn = 'storeV1.physicalProduct.listBindingsByWarehouse';
        logger.info(`${fn} - started`, { warehouseId: data.warehouseId });

        const warehouse = await getWarehouseById(data.warehouseId);
        if (!warehouse || warehouse.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND);
        }

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PHYSICAL_PRODUCT_WAREHOUSE_INDEX,
            KeyConditionExpression: 'warehouseId = :w',
            ExpressionAttributeValues: { ':w': data.warehouseId },
            Limit: data.limit ?? LIST_BINDINGS_BY_WAREHOUSE_DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }

        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: PhysicalProductWarehouseBindingRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: PhysicalProductWarehouseBindingRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as PhysicalProductWarehouseBindingRow[]) : []);

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Bindings retrieved', body: { items, nextToken } };
    }

    // ========================================================================
    // HISTORY (audit log read)
    // ========================================================================
    public async getHistory(
        data: GetPhysicalProductHistoryRequest,
    ): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const fn = 'storeV1.physicalProduct.getHistory';
        logger.info(`${fn} - started`, {
            physicalProductId: data.physicalProductId,
            entityType: data.entityType,
        });

        const physicalProduct = await getPhysicalProductById(data.physicalProductId);
        if (!physicalProduct || physicalProduct.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.PHYSICAL_PRODUCT_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PHYSICAL_PRODUCTS,
            KeyConditionExpression: 'physicalProductId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.physicalProductId, ':pfx': SK_PREFIX.AUDIT },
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

export default new PhysicalProductService();
