// ============================================================================
// STORE V1 / PAYMENT — Service (webhook handler)
//
// Verifies HMAC signature → routes by event type → applies status flip +
// atomic storeItem qty decrement → side-effects (cart clear, order-room
// creation, staff assignment). Idempotent. Always succeeds at the HTTP
// layer (errors logged + persisted as PAYMENT event rows) so the gateway
// doesn't retry indefinitely on transient backend failures.
// ============================================================================

import { PMS_DB, PMS_UTIL } from '@amurahealth/pms-utils';
import { v4 as uuidv4 } from 'uuid';
import logger from '../../../common/logger';
import dbConstants from '../../../common/db.constants';
import { verifyRazorpaySignature } from './payment.utils';
import { HandleWebhookResult, RazorpayWebhookBody } from './payment.types';
import { OrderRow, OrderLineRow, OrderPaymentEventRow } from '../order/order.types';
import { getOrderById, getOrderByGatewayOrderId, listOrderLines } from '../order/order.utils';
import { SK_META, skOrderPayment, skOrderStatus } from '../common/sk';
import { writeStoreEntityAuditLog } from '../store/store.utils';
import {
    ORDER_ROOM_OFFERING_ID,
    ORDER_STATUSES,
    STORE_AUDIT_ACTIONS,
    STORE_ENTITY_TYPES,
    STORE_ERROR_MESSAGES,
} from '../common/store.constants';
import { buildDecrementStoreItemQtyTxItem } from '../storeItem/storeItem.utils';
import { getCartByKey } from '../cart/cart.utils';
import cartService from '../cart/cart.service';
import offeringService from '../../offerings/services';
import invoiceService from '../invoice/invoice.service';

const PMS_ROOMS_TABLE: string = (dbConstants.TABLENAMES as Record<string, string>).PMS_ROOMS ?? 'pms-rooms';

// `transactWriteNative` isn't on the public PMS_DB type surface but is shipped
// at runtime by @amurahealth/pms-utils. Resolve it once with a typeof guard so
// a missing function fails with a clear, actionable error instead of bubbling
// up as an opaque TypeError that the stock-shortage classifier in
// handleOrderPaid would otherwise have to puzzle out by message text.
type TransactWriteNative = (items: unknown[]) => Promise<void>;
const resolveTransactWriteNative = (): TransactWriteNative => {
    const fn = (PMS_DB as unknown as { transactWriteNative?: TransactWriteNative }).transactWriteNative;
    if (typeof fn !== 'function') {
        throw new Error(
            'PMS_DB.transactWriteNative is not available at runtime — @amurahealth/pms-utils may be outdated or mis-loaded',
        );
    }
    return fn.bind(PMS_DB);
};

