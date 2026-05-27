// ============================================================================
// STORE V1 / ORDER — Validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { createOrderSchema, listOrdersSchema, getOrderSchema, updateOrderStatusSchema } from './order.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class OrderValidator {
    validateCreate = runValidator(createOrderSchema);
    validateList = runValidator(listOrdersSchema);
    validateGet = runValidator(getOrderSchema);
    validateUpdateStatus = runValidator(updateOrderStatusSchema);
}

export default new OrderValidator();
