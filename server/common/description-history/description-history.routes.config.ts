import express from 'express';
import { CommonRoutesConfig } from '../common.routes.config';
import ApiCommons from '../api.commons';
import DescriptionHistoryValidator from './description-history.validator';
import DescriptionHistoryController from './description-history.controller';

export default class DescriptionHistoryRoutesConfig extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'DescriptionHistoryRoutesConfig');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/getCardDescriptionHistory')
            .post(
                ApiCommons.preset,
                DescriptionHistoryValidator.getDescriptionHistoryValidator,
                DescriptionHistoryController.getDescriptionHistory,
            );

        return this.app;
    }
}