class PaymentService {
    public async handleWebhook(rawBody: Buffer | string, signatureHeader?: string): Promise<HandleWebhookResult> {
        const secretParam = await PMS_UTIL.getParameter(dbConstants.PARAMETER_STORE.STORE_V1_RAZORPAY_WEBHOOK_SECRET);
        const secret = secretParam?.Parameter?.Value;
        if (!secret) {
            logger.error('payment.webhook — STORE_V1_RAZORPAY_WEBHOOK_SECRET not set in Parameter Store; rejecting');
            return { handled: false, error: 'STORE_V1_RAZORPAY_WEBHOOK_SECRET missing' };
        }
        if (!signatureHeader || !verifyRazorpaySignature(rawBody, signatureHeader, secret)) {
            logger.warn('payment.webhook — signature verification failed');
            return { handled: false, error: STORE_ERROR_MESSAGES.WEBHOOK_SIGNATURE_INVALID };
        }

        let parsed: RazorpayWebhookBody;
        try {
            parsed = JSON.parse(typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8'));
        } catch (err) {
            logger.error('payment.webhook — JSON parse failed', { err: String(err) });
            return { handled: false, error: 'Invalid JSON body' };
        }

        const event = parsed.event;
        const rawString = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');

        switch (event) {
            case 'order.paid':
            case 'payment.captured':
                return this.handleOrderPaid(parsed, signatureHeader, rawString);
            case 'payment.failed':
                return this.handlePaymentFailed(parsed, signatureHeader, rawString);
            default:
                logger.info('payment.webhook — ignoring event', { event });
                return { handled: false };
        }
    }

    // ------------------------------------------------------------------------

    private async handleOrderPaid(
        body: RazorpayWebhookBody,
        signature: string,
        raw: string,
    ): Promise<HandleWebhookResult> {
        const entity = body.payload?.payment?.entity;
        const gatewayOrderId = entity?.order_id ?? body.payload?.order?.entity?.id;
        const gatewayPaymentId = entity?.id;
        const paymentMethod = entity?.method;
        if (!gatewayOrderId) {
            logger.warn('handleOrderPaid — no gateway order id in payload');
            return { handled: false, error: 'Missing order_id in webhook payload' };
        }

        const order = await getOrderByGatewayOrderId(gatewayOrderId);
        if (!order) {
            logger.warn('handleOrderPaid — order not found', { gatewayOrderId });
            return { handled: false, error: STORE_ERROR_MESSAGES.ORDER_NOT_FOUND };
        }

        // Idempotency / safety guard: only apply order.paid when the order is
        // still PENDING_PAYMENT. Any other state means either:
        //   - PAID: replay of a webhook we've already applied (NOOP)
        //   - FULFILLED / REFUNDED / CANCELLED / FAILED: a late/out-of-order
        //     webhook arriving after the order has moved past PAID — applying
        //     would regress status and double-decrement stock. Audit + NOOP.
        if (order.status !== ORDER_STATUSES.PENDING_PAYMENT) {
            const idempotencyResult: 'NOOP_ALREADY_APPLIED' | 'NOOP_TERMINAL_STATE' =
                order.status === ORDER_STATUSES.PAID ? 'NOOP_ALREADY_APPLIED' : 'NOOP_TERMINAL_STATE';
            await this.writePaymentEvent(order.orderId, {
                event: body.event ?? 'order.paid',
                gatewayPaymentId,
                signature,
                rawPayload: raw,
                idempotencyResult,
                errorMessage:
                    idempotencyResult === 'NOOP_TERMINAL_STATE'
                        ? `Late order.paid ignored — order is in terminal state ${order.status}`
                        : undefined,
            });
            logger.warn('handleOrderPaid — webhook noop', {
                orderId: order.orderId,
                currentStatus: order.status,
                idempotencyResult,
            });
            return { handled: true, orderId: order.orderId, idempotencyResult };
        }

        const lines = await listOrderLines(order.orderId);
        const now = new Date().toISOString();

        // Step 1: try atomic META update + per-LINE storeItem qty decrement.
        const txItems: unknown[] = [
            {
                Update: {
                    TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
                    Key: { orderId: order.orderId, sk: SK_META },
                    UpdateExpression:
                        'SET #s = :paid, paymentStatus = :paidPS, gatewayPaymentId = :gpid, paymentMethod = :pm, updatedOn = :now',
                    ExpressionAttributeNames: { '#s': 'status' },
                    ExpressionAttributeValues: {
                        ':paid': ORDER_STATUSES.PAID,
                        ':paidPS': 'PAID',
                        ':gpid': gatewayPaymentId ?? null,
                        ':pm': paymentMethod ?? null,
                        ':now': now,
                    },
                },
            },
            ...lines.map((line: OrderLineRow) =>
                buildDecrementStoreItemQtyTxItem(order.storeId, line.storeItemId, line.qty),
            ),
        ];

        let atomicOk = false;
        try {
            // transactWriteNative throws on ConditionalCheckFailedException — caught below.
            const transactWriteNative = resolveTransactWriteNative();
            await transactWriteNative(txItems);
            atomicOk = true;
        } catch (err) {
            const msg = String(err);
            // PMS_DB wraps the underlying DDB error; check the message for the
            // signature of a TransactionCanceledException with a conditional
            // check failure (insufficient stock).
            const isStockShortage = /TransactionCanceled|ConditionalCheckFailed/i.test(msg);
            if (!isStockShortage) {
                // Real infra error — log + persist + fail handler.
                logger.error('handleOrderPaid — unexpected TX failure', { orderId: order.orderId, err: msg });
                await this.writePaymentEvent(order.orderId, {
                    event: body.event ?? 'order.paid',
                    gatewayPaymentId,
                    signature,
                    rawPayload: raw,
                    idempotencyResult: 'FAILED',
                    errorMessage: msg,
                });
                return { handled: false, orderId: order.orderId, idempotencyResult: 'FAILED', error: msg };
            }
            // Insufficient stock path: fall through to non-conditional META update.
            logger.warn('handleOrderPaid — insufficient stock, falling back', {
                orderId: order.orderId,
            });
            await this.markPaidWithOutOfStock(order, lines, gatewayPaymentId, now);
        }

        if (atomicOk) {
            // Stamp each LINE with qtyDecremented=true (non-atomic; informational).
            for (const line of lines) {
                await PMS_DB.put({
                    TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
                    Item: { ...line, qtyDecremented: true, lineFulfillmentStatus: 'FULFILLABLE' },
                });
            }
        }

        // STATUS row + main audit (always written, regardless of stock path).
        await PMS_DB.put({
            TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
            Item: {
                orderId: order.orderId,
                sk: skOrderStatus(now),
                status: ORDER_STATUSES.PAID,
                fromStatus: order.status,
                changedBy: 'SYSTEM_WEBHOOK',
                changedOn: now,
            },
        });
        await writeStoreEntityAuditLog({
            storeId: order.orderId,
            entityType: STORE_ENTITY_TYPES.ORDER_STATUS_CHANGE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: 'SYSTEM_WEBHOOK',
            entityId: order.orderId,
            snapshotBefore: order as unknown as Record<string, unknown>,
            snapshotAfter: { ...order, status: ORDER_STATUSES.PAID, paymentStatus: 'PAID' } as Record<string, unknown>,
        });

        await this.writePaymentEvent(order.orderId, {
            event: body.event ?? 'order.paid',
            gatewayPaymentId,
            signature,
            rawPayload: raw,
            idempotencyResult: 'APPLIED',
        });

        // Side-effects: cart clear + order room + invoice. Independent best-effort;
        // never throw upward.
        await this.bestEffortClearCart(order);
        const orderRoomId = await this.bestEffortCreateOrderRoom(order);
        if (orderRoomId) {
            await PMS_DB.put({
                TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
                Item: {
                    ...order,
                    status: ORDER_STATUSES.PAID,
                    paymentStatus: 'PAID',
                    gatewayPaymentId,
                    paymentMethod,
                    orderRoomId,
                    updatedOn: now,
                },
            });
            await this.bestEffortAssignServices(order, orderRoomId);
        }

        // Invoice is the final side-effect. Pass a freshened OrderRow shape so
        // generateForOrder sees PAID + gatewayPaymentId + paymentMethod
        // without re-reading the row.
        await this.bestEffortGenerateInvoice(
            {
                ...order,
                status: ORDER_STATUSES.PAID,
                paymentStatus: 'PAID',
                gatewayPaymentId,
                paymentMethod,
                orderRoomId: orderRoomId ?? order.orderRoomId,
                updatedOn: now,
            },
            lines,
            paymentMethod,
        );

        return { handled: true, orderId: order.orderId, idempotencyResult: 'APPLIED' };
    }

    // ------------------------------------------------------------------------

    private async handlePaymentFailed(
        body: RazorpayWebhookBody,
        signature: string,
        raw: string,
    ): Promise<HandleWebhookResult> {
        const entity = body.payload?.payment?.entity;
        const gatewayOrderId = entity?.order_id;
        if (!gatewayOrderId) {
            return { handled: false, error: 'Missing order_id in webhook payload' };
        }
        const order = await getOrderByGatewayOrderId(gatewayOrderId);
        if (!order) return { handled: false, error: STORE_ERROR_MESSAGES.ORDER_NOT_FOUND };

        // Same safety guard as handleOrderPaid: only mark FAILED from
        // PENDING_PAYMENT. A `payment.failed` arriving after the order has
        // already moved past PENDING_PAYMENT (e.g. PAID then late
        // payment.failed retry from the gateway, or after manual
        // CANCELLED/FULFILLED/REFUNDED) must NOT downgrade the order.
        if (order.status !== ORDER_STATUSES.PENDING_PAYMENT) {
            const idempotencyResult: 'NOOP_ALREADY_APPLIED' | 'NOOP_TERMINAL_STATE' =
                order.status === ORDER_STATUSES.FAILED ? 'NOOP_ALREADY_APPLIED' : 'NOOP_TERMINAL_STATE';
            await this.writePaymentEvent(order.orderId, {
                event: 'payment.failed',
                gatewayPaymentId: entity?.id,
                signature,
                rawPayload: raw,
                idempotencyResult,
                errorMessage:
                    idempotencyResult === 'NOOP_TERMINAL_STATE'
                        ? `Late payment.failed ignored — order is in terminal state ${order.status}`
                        : undefined,
            });
            logger.warn('handlePaymentFailed — webhook noop', {
                orderId: order.orderId,
                currentStatus: order.status,
                idempotencyResult,
            });
            return { handled: true, orderId: order.orderId, idempotencyResult };
        }

        const now = new Date().toISOString();
        const after: OrderRow = {
            ...order,
            status: ORDER_STATUSES.FAILED,
            paymentStatus: 'FAILED',
            updatedOn: now,
            updatedBy: 'SYSTEM_WEBHOOK',
        };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS, Item: after });
        await PMS_DB.put({
            TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
            Item: {
                orderId: order.orderId,
                sk: skOrderStatus(now),
                status: ORDER_STATUSES.FAILED,
                fromStatus: order.status,
                changedBy: 'SYSTEM_WEBHOOK',
                changedOn: now,
            },
        });
        await writeStoreEntityAuditLog({
            storeId: order.orderId,
            entityType: STORE_ENTITY_TYPES.ORDER_STATUS_CHANGE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: 'SYSTEM_WEBHOOK',
            entityId: order.orderId,
            snapshotBefore: order as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });
        await this.writePaymentEvent(order.orderId, {
            event: 'payment.failed',
            gatewayPaymentId: entity?.id,
            signature,
            rawPayload: raw,
            idempotencyResult: 'APPLIED',
        });

