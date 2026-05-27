// ============================================================================
// STORE V1 / PAYMENT — Routes
//
// Single webhook endpoint. Public (no JWT — signature is the auth). NOT
// JSON-parsed: the raw body is required so we can verify the HMAC against
// the exact bytes the gateway signed. The raw-body middleware for this
// route is mounted in app.ts BEFORE express.json() (mirrors how
// /periskope/v1/webhook is handled).
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import { storeV1Route } from '../common/storeV1.middleware';
import PaymentController from './payment.controller';

export default class StoreV1PaymentRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1PaymentRoutes');
    }

    configureRoutes(): express.Application {
        this.app.route('/storeV1/payment/webhook').post(
            ...storeV1Route({ auth: 'public', encryption: 'off' }),
            // No ApiCommons.preset, no validator — req.body is a raw Buffer
            // here per the upstream express.raw middleware in app.ts.
            (req, res) => PaymentController.webhook(req, res),
        );

        return this.app;
    }
}
