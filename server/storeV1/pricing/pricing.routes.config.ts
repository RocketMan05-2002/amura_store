// ============================================================================
// STORE V1 / PRICING — Routes
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import PricingController from './pricing.controller';
import PricingValidator from './pricing.validator';

export default class StoreV1PricingRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1PricingRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/pricing/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PricingValidator.validateUpsert,
                PricingController.upsert,
            );
        this.app
            .route('/storeV1/pricing/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PricingValidator.validateDelete,
                PricingController.delete,
            );
        this.app
            .route('/storeV1/pricing/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PricingValidator.validateList,
                PricingController.list,
            );
        this.app
            .route('/storeV1/pricing/listByRegion')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PricingValidator.validateListByRegion,
                PricingController.listByRegion,
            );
        return this.app;
    }
}
