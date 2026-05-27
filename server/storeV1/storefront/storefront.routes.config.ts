// ============================================================================
// STORE V1 / STOREFRONT — Routes
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import StorefrontController from './storefront.controller';
import StorefrontValidator from './storefront.validator';

export default class StoreV1StorefrontRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1StorefrontRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/storefront/list')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                StorefrontValidator.validateList,
                StorefrontController.listStorefront,
            );
        return this.app;
    }
}
