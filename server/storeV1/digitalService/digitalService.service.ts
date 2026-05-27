// ============================================================================
// STORE V1 / DIGITAL SERVICE — Service (all digital-service-domain operations)
//
// All digital-service-domain rows live in `store-v1-digital-services` with sk
// discriminator: META | AUDIT#<…>. (No warehouse bindings — services have no
// physical inventory.) Permissions and pricing live in the cross-cutting
// tables, referenced via parentType = DIGITAL_SERVICE.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_ER } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import {
    CreateDigitalServiceRequest,
    UpdateDigitalServiceRequest,
    GetDigitalServiceRequest,
    DeleteDigitalServiceRequest,
    ListDigitalServicesRequest,
    GetDigitalServiceHistoryRequest,
    DigitalServiceRow,
    BasicResponse,
} from './digitalService.types';
import { getDigitalServiceById, isDigitalServiceTitleTaken, writeDigitalServiceAuditLog } from './digitalService.utils';
import { StoreAuditLogRow } from '../common/store.types';
import { SK_META, SK_PREFIX } from '../common/sk';
import { diffFields } from '../common/store.utils';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';

const DEFAULT_LIMIT = 50;

const DIGITAL_SERVICE_TRACKED_FIELDS: (keyof DigitalServiceRow)[] = [
    'title',
    'description',
    'image',
    'linkedItemType',
    'linkedItemId',
    'length',
    'lengthUnit',
    'isActive',
    'validFrom',
    'validTill',
];

