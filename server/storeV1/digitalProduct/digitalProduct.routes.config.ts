// ============================================================================
// STORE V1 / DIGITAL PRODUCT — Route definitions
// All endpoints are POST and read payload from req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import DigitalProductController from './digitalProduct.controller';
import DigitalProductValidator from './digitalProduct.validator';

export default class StoreV1DigitalProductRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1DigitalProductRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // DIGITAL PRODUCT — CRUD
        // ====================================================================
        this.app
            .route('/storeV1/digitalProduct/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateCreate,
                DigitalProductController.createDigitalProduct,
            );

        this.app
            .route('/storeV1/digitalProduct/createWithDetails')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateCreateWithDetails,
                DigitalProductController.createDigitalProductWithDetails,
            );

        this.app
            .route('/storeV1/digitalProduct/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateUpdate,
                DigitalProductController.updateDigitalProduct,
            );

        this.app
            .route('/storeV1/digitalProduct/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateGet,
                DigitalProductController.getDigitalProduct,
            );

        this.app
            .route('/storeV1/digitalProduct/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateDelete,
                DigitalProductController.deleteDigitalProduct,
            );

        this.app
            .route('/storeV1/digitalProduct/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateList,
                DigitalProductController.listDigitalProducts,
            );

        this.app
            .route('/storeV1/digitalProduct/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateGetHistory,
                DigitalProductController.getDigitalProductHistory,
            );

        // ====================================================================
        // DIGITAL PRODUCT ↔ WAREHOUSE BINDINGS
        // ====================================================================
        this.app
            .route('/storeV1/digitalProduct/warehouse/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateUpsertWarehouseBinding,
                DigitalProductController.upsertWarehouseBinding,
            );

        this.app
            .route('/storeV1/digitalProduct/warehouse/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateDeleteWarehouseBinding,
                DigitalProductController.deleteWarehouseBinding,
            );

        this.app
            .route('/storeV1/digitalProduct/warehouse/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateListWarehouseBindings,
                DigitalProductController.listWarehouseBindings,
            );

        this.app
            .route('/storeV1/digitalProduct/warehouse/listByWarehouse')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                DigitalProductValidator.validateListBindingsByWarehouse,
                DigitalProductController.listBindingsByWarehouse,
            );

        return this.app;
    }
}
