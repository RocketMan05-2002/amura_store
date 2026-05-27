// ============================================================================
// STORE V1 / OFFERING — DB helpers
// Bindings live in `store-v1-stores` under the sentinel partition
// `offeringPartitionKey(tenantId)` with sk encoding the offering they belong
// to (offeringId == roomConfigCardId).
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import {
    skOfferingPhysicalProductBinding,
    skOfferingDigitalProductBinding,
    skOfferingDigitalServiceBinding,
    SK_PREFIX_FOR_OFFERING,
    offeringPartitionKey,
} from '../common/sk';
import {
    OfferingPhysicalProductBindingRow,
    OfferingDigitalProductBindingRow,
    OfferingDigitalServiceBindingRow,
} from './offering.types';

export const getPhysicalProductBindingByKey = async (
    tenantId: string,
    offeringId: string,
    bindingId: string,
): Promise<OfferingPhysicalProductBindingRow | null> => {
    const item = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        Key: {
            storeId: offeringPartitionKey(tenantId),
            sk: skOfferingPhysicalProductBinding(offeringId, bindingId),
        },
    });
    return (item?.Item as OfferingPhysicalProductBindingRow) || null;
};

export const getDigitalProductBindingByKey = async (
    tenantId: string,
    offeringId: string,
    bindingId: string,
): Promise<OfferingDigitalProductBindingRow | null> => {
    const item = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        Key: {
            storeId: offeringPartitionKey(tenantId),
            sk: skOfferingDigitalProductBinding(offeringId, bindingId),
        },
    });
    return (item?.Item as OfferingDigitalProductBindingRow) || null;
};

export const getDigitalServiceBindingByKey = async (
    tenantId: string,
    offeringId: string,
    bindingId: string,
): Promise<OfferingDigitalServiceBindingRow | null> => {
    const item = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
        Key: {
            storeId: offeringPartitionKey(tenantId),
            sk: skOfferingDigitalServiceBinding(offeringId, bindingId),
        },
    });
    return (item?.Item as OfferingDigitalServiceBindingRow) || null;
};

const queryAllByPrefix = async <T>(partitionKey: string, prefix: string): Promise<T[]> => {
    const results: T[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;
    do {
        const page = await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            KeyConditionExpression: 'storeId = :s AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':s': partitionKey, ':pfx': prefix },
            ExclusiveStartKey: exclusiveStartKey,
        });
        results.push(...((page.Items ?? []) as T[]));
        exclusiveStartKey = page.LastEvaluatedKey;
    } while (exclusiveStartKey);
    return results;
};

export const listPhysicalProductBindings = (
    tenantId: string,
    offeringId: string,
): Promise<OfferingPhysicalProductBindingRow[]> =>
    queryAllByPrefix(offeringPartitionKey(tenantId), SK_PREFIX_FOR_OFFERING.PP_BIND(offeringId));

export const listDigitalProductBindings = (
    tenantId: string,
    offeringId: string,
): Promise<OfferingDigitalProductBindingRow[]> =>
    queryAllByPrefix(offeringPartitionKey(tenantId), SK_PREFIX_FOR_OFFERING.DP_BIND(offeringId));

export const listDigitalServiceBindings = (
    tenantId: string,
    offeringId: string,
): Promise<OfferingDigitalServiceBindingRow[]> =>
    queryAllByPrefix(offeringPartitionKey(tenantId), SK_PREFIX_FOR_OFFERING.DS_BIND(offeringId));
