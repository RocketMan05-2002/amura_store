// ============================================================================
// STORE V1 / OFFERING — Routes
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import OfferingController from './offering.controller';
import OfferingValidator from './offering.validator';

export default class StoreV1OfferingRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1OfferingRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/offering/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateGet,
                OfferingController.getOffering,
            );

        this.app
            .route('/storeV1/offering/physicalProduct/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateUpsertPhysicalProduct,
                OfferingController.upsertPhysicalProduct,
            );

        this.app
            .route('/storeV1/offering/physicalProduct/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateDeletePhysicalProduct,
                OfferingController.deletePhysicalProduct,
            );

        this.app
            .route('/storeV1/offering/physicalProduct/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateListPhysicalProducts,
                OfferingController.listPhysicalProducts,
            );

        this.app
            .route('/storeV1/offering/digitalProduct/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateUpsertDigitalProduct,
                OfferingController.upsertDigitalProduct,
            );

        this.app
            .route('/storeV1/offering/digitalProduct/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateDeleteDigitalProduct,
                OfferingController.deleteDigitalProduct,
            );

        this.app
            .route('/storeV1/offering/digitalProduct/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateListDigitalProducts,
                OfferingController.listDigitalProducts,
            );

        this.app
            .route('/storeV1/offering/digitalService/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateUpsertDigitalService,
                OfferingController.upsertDigitalService,
            );

        this.app
            .route('/storeV1/offering/digitalService/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateDeleteDigitalService,
                OfferingController.deleteDigitalService,
            );

        this.app
            .route('/storeV1/offering/digitalService/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateListDigitalServices,
                OfferingController.listDigitalServices,
            );

        this.app
            .route('/storeV1/offerings/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateListOfferings,
                OfferingController.listOfferings,
            );

        this.app
            .route('/storeV1/offering/physicalServices/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OfferingValidator.validateListPhysicalServices,
                OfferingController.listPhysicalServices,
            );

        return this.app;
    }
}
