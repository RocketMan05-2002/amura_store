// ============================================================================
// STORE V1 / OFFERING — Service
//
// An offering = a roomConfigCard (created via /roomConfig/*). storeV1 does
// not own the offering master row — it only owns the bindings (PP / DP / DS)
// hung under the offeringId. Bindings live under the sentinel partition
// `offeringPartitionKey(tenantId)` so they exist independently of any store.
// StoreItems reference an offering by `offeringId` (= roomConfigCardId).
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB } from '@amurahealth/pms-utils';
import { NotFoundError } from '../../../common/errors';
import dbConstants from '../../../common/db.constants';
import {
    GetOfferingRequest,
    OfferingPhysicalProductBindingRow,
    OfferingDigitalProductBindingRow,
    OfferingDigitalServiceBindingRow,
    BasicResponse,
    UpsertOfferingPhysicalProductRequest,
    DeleteOfferingPhysicalProductRequest,
    ListOfferingPhysicalProductsRequest,
    UpsertOfferingDigitalProductRequest,
    DeleteOfferingDigitalProductRequest,
    ListOfferingDigitalProductsRequest,
    UpsertOfferingDigitalServiceRequest,
    DeleteOfferingDigitalServiceRequest,
    ListOfferingDigitalServicesRequest,
    ListOfferingsRequest,
    ListPhysicalServicesRequest,
    OfferingDropdownItem,
} from './offering.types';
import ListOfferingServiceCards, {
    OfferingServiceCardRow,
} from '../../offering-service/services/ListOfferingServiceCards';
import {
    getPhysicalProductBindingByKey,
    getDigitalProductBindingByKey,
    getDigitalServiceBindingByKey,
    listPhysicalProductBindings,
    listDigitalProductBindings,
    listDigitalServiceBindings,
} from './offering.utils';
import GetRoomConfigCardsByTenantId from '../../room-config/services/GetRoomConfigCardsByTenantId';
import { getRoomConfigCard, getServicesForOffering } from '../common/roomConfig.util';
import { writeStoreEntityAuditLog } from '../store/store.utils';
import { getPhysicalProductById } from '../physicalProduct/physicalProduct.utils';
import { getDigitalProductById } from '../digitalProduct/digitalProduct.utils';
import { getDigitalServiceById } from '../digitalService/digitalService.utils';
import {
    skOfferingPhysicalProductBinding,
    skOfferingDigitalProductBinding,
    skOfferingDigitalServiceBinding,
    offeringPartitionKey,
} from '../common/sk';
import { STORE_AUDIT_ACTIONS, STORE_ENTITY_TYPES, STORE_ERROR_MESSAGES } from '../common/store.constants';

// Validate that the supplied offeringId resolves to a roomConfigCard owned by
// the given tenant. Throws NotFoundError otherwise. Returns the card so callers
// can read cached fields (cardName, etc.) without a second roundtrip.
const requireOfferingForTenant = async (offeringId: string, tenantId: string) => {
    const card = await getRoomConfigCard(offeringId);
    if (!card || card.tenantId !== tenantId) {
        throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_NOT_FOUND);
    }
    return card;
};

// Enrich binding rows with the master `title` + `description`. Bindings
// persist IDs only; both are looked up on read so master renames/edits flow
// through without a write-side denormalisation. One getById per unique
// masterId (deduped).
function enrichWithTitle<T, K extends keyof T>(
    rows: T[],
    masterIdKey: K,
    fetchMaster: (id: string) => Promise<{ title?: string; description?: string } | null>,
): Promise<Array<T & { title?: string; description?: string }>> {
    const ids = [...new Set(rows.map((r) => r[masterIdKey] as unknown as string))];
    return Promise.all(ids.map((id) => fetchMaster(id))).then((masters) => {
        const masterMap = new Map(ids.map((id, i) => [id, masters[i]]));
        return rows.map((r) => {
            const m = masterMap.get(r[masterIdKey] as unknown as string);
            return { ...r, title: m?.title, description: m?.description };
        });
    });
}

class OfferingService {
    // ------------------------------------------------------------------------
    // OFFERING DETAIL (read-only — fetched via roomConfig + bindings)

