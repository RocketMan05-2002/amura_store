// ============================================================================
// STORE V1 — Room-config readers (offering source for storeV1 back-office)
//
// In storeV1 back-office terminology, an "offering" IS a room-config card.
// Field name `offeringId` carries the value of `roomConfigCardId`.
//
// Two helpers:
//   - getRoomConfigCard(offeringId)            → master row + cardName
//   - getServicesForOffering(offeringId)       → flat services[] (the same
//     shape pms-offerings emits; computed via the room-config traversal:
//       ROOM_CONFIG_SERVICETREE_MAPPINGS
//         → POOL_SERVICE_MAPPINGS_XREF
//         → SERVICE_POOL_MAPPINGS
//         → SERVICE_TREE_CARDS (name)
//         → OFFERING_SERVICE_CARD (name, viewConfigId, nameCardVisibility)
//         → SERVICE_TREE_SERVICE_XREF (assignmentOrder, serviceHierarchy)
//     )
// The traversal mirrors CreatePMSOfferings.fetchServiceTreeConfigurations +
// generateOfferingRecord, lifted into a pure read so storeV1 doesn't have to
// touch the room-config module.
// ============================================================================
import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import { RoomConfigCard } from '../../room-config/room-config.types';

export interface OfferingService {
    serviceId: string; // service card cardName (matches pms-offerings shape)
    serviceTreeName: string;
    assignmentOrder: number;
    serviceHierarchy: number;
    isAutoAssign: boolean;
    myListVisibility: boolean;
    viewConfigId: string;
}

export const getRoomConfigCard = async (offeringId: string): Promise<RoomConfigCard | null> => {
    const res = (await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.ROOM_CONFIG_CARDS,
        Key: { roomConfigCardId: offeringId },
    })) as { Item?: RoomConfigCard };
    return res?.Item ?? null;
};

interface ServiceTreeMappingRow {
    roomConfigCardId: string;
    serviceTreeCardId: string;
    deploymentOrder?: number;
    [k: string]: unknown;
}

interface PoolServiceXrefRow {
    roomConfigId: string;
    serviceId: string;
    poolId: string;
    [k: string]: unknown;
}

interface ServicePoolMappingRow {
    roomConfigCardId: string;
    serviceId: string;
    'serviceTreeId~serviceId'?: string;
    [k: string]: unknown;
}

interface ServiceTreeCardRow {
    cardId: string;
    cardName?: string;
    [k: string]: unknown;
}

interface OfferingServiceCardRow {
    cardId: string;
    cardName?: string;
    viewConfigId?: string;
    nameCardVisibility?: boolean;
    [k: string]: unknown;
}

interface ServiceTreeServiceXrefRow {
    serviceTreeCardId: string;
    offeringServiceCardId: string;
    assignmentOrder?: number;
    serviceHierarchy?: number;
    isActive?: boolean;
    [k: string]: unknown;
}

