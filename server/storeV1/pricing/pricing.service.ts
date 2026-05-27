// ============================================================================
// STORE V1 / PRICING — Service (cross-cutting on parentType)
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import {
    UpsertPricingRequest,
    DeletePricingRequest,
    ListPricingRequest,
    ListPricingByRegionRequest,
    PricingRow,
    BasicResponse,
} from './pricing.types';
import { verifyParentForTenant, writeParentAudit } from '../common/parent-resolver';
import { diffFields } from '../common/store.utils';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';
import { getRegionById } from '../region/region.utils';
import { getCampaignById } from '../campaign/campaign.utils';
import { getCouponById } from '../coupon/coupon.utils';

const TRACKED: (keyof PricingRow)[] = [
    'regionId',
    'amount',
    'taxPercent',
    'currencyCode',
    'couponId',
    'validFrom',
    'validTill',
    'campaignId',
];

const DEFAULT_LIMIT = 50;

// Enrich pricing rows with the master region `name` + `description` for FE
// display. One getRegionById per distinct regionId (deduped). Non-fatal: if a
// region was deleted both fields are undefined. Exported so other services
// (e.g. storeItem.get) can reuse without going through the public list
// endpoint + its parent-tenant verify.
export async function enrichPricingsWithRegion<T extends { regionId?: string }>(
    rows: T[],
): Promise<Array<T & { regionName?: string; regionDescription?: string }>> {
    const ids = [...new Set(rows.map((r) => r.regionId).filter((id): id is string => !!id))];
    const regions = await Promise.all(ids.map((id) => getRegionById(id).catch(() => null)));
    const regionMap = new Map(ids.map((id, i) => [id, regions[i]]));
    return rows.map((r) => {
        if (!r.regionId) return { ...r, regionName: undefined, regionDescription: undefined };
        const region = regionMap.get(r.regionId);
        return { ...r, regionName: region?.name, regionDescription: region?.description };
    });
}

class PricingService {
    public async upsert(data: UpsertPricingRequest): Promise<BasicResponse<{ pricingId: string; created: boolean }>> {
        // ---- Parent must exist & belong to tenant
        await verifyParentForTenant(data.parentType, data.parentId, data.tenantId);

        // ---- Region must exist & belong to tenant
        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }

        // ---- Optional refs: campaign, coupon
        if (data.campaignId) {
            const c = await getCampaignById(data.campaignId);
            if (!c || c.tenantId !== data.tenantId) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.CAMPAIGN_NOT_FOUND);
            }
        }
        if (data.couponId) {
            const cp = await getCouponById(data.couponId);
            if (!cp || cp.tenantId !== data.tenantId) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.COUPON_NOT_FOUND);
            }
        }

        // ---- Date sanity
        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        const isCreate = !data.pricingId;
        const pricingId = data.pricingId ?? uuidv4();
        const now = new Date().toISOString();

        let existing: PricingRow | undefined;
        if (!isCreate) {
            const res = (await PMS_DB.get({
                TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
                Key: { parentId: data.parentId, pricingId },
            })) as { Item?: PricingRow };
            existing = res?.Item;
            if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.PRICING_NOT_FOUND);
        }

        const row: PricingRow = {
            parentId: data.parentId,
            pricingId,
            parentType: data.parentType,
            regionId: data.regionId,
            amount: data.amount,
            taxPercent: data.taxPercent,
            currencyCode: data.currencyCode,
            couponId: data.couponId,
            validFrom: data.validFrom,
            validTill: data.validTill,
            campaignId: data.campaignId,
            createdBy: existing?.createdBy ?? data.userId,
            createdOn: existing?.createdOn ?? now,
            updatedBy: isCreate ? undefined : data.userId,
            updatedOn: isCreate ? undefined : now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PRICING, Item: row });

        await writeParentAudit({
            parentType: data.parentType,
            parentId: data.parentId,
            childEntityType: STORE_ENTITY_TYPES.PRICING,
            childEntityId: pricingId,
            actionType: isCreate ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes: isCreate ? undefined : diffFields(existing, row, TRACKED),
            snapshotBefore: existing as unknown as Record<string, unknown> | undefined,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return {
            message: isCreate ? 'Pricing added' : 'Pricing updated',
            body: { pricingId, created: isCreate },
        };
    }

    public async delete(data: DeletePricingRequest): Promise<BasicResponse<{ pricingId: string }>> {
        await verifyParentForTenant(data.parentType, data.parentId, data.tenantId);

        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
            Key: { parentId: data.parentId, pricingId: data.pricingId },
        })) as { Item?: PricingRow };
        const existing = res?.Item;
        if (!existing) throw new NotFoundError(STORE_ERROR_MESSAGES.PRICING_NOT_FOUND);

        await writeParentAudit({
            parentType: data.parentType,
            parentId: data.parentId,
            childEntityType: STORE_ENTITY_TYPES.PRICING,
            childEntityId: data.pricingId,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
            Key: { parentId: data.parentId, pricingId: data.pricingId },
        });

        return { message: 'Pricing deleted', body: { pricingId: data.pricingId } };
    }

    public async list(
        data: ListPricingRequest,
    ): Promise<BasicResponse<{ items: Array<PricingRow & { regionName?: string; regionDescription?: string }> }>> {
        await verifyParentForTenant(data.parentType, data.parentId, data.tenantId);

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
            KeyConditionExpression: 'parentId = :p',
            ExpressionAttributeValues: { ':p': data.parentId },
        })) as unknown as { Items?: PricingRow[] };
        let rows: PricingRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as PricingRow[]) : []);
        if (data.regionId) rows = rows.filter((r) => r.regionId === data.regionId);
        const items = await enrichPricingsWithRegion(rows);
        return { message: 'Pricing rows retrieved', body: { items } };
    }

    public async listByRegion(data: ListPricingByRegionRequest): Promise<
        BasicResponse<{
            items: Array<PricingRow & { regionName?: string; regionDescription?: string }>;
            nextToken?: string;
        }>
    > {
        const region = await getRegionById(data.regionId);
        if (!region || region.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.REGION_NOT_FOUND);
        }
        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_PRICING,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_PRICING_REGION_PARENT_INDEX,
            KeyConditionExpression: 'regionId = :r',
            ExpressionAttributeValues: { ':r': data.regionId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: PricingRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const rows: PricingRow[] = res?.Items ?? (Array.isArray(res) ? (res as unknown as PricingRow[]) : []);
        // listByRegion is single-region, so all rows share the same region
        // name + description — skip the per-row Map and just stamp once.
        const items = rows.map((r) => ({ ...r, regionName: region.name, regionDescription: region.description }));
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Pricing rows retrieved', body: { items, nextToken } };
    }
}

export default new PricingService();
