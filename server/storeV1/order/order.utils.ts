// ============================================================================
// STORE V1 / ORDER — DB helpers
// All rows for an order live in store-v1-orders under PK=orderId.
// ============================================================================

import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { SK_META, SK_PREFIX } from '../common/sk';
import { OrderRow, OrderLineRow, OrderStatusRow, OrderPaymentEventRow } from './order.types';
import {
    OrderStatus,
    ORDER_STATUS_TRANSITIONS,
    ORDER_STATUS_MANUAL_ALLOWED,
    STORE_ERROR_MESSAGES,
} from '../common/store.constants';

export const getOrderById = async (orderId: string): Promise<OrderRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
        Key: { orderId, sk: SK_META },
    });
    return (res as { Item?: OrderRow })?.Item ?? null;
};

export const getOrderByGatewayOrderId = async (gatewayOrderId: string): Promise<OrderRow | null> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_ORDER_GATEWAY_INDEX,
        KeyConditionExpression: 'gatewayOrderId = :g',
        ExpressionAttributeValues: { ':g': gatewayOrderId },
        Limit: 1,
    })) as unknown as { Items?: OrderRow[] };
    const items = res?.Items ?? (Array.isArray(res) ? (res as unknown as OrderRow[]) : []);
    return items[0] ?? null;
};

export const listOrderLines = async (orderId: string): Promise<OrderLineRow[]> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
        KeyConditionExpression: 'orderId = :o AND begins_with(sk, :pfx)',
        ExpressionAttributeValues: { ':o': orderId, ':pfx': SK_PREFIX.LINE },
    })) as unknown as { Items?: OrderLineRow[] };
    return res?.Items ?? (Array.isArray(res) ? (res as unknown as OrderLineRow[]) : []);
};

export const listOrderStatusHistory = async (orderId: string): Promise<OrderStatusRow[]> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
        KeyConditionExpression: 'orderId = :o AND begins_with(sk, :pfx)',
        ExpressionAttributeValues: { ':o': orderId, ':pfx': SK_PREFIX.STATUS },
    })) as unknown as { Items?: OrderStatusRow[] };
    return res?.Items ?? (Array.isArray(res) ? (res as unknown as OrderStatusRow[]) : []);
};

export const listOrderPaymentEvents = async (orderId: string): Promise<OrderPaymentEventRow[]> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_ORDERS,
        KeyConditionExpression: 'orderId = :o AND begins_with(sk, :pfx)',
        ExpressionAttributeValues: { ':o': orderId, ':pfx': SK_PREFIX.PAYMENT },
    })) as unknown as { Items?: OrderPaymentEventRow[] };
    return res?.Items ?? (Array.isArray(res) ? (res as unknown as OrderPaymentEventRow[]) : []);
};

// FSM enforcement. `isFromWebhook` lets the webhook handler bypass the
// manual-allowed allowlist for PAID/FAILED transitions.
export const assertValidTransition = (from: OrderStatus, to: OrderStatus, isFromWebhook: boolean): void => {
    const allowed = ORDER_STATUS_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
        throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_ORDER_STATUS_TRANSITION);
    }
    if (!isFromWebhook && !ORDER_STATUS_MANUAL_ALLOWED.includes(to)) {
        throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_ORDER_STATUS_TRANSITION);
    }
};
