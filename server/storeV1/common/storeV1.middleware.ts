// ============================================================================
// STORE V1 — Per-route auth/decrypt middleware.
//
// The global middlewares in app.ts bypass every /storeV1/* path; whatever
// chain a storeV1 route declares is the only thing that runs. Each route
// MUST start its handler list with `...storeV1Route({ auth, encryption })`
// or the request passes through with no gates at all.
//
// Two independent toggles:
//   auth:       'public'  → skip authorize
//               'private' → run authorize
//   encryption: 'off'     → body is plaintext, skip decrypt
//               'on'      → body is encrypted, run decrypt
//
// Behaviour mirrors app.ts:233-269 — same `dev` short-circuit, same
// public-encrypted body re-wrap. Keep both in sync.
// ============================================================================

import type { Request, RequestHandler, Response, NextFunction } from 'express';
import { authorizeMiddleware, decryptPayLoadMiddleware } from '../../../middleware/authMiddleware';

export interface StoreV1RouteOptions {
    auth: 'public' | 'private';
    encryption: 'on' | 'off';
}

export const storeV1Route = (opts: StoreV1RouteOptions): RequestHandler[] => {
    const chain: RequestHandler[] = [];

    if (opts.auth === 'private') {
        chain.push(authorizeMiddleware);
    }

    if (opts.encryption === 'on') {
        chain.push((req: Request, res: Response, next: NextFunction) => {
            if (process.env.ENVIRONMENT === 'dev') return next();
            if (opts.auth === 'public') {
                req.body = { payLoad: { payLoad: req.body.payLoad } };
            }
            return decryptPayLoadMiddleware(req, res, next);
        });
    }

    return chain;
};