const queryAll = async <T>(params: Record<string, unknown>): Promise<T[]> => {
    const all: T[] = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
        const p = lastKey ? { ...params, ExclusiveStartKey: lastKey } : params;
        const res = (await PMS_DB.query(p)) as unknown as {
            Items?: T[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        if (res?.Items?.length) all.push(...res.Items);
        lastKey = res?.LastEvaluatedKey;
    } while (lastKey);
    return all;
};

export const getServicesForOffering = async (offeringId: string, tenantId: string): Promise<OfferingService[]> => {
    // 1. service-tree mappings for this room-config
    const serviceTreeMappings = await queryAll<ServiceTreeMappingRow>({
        TableName: dbConstants.TABLENAMES.ROOM_CONFIG_SERVICETREE_MAPPINGS,
        IndexName: dbConstants.TABLEINDEXNAMES.ROOM_CONFIG_CARD_ID_CREATED_ON_INDEX,
        KeyConditionExpression: 'roomConfigCardId = :rc',
        ExpressionAttributeValues: { ':rc': offeringId },
    });
    if (serviceTreeMappings.length === 0) return [];

    // 2. pool↔service xref → which pools each service belongs to (only used to bound the service set)
    const poolServiceXref = await queryAll<PoolServiceXrefRow>({
        TableName: dbConstants.TABLENAMES.POOL_SERVICE_MAPPINGS_XREF,
        IndexName: dbConstants.TABLEINDEXNAMES.ROOM_CONFIG_ID_INDEX,
        KeyConditionExpression: 'roomConfigId = :rc',
        ExpressionAttributeValues: { ':rc': offeringId },
    });
    const validServiceIds = new Set<string>(poolServiceXref.map((x) => x.serviceId));

    // 3. service-pool mappings → which service belongs to which tree
    const poolMappings = await queryAll<ServicePoolMappingRow>({
        TableName: dbConstants.TABLENAMES.SERVICE_POOL_MAPPINGS,
        IndexName: dbConstants.TABLEINDEXNAMES.ROOM_CONFIG_CARD_ID_CREATED_ON_INDEX,
        KeyConditionExpression: 'roomConfigCardId = :rc',
        ExpressionAttributeValues: { ':rc': offeringId },
    });

    // 4. collect unique ids to fetch in parallel
    const serviceTreeIds = new Set<string>();
    const serviceCardIds = new Set<string>();
    const treeToServiceIds = new Map<string, string[]>(); // serviceTreeId → serviceIds[]

    for (const tm of serviceTreeMappings) {
        if (tm.serviceTreeCardId) serviceTreeIds.add(tm.serviceTreeCardId);
    }
    for (const pm of poolMappings) {
        const key = pm['serviceTreeId~serviceId'];
        if (!key) continue;
        const [treeId, serviceId] = key.split('~');
        if (!treeId || !serviceId) continue;
        if (!validServiceIds.has(serviceId)) continue;
        serviceCardIds.add(serviceId);
        const list = treeToServiceIds.get(treeId) ?? [];
        if (!list.includes(serviceId)) list.push(serviceId);
        treeToServiceIds.set(treeId, list);
    }

    // 5. fetch tree-cards + service-cards in parallel
    const treeCardFetches = Array.from(serviceTreeIds).map(async (id) => {
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.SERVICE_TREE_CARDS,
            Key: { cardId: id, tenantId },
        })) as { Item?: ServiceTreeCardRow };
        return [id, res?.Item ?? null] as const;
    });
    const serviceCardFetches = Array.from(serviceCardIds).map(async (id) => {
        const res = (await PMS_DB.get({
            TableName: dbConstants.TABLENAMES.OFFERING_SERVICE_CARD,
            Key: { cardId: id },
        })) as { Item?: OfferingServiceCardRow };
        return [id, res?.Item ?? null] as const;
    });

    // 6. per-tree xref rows give us assignmentOrder + serviceHierarchy per service
    const xrefFetches = Array.from(serviceTreeIds).map(async (id) => {
        const rows = await queryAll<ServiceTreeServiceXrefRow>({
            TableName: dbConstants.TABLENAMES.SERVICE_TREE_SERVICE_XREF,
            KeyConditionExpression: 'serviceTreeCardId = :t',
            ExpressionAttributeValues: { ':t': id },
        });
        const map = new Map<string, ServiceTreeServiceXrefRow>();
        for (const r of rows) map.set(r.offeringServiceCardId, r);
        return [id, map] as const;
    });

    const [treePairs, servicePairs, xrefPairs] = await Promise.all([
        Promise.all(treeCardFetches),
        Promise.all(serviceCardFetches),
        Promise.all(xrefFetches),
    ]);

    const treeCardMap = new Map(treePairs);
    const serviceCardMap = new Map(servicePairs);
    const xrefMap = new Map(xrefPairs);

    // 7. assemble flat services[] sorted by (treeDeployment, assignmentOrder)
    type RankedService = { service: OfferingService; globalOrder: number };
    const ranked: RankedService[] = [];
    const sortedTrees = [...serviceTreeMappings].sort((a, b) => (a.deploymentOrder ?? 0) - (b.deploymentOrder ?? 0));

    for (const tm of sortedTrees) {
        const treeId = tm.serviceTreeCardId;
        const deployment = tm.deploymentOrder ?? 0;
        const treeCard = treeCardMap.get(treeId);
        const serviceTreeName = treeCard?.cardName ?? 'Unknown';
        const xrefForTree = xrefMap.get(treeId) ?? new Map<string, ServiceTreeServiceXrefRow>();

        for (const serviceId of treeToServiceIds.get(treeId) ?? []) {
            const serviceCard = serviceCardMap.get(serviceId);
            const xref = xrefForTree.get(serviceId);
            if (!xref) continue;

            ranked.push({
                service: {
                    serviceId: serviceCard?.cardName ?? serviceId,
                    serviceTreeName,
                    assignmentOrder: xref.assignmentOrder ?? 0,
                    serviceHierarchy: xref.serviceHierarchy ?? 1,
                    isAutoAssign: true,
                    myListVisibility: serviceCard?.nameCardVisibility !== false,
                    viewConfigId: serviceCard?.viewConfigId ?? '',
                },
                globalOrder: deployment * 1000 + (xref.assignmentOrder ?? 0),
            });
        }
    }

    ranked.sort((a, b) => a.globalOrder - b.globalOrder);
    return ranked.map((r, i) => ({ ...r.service, assignmentOrder: i }));
};
