// ============================================================================
// STORE V1 / STORE-ITEM — Service
// Writes storeItem master rows to `store-v1-stores` with sk = `STORE_ITEM#<storeItemId>`.
// `offeringId` on the row is a roomConfigCardId (the offering identity in
// storeV1). The storeItem does NOT own the offering or its bindings — those
// live independently under the offering library partition.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import {
    CreateStoreItemRequest,
    UpdateStoreItemRequest,
    GetStoreItemRequest,
    DeleteStoreItemRequest,
    ListStoreItemsRequest,
    ListStoresByOfferingRequest,
    StoreItemRow,
    BasicResponse,
} from './storeItem.types';
import { getStoreItemByKey, getStoreItemById } from './storeItem.utils';
import { getStoreById, writeStoreEntityAuditLog } from '../store/store.utils';
import { getRoomConfigCard } from '../common/roomConfig.util';
import { diffFields } from '../common/store.utils';
import { skStoreItem, SK_PREFIX } from '../common/sk';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';
import pricingService, { enrichPricingsWithRegion } from '../pricing/pricing.service';
import { PRICING_PARENT_TYPES } from '../common/store.constants';
import { PricingRow } from '../pricing/pricing.types';

type EnrichedPricingRow = PricingRow & { regionName?: string; regionDescription?: string };

const TRACKED: (keyof StoreItemRow)[] = ['qty'];
const DEFAULT_LIMIT = 50;

class StoreItemService {
    public async create(
        data: CreateStoreItemRequest,
    ): Promise<BasicResponse<{ storeItemId: string; offeringId: string }>> {
        const store = await getStoreById(data.storeId);
        if (!store || store.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }
        // data.offeringId is the roomConfigCardId — the offering identity in storeV1.
        const roomConfig = await getRoomConfigCard(data.offeringId);
        if (!roomConfig || roomConfig.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_NOT_FOUND);
        }

