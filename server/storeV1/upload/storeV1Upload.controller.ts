// Presigned-PUT/GET URL endpoints for the store back office. Wraps the
// existing api/presignedUrl/controller handlers.
//
// Mounted at POST /storeV1/upload/{presigned, presigned-get} with
// storeV1Route({ auth: 'public', encryption: 'off' }) — the global authorize
// and decrypt middlewares are skipped. We re-do JWT verification inside each
// controller method so unauthenticated callers can't mint presigned URLs
// against arbitrary keys.

import express from 'express';
import log from '../../../common/logger';
import authService from '../../common/auth.service';
import { getPresignedUploadUrl, getPresignedUrl } from '../../presignedUrl/controller';

async function verifyAuth(req: express.Request, res: express.Response): Promise<boolean> {
    try {
        await authService.authorize(req.headers.authorization ?? 'Bearer NO_TOKEN');
        return true;
    } catch (err: any) {
        log.error('StoreV1Upload::Controller::auth::Error', err?.message);
        res.status(401).send({ Status: 'Failure', Message: 'Authentication Failed' });
        return false;
    }
}

class StoreV1UploadController {
    async presigned(req: express.Request, res: express.Response) {
        log.info('StoreV1Upload::Controller::presigned::REQ_ID', JSON.stringify(req.body?.REQ_ID));
        if (!(await verifyAuth(req, res))) return;
        return getPresignedUploadUrl(req, res);
    }

    async presignedGet(req: express.Request, res: express.Response) {
        log.info('StoreV1Upload::Controller::presignedGet::REQ_ID', JSON.stringify(req.body?.REQ_ID));
        if (!(await verifyAuth(req, res))) return;
        return getPresignedUrl(req, res);
    }
}

export default new StoreV1UploadController();
