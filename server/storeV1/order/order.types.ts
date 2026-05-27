// ============================================================================
// STORE V1 / ORDER — Types
//
// All rows for an order share PK=orderId. SK discriminator:
//   META, LINE#<lineId>, STATUS#<isoTs>, PAYMENT#<isoTs>, AUDIT#…
//
// Prices are LOCKED at create-time into LINE rows. Status transitions are
// FSM-enforced; PAID and FAILED are webhook-only.
// ============================================================================

import { z } from 'zod';
import { OrderStatus, ORDER_STATUSES, OrderSource, ORDER_SOURCES, PaymentGateway } from '../common/store.constants';

export type PaymentStatus = 'CREATED' | 'PAID' | 'FAILED';
export type LineFulfillmentStatus = 'FULFILLABLE' | 'OUT_OF_STOCK';

export interface OrderRow {
    orderId: string; // PK
    sk: 'META'; // SK
    storeId: string; // GSI PK (storeId-createdOn-index)
    patientId: string; // GSI PK (patientId-createdOn-index)
    tenantId: string;
    source: OrderSource;
    cartId?: string; // present iff source = CART
    status: OrderStatus;
    paymentStatus?: PaymentStatus;
    currencyCode: string;
    regionId: string;
    subtotal: number;
    taxAmount: number;
    total: number;
    gatewayProvider: PaymentGateway;
    gatewayOrderId?: string; // GSI PK (gatewayOrderId-index) — sparse on META
    gatewayPaymentId?: string;
    paymentMethod?: string; // captured from razorpay webhook payment.entity.method (card/upi/netbanking/etc)
    orderRoomId?: string; // populated by webhook after successful room creation
    // Snapshot fields — populated once at create-time from the live store +
    // region row names. NEVER updated afterwards. Used by /order/summary so
    // a renamed/deleted store or region still shows the historical name.
    storeNameSnapshot?: string;
    regionNameSnapshot?: string;
    createdBy: string;
    createdOn: string; // GSI sort
    updatedBy?: string;
    updatedOn?: string;
}

// Snapshot of the offering tree at order-create time. Frozen into each
// LINE row so /order/summary can serve the historical view without
// live cross-table lookups (i.e. a renamed master / removed binding /
// deleted offering does NOT change what an old order's summary returns).
export interface OrderLineSnapshot {
    offeringId: string;
    offeringName: string; // roomConfigCard.cardName at create-time
    offeringDescription: string;
    storeItemSnapshot: {
        storeItemId: string;
        qtyAtOrderTime: number; // the storeItem's available stock when the order was placed
    };
    services: Array<{ serviceId: string; serviceName?: string }>;
    physicalProducts: Array<{
        bindingId: string;
        physicalProductId: string;
        title: string; // master title at create-time
        qty?: number; // binding qty per offering unit
    }>;
    digitalProducts: Array<{
        bindingId: string;
        digitalProductId: string;
        title: string;
        qty?: number;
    }>;
    digitalServices: Array<{
        bindingId: string;
        digitalServiceId: string;
        title: string;
    }>;
}

export interface OrderLineRow {
    orderId: string; // PK
    sk: string; // SK = `LINE#${lineId}`
    lineId: string;
    storeItemId: string;
    qty: number;
    unitPriceLocked: number;
    taxPercentLocked: number;
    currencyLocked: string;
    lineSubtotal: number;
    lineTax: number;
    lineTotal: number;
    snapshot?: OrderLineSnapshot; // populated at create-time; never updated
    qtyDecremented?: boolean;
    lineFulfillmentStatus?: LineFulfillmentStatus;
    createdBy: string;
    createdOn: string;
}

export interface OrderStatusRow {
    orderId: string;
    sk: string; // SK = `STATUS#${isoTs}`
    status: OrderStatus;
    fromStatus: OrderStatus;
    changedBy: string;
    changedOn: string;
}

