// ============================================================================
// STORE V1 / REGION — Request validators (zod-backed)
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createRegionSchema,
    updateRegionSchema,
    getRegionSchema,
    deleteRegionSchema,
    listRegionsSchema,
    getRegionHistorySchema,
    upsertRegionCountryBindingSchema,
    deleteRegionCountryBindingSchema,
    listRegionCountryBindingsSchema,
    listBindingsByCountrySchema,
} from './region.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) {
        return res.status(400).send({ message: 'Missing required fields' });
    }
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({
            message: 'Validation failed',
            errors: result.error.flatten().fieldErrors,
        });
    }
    req.body.payLoad = result.data;
    next();
};

class RegionValidator {
    validateCreate = runValidator(createRegionSchema);
    validateUpdate = runValidator(updateRegionSchema);
    validateGet = runValidator(getRegionSchema);
    validateGetRegionById = runValidator(getRegionSchema);
    validateDelete = runValidator(deleteRegionSchema);
    validateList = runValidator(listRegionsSchema);
    validateGetHistory = runValidator(getRegionHistorySchema);

    // ---- Country bindings
    validateUpsertCountryBinding = runValidator(upsertRegionCountryBindingSchema);
    validateDeleteCountryBinding = runValidator(deleteRegionCountryBindingSchema);
    validateListCountryBindings = runValidator(listRegionCountryBindingsSchema);
    validateListBindingsByCountry = runValidator(listBindingsByCountrySchema);
}

export default new RegionValidator();
