// ============================================================================
// STORE V1 / CART — Service
//
// Open carts are keyed by (storeId, patientId) via the storeId-patientId-index
// GSI. The cart row + line rows + audit rows all share PK=cartId so the entire
// cart state fetches in a single Query.
//
// Pricing is read live at `get` — no snapshot in the cart. Snapshot happens
// only at order/create (separate service).
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CartRow,
    CartLineRow,
    CartLineResponse,
    CartResponseBody,
    GetCartRequest,
    UpsertCartItemsRequest,
    RemoveCartItemsRequest,
    ClearCartRequest,
    BasicResponse,
} from './cart.types';
import { getCartByKey, findOpenCart, listLines, getLineByKey, computeItemCount } from './cart.utils';
import { SK_META, skCartLine } from '../common/sk';
import { findCurrentDefaultStore, getStoreById, writeStoreEntityAuditLog } from '../store/store.utils';
import { getStoreItemById } from '../storeItem/storeItem.utils';
import { getRoomConfigCard } from '../common/roomConfig.util';
import { PricingRow } from '../pricing/pricing.types';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';
import { StoreRow } from '../store/store.types';

// Cap the number of in-flight pricing queries when cart/get fans out per
// line. With ~10ms per query, 8 parallel still gives us sub-50ms total for
// a 50-line cart, while preventing a cold-cache thundering herd against
// DynamoDB.
const CART_GET_PRICING_CONCURRENCY = 8;

class CartService {
    // ------------------------------------------------------------------------
    // GET — resolve store, find open cart, inline live pricing per line.

    public async get(data: GetCartRequest): Promise<BasicResponse<CartResponseBody>> {
        const store = await this.resolveStore(data.tenantId, data.storeId);
        if (!store) {
            // Tenant has no default store and no explicit storeId. Return
            // empty cart shell so the FE can still render.
            return {
                message: 'Cart retrieved',
                body: { cart: null, store: null, items: [] },
            };
        }

        const cart = await findOpenCart(store.storeId, data.patientId);
        if (!cart) {
            return {
                message: 'Cart retrieved',
                body: { cart: null, store: { storeId: store.storeId, name: store.name }, items: [] },
            };
        }

        const lines = await listLines(cart.cartId);

        // Per-line enrichment: live pricing + offering name/description.
        // Deduped storeItem and roomConfigCard lookups — typical carts have 1
        // line per storeItem so dedupe is mostly a guard. All enrichments are
        // best-effort: a deleted storeItem / offering leaves those fields
        // undefined (orphan line) rather than failing the whole cart/get.
        const uniqueStoreItemIds = [...new Set(lines.map((l) => l.storeItemId))];
        const storeItems = await Promise.all(uniqueStoreItemIds.map((id) => getStoreItemById(id).catch(() => null)));
        const offeringIdByStoreItem = new Map<string, string>();
        const uniqueOfferingIds = new Set<string>();
        storeItems.forEach((si, i) => {
            if (si?.offeringId) {
                offeringIdByStoreItem.set(uniqueStoreItemIds[i], si.offeringId);
                uniqueOfferingIds.add(si.offeringId);
            }
        });
        const offeringInfo = new Map<string, { offeringName?: string; offeringDescription?: string }>();
        await Promise.all(
            Array.from(uniqueOfferingIds).map(async (offId) => {
                const card = await getRoomConfigCard(offId).catch(() => null);
                if (card) {
                    offeringInfo.set(offId, {
                        offeringName: card.cardName,
                        offeringDescription: card.description,
                    });
                }
            }),
        );

        // Batched pricing fetch: one query per unique storeItemId, capped
        // concurrency. The previous version routed through pricingService.list
        // per line, which re-ran getStoreItemById inside verifyParentForTenant
        // — we already validated tenancy above via getStoreItemById +
        // offeringIdByStoreItem, so we skip that hop and query the table
        // directly. CartLineResponse.pricings only needs the narrow projection,
        // so no region enrichment is needed here either.
        const pricingsByStoreItem = await this.fetchLivePricingsBatched(uniqueStoreItemIds);

        const items: CartLineResponse[] = lines.map((line) => {
            const offeringId = offeringIdByStoreItem.get(line.storeItemId);
            const info = offeringId ? offeringInfo.get(offeringId) : undefined;
            return {
                ...line,
                offeringId,
                offeringName: info?.offeringName,
                offeringDescription: info?.offeringDescription,
                pricings: pricingsByStoreItem.get(line.storeItemId) ?? [],
            };
        });

        return {
            message: 'Cart retrieved',
            body: { cart, store: { storeId: store.storeId, name: store.name }, items },
        };
    }

    // ------------------------------------------------------------------------
    // UPSERT — merge by storeItemId unless replaceQty:true. Auto-create cart.