    public async get(data: GetOfferingRequest): Promise<
        BasicResponse<{
            offering: { offeringId: string; offeringName: string; description: string; tenantId: string };
            services: any[];
            physicalProducts: OfferingPhysicalProductBindingRow[];
            digitalProducts: OfferingDigitalProductBindingRow[];
            digitalServices: OfferingDigitalServiceBindingRow[];
        }>
    > {
        const card = await requireOfferingForTenant(data.offeringId, data.tenantId);

        const [services, physicalProducts, digitalProducts, digitalServices] = await Promise.all([
            getServicesForOffering(data.offeringId, data.tenantId),
            listPhysicalProductBindings(data.tenantId, data.offeringId),
            listDigitalProductBindings(data.tenantId, data.offeringId),
            listDigitalServiceBindings(data.tenantId, data.offeringId),
        ]);

        // Enrich each binding array with the master `title` (deduped lookups).
        const [enrichedPP, enrichedDP, enrichedDS] = await Promise.all([
            enrichWithTitle(physicalProducts, 'physicalProductId', getPhysicalProductById),
            enrichWithTitle(digitalProducts, 'digitalProductId', getDigitalProductById),
            enrichWithTitle(digitalServices, 'digitalServiceId', getDigitalServiceById),
        ]);

        return {
            message: 'Offering retrieved',
            body: {
                offering: {
                    offeringId: data.offeringId,
                    offeringName: card.cardName,
                    description: card.description ?? '',
                    tenantId: data.tenantId,
                },
                services,
                physicalProducts: enrichedPP,
                digitalProducts: enrichedDP,
                digitalServices: enrichedDS,
            },
        };
    }

    // ------------------------------------------------------------------------
    // OFFERING ↔ PHYSICAL_PRODUCT BINDINGS

