// ============================================================================
// STORE V1 / DIGITAL SERVICE — Request validators (zod-backed)
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createDigitalServiceSchema,
    updateDigitalServiceSchema,
    getDigitalServiceSchema,
    deleteDigitalServiceSchema,
    listDigitalServicesSchema,
    getDigitalServiceHistorySchema,
} from './digitalService.types';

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

class DigitalServiceValidator {
    // ---- Master CRUD
    validateCreate = runValidator(createDigitalServiceSchema);
    validateUpdate = runValidator(updateDigitalServiceSchema);
    validateGet = runValidator(getDigitalServiceSchema);
    validateDelete = runValidator(deleteDigitalServiceSchema);
    validateList = runValidator(listDigitalServicesSchema);
    validateGetHistory = runValidator(getDigitalServiceHistorySchema);
}

export default new DigitalServiceValidator();
