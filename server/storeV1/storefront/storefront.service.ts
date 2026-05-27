// ============================================================================
// STORE V1 / STOREFRONT — Service
//
// Resolves the tenant's default store, pages its storeItems, fans out to
// pricing + binding presence + room-config descriptions, and returns lean
// cards. Public (no auth).
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { dynamoQueryAll, dynamoQueryPage, batchGetItems } from '../../../common/dynamoUtils/dynamoOperations';
import { findCurrentDefaultStore } from '../store/store.utils';
import { SK_PREFIX } from '../common/sk';
import { PRICING_PARENT_TYPES } from '../common/store.constants';
import { StoreItemRow } from '../storeItem/storeItem.types';
import { PricingRow } from '../pricing/pricing.types';
import { RoomConfigCard } from '../../room-config/room-config.types';
import { ListStorefrontRequest, StorefrontItem, StorefrontListBody, BasicResponse } from './storefront.types';

const DEFAULT_LIMIT = 50;

interface BindingPresence {
    hasPP: boolean;
    hasDP: boolean;
    hasDS: boolean;
}

class StorefrontService {
    public async list(data: ListStorefrontRequest): Promise<BasicResponse<StorefrontListBody>> {
        // 1. Resolve the default store. No 404 — empty storefront is a valid state.
        const store = await findCurrentDefaultStore(data.tenantId);
        if (!store) {
            return {
                message: 'No default store configured for tenant',
                body: { store: null, items: [], nextToken: undefined },
            };
        }

        // 2. Page master rows for this store.
        const exclusiveStartKey = data.nextToken
            ? (JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8')) as Record<string, unknown>)
            : undefined;

        const { items: masterItems, lastEvaluatedKey } = await dynamoQueryPage({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            KeyConditionExpression: 'storeId = :s AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':s': store.storeId, ':pfx': SK_PREFIX.STORE_ITEM },
            Limit: data.limit ?? DEFAULT_LIMIT,
            ExclusiveStartKey: exclusiveStartKey,
        });
        const masters = masterItems as StoreItemRow[];

        const nextToken = lastEvaluatedKey
            ? Buffer.from(JSON.stringify(lastEvaluatedKey)).toString('base64')
            : undefined;

        if (masters.length === 0) {
            return {
                message: 'Storefront retrieved',
                body: {
                    store: { storeId: store.storeId, name: store.name },
                    items: [],
                    nextToken,
                },
            };
        }

        // 3. Parallel fan-out:
        //    (a) three binding queries across the store partition → presence map
        //    (b) BatchGet room-config-cards for descriptions
        //    (c) per-item pricing queries
        const offeringIds = Array.from(new Set(masters.map((m) => m.offeringId)));
        const storeItemIds = masters.map((m) => m.storeItemId);

        const [bindingsMap, offeringMetaMap, pricingsMap] = await Promise.all([
            this.fetchBindingPresence(store.storeId, new Set(storeItemIds)),
            this.fetchOfferingMeta(offeringIds),
            this.fetchPricingsPerItem(storeItemIds, data.regionId),
        ]);

        // 4. Assemble cards
        const items: StorefrontItem[] = masters.map((m) => {
            const presence = bindingsMap.get(m.storeItemId) ?? { hasPP: false, hasDP: false, hasDS: false };
            const pricings = pricingsMap.get(m.storeItemId) ?? [];
            const startingPrice = this.computeStartingPrice(pricings);
            const meta = offeringMetaMap.get(m.offeringId);
            return {
                storeItemId: m.storeItemId,
                offeringId: m.offeringId,
                offeringName: meta?.name ?? '',
                description: meta?.description ?? '',
                image: null,
                qty: m.qty,
                startingPrice,
                pricings,
                hasPhysicalProduct: presence.hasPP,
                hasDigitalProduct: presence.hasDP,
                hasDigitalService: presence.hasDS,
            };
        });

        return {
            message: 'Storefront retrieved',
            body: {
                store: { storeId: store.storeId, name: store.name },
                items,
                nextToken,
            },
        };
    }

    private async fetchBindingPresence(
        storeId: string,
        storeItemIds: Set<string>,
    ): Promise<Map<string, BindingPresence>> {
        const queryPartition = async (prefix: string): Promise<Array<{ storeItemId: string }>> =>
            (await dynamoQueryAll({
                TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
                KeyConditionExpression: 'storeId = :s AND begins_with(sk, :pfx)',
                ExpressionAttributeValues: { ':s': storeId, ':pfx': prefix },
                ProjectionExpression: 'storeItemId',
            })) as Array<{ storeItemId: string }>;

        const [ppRows, dpRows, dsRows] = await Promise.all([
            queryPartition(SK_PREFIX.OFFERING_PP_BIND),
            queryPartition(SK_PREFIX.OFFERING_DP_BIND),
            queryPartition(SK_PREFIX.OFFERING_DS_BIND),
        ]);

        const map = new Map<string, BindingPresence>();
        const ensure = (id: string): BindingPresence => {
            const existing = map.get(id);
            if (existing) return existing;
            const fresh: BindingPresence = { hasPP: false, hasDP: false, hasDS: false };
            map.set(id, fresh);
            return fresh;
        };
        for (const r of ppRows) if (storeItemIds.has(r.storeItemId)) ensure(r.storeItemId).hasPP = true;
        for (const r of dpRows) if (storeItemIds.has(r.storeItemId)) ensure(r.storeItemId).hasDP = true;
        for (const r of dsRows) if (storeItemIds.has(r.storeItemId)) ensure(r.storeItemId).hasDS = true;
        return map;
    }

    // BatchGet room-config-cards to project the offering's display name + description.
    // Matches the storeV1 convention (cardName → offeringName, used identically in
    // cart/get and storeItem/get).
    private async fetchOfferingMeta(
        offeringIds: string[],
    ): Promise<Map<string, { name: string; description: string }>> {
        const map = new Map<string, { name: string; description: string }>();
        if (offeringIds.length === 0) return map;

        const items = offeringIds.map((id) => ({
            TableName: dbConstants.TABLENAMES.ROOM_CONFIG_CARDS,
            Key: { roomConfigCardId: id },
            ProjectionExpression: 'roomConfigCardId, cardName, description',
        }));
        const res = await batchGetItems(items);
        const rows = (res[dbConstants.TABLENAMES.ROOM_CONFIG_CARDS] ?? []) as Array<RoomConfigCard>;
        for (const row of rows) {
            map.set(row.roomConfigCardId, { name: row.cardName ?? '', description: row.description ?? '' });
        }
        return map;
    }

    private async fetchPricingsPerItem(
        storeItemIds: string[],
        regionId: string | undefined,
    ): Promise<Map<string, PricingRow[]>> {
        const results = await Promise.all(
            storeItemIds.map(async (sid) => {
                const expressionAttributeValues: Record<string, unknown> = {
                    ':p': sid,
                    ':t': PRICING_PARENT_TYPES.STORE_ITEM,
                };
                let filterExpression = 'parentType = :t';
                if (regionId) {
                    expressionAttributeValues[':r'] = regionId;
                    filterExpression = 'parentType = :t AND regionId = :r';
                }
                const rows = (await dynamoQueryAll({
                    TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                    KeyConditionExpression: 'parentId = :p',
                    ExpressionAttributeValues: expressionAttributeValues,
                    FilterExpression: filterExpression,
                })) as PricingRow[];
                return [sid, rows] as const;
            }),
        );
        return new Map(results);
    }

    private computeStartingPrice(pricings: PricingRow[]): { amount: number; currencyCode?: string } | null {
        if (pricings.length === 0) return null;
        let cheapest = pricings[0];
        for (const p of pricings) if (p.amount < cheapest.amount) cheapest = p;
        return { amount: cheapest.amount, currencyCode: cheapest.currencyCode };
    }
}

// Avoid the singleton-leak pattern: the service is stateless, but we want the
// PMS_DB import resolved for tree-shaking / unused-import detection. Keep both
// the class export and the default singleton for parity with sibling modules.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
PMS_DB;

export default new StorefrontService();
