// ============================================================================
// STORE V1 / REGION — Route definitions
// All endpoints are POST and read payload from req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import RegionController from './region.controller';
import RegionValidator from './region.validator';

export default class StoreV1RegionRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1RegionRoutes');
    }

    configureRoutes(): express.Application {
        // ====================================================================
        // REGION — CRUD
        // ====================================================================
        this.app
            .route('/storeV1/region/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateCreate,
                RegionController.createRegion,
            );

        this.app
            .route('/storeV1/region/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateUpdate,
                RegionController.updateRegion,
            );

        this.app
            .route('/storeV1/region/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateGet,
                RegionController.getRegion,
            );

        // One-shot denormalised view: region → warehouses → products → pricing.
        this.app
            .route('/storeV1/region/getRegionById')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateGetRegionById,
                RegionController.getRegionById,
            );

        this.app
            .route('/storeV1/region/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateDelete,
                RegionController.deleteRegion,
            );

        this.app
            .route('/storeV1/region/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateList,
                RegionController.listRegions,
            );

        // ====================================================================
        // REGION ↔ COUNTRY BINDINGS (country + isActive + validity period)
        // ====================================================================
        this.app
            .route('/storeV1/region/country/upsert')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateUpsertCountryBinding,
                RegionController.upsertCountryBinding,
            );

        this.app
            .route('/storeV1/region/country/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateDeleteCountryBinding,
                RegionController.deleteCountryBinding,
            );

        this.app
            .route('/storeV1/region/country/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateListCountryBindings,
                RegionController.listCountryBindings,
            );

        this.app
            .route('/storeV1/region/country/listByCountry')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateListBindingsByCountry,
                RegionController.listBindingsByCountry,
            );

        // ====================================================================
        // HISTORY
        // ====================================================================
        this.app
            .route('/storeV1/region/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                RegionValidator.validateGetHistory,
                RegionController.getRegionHistory,
            );

        return this.app;
    }
}
