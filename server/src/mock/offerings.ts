// Stateful mock of the storeV1 offering endpoints (offering IS a room-config
// card). Covers the offerings list, the denormalised offering/get view with
// stateful product/service bindings, binding upsert/delete/list, and
// storeItem/listByOffering. Seeded to match the reference detail screen.
import { randomUUID } from 'node:crypto';
import type { MockResult } from './stores.js';
import { digitalProducts, digitalServices, physicalProducts, titleOf } from './catalog.js';

const TENANT = 'amura';
const now = new Date().toISOString();

interface Offering {
    offeringId: string;
    offeringName: string;
    description: string;
}

interface PpBinding { bindingId: string; offeringId: string; physicalProductId: string; title?: string; qty?: number; isActive?: boolean; createdBy: string; createdOn: string }
interface DpBinding { bindingId: string; offeringId: string; digitalProductId: string; title?: string; qty?: number; isActive?: boolean; createdBy: string; createdOn: string }
interface DsBinding { bindingId: string; offeringId: string; digitalServiceId: string; title?: string; isActive?: boolean; createdBy: string; createdOn: string }
interface StoreItem { storeItemId: string; storeId: string; offeringId: string; qty?: number; tenantId: string; createdBy: string; createdOn: string }

const EXAMPLE = 'a3677ad0-32b4-4bf0-b658-a1f55b47b2f7';

const offerings: Offering[] = [
    { offeringId: EXAMPLE, offeringName: 'claude_roomConfigs', description: 'claude_roomConfig' },
    { offeringId: '00000000-0000-0000-0000-0000000000d1', offeringName: 'DRP', description: 'Diabetes Reversal Program' },
    { offeringId: '00000000-0000-0000-0000-0000000000a1', offeringName: 'Alpha', description: 'Alpha wellness program' },
    { offeringId: '00000000-0000-0000-0000-0000000000h1', offeringName: 'HIC', description: 'Health Improvement Care' },
    { offeringId: '00000000-0000-0000-0000-0000000000h3', offeringName: 'HEC', description: 'Health Enhancement Care' },
];

const pp: Record<string, PpBinding[]> = {
    [EXAMPLE]: [
        { bindingId: randomUUID(), offeringId: EXAMPLE, physicalProductId: physicalProducts[0].id, title: 'Amura B', qty: 1321465489, isActive: true, createdBy: 'seed', createdOn: now },
    ],
};
const dp: Record<string, DpBinding[]> = {
    [EXAMPLE]: [
        { bindingId: randomUUID(), offeringId: EXAMPLE, digitalProductId: digitalProducts[0].id, title: 'Test Digital Product', qty: 1, isActive: true, createdBy: 'seed', createdOn: now },
    ],
};
const ds: Record<string, DsBinding[]> = {
    [EXAMPLE]: [
        { bindingId: randomUUID(), offeringId: EXAMPLE, digitalServiceId: digitalServices[0].id, title: 'Virtual Consultation', isActive: true, createdBy: 'seed', createdOn: now },
        { bindingId: randomUUID(), offeringId: EXAMPLE, digitalServiceId: digitalServices[1].id, title: 'Test Digital Service', isActive: true, createdBy: 'seed', createdOn: now },
    ],
};
const storeItems: Record<string, StoreItem[]> = {
    [EXAMPLE]: [
        { storeItemId: '6f9dd125-3ca7-4b55-a9bc-e0a7245cb4b2', storeId: '69e58795-caf1-434b-8c6f-c3078a58b48e', offeringId: EXAMPLE, qty: 1, tenantId: TENANT, createdBy: 'seed', createdOn: now },
        { storeItemId: '3797edcf-e96c-48e1-b485-99bdd5c3edc4', storeId: '78ae814d-4241-4dcc-885d-27e003215b83', offeringId: EXAMPLE, qty: 1, tenantId: TENANT, createdBy: 'seed', createdOn: now },
        { storeItemId: '0a7d4ab3-2c05-4def-994c-33e80e70ec2a', storeId: 'a9922cdc-a01e-4097-8bdb-48886c7d8804', offeringId: EXAMPLE, qty: 1, tenantId: TENANT, createdBy: 'seed', createdOn: now },
    ],
};

