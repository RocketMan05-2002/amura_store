// ============================================================================
// STORE V1 / CART — DB helpers
// All rows for a cart live in store-v1-carts under PK=cartId.
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { SK_META, SK_PREFIX, skCartLine } from '../common/sk';
import { CartRow, CartLineRow } from './cart.types';

export const getCartByKey = async (cartId: string): Promise<CartRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_CARTS,
        Key: { cartId, sk: SK_META },
    });
    return (res as { Item?: CartRow })?.Item ?? null;
};

// Find the open cart for (storeId, patientId). META is the only row type
// projected into storeId-patientId-index. After a paid CART order the webhook
// flips that cart's status to CONVERTED, so we filter by status=OPEN — older
// CONVERTED rows still sit in the index but must not be returned, otherwise
// the next add-to-cart would mutate a checked-out cart.
export const findOpenCart = async (storeId: string, patientId: string): Promise<CartRow | null> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_CARTS,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_CART_STORE_PATIENT_INDEX,
        KeyConditionExpression: 'storeId = :s AND patientId = :p',
        FilterExpression: '#st = :open',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: { ':s': storeId, ':p': patientId, ':open': 'OPEN' },
    })) as unknown as { Items?: CartRow[] };
    const items = res?.Items ?? (Array.isArray(res) ? (res as unknown as CartRow[]) : []);
    return items[0] ?? null;
};

export const listLines = async (cartId: string): Promise<CartLineRow[]> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_CARTS,
        KeyConditionExpression: 'cartId = :c AND begins_with(sk, :pfx)',
        ExpressionAttributeValues: { ':c': cartId, ':pfx': SK_PREFIX.LINE },
    })) as unknown as { Items?: CartLineRow[] };
    return res?.Items ?? (Array.isArray(res) ? (res as unknown as CartLineRow[]) : []);
};

export const getLineByKey = async (cartId: string, lineId: string): Promise<CartLineRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_CARTS,
        Key: { cartId, sk: skCartLine(lineId) },
    });
    return (res as { Item?: CartLineRow })?.Item ?? null;
};

// itemCount = sum of qty across all lines (matches chat-service's CartRecord.ItemCount).
export const computeItemCount = (lines: CartLineRow[]): number => lines.reduce((sum, l) => sum + (l.qty ?? 0), 0);
