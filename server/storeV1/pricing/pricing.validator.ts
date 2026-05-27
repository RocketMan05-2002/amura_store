// ============================================================================
// STORE V1 / PRICING — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    upsertPricingSchema,
    deletePricingSchema,
    listPricingSchema,
    listPricingByRegionSchema,
} from './pricing.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class PricingValidator {
    validateUpsert = runValidator(upsertPricingSchema);
    validateDelete = runValidator(deletePricingSchema);
    validateList = runValidator(listPricingSchema);
    validateListByRegion = runValidator(listPricingByRegionSchema);
}

export default new PricingValidator();
