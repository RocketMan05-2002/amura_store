// ============================================================================
// STORE V1 / COUPON — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createCouponSchema,
    updateCouponSchema,
    getCouponSchema,
    deleteCouponSchema,
    listCouponsSchema,
    getCouponHistorySchema,
} from './coupon.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class CouponValidator {
    validateCreate = runValidator(createCouponSchema);
    validateUpdate = runValidator(updateCouponSchema);
    validateGet = runValidator(getCouponSchema);
    validateDelete = runValidator(deleteCouponSchema);
    validateList = runValidator(listCouponsSchema);
    validateGetHistory = runValidator(getCouponHistorySchema);
}

export default new CouponValidator();
