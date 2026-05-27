// ============================================================================
// STORE V1 / STORE-ITEM — DB helpers
// StoreItems live in `store-v1-stores` with sk = `STORE_ITEM#<storeItemId>`.
// Audit rolls up to the parent Store (rootId = storeId).
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { skStoreItem } from '../common/sk';
import { StoreItemRow } from './storeItem.types';

// Shape of a single DDB TransactWriteItem (Update op). Kept loose to match
// PMS_DB.transactWrite / dynamoTransactWrite call sites which take
// `Record<string, unknown>[]` items.
export interface StoreItemQtyDecrementTxItem {
    Update: {
        TableName: string;
        Key: { storeId: string; sk: string };
        UpdateExpression: string;
        ConditionExpression: string;
        ExpressionAttributeValues: Record<string, unknown>;
    };
}

export const getStoreItemByKey = async (storeId: string, storeItemId: string): Promise<StoreItemRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        Key: { storeId, sk: skStoreItem(storeItemId) },
    });
    return (res as { Item?: StoreItemRow })?.Item ?? null;
};

// Build a DDB TransactWriteItem that decrements a storeItem's qty atomically,
// rejecting the transaction if the row is missing or qty would go negative.
// Used by the payment webhook on order.paid — N of these are bundled into
// a single TransactWriteItems with the order META update so stock and order
// status flip together (or both roll back).
export const buildDecrementStoreItemQtyTxItem = (
    storeId: string,
    storeItemId: string,
    qtyNeeded: number,
): StoreItemQtyDecrementTxItem => ({
    Update: {
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        Key: { storeId, sk: skStoreItem(storeItemId) },
        UpdateExpression: 'SET qty = qty - :need',
        ConditionExpression: 'attribute_exists(qty) AND qty >= :need',
        ExpressionAttributeValues: { ':need': qtyNeeded },
    },
});

// Lookup by storeItemId alone (used when storeId isn't known — e.g. parent-resolver
// for STORE_ITEM parentType, and the /storeItem/get path). O(1) Query via the
// storeItemId-sk-index GSI (sparse on storeItemId, projection ALL).
export const getStoreItemById = async (storeItemId: string): Promise<StoreItemRow | null> => {
    const res = (await PMS_DB.query({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_STORE_ITEM_BY_ID_INDEX,
        KeyConditionExpression: 'storeItemId = :sid AND begins_with(sk, :pfx)',
        ExpressionAttributeValues: { ':sid': storeItemId, ':pfx': 'STORE_ITEM#' },
        Limit: 1,
    })) as unknown as { Items?: StoreItemRow[] };
    const items = res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreItemRow[]) : []);
    return items[0] ?? null;
};
