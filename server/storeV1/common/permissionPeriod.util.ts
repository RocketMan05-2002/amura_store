// ============================================================================
// STORE V1 / COMMON — Permission Period write helper
// Canonical home for writing permission-period rows to the
// `store-v1-permission-periods` table. Used by Physical Product and Digital
// Product `createWithDetails` flows. The standalone permissionPeriod HTTP
// module has been removed; permissions are only authored via the
// product-level `createWithDetails` endpoints.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import { verifyParentForTenant, writeParentAudit } from './parent-resolver';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from './store.constants';
import { getCampaignById } from '../campaign/campaign.utils';

// ---- Canonical row shape for `store-v1-permission-periods`
export interface PermissionPeriodRow {
    parentId: string; // PK
    periodId: string; // SK
    parentType: string; // PHYSICAL_PRODUCT | DIGITAL_PRODUCT | DIGITAL_SERVICE | OFFERING | STORE_ITEM
    isAvailable: boolean;
    isCancellable: boolean;
    isReturnable: boolean;
    hasMoneyBack?: boolean; // Digital Product (boolean checkbox)
    moneyBack?: 'NONE' | 'PARTIAL' | 'FULL'; // Digital Service (3-value dropdown)
    validFrom?: string;
    validTill?: string;
    campaignId?: string;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

// ---- Args for writing a fresh permission-period row.
// `createWithDetails` callers never pre-supply ids, so id generation lives here.
export interface WritePermissionPeriodArgs {
    tenantId: string;
    userId: string;
    parentType: string;
    parentId: string;
    isAvailable: boolean;
    isCancellable: boolean;
    isReturnable: boolean;
    hasMoneyBack?: boolean;
    moneyBack?: 'NONE' | 'PARTIAL' | 'FULL';
    validFrom?: string;
    validTill?: string;
    campaignId?: string;
}

// ---- Write a permission-period row, validating parent + dates + campaign.
// Mirrors the create branch of the previous standalone upsert. Always creates
// a fresh row; `created` is always `true` in the returned tuple.
export const writePermissionPeriodRow = async (
    args: WritePermissionPeriodArgs,
): Promise<{ periodId: string; created: boolean }> => {
    // ---- Parent must exist & belong to tenant
    await verifyParentForTenant(args.parentType, args.parentId, args.tenantId);

    // ---- Date sanity
    if (args.validFrom && args.validTill && Date.parse(args.validTill) < Date.parse(args.validFrom)) {
        throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
    }

    // ---- If campaignId is supplied, validate it belongs to tenant
    if (args.campaignId) {
        const c = await getCampaignById(args.campaignId);
        if (!c || c.tenantId !== args.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.CAMPAIGN_NOT_FOUND);
        }
    }

    const periodId = uuidv4();
    const now = new Date().toISOString();

    const row: PermissionPeriodRow = {
        parentId: args.parentId,
        periodId,
        parentType: args.parentType,
        isAvailable: args.isAvailable,
        isCancellable: args.isCancellable,
        isReturnable: args.isReturnable,
        hasMoneyBack: args.hasMoneyBack,
        moneyBack: args.moneyBack,
        validFrom: args.validFrom,
        validTill: args.validTill,
        campaignId: args.campaignId,
        createdBy: args.userId,
        createdOn: now,
    };

    await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_PERMISSION_PERIODS, Item: row });

    await writeParentAudit({
        parentType: args.parentType,
        parentId: args.parentId,
        childEntityType: STORE_ENTITY_TYPES.PERMISSION_PERIOD,
        childEntityId: periodId,
        actionType: STORE_AUDIT_ACTIONS.CREATE,
        changedBy: args.userId,
        snapshotAfter: row as unknown as Record<string, unknown>,
    });

    return { periodId, created: true };
};
