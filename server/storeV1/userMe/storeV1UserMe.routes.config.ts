// Route registration for the store back office's self-profile endpoint.
//   POST /storeV1/user/me  →  storeV1UserMe.getMe
//
// Auth/decrypt is declared inline via storeV1Route({...}). The controller
// calls authService.authorize itself before returning the user record.

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import StoreV1UserMeController from './storeV1UserMe.controller';

export default class StoreV1UserMeRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1UserMeRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/user/me')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                StoreV1UserMeController.getMe,
            );
        return this.app;
    }
}
