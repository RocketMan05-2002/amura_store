// ============================================================================
// STORE V1 / CART — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { getCartSchema, upsertCartItemsSchema, removeCartItemsSchema, clearCartSchema } from './cart.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class CartValidator {
    validateGet = runValidator(getCartSchema);
    validateUpsertItems = runValidator(upsertCartItemsSchema);
    validateRemoveItems = runValidator(removeCartItemsSchema);
    validateClear = runValidator(clearCartSchema);
}

export default new CartValidator();
