// ============================================================================
// STORE V1 / ORDER — Service
//
// Order create:
//   1. Validate source mode (CART vs DIRECT_BUY).
//   2. Resolve store (explicit or tenant default).
//   3. Fetch + validate lines (cart lines OR a single direct-buy line).
//   4. Per-line: read live pricing for (storeItem, region) → lock price/tax/currency.
//   5. Create gateway payment intent.
//   6. Persist META + LINE rows (cart NOT cleared — that happens at webhook).
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    OrderRow,
    OrderLineRow,
    OrderLineSnapshot,
    CreateOrderRequest,
    CreateOrderResponseBody,
    ListOrdersRequest,
    GetOrderRequest,
    GetOrderResponseBody,
    OrderSummaryResponseBody,
    UpdateOrderStatusRequest,
    BasicResponse,
} from './order.types';
import {
    getOrderById,
    listOrderLines,
    listOrderStatusHistory,
    listOrderPaymentEvents,
    assertValidTransition,
} from './order.utils';
import { SK_META, skOrderLine, skOrderStatus } from '../common/sk';
import { findCurrentDefaultStore, getStoreById, writeStoreEntityAuditLog } from '../store/store.utils';
import { getStoreItemById } from '../storeItem/storeItem.utils';
import { getRegionById } from '../region/region.utils';
import offeringService from '../offering/offering.service';
import { findOpenCart, listLines as listCartLines } from '../cart/cart.utils';
import pricingService from '../pricing/pricing.service';
import {
    ORDER_SOURCES,
    ORDER_STATUSES,
    PAYMENT_GATEWAYS,
    PRICING_PARENT_TYPES,
    STORE_AUDIT_ACTIONS,
    STORE_ENTITY_TYPES,
    STORE_ERROR_MESSAGES,
} from '../common/store.constants';
import razorpayGateway from '../payment/gateway/razorpay.gateway';
import { StoreRow } from '../store/store.types';
import { CartLineRow } from '../cart/cart.types';

const DEFAULT_LIST_LIMIT = 50;

interface PreparedLine {
    storeItemId: string;
    qty: number;
    unitPriceLocked: number;
    taxPercentLocked: number;
    currencyLocked: string;
}

class OrderService {
    // ------------------------------------------------------------------------
    // CREATE — locks prices, calls gateway, persists META + LINE rows.
    // Does NOT clear the cart (that happens on webhook success).

    public async create(data: CreateOrderRequest): Promise<BasicResponse<CreateOrderResponseBody>> {
        const store = await this.requireStore(data.tenantId, data.storeId);
        const source = data.cartId ? ORDER_SOURCES.CART : ORDER_SOURCES.DIRECT_BUY;

        // Step 1: collect bare lines (storeItemId + qty) from cart or direct-buy.
        const sourceLines = await this.collectSourceLines(data, store);

        // Step 2: lock prices per line by reading live pricing for (storeItem, region).
        const prepared: PreparedLine[] = await Promise.all(
            sourceLines.map(async (sl) => this.lockLinePrice(data.tenantId, data.regionId, sl, data.currencyCode)),
        );

        // Step 3: compute totals.
        const subtotal = prepared.reduce((s, l) => s + l.unitPriceLocked * l.qty, 0);
        const taxAmount = prepared.reduce(
            (s, l) => s + Math.round((l.unitPriceLocked * l.qty * l.taxPercentLocked) / 100),
            0,
        );
        const total = subtotal + taxAmount;
        const currencyCode = data.currencyCode ?? prepared[0]?.currencyLocked ?? 'INR';

        // Step 4: create gateway intent BEFORE persisting (chat-service order).
        // If gateway fails we'd rather have no order row than an orphan PENDING_PAYMENT.
        const orderId = uuidv4();
        let gatewayIntent: { gatewayOrderId: string; gatewayKey: string };
        try {
            gatewayIntent = await razorpayGateway.createOrderIntent({
                amount: total,
                currency: currencyCode,
                receipt: orderId,
            });
        } catch (err) {
            logger.error('order.create — gateway intent failed', { orderId, err: String(err) });
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.GATEWAY_INTENT_FAILED);
        }

        // Step 4b: snapshot store + region names + per-line offering tree.
        // These are written ONCE into the order rows and never touched
        // after — /order/summary serves entirely from this snapshot so
        // renames/deletes of master rows don't mutate historical orders.
        const region = await getRegionById(data.regionId).catch(() => null);

