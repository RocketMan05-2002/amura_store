// In-memory, stateful mock of the storeV1 /store/* endpoints. Persists for the
// life of the gateway process so create/edit/delete/default all behave like the
// real backend during offline development. Seeded to match the reference UI.
import { randomUUID } from 'node:crypto';

interface StoreRow {
    storeId: string;
    sk: 'META';
    tenantId: string;
    name: string;
    description?: string;
    isDefault: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

const now = new Date().toISOString();
const TENANT = 'amura';

const seed: StoreRow[] = [
    mk('AMURA_HYD', '69e58795-caf1-434b-8c6f-c3078a58b48e', false),
    mk('GOAT', 'a9922cdc-a01e-4097-8bdb-48886c7d8804', false),
    mk('ZAARA', '78ae814d-4241-4dcc-885d-27e003215b83', false),
    mk('new store for test', '1fc94111-71a0-43c1-8b63-651f558c7d80', true),
];

function mk(name: string, storeId: string, isDefault: boolean): StoreRow {
    return { storeId, sk: 'META', tenantId: TENANT, name, isDefault, createdBy: 'seed', createdOn: now };
}

let stores: StoreRow[] = [...seed];

export interface MockResult {
    status: number;
    json: unknown;
}

const ok = (body: unknown): MockResult => ({ status: 200, json: { message: 'OK', body } });
const notFound = (): MockResult => ({ status: 404, json: { message: 'Store not found' } });

export function handleStore(path: string, p: Record<string, unknown>): MockResult {
    const action = path.replace('/storeV1/store/', '');

    switch (action) {
        case 'list': {
            const prefix = typeof p.namePrefix === 'string' ? p.namePrefix.toLowerCase() : '';
            const items = stores
                .filter((s) => (prefix ? s.name.toLowerCase().startsWith(prefix) : true))
                .sort((a, b) => a.name.localeCompare(b.name));
            return ok({ items, nextToken: null });
        }
        case 'get': {
            const s = stores.find((x) => x.storeId === p.storeId);
            return s ? ok(s) : notFound();
        }
        case 'getDefault':
            return ok({ store: stores.find((s) => s.isDefault) ?? null });
        case 'create': {
            const isDefault = Boolean(p.isDefault);
            if (isDefault) stores.forEach((s) => (s.isDefault = false));
            const row = mk(String(p.name ?? 'Untitled'), randomUUID(), isDefault);
            row.description = typeof p.description === 'string' ? p.description : undefined;
            row.createdBy = 'mock';
            stores.push(row);
            return ok({ storeId: row.storeId });
        }
        case 'update': {
            const s = stores.find((x) => x.storeId === p.storeId);
            if (!s) return notFound();
            if (typeof p.name === 'string') s.name = p.name;
            if (typeof p.description === 'string') s.description = p.description;
            if (p.deleteImage) delete (s as unknown as Record<string, unknown>).image;
            if (typeof p.isDefault === 'boolean') {
                if (p.isDefault) stores.forEach((x) => (x.isDefault = false));
                s.isDefault = p.isDefault;
            }
            s.updatedOn = new Date().toISOString();
            return ok({ storeId: s.storeId });
        }
        case 'setDefault': {
            const s = stores.find((x) => x.storeId === p.storeId);
            if (!s) return notFound();
            stores.forEach((x) => (x.isDefault = false));
            s.isDefault = true;
            return ok({ storeId: s.storeId });
        }
        case 'delete': {
            const before = stores.length;
            stores = stores.filter((x) => x.storeId !== p.storeId);
            return stores.length < before ? ok({ storeId: p.storeId }) : notFound();
        }
        case 'history':
            return ok({ items: [], nextToken: null });
        default:
            return ok({});
    }
}
