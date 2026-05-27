// ============================================================================
// STORE V1 / PHYSICAL_PRODUCT — Route definitions
// All endpoints are POST and read payload from req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import PhysicalProductController from './physicalProduct.controller';
import PhysicalProductValidator from './physicalProduct.validator';

export default class StoreV1PhysicalProductRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1PhysicalProductRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // PHYSICAL_PRODUCT — summary
        // ====================================================================
        this.app
            .route('/storeV1/physicalProduct/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateCreate,
                PhysicalProductController.createPhysicalProduct,
            );

        this.app
            .route('/storeV1/physicalProduct/createWithDetails')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateCreateWithDetails,
                PhysicalProductController.createPhysicalProductWithDetails,
            );

        this.app
            .route('/storeV1/physicalProduct/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateUpdate,
                PhysicalProductController.updatePhysicalProduct,
            );

        this.app
            .route('/storeV1/physicalProduct/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateGet,
                PhysicalProductController.getPhysicalProduct,
            );

        // One-shot denormalised view: master + metadata + regions/warehouses + pricing.
        this.app
            .route('/storeV1/physicalProduct/getProductById')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateGetProductById,
                PhysicalProductController.getPhysicalProductById,
            );

        this.app
            .route('/storeV1/physicalProduct/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateDelete,
                PhysicalProductController.deletePhysicalProduct,
            );

        this.app
            .route('/storeV1/physicalProduct/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateList,
                PhysicalProductController.listPhysicalProducts,
            );

        // ====================================================================
        // TEXT ATTRIBUTES (Benefits / Good to know / How to use / ...)
        // ====================================================================
        this.app
            .route('/storeV1/physicalProduct/textAttribute/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateUpsertTextAttribute,
                PhysicalProductController.upsertTextAttribute,
            );

        this.app
            .route('/storeV1/physicalProduct/textAttribute/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateDeleteTextAttribute,
                PhysicalProductController.deleteTextAttribute,
            );

        this.app
            .route('/storeV1/physicalProduct/textAttribute/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateListTextAttributes,
                PhysicalProductController.listTextAttributes,
            );

        // ====================================================================
        // IMAGES (S3-backed, tagged)
        // ====================================================================
        this.app
            .route('/storeV1/physicalProduct/image/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateUpsertImage,
                PhysicalProductController.upsertImage,
            );

        this.app
            .route('/storeV1/physicalProduct/image/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateDeleteImage,
                PhysicalProductController.deleteImage,
            );

        this.app
            .route('/storeV1/physicalProduct/image/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateListImages,
                PhysicalProductController.listImages,
            );

        // ====================================================================
        // MEASUREMENTS (dimensions + weight)
        // ====================================================================
        this.app
            .route('/storeV1/physicalProduct/measurement/dimension/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateUpsertDimension,
                PhysicalProductController.upsertDimension,
            );

        this.app
            .route('/storeV1/physicalProduct/measurement/weight/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateUpsertWeight,
                PhysicalProductController.upsertWeight,
            );

        this.app
            .route('/storeV1/physicalProduct/measurement/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateGetMeasurements,
                PhysicalProductController.getMeasurements,
            );

        // ====================================================================
        // PHYSICAL_PRODUCT ↔ WAREHOUSE BINDINGS (qty + permissions + validity period)
        // ====================================================================
        this.app
            .route('/storeV1/physicalProduct/warehouse/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateUpsertWarehouseBinding,
                PhysicalProductController.upsertWarehouseBinding,
            );

        this.app
            .route('/storeV1/physicalProduct/warehouse/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateDeleteWarehouseBinding,
                PhysicalProductController.deleteWarehouseBinding,
            );

        this.app
            .route('/storeV1/physicalProduct/warehouse/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateListWarehouseBindings,
                PhysicalProductController.listWarehouseBindings,
            );

        this.app
            .route('/storeV1/physicalProduct/warehouse/listByWarehouse')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateListBindingsByWarehouse,
                PhysicalProductController.listBindingsByWarehouse,
            );

        // ====================================================================
        // HISTORY
        // ====================================================================
        this.app
            .route('/storeV1/physicalProduct/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PhysicalProductValidator.validateGetHistory,
                PhysicalProductController.getPhysicalProductHistory,
            );

        return this.app;
    }
}