export interface OrderPaymentEventRow {
    orderId: string;
    sk: string; // SK = `PAYMENT#${isoTs}`
    event: string; // e.g. 'order.paid', 'payment.failed'
    gatewayPaymentId?: string;
    signature: string;
    rawPayload: string;
    processedOn: string;
    // APPLIED                 — the webhook caused a state change
    // NOOP_ALREADY_APPLIED    — same event already applied (replay of a paid order)
    // NOOP_TERMINAL_STATE     — order is in a terminal/post-PAID state (FULFILLED,
    //                           REFUNDED, CANCELLED, FAILED) so the late webhook
    //                           is ignored — prevents status regression + stock
    //                           double-decrement
    // FAILED                  — handler ran into an infra error mid-apply
    idempotencyResult: 'APPLIED' | 'NOOP_ALREADY_APPLIED' | 'NOOP_TERMINAL_STATE' | 'FAILED';
    errorMessage?: string;
}

// ----- Request schemas ------------------------------------------------------

export const createOrderSchema = z
    .object({
        tenantId: z.string().min(1),
        userId: z.string().uuid(),
        patientId: z.string().min(1),
        regionId: z.string().uuid(),
        storeId: z.string().uuid().optional(),
        cartId: z.string().uuid().optional(),
        storeItemId: z.string().uuid().optional(),
        qty: z.number().int().positive().optional(),
        currencyCode: z.string().min(1).optional(),
    })
    .refine((d) => !!d.cartId !== !!d.storeItemId, {
        // Exactly one of cartId / storeItemId must be set.
        message: 'Pass either cartId OR storeItemId+qty, not both',
        path: ['cartId'],
    })
    .refine((d) => !d.storeItemId || (typeof d.qty === 'number' && d.qty > 0), {
        message: 'qty is required when storeItemId is provided',
        path: ['qty'],
    });
export type CreateOrderRequest = z.infer<typeof createOrderSchema>;

export const listOrdersSchema = z.object({
    tenantId: z.string().min(1),
    patientId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListOrdersRequest = z.infer<typeof listOrdersSchema>;

export const getOrderSchema = z.object({
    tenantId: z.string().min(1),
    orderId: z.string().uuid(),
});
export type GetOrderRequest = z.infer<typeof getOrderSchema>;

export const updateOrderStatusSchema = z.object({
    tenantId: z.string().min(1),
    userId: z.string().uuid(),
    orderId: z.string().uuid(),
    status: z.enum([
        ORDER_STATUSES.PENDING_PAYMENT,
        ORDER_STATUSES.PAID,
        ORDER_STATUSES.FAILED,
        ORDER_STATUSES.CANCELLED,
        ORDER_STATUSES.FULFILLED,
        ORDER_STATUSES.REFUNDED,
    ]),
});
export type UpdateOrderStatusRequest = z.infer<typeof updateOrderStatusSchema>;

// ----- Response shapes ------------------------------------------------------

export interface CreateOrderResponseBody {
    orderId: string;
    source: OrderSource;
    status: OrderStatus;
    currencyCode: string;
    subtotal: number;
    taxAmount: number;
    total: number;
    gatewayProvider: PaymentGateway;
    gatewayOrderId: string;
    gatewayKey: string;
    lines: Array<{
        lineId: string;
        storeItemId: string;
        qty: number;
        unitPriceLocked: number;
        taxPercentLocked: number;
        currencyLocked: string;
        lineTotal: number;
    }>;
}

export interface GetOrderResponseBody {
    order: OrderRow;
    lines: OrderLineRow[];
    statusHistory: OrderStatusRow[];
    paymentEvents: OrderPaymentEventRow[];
}

// Order summary — pure snapshot view. ZERO live cross-table lookups.
// Everything in this response was frozen at order-create time. Names of
// stores / regions / products / offerings reflect what was true the moment
// the order was placed, even if those master rows have since been renamed
// or deleted.
//
// Caller wants live store/region/storeItem/room info? Call the existing
// /storeV1/store/get, /storeV1/region/list, /storeV1/storeItem/get,
// /pms-rooms-* endpoints directly. /order/summary is intentionally
// history-only.
export interface OrderSummaryResponseBody {
    order: OrderRow; // includes storeNameSnapshot + regionNameSnapshot
    lines: OrderLineRow[]; // each line carries its `snapshot` (OrderLineSnapshot)
    statusHistory: OrderStatusRow[];
    paymentEvents: OrderPaymentEventRow[];
}

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}
