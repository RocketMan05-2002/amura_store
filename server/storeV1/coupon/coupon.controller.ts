// ============================================================================
// STORE V1 / COUPON — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './coupon.service';
import {
    CreateCouponRequest,
    UpdateCouponRequest,
    GetCouponRequest,
    DeleteCouponRequest,
    ListCouponsRequest,
    GetCouponHistoryRequest,
} from './coupon.types';

class CouponController {
    public createCoupon = controllerWrapper('storeV1.createCoupon', async (req: Request) =>
        service.create(req.body.payLoad as CreateCouponRequest),
    );
    public updateCoupon = controllerWrapper('storeV1.updateCoupon', async (req: Request) =>
        service.update(req.body.payLoad as UpdateCouponRequest),
    );
    public getCoupon = controllerWrapper('storeV1.getCoupon', async (req: Request) =>
        service.get(req.body.payLoad as GetCouponRequest),
    );
    public deleteCoupon = controllerWrapper('storeV1.deleteCoupon', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteCouponRequest),
    );
    public listCoupons = controllerWrapper('storeV1.listCoupons', async (req: Request) =>
        service.list(req.body.payLoad as ListCouponsRequest),
    );
    public getCouponHistory = controllerWrapper('storeV1.getCouponHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetCouponHistoryRequest),
    );
}

export default new CouponController();