class DigitalServiceService {
    // ========================================================================
    // DIGITAL SERVICE — Master CRUD
    // ========================================================================
    public async create(data: CreateDigitalServiceRequest): Promise<BasicResponse<{ digitalServiceId: string }>> {
        const fn = 'storeV1.digitalService.create';
        logger.info(`${fn} - started`, { tenantId: data.tenantId, title: data.title });

        // ---- Validation: date range
        if (data.validFrom && data.validTill && Date.parse(data.validTill) < Date.parse(data.validFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        // ---- Duplicate-title check (per tenant)
        if (await isDigitalServiceTitleTaken(data.tenantId, data.title)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_DIGITAL_SERVICE_TITLE);
        }

        // ---- Persist
        const now = new Date().toISOString();
        const digitalServiceId = uuidv4();
        const row: DigitalServiceRow = {
            digitalServiceId,
            sk: SK_META,
            tenantId: data.tenantId,
            title: data.title,
            description: data.description,
            image: data.image,
            linkedItemType: data.linkedItemType,
            linkedItemId: data.linkedItemId,
            length: data.length,
            lengthUnit: data.lengthUnit,
            isActive: data.isActive,
            validFrom: data.validFrom,
            validTill: data.validTill,
            createdBy: data.userId,
            createdOn: now,
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES, Item: row });

        // ---- Audit
        await writeDigitalServiceAuditLog({
            digitalServiceId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_SERVICE,
            actionType: STORE_AUDIT_ACTIONS.CREATE,
            changedBy: data.userId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - created`, { digitalServiceId });
        return { message: 'Digital service created successfully', body: { digitalServiceId } };
    }

    public async update(
        data: UpdateDigitalServiceRequest,
    ): Promise<BasicResponse<{ digitalServiceId: string; updatedFields: string[] }>> {
        const fn = 'storeV1.digitalService.update';
        logger.info(`${fn} - started`, { digitalServiceId: data.digitalServiceId });

        const existing = await getDigitalServiceById(data.digitalServiceId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_SERVICE_NOT_FOUND);
        }

        // ---- Build patch
        const patch: Partial<DigitalServiceRow> = {};
        if (data.title !== undefined && data.title !== existing.title) {
            if (await isDigitalServiceTitleTaken(data.tenantId, data.title)) {
                throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.DUPLICATE_DIGITAL_SERVICE_TITLE);
            }
            patch.title = data.title;
        }
        if (data.description !== undefined) patch.description = data.description;
        if (data.deleteImage) patch.image = undefined;
        else if (data.image) patch.image = data.image;
        if (data.linkedItemType !== undefined) patch.linkedItemType = data.linkedItemType;
        if (data.linkedItemId !== undefined) patch.linkedItemId = data.linkedItemId;
        if (data.length !== undefined) patch.length = data.length;
        if (data.lengthUnit !== undefined) patch.lengthUnit = data.lengthUnit;
        if (data.isActive !== undefined) patch.isActive = data.isActive;
        if (data.validFrom !== undefined) patch.validFrom = data.validFrom;
        if (data.validTill !== undefined) patch.validTill = data.validTill;

        const finalValidFrom = patch.validFrom ?? existing.validFrom;
        const finalValidTill = patch.validTill ?? existing.validTill;
        if (finalValidFrom && finalValidTill && Date.parse(finalValidTill) < Date.parse(finalValidFrom)) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.INVALID_DATE_RANGE);
        }

        // `image: undefined` from deleteImage still counts as an intentional patch.
        const hasPatch = Object.keys(patch).length > 0 || data.deleteImage === true;
        if (!hasPatch) {
            throw PMS_ER.BadRequestError(STORE_ERROR_MESSAGES.NOTHING_TO_UPDATE);
        }

        const now = new Date().toISOString();
        const after: DigitalServiceRow = { ...existing, ...patch, updatedBy: data.userId, updatedOn: now };
        if (data.deleteImage) delete after.image;

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES, Item: after });

        // ---- Audit
        const changes = diffFields<DigitalServiceRow>(existing, after, DIGITAL_SERVICE_TRACKED_FIELDS);
        await writeDigitalServiceAuditLog({
            digitalServiceId: data.digitalServiceId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_SERVICE,
            actionType: STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            changes,
            snapshotBefore: existing as unknown as Record<string, unknown>,
            snapshotAfter: after as unknown as Record<string, unknown>,
        });

        logger.info(`${fn} - updated`, {
            digitalServiceId: data.digitalServiceId,
            fields: changes.map((c) => c.field),
        });
        return {
            message: 'Digital service updated successfully',
            body: { digitalServiceId: data.digitalServiceId, updatedFields: changes.map((c) => c.field) },
        };
    }

    public async get(data: GetDigitalServiceRequest): Promise<BasicResponse<DigitalServiceRow>> {
        const fn = 'storeV1.digitalService.get';
        logger.info(`${fn} - started`, { digitalServiceId: data.digitalServiceId });

        const ds = await getDigitalServiceById(data.digitalServiceId);
        if (!ds || ds.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_SERVICE_NOT_FOUND);
        }
        return { message: 'Digital service retrieved successfully', body: ds };
    }

    public async delete(data: DeleteDigitalServiceRequest): Promise<BasicResponse<{ digitalServiceId: string }>> {
        const fn = 'storeV1.digitalService.delete';
        logger.info(`${fn} - started`, { digitalServiceId: data.digitalServiceId });

        const existing = await getDigitalServiceById(data.digitalServiceId);
        if (!existing || existing.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_SERVICE_NOT_FOUND);
        }

        // ---- Audit BEFORE delete
        await writeDigitalServiceAuditLog({
            digitalServiceId: data.digitalServiceId,
            entityType: STORE_ENTITY_TYPES.DIGITAL_SERVICE,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            snapshotBefore: existing as unknown as Record<string, unknown>,
        });

        // ---- Cascade delete every non-AUDIT row sharing the same digitalServiceId.
        // Today this is just the META row, but use the same Query+BatchWrite
        // pattern as the other domains for consistency.
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES,
            KeyConditionExpression: 'digitalServiceId = :p',
            ExpressionAttributeValues: { ':p': data.digitalServiceId },
        })) as unknown as { Items?: { digitalServiceId: string; sk: string }[] };
        const rows = res?.Items ?? [];
        const toDelete = rows.filter((r) => !r.sk.startsWith(SK_PREFIX.AUDIT));

        // BatchWrite up to 25 at a time
        for (let i = 0; i < toDelete.length; i += 25) {
            const batch = toDelete.slice(i, i + 25).map((r) => ({
                DeleteRequest: { Key: { digitalServiceId: r.digitalServiceId, sk: r.sk } },
            }));
            await PMS_DB.batchWrite({
                RequestItems: { [dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES]: batch },
            });
        }

        logger.info(`${fn} - deleted`, {
            digitalServiceId: data.digitalServiceId,
            deletedRows: toDelete.length,
        });
        return { message: 'Digital service deleted successfully', body: { digitalServiceId: data.digitalServiceId } };
    }

    public async list(
        data: ListDigitalServicesRequest,
    ): Promise<BasicResponse<{ items: DigitalServiceRow[]; nextToken?: string }>> {
        const fn = 'storeV1.digitalService.list';
        logger.info(`${fn} - started`, { tenantId: data.tenantId });

        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_DIGITAL_SERVICE_TENANT_TITLE_INDEX,
            KeyConditionExpression: data.titlePrefix ? 'tenantId = :t AND begins_with(title, :p)' : 'tenantId = :t',
            ExpressionAttributeValues: data.titlePrefix
                ? { ':t': data.tenantId, ':p': data.titlePrefix }
                : { ':t': data.tenantId },
            Limit: data.limit ?? DEFAULT_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }

        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: DigitalServiceRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        let items: DigitalServiceRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as DigitalServiceRow[]) : []);
        if (data.activeOnly) items = items.filter((p) => p.isActive);

        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Digital services listed successfully', body: { items, nextToken } };
    }

    // ========================================================================
    // HISTORY (audit log read)
    // ========================================================================
    public async getHistory(
        data: GetDigitalServiceHistoryRequest,
    ): Promise<BasicResponse<{ items: StoreAuditLogRow[] }>> {
        const fn = 'storeV1.digitalService.getHistory';
        logger.info(`${fn} - started`, {
            digitalServiceId: data.digitalServiceId,
            entityType: data.entityType,
        });

        const ds = await getDigitalServiceById(data.digitalServiceId);
        if (!ds || ds.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.DIGITAL_SERVICE_NOT_FOUND);
        }

        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_DIGITAL_SERVICES,
            KeyConditionExpression: 'digitalServiceId = :p AND begins_with(sk, :pfx)',
            ExpressionAttributeValues: { ':p': data.digitalServiceId, ':pfx': SK_PREFIX.AUDIT },
            ScanIndexForward: false, // newest first
            Limit: data.limit ?? 50,
        })) as unknown as { Items?: StoreAuditLogRow[] };

        let items: StoreAuditLogRow[] =
            res?.Items ?? (Array.isArray(res) ? (res as unknown as StoreAuditLogRow[]) : []);
        if (data.entityType) items = items.filter((r) => r.entityType === data.entityType);
        if (data.entityId) items = items.filter((r) => r.entityId === data.entityId);

        return { message: 'History retrieved', body: { items } };
    }
}

export default new DigitalServiceService();
