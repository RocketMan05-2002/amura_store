// ============================================================================
// STORE V1 / STORE — Route definitions
// All endpoints are POST and read payload from req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import StoreController from './store.controller';
import StoreValidator from './store.validator';

export default class StoreV1StoreRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1StoreRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // STORE — CRUD
        // ====================================================================
        this.app
            .route('/storeV1/store/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateCreate,
                StoreController.createStore,
            );

        this.app
            .route('/storeV1/store/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateUpdate,
                StoreController.updateStore,
            );

        this.app
            .route('/storeV1/store/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateGet,
                StoreController.getStore,
            );

        this.app
            .route('/storeV1/store/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateDelete,
                StoreController.deleteStore,
            );

        this.app
            .route('/storeV1/store/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateList,
                StoreController.listStores,
            );

        this.app
            .route('/storeV1/store/getDefault')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateGetDefault,
                StoreController.getDefaultStore,
            );

        this.app
            .route('/storeV1/store/setDefault')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateSetDefault,
                StoreController.setDefaultStore,
            );

        // ====================================================================
        // HISTORY
        // ====================================================================
        this.app
            .route('/storeV1/store/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreValidator.validateGetHistory,
                StoreController.getStoreHistory,
            );

        return this.app;
    }
}
