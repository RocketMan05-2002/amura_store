// ============================================================================
// STORE V1 / WAREHOUSE — Route definitions
// All endpoints are POST and read payload from req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import WarehouseController from './warehouse.controller';
import WarehouseValidator from './warehouse.validator';

export default class StoreV1WarehouseRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1WarehouseRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // WAREHOUSE — CRUD
        // ====================================================================
        this.app
            .route('/storeV1/warehouse/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateCreate,
                WarehouseController.createWarehouse,
            );

        this.app
            .route('/storeV1/warehouse/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateUpdate,
                WarehouseController.updateWarehouse,
            );

        this.app
            .route('/storeV1/warehouse/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateGet,
                WarehouseController.getWarehouse,
            );

        // One-shot denormalised view: warehouse → regions[] + products[] (with pricings[] per region).
        this.app
            .route('/storeV1/warehouse/getWarehouseById')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateGetWarehouseById,
                WarehouseController.getWarehouseById,
            );

        this.app
            .route('/storeV1/warehouse/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateDelete,
                WarehouseController.deleteWarehouse,
            );

        this.app
            .route('/storeV1/warehouse/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateList,
                WarehouseController.listWarehouses,
            );

        // ====================================================================
        // WAREHOUSE ↔ REGION BINDINGS (which regions this warehouse serves)
        // ====================================================================
        this.app
            .route('/storeV1/warehouse/region/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateUpsertRegionBinding,
                WarehouseController.upsertRegionBinding,
            );

        this.app
            .route('/storeV1/warehouse/region/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateDeleteRegionBinding,
                WarehouseController.deleteRegionBinding,
            );

        this.app
            .route('/storeV1/warehouse/region/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateListRegionBindings,
                WarehouseController.listRegionBindings,
            );

        this.app
            .route('/storeV1/warehouse/region/listByRegion')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateListBindingsByRegion,
                WarehouseController.listBindingsByRegion,
            );

        // ====================================================================
        // HISTORY
        // ====================================================================
        this.app
            .route('/storeV1/warehouse/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                WarehouseValidator.validateGetHistory,
                WarehouseController.getWarehouseHistory,
            );

        return this.app;
    }
}
