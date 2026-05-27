// ============================================================================
// STORE V1 / ORDER — Routes
// All endpoints are POST, public (no JWT), payload at req.body.payLoad.
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import OrderController from './order.controller';
import OrderValidator from './order.validator';

export default class StoreV1OrderRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1OrderRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/order/create')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                OrderValidator.validateCreate,
                OrderController.createOrder,
            );

        this.app
            .route('/storeV1/order/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OrderValidator.validateList,
                OrderController.listOrders,
            );

        this.app
            .route('/storeV1/order/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OrderValidator.validateGet,
                OrderController.getOrder,
            );

        this.app
            .route('/storeV1/order/summary')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                OrderValidator.validateGet,
                OrderController.getOrderSummary,
            );

        this.app
            .route('/storeV1/order/updateStatus')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                OrderValidator.validateUpdateStatus,
                OrderController.updateOrderStatus,
            );

        return this.app;
    }
}
