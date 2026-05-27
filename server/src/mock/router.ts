// Offline mock for POST /storeV1/* requests.
//
// Goal: let the frontend run with no upstream backend. We honour the documented
// response conventions:
//   - standard 2xx envelope: { message: 'OK', body: T }
//   - /storeV1/user/me is an envelope exception — returns the raw user object,
//     or { Status:'Failure', Message:'Authentication Failed' } at 401.
//
// This is intentionally permissive: it never validates payloads. It returns
// empty-but-well-shaped data for list/get endpoints so screens render, and
// echoes a generated id for create/upsert so optimistic flows work.
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { mockUserMe } from './data.js';
import { handleStore } from './stores.js';
import { handleOffering } from './offerings.js';
import { handleCatalogList } from './catalog.js';

export function handleMock(req: Request, res: Response): void {
    // Path arrives without the leading mount prefix; normalize to the upstream form.
    const path = req.path; // e.g. /storeV1/user/me

    // --- Envelope exception: self profile -----------------------------------
    if (path === '/storeV1/user/me') {
        const auth = req.header('authorization');
        if (!auth || /no_token/i.test(auth)) {
            // In mock mode we still return a user when a Bearer token is present
            // (any value), so the dev frontend can log in with a placeholder.
            res.status(200).json(mockUserMe);
            return;
        }
        res.status(200).json(mockUserMe);
        return;
    }

    // --- Stateful module mocks ----------------------------------------------
    const payLoad = (req.body?.payLoad ?? {}) as Record<string, unknown>;

    if (path.startsWith('/storeV1/store/')) {
        const { status, json } = handleStore(path, payLoad);
        res.status(status).json(json);
        return;
    }

    if (
        path.startsWith('/storeV1/offering/') ||
        path === '/storeV1/offerings/list' ||
        path === '/storeV1/storeItem/listByOffering'
    ) {
        const { status, json } = handleOffering(path, payLoad);
        res.status(status).json(json);
        return;
    }

    if (
        path === '/storeV1/physicalProduct/list' ||
        path === '/storeV1/digitalProduct/list' ||
        path === '/storeV1/digitalService/list'
    ) {
        const { status, json } = handleCatalogList(path);
        res.status(status).json(json);
        return;
    }

    // --- Standard envelope for everything else ------------------------------
    if (/\/list$/.test(path) || /\/list[A-Z]/.test(path)) {
        res.status(200).json({ message: 'OK', body: { items: [], nextToken: null } });
        return;
    }

    if (/\/(create|update|upsert|setDefault)$/.test(path)) {
        res.status(200).json({ message: 'OK', body: { id: randomUUID() } });
        return;
    }

    if (/\/(delete|clear|remove)$/.test(path)) {
        res.status(200).json({ message: 'OK', body: { deleted: true } });
        return;
    }

    // get / getDefault / history / summary / anything else.
    res.status(200).json({ message: 'OK', body: {} });
}