const ok = (body: unknown): MockResult => ({ status: 200, json: { message: 'OK', body } });

export function handleOffering(path: string, p: Record<string, unknown>): MockResult {
    const offeringId = String(p.offeringId ?? '');

    if (path === '/storeV1/offerings/list') {
        const prefix = typeof p.offeringNamePrefix === 'string' ? p.offeringNamePrefix.toLowerCase() : '';
        const items = offerings.filter((o) => (prefix ? o.offeringName.toLowerCase().startsWith(prefix) : true));
        return ok({ items, nextToken: null });
    }

    if (path === '/storeV1/storeItem/listByOffering') {
        return ok({ items: storeItems[offeringId] ?? [], nextToken: null });
    }

    if (path === '/storeV1/offering/get') {
        const offering = offerings.find((o) => o.offeringId === offeringId) ?? {
            offeringId,
            offeringName: 'Offering',
            description: '',
        };
        return ok({
            offering: { ...offering, tenantId: TENANT },
            services: [],
            physicalProducts: pp[offeringId] ?? [],
            digitalProducts: dp[offeringId] ?? [],
            digitalServices: ds[offeringId] ?? [],
        });
    }

    if (path === '/storeV1/offering/physicalServices/list') return ok({ items: [], count: 0, nextToken: null });

    // --- Physical product bindings ------------------------------------------
    if (path === '/storeV1/offering/physicalProduct/list') return ok({ items: pp[offeringId] ?? [] });
    if (path === '/storeV1/offering/physicalProduct/upsert') {
        const id = String(p.physicalProductId ?? '');
        const bindingId = randomUUID();
        (pp[offeringId] ??= []).push({ bindingId, offeringId, physicalProductId: id, title: titleOf(physicalProducts, id), qty: Number(p.qty ?? 0), isActive: true, createdBy: 'mock', createdOn: new Date().toISOString() });
        return ok({ bindingId, created: true });
    }
    if (path === '/storeV1/offering/physicalProduct/delete') {
        pp[offeringId] = (pp[offeringId] ?? []).filter((b) => b.bindingId !== p.bindingId);
        return ok({ bindingId: p.bindingId });
    }

    // --- Digital product bindings -------------------------------------------
    if (path === '/storeV1/offering/digitalProduct/list') return ok({ items: dp[offeringId] ?? [] });
    if (path === '/storeV1/offering/digitalProduct/upsert') {
        const id = String(p.digitalProductId ?? '');
        const bindingId = randomUUID();
        (dp[offeringId] ??= []).push({ bindingId, offeringId, digitalProductId: id, title: titleOf(digitalProducts, id), qty: Number(p.qty ?? 0), isActive: true, createdBy: 'mock', createdOn: new Date().toISOString() });
        return ok({ bindingId, created: true });
    }
    if (path === '/storeV1/offering/digitalProduct/delete') {
        dp[offeringId] = (dp[offeringId] ?? []).filter((b) => b.bindingId !== p.bindingId);
        return ok({ bindingId: p.bindingId });
    }

    // --- Digital service bindings -------------------------------------------
    if (path === '/storeV1/offering/digitalService/list') return ok({ items: ds[offeringId] ?? [] });
    if (path === '/storeV1/offering/digitalService/upsert') {
        const id = String(p.digitalServiceId ?? '');
        const bindingId = randomUUID();
        (ds[offeringId] ??= []).push({ bindingId, offeringId, digitalServiceId: id, title: titleOf(digitalServices, id), isActive: true, createdBy: 'mock', createdOn: new Date().toISOString() });
        return ok({ bindingId, created: true });
    }
    if (path === '/storeV1/offering/digitalService/delete') {
        ds[offeringId] = (ds[offeringId] ?? []).filter((b) => b.bindingId !== p.bindingId);
        return ok({ bindingId: p.bindingId });
    }

    return ok({});
}