        // Reject duplicate: same offering already mapped to a storeItem in this store.
        const existing = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            KeyConditionExpression: 'storeId = :s AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':s': data.storeId, ':pfx': SK_PREFIX.STORE_ITEM },
        })) as unknown as { Items?: StoreItemRow[] };
        if ((existing?.Items ?? []).some((si) => si.offeringId === data.offeringId)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_OFFERING_IN_STORE);
        }

        const now = new Date().toISOString();
        const storeItemId = uuidv4();

        const storeItemRow: StoreItemRow = {
            storeId: data.storeId,
            sk: skStoreItem(storeItemId),
            storeItemId,
            offeringId: data.offeringId, // FK = roomConfigCardId
            qty: data.qty ?? 0,
            tenantId: data.tenantId,
            createdBy: data.userId,
            createdOn: now,
        };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: storeItemRow });

        await writeStoreEntityAuditLog({
            storeId: data.storeId,
            entityId: storeItemId,
            entityType: STORE_ENTITY_TYPES.STORE_ITEM,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: storeItemRow as unknown as Record<string, unknown>,
        });

        // Fan-out pricing rows only (bindings live independently under the offering)
        if (data.pricing?.length) {
            for (const p of data.pricing) {
                await pricingService.upsert({
                    tenantId: data.tenantId,
                    userId: data.userId,
                    parentType: PRICING_PARENT_TYPES.STORE_ITEM,
                    parentId: storeItemId,
                    pricingId: p.pricingId,
                    regionId: p.regionId,
                    amount: p.amount,
                    taxPercent: p.taxPercent,
                    currencyCode: p.currencyCode,
                    couponId: p.couponId,
                    validFrom: p.validFrom,
                    validTill: p.validTill,
                    campaignId: p.campaignId,
                });
            }
        }

        return { message: 'Store item created successfully', body: { storeItemId, offeringId: data.offeringId } };
    }

    public async update(
        data: UpdateStoreItemRequest,
    ): Promise<BasicResponse<{ storeItemId: string; updatedFields: string[] }>> {
        const existing = await getStoreItemByKey(data.storeId, data.storeItemId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_ITEM_NOT_FOUND);
        }
        const patch: Partial<StoreItemRow> = {};
        if (data.qty !== undefined) patch.qty = data.qty;
        if (Object.keys(patch).length === 0) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }
        const now = new Date().toISOString();
        const after: StoreItemRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: after });

        const changes = diffFields<StoreItemRow>(existing, after, TRACKED);
        await writeStoreEntityAuditLog({
            storeId: data.storeId,
            entityId: data.storeItemId,
            entityType: STORE_ENTITY_TYPES.STORE_ITEM,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        return {
            message: 'Store item updated successfully',
            body: { storeItemId: data.storeItemId, updatedFields: changes.map((c) => c.field) },
        };
    }

    // Denormalised read for the storeItem detail page.
    // Returns: master + nested offering (with services[] + 3 binding arrays).
    public async get(data: GetStoreItemRequest): Promise<
        BasicResponse<{
            storeItem: StoreItemRow;
            offering: any;
            pricings: EnrichedPricingRow[];
        }>
    > {
        const si = await getStoreItemById(data.storeItemId);
        if (!si || si.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_ITEM_NOT_FOUND);
        }

        // Delegate offering fetch (with bindings) to offering service
        const offeringService = (await import('../offering/offering.service')).default;
        const offeringResult = await offeringService.get({
            offeringId: si.offeringId,
            tenantId: data.tenantId,
        });

        const pricings = await this.queryPricingsForStoreItem(si.storeItemId);

        return {
            message: 'Store item retrieved successfully',
            body: {
                storeItem: si,
                offering: offeringResult.body,
                pricings,
            },
        };
    }

    public async delete(data: DeleteStoreItemRequest): Promise<BasicResponse<{ storeItemId: string }>> {
        const existing = await getStoreItemByKey(data.storeId, data.storeItemId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_ITEM_NOT_FOUND);
        }

        await writeStoreEntityAuditLog({
            storeId: data.storeId,
            entityId: data.storeItemId,
            entityType: STORE_ENTITY_TYPES.STORE_ITEM,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        // Delete storeItem master row. Offering + its bindings live under the
        // offering library partition and are NOT cascaded — they may be
        // referenced by other storeItems in other stores.
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            Key: { storeId: data.storeId, sk: skStoreItem(data.storeItemId) },
        });

        return { message: 'Store item deleted successfully', body: { storeItemId: data.storeItemId } };
    }

    public async list(data: ListStoreItemsRequest): Promise<BasicResponse<{ items: StoreItemRow[] }>> {
        const store = await getStoreById(data.storeId);
        if (!store || store.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            KeyConditionExpression: 'storeId = :s AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':s': data.storeId, ':pfx': SK_PREFIX.STORE_ITEM },
        })) as unknown as { Items?: StoreItemRow[] };
        const items: StoreItemRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreItemRow[]) : []);
        return { message: 'Store items retrieved', body: { items } };
    }

    public async listStoresByOffering(
        data: ListStoresByOfferingRequest,
    ): Promise<BasicResponse<{ items: StoreItemRow[]; nextToken?: string }>> {
        // `offeringId` here is a roomConfigCardId in the storeV1 back-office.
        const roomConfig = await getRoomConfigCard(data.offeringId);
        if (!roomConfig || roomConfig.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.ROOM_CONFIG_NOT_FOUND);
        }
        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_STORE_ITEM_OFFERING_STORE_INDEX,
            KeyConditionExpression: 'offeringId = :o',
            ExpressionAttributeValues: { ':o': data.offeringId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: StoreItemRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items: StoreItemRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreItemRow[]) : []);
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Store items retrieved', body: { items, nextToken } };
    }
    // ------------------------------------------------------------------------
    private async queryPricingsForStoreItem(storeItemId: string): Promise<EnrichedPricingRow[]> {
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
            KeyConditionExpression: 'parentId = :p',
            ExpressionAttributeValues: { ':p': storeItemId },
        })) as unknown as { Items?: PricingRow[] };
        const rows: PricingRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as PricingRow[]) : []);
        return enrichPricingsWithRegion(rows);
    }
}

export default new StoreItemService();
