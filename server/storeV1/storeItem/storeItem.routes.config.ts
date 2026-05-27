// ============================================================================
// STORE V1 / STORE-ITEM — Routes
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import StoreItemController from './storeItem.controller';
import StoreItemValidator from './storeItem.validator';

export default class StoreV1StoreItemRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1StoreItemRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // STORE_ITEM — master
        // ====================================================================
        this.app
            .route('/storeV1/storeItem/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreItemValidator.validateCreate,
                StoreItemController.createStoreItem,
            );
        this.app
            .route('/storeV1/storeItem/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreItemValidator.validateUpdate,
                StoreItemController.updateStoreItem,
            );
        this.app
            .route('/storeV1/storeItem/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreItemValidator.validateGet,
                StoreItemController.getStoreItem,
            );
        this.app
            .route('/storeV1/storeItem/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreItemValidator.validateDelete,
                StoreItemController.deleteStoreItem,
            );
        this.app
            .route('/storeV1/storeItem/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreItemValidator.validateList,
                StoreItemController.listStoreItems,
            );
        this.app
            .route('/storeV1/storeItem/listByOffering')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreItemValidator.validateListByOffering,
                StoreItemController.listStoresByOffering,
            );

        return this.app;
    }
}
