// ============================================================================
// STORE V1 / STORE — Request validators (zod-backed)
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createStoreSchema,
    updateStoreSchema,
    getStoreSchema,
    deleteStoreSchema,
    listStoresSchema,
    getStoreHistorySchema,
    getDefaultStoreSchema,
    setDefaultStoreSchema,
} from './store.types';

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

class StoreValidator {
    validateCreate = runValidator(createStoreSchema);
    validateUpdate = runValidator(updateStoreSchema);
    validateGet = runValidator(getStoreSchema);
    validateDelete = runValidator(deleteStoreSchema);
    validateList = runValidator(listStoresSchema);
    validateGetDefault = runValidator(getDefaultStoreSchema);
    validateSetDefault = runValidator(setDefaultStoreSchema);
    validateGetHistory = runValidator(getStoreHistorySchema);
}

export default new StoreValidator();
