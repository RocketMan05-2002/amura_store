// ============================================================================
// STORE V1 / INVOICE — Routes
// All endpoints are POST, public (no JWT), payload at req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import InvoiceController from './invoice.controller';
import InvoiceValidator from './invoice.validator';

export default class StoreV1InvoiceRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1InvoiceRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/invoice/get')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                InvoiceValidator.validateGet,
                InvoiceController.getInvoice,
            );

        this.app
            .route('/storeV1/invoice/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                InvoiceValidator.validateList,
                InvoiceController.listInvoices,
            );

        return this.app;
    }
}
