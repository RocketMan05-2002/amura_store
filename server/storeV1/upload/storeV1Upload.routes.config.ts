// Route registration for the store back office's presigned-upload endpoint.
//   POST /storeV1/upload/presigned  →  storeV1Upload.presigned
//
// Auth/decrypt is declared inline via storeV1Route({...}).

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import PresignedValidator from '../../presignedUrl/validator';
import StoreV1UploadController from './storeV1Upload.controller';

export default class StoreV1UploadRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1UploadRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/upload/presigned')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PresignedValidator.validatePresignedUploadUrlRequest,
                StoreV1UploadController.presigned,
            );

        this.app
            .route('/storeV1/upload/presigned-get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                PresignedValidator.validatePresignedUrlRequest,
                StoreV1UploadController.presignedGet,
            );

        return this.app;
    }
}
