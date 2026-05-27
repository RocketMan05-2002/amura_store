// ============================================================================
// STORE V1 / DIGITAL PRODUCT — Request validators (zod-backed)
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createDigitalProductSchema,
    createDigitalProductWithDetailsSchema,
    updateDigitalProductSchema,
    getDigitalProductSchema,
    deleteDigitalProductSchema,
    listDigitalProductsSchema,
    getDigitalProductHistorySchema,
    upsertDigitalProductWarehouseBindingSchema,
    deleteDigitalProductWarehouseBindingSchema,
    listDigitalProductWarehouseBindingsSchema,
    listDigitalProductBindingsByWarehouseSchema,
} from './digitalProduct.types';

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

class DigitalProductValidator {
    // ---- Master CRUD
    validateCreate = runValidator(createDigitalProductSchema);
    validateCreateWithDetails = runValidator(createDigitalProductWithDetailsSchema);
    validateUpdate = runValidator(updateDigitalProductSchema);
    validateGet = runValidator(getDigitalProductSchema);
    validateDelete = runValidator(deleteDigitalProductSchema);
    validateList = runValidator(listDigitalProductsSchema);
    validateGetHistory = runValidator(getDigitalProductHistorySchema);

    // ---- Warehouse bindings
    validateUpsertWarehouseBinding = runValidator(upsertDigitalProductWarehouseBindingSchema);
    validateDeleteWarehouseBinding = runValidator(deleteDigitalProductWarehouseBindingSchema);
    validateListWarehouseBindings = runValidator(listDigitalProductWarehouseBindingsSchema);
    validateListBindingsByWarehouse = runValidator(listDigitalProductBindingsByWarehouseSchema);
}

export default new DigitalProductValidator();