    public async upsertPhysicalProductBinding(
        data: UpsertOfferingPhysicalProductRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        await requireOfferingForTenant(data.offeringId, data.tenantId);

        let created = false;
        let bindingId = data.bindingId;

        if (!bindingId) {
            bindingId = uuidv4();
            const existing = await listPhysicalProductBindings(data.tenantId, data.offeringId);
            if (existing.some((e) => e.physicalProductId === data.physicalProductId)) {
                return {
                    message: STORE_ERROR_MESSAGES.DUPLICATE_OFFERING_PP_BINDING,
                    body: { bindingId: '', created: false },
                };
            }
            created = true;
        } else {
            const existing = await getPhysicalProductBindingByKey(data.tenantId, data.offeringId, bindingId);
            if (!existing) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_PP_BINDING_NOT_FOUND);
            }
        }

        const partition = offeringPartitionKey(data.tenantId);
        const row: OfferingPhysicalProductBindingRow = {
            storeId: partition,
            sk: skOfferingPhysicalProductBinding(data.offeringId, bindingId),
            bindingId,
            offeringId: data.offeringId,
            physicalProductId: data.physicalProductId,
            qty: data.qty,
            isActive: data.isActive ?? true,
            createdBy: data.userId,
            createdOn: new Date().toISOString(),
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: row });

        await writeStoreEntityAuditLog({
            storeId: partition,
            entityType: STORE_ENTITY_TYPES.OFFERING_PP_BINDING,
            actionType: created ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            entityId: bindingId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return { message: 'Physical product binding saved', body: { bindingId, created } };
    }

    public async deletePhysicalProductBinding(
        data: DeleteOfferingPhysicalProductRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const binding = await getPhysicalProductBindingByKey(data.tenantId, data.offeringId, data.bindingId);
        if (!binding) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_PP_BINDING_NOT_FOUND);
        }

        const partition = offeringPartitionKey(data.tenantId);
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            Key: { storeId: partition, sk: binding.sk },
        });

        await writeStoreEntityAuditLog({
            storeId: partition,
            entityType: STORE_ENTITY_TYPES.OFFERING_PP_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            entityId: data.bindingId,
            snapshotBefore: binding as unknown as Record<string, unknown>,
        });

        return { message: 'Physical product binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listPhysicalProductBindings(
        data: ListOfferingPhysicalProductsRequest,
    ): Promise<BasicResponse<{ items: Array<OfferingPhysicalProductBindingRow & { title?: string }> }>> {
        const rows = await listPhysicalProductBindings(data.tenantId, data.offeringId);
        const items = await enrichWithTitle(rows, 'physicalProductId', getPhysicalProductById);
        return { message: 'Physical product bindings retrieved', body: { items } };
    }

    // ------------------------------------------------------------------------
    // OFFERING ↔ DIGITAL_PRODUCT BINDINGS

    public async upsertDigitalProductBinding(
        data: UpsertOfferingDigitalProductRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        await requireOfferingForTenant(data.offeringId, data.tenantId);

        let created = false;
        let bindingId = data.bindingId;

        if (!bindingId) {
            bindingId = uuidv4();
            const existing = await listDigitalProductBindings(data.tenantId, data.offeringId);
            if (existing.some((e) => e.digitalProductId === data.digitalProductId)) {
                return {
                    message: STORE_ERROR_MESSAGES.DUPLICATE_OFFERING_DP_BINDING,
                    body: { bindingId: '', created: false },
                };
            }
            created = true;
        } else {
            const existing = await getDigitalProductBindingByKey(data.tenantId, data.offeringId, bindingId);
            if (!existing) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_DP_BINDING_NOT_FOUND);
            }
        }

        const partition = offeringPartitionKey(data.tenantId);
        const row: OfferingDigitalProductBindingRow = {
            storeId: partition,
            sk: skOfferingDigitalProductBinding(data.offeringId, bindingId),
            bindingId,
            offeringId: data.offeringId,
            digitalProductId: data.digitalProductId,
            qty: data.qty,
            isActive: data.isActive ?? true,
            createdBy: data.userId,
            createdOn: new Date().toISOString(),
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: row });

        await writeStoreEntityAuditLog({
            storeId: partition,
            entityType: STORE_ENTITY_TYPES.OFFERING_DP_BINDING,
            actionType: created ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            entityId: bindingId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return { message: 'Digital product binding saved', body: { bindingId, created } };
    }

    public async deleteDigitalProductBinding(
        data: DeleteOfferingDigitalProductRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const binding = await getDigitalProductBindingByKey(data.tenantId, data.offeringId, data.bindingId);
        if (!binding) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_DP_BINDING_NOT_FOUND);
        }

        const partition = offeringPartitionKey(data.tenantId);
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            Key: { storeId: partition, sk: binding.sk },
        });

        await writeStoreEntityAuditLog({
            storeId: partition,
            entityType: STORE_ENTITY_TYPES.OFFERING_DP_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            entityId: data.bindingId,
            snapshotBefore: binding as unknown as Record<string, unknown>,
        });

        return { message: 'Digital product binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listDigitalProductBindings(
        data: ListOfferingDigitalProductsRequest,
    ): Promise<BasicResponse<{ items: Array<OfferingDigitalProductBindingRow & { title?: string }> }>> {
        const rows = await listDigitalProductBindings(data.tenantId, data.offeringId);
        const items = await enrichWithTitle(rows, 'digitalProductId', getDigitalProductById);
        return { message: 'Digital product bindings retrieved', body: { items } };
    }

    // ------------------------------------------------------------------------
    // OFFERING ↔ DIGITAL_SERVICE BINDINGS

    public async upsertDigitalServiceBinding(
        data: UpsertOfferingDigitalServiceRequest,
    ): Promise<BasicResponse<{ bindingId: string; created: boolean }>> {
        await requireOfferingForTenant(data.offeringId, data.tenantId);

        let created = false;
        let bindingId = data.bindingId;

        if (!bindingId) {
            bindingId = uuidv4();
            const existing = await listDigitalServiceBindings(data.tenantId, data.offeringId);
            if (existing.some((e) => e.digitalServiceId === data.digitalServiceId)) {
                return {
                    message: STORE_ERROR_MESSAGES.DUPLICATE_OFFERING_DS_BINDING,
                    body: { bindingId: '', created: false },
                };
            }
            created = true;
        } else {
            const existing = await getDigitalServiceBindingByKey(data.tenantId, data.offeringId, bindingId);
            if (!existing) {
                throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_DS_BINDING_NOT_FOUND);
            }
        }

        const partition = offeringPartitionKey(data.tenantId);
        const row: OfferingDigitalServiceBindingRow = {
            storeId: partition,
            sk: skOfferingDigitalServiceBinding(data.offeringId, bindingId),
            bindingId,
            offeringId: data.offeringId,
            digitalServiceId: data.digitalServiceId,
            isActive: data.isActive ?? true,
            createdBy: data.userId,
            createdOn: new Date().toISOString(),
        };

        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_STORES, Item: row });

        await writeStoreEntityAuditLog({
            storeId: partition,
            entityType: STORE_ENTITY_TYPES.OFFERING_DS_BINDING,
            actionType: created ? STORE_AUDIT_ACTIONS.CREATE : STORE_AUDIT_ACTIONS.UPDATE,
            changedBy: data.userId,
            entityId: bindingId,
            snapshotAfter: row as unknown as Record<string, unknown>,
        });

        return { message: 'Digital service binding saved', body: { bindingId, created } };
    }

    public async deleteDigitalServiceBinding(
        data: DeleteOfferingDigitalServiceRequest,
    ): Promise<BasicResponse<{ bindingId: string }>> {
        const binding = await getDigitalServiceBindingByKey(data.tenantId, data.offeringId, data.bindingId);
        if (!binding) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.OFFERING_DS_BINDING_NOT_FOUND);
        }

        const partition = offeringPartitionKey(data.tenantId);
        await PMS_DB.delete({
            TableName: dbConstants.TABLENAMES.STORE_V1_STORES,
            Key: { storeId: partition, sk: binding.sk },
        });

        await writeStoreEntityAuditLog({
            storeId: partition,
            entityType: STORE_ENTITY_TYPES.OFFERING_DS_BINDING,
            actionType: STORE_AUDIT_ACTIONS.DELETE,
            changedBy: data.userId,
            entityId: data.bindingId,
            snapshotBefore: binding as unknown as Record<string, unknown>,
        });

        return { message: 'Digital service binding deleted', body: { bindingId: data.bindingId } };
    }

    public async listDigitalServiceBindings(
        data: ListOfferingDigitalServicesRequest,
    ): Promise<BasicResponse<{ items: Array<OfferingDigitalServiceBindingRow & { title?: string }> }>> {
        const rows = await listDigitalServiceBindings(data.tenantId, data.offeringId);
        const items = await enrichWithTitle(rows, 'digitalServiceId', getDigitalServiceById);
        return { message: 'Digital service bindings retrieved', body: { items } };
    }

    // ------------------------------------------------------------------------
    // OFFERINGS DROPDOWN (sourced from room-config)

    public async list(
        data: ListOfferingsRequest,
    ): Promise<BasicResponse<{ items: OfferingDropdownItem[]; nextToken?: string }>> {
        const exclusiveStartKey = data.nextToken
            ? (JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8')) as Record<string, unknown>)
            : undefined;

        const res = await new GetRoomConfigCardsByTenantId().get({
            tenantId: data.tenantId,
            limit: data.limit,
            exclusiveStartKey,
            namePrefix: data.offeringNamePrefix,
        });

        const items: OfferingDropdownItem[] = (res?.body?.roomConfigCards ?? []).map((rc) => ({
            offeringId: rc.roomConfigCardId,
            offeringName: rc.cardName,
            description: rc.description ?? '',
        }));

        const nextToken = res?.body?.lastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.body.lastEvaluatedKey)).toString('base64')
            : undefined;

        return { message: 'Offerings retrieved', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------
    // PHYSICAL SERVICES (sourced from offering-service-card table)
    //
    // Paginated list for the back-office FE. Data lives in the offering-service
    // module; we just wrap its DB read with the standard base64 nextToken
    // convention and surface it on the storeV1 public namespace.

    public async listPhysicalServices(
        data: ListPhysicalServicesRequest,
    ): Promise<BasicResponse<{ items: OfferingServiceCardRow[]; count: number; nextToken?: string }>> {
        const exclusiveStartKey = data.nextToken
            ? (JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8')) as Record<string, unknown>)
            : undefined;

        const res = await new ListOfferingServiceCards().get({
            tenantId: data.tenantId,
            namePrefix: data.namePrefix,
            activeOnly: data.activeOnly,
            limit: data.limit,
            exclusiveStartKey,
        });

        const nextToken = res.lastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.lastEvaluatedKey)).toString('base64')
            : undefined;

        return {
            message: 'Physical services retrieved',
            body: { items: res.items, count: res.items.length, nextToken },
        };
    }
}

export default new OfferingService();
