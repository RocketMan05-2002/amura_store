// ============================================================================
// STORE V1 / COUPON — Routes
// ============================================================================

import express from 'express';
import { CommonRoutesConfig } from '../../common/common.routes.config';
import ApiCommons from '../../common/api.commons';
import { storeV1Route } from '../common/storeV1.middleware';
import CouponController from './coupon.controller';
import CouponValidator from './coupon.validator';

export default class StoreV1CouponRoutes extends CommonRoutesConfig {
    constructor(app: express.Application) {
        super(app, 'StoreV1CouponRoutes');
    }

    configureRoutes(): express.Application {
        this.app
            .route('/storeV1/coupon/create')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CouponValidator.validateCreate,
                CouponController.createCoupon,
            );
        this.app
            .route('/storeV1/coupon/update')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CouponValidator.validateUpdate,
                CouponController.updateCoupon,
            );
        this.app
            .route('/storeV1/coupon/get')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CouponValidator.validateGet,
                CouponController.getCoupon,
            );
        this.app
            .route('/storeV1/coupon/delete')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CouponValidator.validateDelete,
                CouponController.deleteCoupon,
            );
        this.app
            .route('/storeV1/coupon/list')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CouponValidator.validateList,
                CouponController.listCoupons,
            );
        this.app
            .route('/storeV1/coupon/history')
            .post(
                ...storeV1Route({ auth: 'public', encryption: 'off' }),
                ApiCommons.preset,
                CouponValidator.validateGetHistory,
                CouponController.getCouponHistory,
            );
        return this.app;
    }
}
