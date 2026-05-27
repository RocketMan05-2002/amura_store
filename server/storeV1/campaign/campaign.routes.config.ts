// ============================================================================
// STORE V1 / CAMPAIGN — Routes
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import CampaignController from './campaign.controller';
import CampaignValidator from './campaign.validator';

export default class StoreV1CampaignRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1CampaignRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/campaign/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CampaignValidator.validateCreate,
                CampaignController.createCampaign,
            );
        this.app
            .route('/storeV1/campaign/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CampaignValidator.validateUpdate,
                CampaignController.updateCampaign,
            );
        this.app
            .route('/storeV1/campaign/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CampaignValidator.validateGet,
                CampaignController.getCampaign,
            );
        this.app
            .route('/storeV1/campaign/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CampaignValidator.validateDelete,
                CampaignController.deleteCampaign,
            );
        this.app
            .route('/storeV1/campaign/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CampaignValidator.validateList,
                CampaignController.listCampaigns,
            );
        this.app
            .route('/storeV1/campaign/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CampaignValidator.validateGetHistory,
                CampaignController.getCampaignHistory,
            );
        return this.app;
    }
}
