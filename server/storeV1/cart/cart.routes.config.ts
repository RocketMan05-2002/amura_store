// ============================================================================
// STORE V1 / CART — Routes
// All endpoints are POST, JWT-authenticated, payload at req.body.payLoad
// (encrypted in non-dev environments).
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import CartController from './cart.controller';
import CartValidator from './cart.validator';

export default class StoreV1CartRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1CartRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/cart/get')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                CartValidator.validateGet,
                CartController.getCart,
            );

        this.app
            .route('/storeV1/cart/items/upsert')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                CartValidator.validateUpsertItems,
                CartController.upsertCartItems,
            );

        this.app
            .route('/storeV1/cart/items/remove')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                CartValidator.validateRemoveItems,
                CartController.removeCartItems,
            );

        this.app
            .route('/storeV1/cart/clear')
            .post(
                ...storeV1Route({ auth: 'private', encryption: 'on' }),
                ApiCommons.preset,
                CartValidator.validateClear,
                CartController.clearCart,
            );

        return this.app;
    }
}
