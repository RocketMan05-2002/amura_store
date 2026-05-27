// ============================================================================
// STORE V1 / STORE-ITEM — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createStoreItemSchema,
    updateStoreItemSchema,
    getStoreItemSchema,
    deleteStoreItemSchema,
    listStoreItemsSchema,
    listStoresByOfferingSchema,
} from './storeItem.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class StoreItemValidator {
    validateCreate = runValidator(createStoreItemSchema);
    validateUpdate = runValidator(updateStoreItemSchema);
    validateGet = runValidator(getStoreItemSchema);
    validateDelete = runValidator(deleteStoreItemSchema);
    validateList = runValidator(listStoreItemsSchema);
    validateListByOffering = runValidator(listStoresByOfferingSchema);
}

export default new StoreItemValidator();