        return { handled: true, orderId: order.orderId, idempotencyResult: 'APPLIED' };
    }

    // ------------------------------------------------------------------------
    // Helpers

    private async markPaidWithOutOfStock(
        order: OrderRow,
        lines: OrderLineRow[],
        gatewayPaymentId: string | undefined,
        now: string,
    ): Promise<void> {
        // Non-conditional META update — payment cleared, stock didn't.
        const after: OrderRow = {
            ...order,
            status: ORDER_STATUSES.PAID,
            paymentStatus: 'PAID',
            gatewayPaymentId,
            updatedOn: now,
            updatedBy: 'SYSTEM_WEBHOOK',
        };
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS, Item: after });
        for (const line of lines) {
            await PMS_DB.put({
                TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
                Item: { ...line, qtyDecremented: false, lineFulfillmentStatus: 'OUT_OF_STOCK' },
            });
        }
        await writeStoreEntityAuditLog({
            storeId: order.orderId,
            entityType: STORE_ENTITY_TYPES.ORDER,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: 'SYSTEM_WEBHOOK',
            entityId: order.orderId,
            snapshotBefore: order as unknown as Record<string, unknown>,
            snapshotAfter: { ...after, _note: 'INSUFFICIENT_STOCK_ON_PAYMENT' } as Record<string, unknown>,
        });
    }

    // Final side-effect after a paid order: issue the invoice (DDB row +
    // S3 PDF). Idempotent via invoiceService.generateForOrder's internal
    // pre-check. Failures are logged + audited but never bubble — invoice
    // gen mustn't fail the webhook handler (order is already PAID).
    private async bestEffortGenerateInvoice(
        order: OrderRow,
        lines: OrderLineRow[],
        paymentMethod: string | undefined,
    ): Promise<void> {
        try {
            await invoiceService.generateForOrder(order, lines, paymentMethod);
        } catch (err) {
            logger.error('handleOrderPaid — invoice generation failed', {
                orderId: order.orderId,
                err: String(err),
            });
            await writeStoreEntityAuditLog({
                storeId: order.orderId,
                entityType: STORE_ENTITY_TYPES.ORDER,
                actionType: STORE_AUDIT_ACTIONS.UPDATE,
                changedBy: 'SYSTEM_WEBHOOK',
                entityId: order.orderId,
                snapshotAfter: { _failure: 'INVOICE_GENERATION_FAILED', error: String(err) },
            });
        }
    }

    private async bestEffortClearCart(order: OrderRow): Promise<void> {
        if (!order.cartId) return;
        try {
            // Look up by cartId (not findOpenCart) — findOpenCart now filters
            // status=OPEN, but we want to convert the exact cart this order
            // came from even if a parallel webhook already started moving it.
            const cart = await getCartByKey(order.cartId);
            if (cart && cart.status === 'OPEN') {
                await cartService.convertCart(cart, order.orderId, 'SYSTEM_WEBHOOK');
            }
        } catch (err) {
            logger.error('handleOrderPaid — cart convert failed', { orderId: order.orderId, err: String(err) });
            await writeStoreEntityAuditLog({
                storeId: order.orderId,
                entityType: STORE_ENTITY_TYPES.ORDER,
                actionType: STORE_AUDIT_ACTIONS.UPDATE,
                changedBy: 'SYSTEM_WEBHOOK',
                entityId: order.orderId,
                snapshotAfter: { _failure: 'CART_CONVERT_FAILED_AFTER_PAYMENT', error: String(err) },
            });
        }
    }

    private async bestEffortCreateOrderRoom(order: OrderRow): Promise<string | null> {
        const now = new Date().toISOString();
        // Match chat-service shape: part_key=orderId, sort_key=patientId.
        const roomRecord: Record<string, unknown> = {
            part_key: order.orderId,
            sort_key: order.patientId,
            userId: order.patientId,
            offeringId: ORDER_ROOM_OFFERING_ID,
            offeringName: ORDER_ROOM_OFFERING_ID,
            subOfferingId: '',
            subOfferingName: '',
            status: 'active',
            createdBy: 'SYSTEM',
            createdOn: now,
            updatedAt: now,
        };
        try {
            await PMS_DB.put({ TableName: PMS_ROOMS_TABLE, Item: roomRecord });
            return order.orderId; // chat-service treats the orderId itself as the roomId
        } catch (err) {
            logger.error('handleOrderPaid — order room creation failed', {
                orderId: order.orderId,
                err: String(err),
            });
            await writeStoreEntityAuditLog({
                storeId: order.orderId,
                entityType: STORE_ENTITY_TYPES.ORDER_ROOM,
                actionType: STORE_AUDIT_ACTIONS.CREATE,
                changedBy: 'SYSTEM_WEBHOOK',
                entityId: order.orderId,
                snapshotAfter: { _failure: 'ORDER_ROOM_CREATE_FAILED', error: String(err) },
            });
            return null;
        }
    }

    private async bestEffortAssignServices(order: OrderRow, orderRoomId: string): Promise<void> {
        try {
            // Use the FULL offerings.assignOffering flow rather than the
            // lower-level assignOfferingServices. The full flow:
            //   - validates the offering ({StoreOrder, tenantId}) is active
            //   - skips room creation (we passed roomId) but calls
            //     updateRoomStatus to set status=active
            //   - runs assignOfferingServices for the offering's configured
            //     services (assigning staff to the room)
            //   - **writes the patient's visibility row to pms-user-rooms-v2**
            //     when the offering has assignBasicUser=true (StoreOrder
            //     does, by convention) — this is what makes the room show
            //     up in the patient's "my list" FE view.
            // The earlier bare assignOfferingServices call was a no-op for
            // empty services arrays and skipped all of this, so the room
            // existed in pms-rooms but never appeared in the FE.
            await (offeringService.assignOffering as unknown as (req: Record<string, unknown>) => Promise<unknown>)({
                roomId: orderRoomId,
                parentRoomId: order.patientId,
                userId: order.patientId,
                offeringId: ORDER_ROOM_OFFERING_ID,
                tenantId: order.tenantId,
                createdBy: 'SYSTEM',
                type: 'order',
            });
        } catch (err) {
            logger.error('handleOrderPaid — offeringService.assignOffering failed', {
                orderId: order.orderId,
                err: String(err),
            });
            await writeStoreEntityAuditLog({
                storeId: order.orderId,
                entityType: STORE_ENTITY_TYPES.ORDER_ROOM,
                actionType: STORE_AUDIT_ACTIONS.UPDATE,
                changedBy: 'SYSTEM_WEBHOOK',
                entityId: orderRoomId,
                snapshotAfter: { _failure: 'ORDER_ROOM_ASSIGN_FAILED', error: String(err) },
            });
        }
    }

    private async writePaymentEvent(
        orderId: string,
        ev: Omit<OrderPaymentEventRow, 'orderId' | 'sk' | 'processedOn'>,
    ): Promise<void> {
        const processedOn = new Date().toISOString();
        const row: OrderPaymentEventRow = {
            orderId,
            sk: skOrderPayment(processedOn) + '#' + uuidv4(), // include uuid to avoid collisions
            processedOn,
            ...ev,
        };
        try {
            await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS, Item: row });
        } catch (err) {
            logger.error('writePaymentEvent — failed', { orderId, err: String(err) });
        }
    }
}

export default new PaymentService();
