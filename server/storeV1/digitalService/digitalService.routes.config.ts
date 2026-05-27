// ============================================================================
// STORE V1 / DIGITAL SERVICE — Route definitions
// All endpoints are POST and read payload from req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import DigitalServiceController from './digitalService.controller';
import DigitalServiceValidator from './digitalService.validator';

export default class StoreV1DigitalServiceRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1DigitalServiceRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // DIGITAL SERVICE — CRUD
        // ====================================================================
        this.app
            .route('/storeV1/digitalService/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalServiceValidator.validateCreate,
                DigitalServiceController.createDigitalService,
            );

        this.app
            .route('/storeV1/digitalService/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalServiceValidator.validateUpdate,
                DigitalServiceController.updateDigitalService,
            );

        this.app
            .route('/storeV1/digitalService/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalServiceValidator.validateGet,
                DigitalServiceController.getDigitalService,
            );

        this.app
            .route('/storeV1/digitalService/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalServiceValidator.validateDelete,
                DigitalServiceController.deleteDigitalService,
            );

        this.app
            .route('/storeV1/digitalService/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalServiceValidator.validateList,
                DigitalServiceController.listDigitalServices,
            );

        // ====================================================================
        // HISTORY
        // ====================================================================
        this.app
            .route('/storeV1/digitalService/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalServiceValidator.validateGetHistory,
                DigitalServiceController.getDigitalServiceHistory,
            );

        return this.app;
    }
}