        // Snapshot the offering tree once per unique storeItemId (dedupe).
        const lineSnapshotByStoreItemId = await this.buildLineSnapshots(prepared, data.tenantId);

        const now = new Date().toISOString();
        const orderRow: OrderRow = {
            orderId,
            sk: SK_META,
            storeId: store.storeId,
            patientId: data.patientId,
            tenantId: data.tenantId,
            source,
            cartId: data.cartId,
            status: ORDER_STATUSES.PENDING_PAYMENT,
            paymentStatus: 'CREATED',
            currencyCode,
            regionId: data.regionId,
            subtotal,
            taxAmount,
            total,
            gatewayProvider: PAYMENT_GATEWAYS.RAZORPAY,
            gatewayOrderId: gatewayIntent.gatewayOrderId,
            storeNameSnapshot: store.name,
            regionNameSnapshot: region?.name,
            createdBy: data.userId,
            createdOn: now,
        };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS, Item: orderRow });

        // Step 5: persist LINE rows (with snapshot stamped onto each).
        const lineRows: OrderLineRow[] = prepared.map((p) => {
            const lineId = uuidv4();
            const lineSubtotal = p.unitPriceLocked * p.qty;
            const lineTax = Math.round((lineSubtotal * p.taxPercentLocked) / 100);
            const row: OrderLineRow = {
                orderId,
                sk: skOrderLine(lineId),
                lineId,
                storeItemId: p.storeItemId,
                qty: p.qty,
                unitPriceLocked: p.unitPriceLocked,
                taxPercentLocked: p.taxPercentLocked,
                currencyLocked: p.currencyLocked,
                lineSubtotal,
                lineTax,
                lineTotal: lineSubtotal + lineTax,
                createdBy: data.userId,
                createdOn: now,
            };
            const snapshot = lineSnapshotByStoreItemId.get(p.storeItemId);
            if (snapshot) row.snapshot = snapshot;
            return row;
        });
        for (const line of lineRows) {
            await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS, Item: line });
        }

        await writeStoreEntityAuditLog({
            storeId: orderId,
            entityType: STORE_ENTITY_TYPES.ORDER,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            entityId: orderId,
            snapshotAfter: orderRow as unknown as Record<string, unknown>,
        });

        return {
            message: 'Order created',
            body: {
                orderId,
                source,
                status: orderRow.status,
                currencyCode,
                subtotal,
                taxAmount,
                total,
                gatewayProvider: PAYMENT_GATEWAYS.RAZORPAY,
                gatewayOrderId: gatewayIntent.gatewayOrderId,
                gatewayKey: gatewayIntent.gatewayKey,
                lines: lineRows.map((l) => ({
                    lineId: l.lineId,
                    storeItemId: l.storeItemId,
                    qty: l.qty,
                    unitPriceLocked: l.unitPriceLocked,
                    taxPercentLocked: l.taxPercentLocked,
                    currencyLocked: l.currencyLocked,
                    lineTotal: l.lineTotal,
                })),
            },
        };
    }

    // ------------------------------------------------------------------------
    // LIST — patient's orders newest-first via patientId-createdOn-index.

    public async list(data: ListOrdersRequest): Promise<BasicResponse<{ items: OrderRow[]; nextToken?: string }>> {
        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_ORDER_PATIENT_CREATEDON_INDEX,
            KeyConditionExpression: 'patientId = :p',
            ExpressionAttributeValues: { ':p': data.patientId },
            Limit: data.limit ?? DEFAULT_LIST_LIMIT,
            ScanIndexForward: false, // newest-first
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: OrderRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items = (res?.Items ?? (Array.isArray(res) ? (res as unknown as OrderRow[]) : [])).filter(
            // PMS_DB.query auto-recurses; tenant filter is in-memory.
            (o) => o.tenantId === data.tenantId,
        );
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Orders listed', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------
    // GET — full denormalised tree.

    public async get(data: GetOrderRequest): Promise<BasicResponse<GetOrderResponseBody>> {
        const order = await getOrderById(data.orderId);
        if (!order || order.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.ORDER_NOT_FOUND);
        }
        const [lines, statusHistory, paymentEvents] = await Promise.all([
            listOrderLines(data.orderId),
            listOrderStatusHistory(data.orderId),
            listOrderPaymentEvents(data.orderId),
        ]);
        return { message: 'Order retrieved', body: { order, lines, statusHistory, paymentEvents } };
    }

    // ------------------------------------------------------------------------
    // SUMMARY — pure snapshot read.
    //
    // ZERO live cross-table lookups. Everything in the response was frozen
    // at order-create time and read from a single partition
    // (store-v1-orders, PK=orderId). Names of stores / regions / products /
    // offerings reflect what was true the moment the order was placed —
    // safe for audit, refunds, dispute review.
    //
    // FE needs current store/region/storeItem/room state? Call
    // /storeV1/store/get, /storeV1/region/list, /storeV1/storeItem/get,
    // /pms-rooms-* directly — those are one call away.

    public async summary(data: GetOrderRequest): Promise<BasicResponse<OrderSummaryResponseBody>> {
        const order = await getOrderById(data.orderId);
        if (!order || order.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.ORDER_NOT_FOUND);
        }
        const [lines, statusHistory, paymentEvents] = await Promise.all([
            listOrderLines(data.orderId),
            listOrderStatusHistory(data.orderId),
            listOrderPaymentEvents(data.orderId),
        ]);
        return {
            message: 'Order summary retrieved',
            body: { order, lines, statusHistory, paymentEvents },
        };
    }

    // Build a per-storeItemId map of OrderLineSnapshot blobs from the
    // currently-live offering tree + storeItem stock. Called once at
    // order/create; result is stamped onto each LINE row and never read
    // again from live sources.
    private async buildLineSnapshots(
        prepared: PreparedLine[],
        tenantId: string,
    ): Promise<Map<string, OrderLineSnapshot>> {
        const result = new Map<string, OrderLineSnapshot>();
        const uniqueStoreItemIds = Array.from(new Set(prepared.map((p) => p.storeItemId)));

        // Dedupe storeItem + offering fetches. A typical cart has each
        // storeItem only once, but the dedupe keeps the call count linear
        // even when a future change adds same-storeItem multi-line carts.
        const storeItems = await Promise.all(
            uniqueStoreItemIds.map(async (siId) => {
                try {
                    return await getStoreItemById(siId);
                } catch (err) {
                    logger.warn('order.buildLineSnapshots — getStoreItemById failed', { siId, err: String(err) });
                    return null;
                }
            }),
        );

        const offeringByStoreItemId = new Map<string, string>();
        const uniqueOfferingIds = new Set<string>();
        storeItems.forEach((si, idx) => {
            if (si) {
                offeringByStoreItemId.set(uniqueStoreItemIds[idx], si.offeringId);
                uniqueOfferingIds.add(si.offeringId);
            }
        });

        const offeringMap = new Map<string, Awaited<ReturnType<typeof offeringService.get>> | null>();
        await Promise.all(
            Array.from(uniqueOfferingIds).map(async (offId) => {
                try {
                    offeringMap.set(offId, await offeringService.get({ offeringId: offId, tenantId }));
                } catch (err) {
                    logger.warn('order.buildLineSnapshots — offering.get failed', { offId, err: String(err) });
                    offeringMap.set(offId, null);
                }
            }),
        );

        uniqueStoreItemIds.forEach((siId, idx) => {
            const si = storeItems[idx];
            if (!si) return; // orphan storeItem — leave snapshot undefined
            const offeringId = si.offeringId;
            const off = offeringMap.get(offeringId);
            if (!off?.body) return;
            const o = off.body;
            const snapshot: OrderLineSnapshot = {
                offeringId,
                offeringName: o.offering.offeringName,
                offeringDescription: o.offering.description,
                storeItemSnapshot: {
                    storeItemId: si.storeItemId,
                    qtyAtOrderTime: si.qty,
                },
                services: (o.services ?? []).map((s: Record<string, unknown>) => ({
                    serviceId: String(s.serviceId ?? s.id ?? ''),
                    serviceName:
                        typeof s.serviceName === 'string'
                            ? s.serviceName
                            : typeof s.name === 'string'
                              ? s.name
                              : undefined,
                })),
                physicalProducts: (o.physicalProducts ?? []).map((b) => ({
                    bindingId: b.bindingId,
                    physicalProductId: b.physicalProductId,
                    title: (b as { title?: string }).title ?? '',
                    qty: b.qty,
                })),
                digitalProducts: (o.digitalProducts ?? []).map((b) => ({
                    bindingId: b.bindingId,
                    digitalProductId: b.digitalProductId,
                    title: (b as { title?: string }).title ?? '',
                    qty: b.qty,
                })),
                digitalServices: (o.digitalServices ?? []).map((b) => ({
                    bindingId: b.bindingId,
                    digitalServiceId: b.digitalServiceId,
                    title: (b as { title?: string }).title ?? '',
                })),
            };
            result.set(siId, snapshot);
        });

        return result;
    }

    // ------------------------------------------------------------------------
    // UPDATE STATUS — manual transitions only (CANCELLED / FULFILLED / REFUNDED).
    // PAID and FAILED are webhook-only and rejected here.

    public async updateStatus(
        data: UpdateOrderStatusRequest,
    ): Promise<BasicResponse<{ orderId: string; status: string }>> {
        const order = await getOrderById(data.orderId);
        if (!order || order.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.ORDER_NOT_FOUND);
        }
        assertValidTransition(order.status, data.status, false);

        const now = new Date().toISOString();
        const after: OrderRow = { ...order, status: data.status, updatedBy: data.userId, updatedOn: now };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS, Item: after });

        await PMS_DB.put({
            TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
            Item: {
                orderId: order.orderId,
                sk: skOrderStatus(now),
                status: data.status,
                fromStatus: order.status,
                changedBy: data.userId,
                changedOn: now,
            },
        });

        await writeStoreEntityAuditLog({
            storeId: order.orderId,
            entityType: STORE_ENTITY_TYPES.ORDER_STATUS_CHANGE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            entityId: order.orderId,
            snapshotBefore: order as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        return { message: 'Order status updated', body: { orderId: order.orderId, status: data.status } };
    }

    // ------------------------------------------------------------------------
    // Internal helpers

    private async requireStore(tenantId: string, storeId?: string): Promise<StoreRow> {
        if (storeId) {
            const s = await getStoreById(storeId);
            if (!s || s.tenantId !== tenantId) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
            }
            return s;
        }
        const def = await findCurrentDefaultStore(tenantId);
        if (!def) throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_NOT_FOUND);
        return def;
    }

    private async collectSourceLines(
        data: CreateOrderRequest,
        store: StoreRow,
    ): Promise<Array<{ storeItemId: string; qty: number }>> {
        if (data.cartId) {
            const lines = await listCartLines(data.cartId);
            if (!lines.length) throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.CART_EMPTY);
            // Sanity check: the cart's owning store matches the order's store.
            const cart = await findOpenCart(store.storeId, data.patientId);
            if (!cart || cart.cartId !== data.cartId) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.CART_NOT_FOUND);
            }
            return lines.map((l: CartLineRow) => ({ storeItemId: l.storeItemId, qty: l.qty }));
        }

        // Direct-buy mode. Schema guarantees storeItemId + qty are set.
        const storeItemId = data.storeItemId as string;
        const qty = data.qty as number;
        const si = await getStoreItemById(storeItemId);
        if (!si || si.tenantId !== data.tenantId || si.storeId !== store.storeId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.STORE_ITEM_NOT_FOUND);
        }
        return [{ storeItemId, qty }];
    }

    private async lockLinePrice(
        tenantId: string,
        regionId: string,
        sl: { storeItemId: string; qty: number },
        callerCurrency?: string,
    ): Promise<PreparedLine> {
        const res = await pricingService.list({
            tenantId,
            parentType: PRICING_PARENT_TYPES.STORE_ITEM,
            parentId: sl.storeItemId,
            regionId,
        });
        const row = res.body.items?.[0];
        if (!row || typeof row.amount !== 'number') {
            // No pricing for (storeItem, region) → treat as PRICING_NOT_FOUND.
            throw new NotFoundError(STORE_ERROR_MESSAGES.PRICING_NOT_FOUND);
        }
        return {
            storeItemId: sl.storeItemId,
            qty: sl.qty,
            unitPriceLocked: row.amount,
            taxPercentLocked: row.taxPercent ?? 0,
            currencyLocked: row.currencyCode ?? callerCurrency ?? 'INR',
        };
    }
}

export default new OrderService();
