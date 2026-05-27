// Seed catalogs (physical/digital products, digital services) for offline mock
// mode. These back the offering "Add ___" dropdowns and the binding titles.
import type { MockResult } from './stores.js';

export interface CatalogItem {
    id: string;
    title: string;
}

export const physicalProducts: CatalogItem[] = [
    { id: '997424d8-3824-429e-929e-dc9f0fb069c1', title: 'Amura B' },
    { id: 'b1a2c3d4-0001-4a10-9f01-aa0000000001', title: 'Yoga Mat' },
    { id: 'b1a2c3d4-0002-4a10-9f01-aa0000000002', title: 'Resistance Band' },
];

export const digitalProducts: CatalogItem[] = [
    { id: '039384dd-f71b-4a9a-9e47-39a61758b196', title: 'Test Digital Product' },
    { id: 'd1a2c3d4-0001-4a10-9f01-bb0000000001', title: 'Nutrition E-book' },
];

export const digitalServices: CatalogItem[] = [
    { id: 'b0852ccc-3fc0-4d9f-8ae2-ab820abd08fb', title: 'Virtual Consultation' },
    { id: '1bca5f31-d891-4f1e-967c-262baedb9120', title: 'Test Digital Service' },
];

export function titleOf(items: CatalogItem[], id: string): string | undefined {
    return items.find((i) => i.id === id)?.title;
}

const ok = (body: unknown): MockResult => ({ status: 200, json: { message: 'OK', body } });

// /storeV1/physicalProduct/list etc. — the back-office product list shape is
// { items, nextToken }, with master rows keyed by their own id field + title.
export function handleCatalogList(path: string): MockResult {
    if (path === '/storeV1/physicalProduct/list') {
        return ok({ items: physicalProducts.map((p) => ({ physicalProductId: p.id, title: p.title, isActive: true })), nextToken: null });
    }
    if (path === '/storeV1/digitalProduct/list') {
        return ok({ items: digitalProducts.map((p) => ({ digitalProductId: p.id, title: p.title, isActive: true })), nextToken: null });
    }
    // digitalService/list
    return ok({
        items: digitalServices.map((s) => ({ digitalServiceId: s.id, title: s.title, isActive: true, length: 0, lengthUnit: 'Days' })),
        nextToken: null,
    });
}
