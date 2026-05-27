// ============================================================================
// STORE V1 / INVOICE — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { getInvoiceSchema, listInvoicesSchema } from './invoice.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class InvoiceValidator {
    validateGet = runValidator(getInvoiceSchema);
    validateList = runValidator(listInvoicesSchema);
}

export default new InvoiceValidator();