    public async upsertItems(
        data: UpsertCartItemsRequest,
    ): Promise<BasicResponse<{ cartId: string; itemCount: number; lineCount: number }>> {
        const store = await this.requireStore(data.tenantId, data.storeId);

        // Validate every storeItem exists + belongs to this store/tenant
        // before any write. Cheaper than mid-batch rollback.
        for (const it of data.items) {
            const si = await getStoreItemById(it.storeItemId);
            if (!si || si.tenantId !== data.tenantId || si.storeId !== store.storeId) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_ITEM_NOT_FOUND);
            }
        }

        let cart = await findOpenCart(store.storeId, data.patientId);
        const now = new Date().toISOString();
        if (!cart) {
            cart = {
                cartId: uuidv4(),
                sk: SK_META,
                storeId: store.storeId,
                patientId: data.patientId,
                tenantId: data.tenantId,
                status: 'OPEN',
                itemCount: 0,
                createdBy: data.userId,
                createdOn: now,
            };
            await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CARTS, Item: cart });
            await writeStoreEntityAuditLog({
                storeId: cart.cartId,
                entityType: STORE_ENTITY_TYPES.CART,
                actionType: STORE_AUDIT_ACTIONS.CREATE,
                changedBy: data.userId,
                snapshotAfter: cart as unknown as Record<string, unknown>,
            });
        }

        // Map existing lines by storeItemId for merge / replace decisions.
        const existingLines = await listLines(cart.cartId);
        const byStoreItem = new Map<string, CartLineRow>(existingLines.map((l) => [l.storeItemId, l]));

        for (const item of data.items) {
            const existing = byStoreItem.get(item.storeItemId);
            if (existing) {
                const newQty = item.replaceQty ? item.qty : existing.qty + item.qty;
                const after: CartLineRow = { ...existing, qty: newQty, updatedBy: data.userId, updatedOn: now };
                await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CARTS, Item: after });
                await writeStoreEntityAuditLog({
                    storeId: cart.cartId,
                    entityType: STORE_ENTITY_TYPES.CART_LINE,
                    actionType: STORE_AUDIT_ACTIONS.UPDATE,
                    changedBy: data.userId,
                    entityId: existing.lineId,
                    snapshotBefore: existing as unknown as Record<string, unknown>,
                    snapshotAfter: after as unknown as Record<string, unknown>,
                });
                byStoreItem.set(item.storeItemId, after);
            } else {
                const lineId = uuidv4();
                const newLine: CartLineRow = {
                    cartId: cart.cartId,
                    sk: skCartLine(lineId),
                    lineId,
                    storeItemId: item.storeItemId,
                    qty: item.qty,
                    createdBy: data.userId,
                    createdOn: now,
                };
                await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CARTS, Item: newLine });
                await writeStoreEntityAuditLog({
                    storeId: cart.cartId,
                    entityType: STORE_ENTITY_TYPES.CART_LINE,
                    actionType: STORE_AUDIT_ACTIONS.CREATE,
                    changedBy: data.userId,
                    entityId: lineId,
                    snapshotAfter: newLine as unknown as Record<string, unknown>,
                });
                byStoreItem.set(item.storeItemId, newLine);
            }
        }

        const allLines = Array.from(byStoreItem.values());
        const itemCount = computeItemCount(allLines);
        await this.updateCartItemCount(cart, itemCount, data.userId);

        return {
            message: 'Cart items upserted',
            body: { cartId: cart.cartId, itemCount, lineCount: allLines.length },
        };
    }

    // ------------------------------------------------------------------------
    // REMOVE — silent for missing storeItemIds (matches chat-service).

    public async removeItems(
        data: RemoveCartItemsRequest,
    ): Promise<BasicResponse<{ cartId: string | null; removed: number; itemCount: number }>> {
        const store = await this.requireStore(data.tenantId, data.storeId);
        const cart = await findOpenCart(store.storeId, data.patientId);
        if (!cart) {
            return { message: 'Cart not found', body: { cartId: null, removed: 0, itemCount: 0 } };
        }

        const existingLines = await listLines(cart.cartId);
        const targets = existingLines.filter((l) => data.storeItemIds.includes(l.storeItemId));
        for (const line of targets) {
            await writeStoreEntityAuditLog({
                storeId: cart.cartId,
                entityType: STORE_ENTITY_TYPES.CART_LINE,
                actionType: STORE_AUDIT_ACTIONS.DELETE,
                changedBy: data.userId,
                entityId: line.lineId,
                snapshotBefore: line as unknown as Record<string, unknown>,
            });
            await PMS_DB.delete({
                TableName: dbConstants.TABLENAMES.STORE_V1_CARTS,
                Key: { cartId: cart.cartId, sk: line.sk },
            });
        }

        const remaining = existingLines.filter((l) => !data.storeItemIds.includes(l.storeItemId));
        const itemCount = computeItemCount(remaining);
        await this.updateCartItemCount(cart, itemCount, data.userId);

        return { message: 'Cart items removed', body: { cartId: cart.cartId, removed: targets.length, itemCount } };
    }

    // ------------------------------------------------------------------------
    // CLEAR — drop all LINE rows, keep META.

    public async clear(data: ClearCartRequest): Promise<BasicResponse<{ cartId: string | null; cleared: number }>> {
        const store = await this.requireStore(data.tenantId, data.storeId);
        const cart = await findOpenCart(store.storeId, data.patientId);
        if (!cart) {
            return { message: 'Cart not found', body: { cartId: null, cleared: 0 } };
        }

        await this.clearAllLines(cart, data.userId);
        return { message: 'Cart cleared', body: { cartId: cart.cartId, cleared: cart.itemCount } };
    }

    // ------------------------------------------------------------------------
    // Internal: shared by clear() and the webhook handler in payment.service.
    // Drops every LINE row and zeroes itemCount. Best-effort: caller may want
    // to swallow failure (e.g. webhook handler) since cart-clear is not
    // recoverable into a rollback.

    public async clearAllLines(cart: CartRow, changedBy: string): Promise<number> {
        const lines = await listLines(cart.cartId);
        for (const line of lines) {
            await writeStoreEntityAuditLog({
                storeId: cart.cartId,
                entityType: STORE_ENTITY_TYPES.CART_LINE,
                actionType: STORE_AUDIT_ACTIONS.DELETE,
                changedBy,
                entityId: line.lineId,
                snapshotBefore: line as unknown as Record<string, unknown>,
            });
            await PMS_DB.delete({
                TableName: dbConstants.TABLENAMES.STORE_V1_CARTS,
                Key: { cartId: cart.cartId, sk: line.sk },
            });
        }
        await this.updateCartItemCount(cart, 0, changedBy);
        return lines.length;
    }

    // ------------------------------------------------------------------------
    // CONVERT — terminal version of clearAllLines used by the payment webhook
    // after a CART-source order is marked PAID. Drops every LINE row, zeroes
    // itemCount, AND flips the META status to CONVERTED (with convertedOn +
    // convertedOrderId stamps). After this runs, findOpenCart's status=OPEN
    // filter excludes the cart — the next add-to-cart for the same
    // (storeId, patientId) creates a fresh cart. Manual /cart/clear keeps
    // status=OPEN so users can re-fill the same cart.

    public async convertCart(cart: CartRow, orderId: string, changedBy: string): Promise<number> {
        const cleared = await this.clearAllLines(cart, changedBy);
        const now = new Date().toISOString();
        const after: CartRow = {
            ...cart,
            status: 'CONVERTED',
            itemCount: 0,
            convertedOn: now,
            convertedOrderId: orderId,
            updatedBy: changedBy,
            updatedOn: now,
        };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CARTS, Item: after });
        return cleared;
    }

    // ------------------------------------------------------------------------
    // Internal helpers

    private async resolveStore(tenantId: string, storeId?: string): Promise<StoreRow | null> {
        if (storeId) {
            const s = await getStoreById(storeId);
            if (!s || s.tenantId !== tenantId) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
            }
            return s;
        }
        return findCurrentDefaultStore(tenantId);
    }

    private async requireStore(tenantId: string, storeId?: string): Promise<StoreRow> {
        const store = await this.resolveStore(tenantId, storeId);
        if (!store) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        }
        return store;
    }

    private async updateCartItemCount(cart: CartRow, itemCount: number, changedBy: string): Promise<void> {
        const now = new Date().toISOString();
        const after: CartRow = { ...cart, itemCount, updatedBy: changedBy, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_CARTS, Item: after });
    }

    // Batched pricing fetch for cart/get. One DDB Query per unique
    // storeItemId (parentId is the PricingRow PK so we can't combine across
    // parents in a single Query), capped by CART_GET_PRICING_CONCURRENCY to
    // avoid hammering the table on a cold cache. Each failure is isolated
    // and best-effort: a broken storeItem leaves that key's pricings empty
    // but doesn't poison the rest of the cart.
    private async fetchLivePricingsBatched(storeItemIds: string[]): Promise<Map<string, CartLineResponse['pricings']>> {
        const out = new Map<string, CartLineResponse['pricings']>();
        for (let i = 0; i < storeItemIds.length; i += CART_GET_PRICING_CONCURRENCY) {
            const chunk = storeItemIds.slice(i, i + CART_GET_PRICING_CONCURRENCY);
            await Promise.all(
                chunk.map(async (sid) => {
                    try {
                        const res = (await PMS_DB.query({
                            TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                            KeyConditionExpression: 'parentId = :p',
                            ExpressionAttributeValues: { ':p': sid },
                        })) as unknown as { Items?: PricingRow[] };
                        const rows: PricingRow[] = res?.Items ?? [];
                        out.set(
                            sid,
                            rows.map((p) => ({
                                pricingId: p.pricingId,
                                regionId: p.regionId,
                                amount: p.amount,
                                taxPercent: p.taxPercent,
                                currencyCode: p.currencyCode,
                            })),
                        );
                    } catch (err) {
                        logger.warn('cart.fetchLivePricingsBatched — skipped due to error', {
                            storeItemId: sid,
                            err: String(err),
                        });
                        out.set(sid, []);
                    }
                }),
            );
        }
        return out;
    }
}

export default new CartService();
