// ============================================================================
// STORE V1 / OFFERING — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    getOfferingSchema,
    upsertOfferingPhysicalProductSchema,
    deleteOfferingPhysicalProductSchema,
    listOfferingPhysicalProductsSchema,
    upsertOfferingDigitalProductSchema,
    deleteOfferingDigitalProductSchema,
    listOfferingDigitalProductsSchema,
    upsertOfferingDigitalServiceSchema,
    deleteOfferingDigitalServiceSchema,
    listOfferingDigitalServicesSchema,
    listOfferingsSchema,
    listPhysicalServicesSchema,
} from './offering.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class OfferingValidator {
    validateGet = runValidator(getOfferingSchema);

    validateUpsertPhysicalProduct = runValidator(upsertOfferingPhysicalProductSchema);
    validateDeletePhysicalProduct = runValidator(deleteOfferingPhysicalProductSchema);
    validateListPhysicalProducts = runValidator(listOfferingPhysicalProductsSchema);

    validateUpsertDigitalProduct = runValidator(upsertOfferingDigitalProductSchema);
    validateDeleteDigitalProduct = runValidator(deleteOfferingDigitalProductSchema);
    validateListDigitalProducts = runValidator(listOfferingDigitalProductsSchema);

    validateUpsertDigitalService = runValidator(upsertOfferingDigitalServiceSchema);
    validateDeleteDigitalService = runValidator(deleteOfferingDigitalServiceSchema);
    validateListDigitalServices = runValidator(listOfferingDigitalServicesSchema);

    validateListOfferings = runValidator(listOfferingsSchema);
    validateListPhysicalServices = runValidator(listPhysicalServicesSchema);
}

export default new OfferingValidator();
