// ============================================================================
// STORE V1 / WAREHOUSE — Request validators (zod-backed)
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createWarehouseSchema,
    updateWarehouseSchema,
    getWarehouseSchema,
    deleteWarehouseSchema,
    listWarehousesSchema,
    getWarehouseHistorySchema,
    upsertWarehouseRegionBindingSchema,
    deleteWarehouseRegionBindingSchema,
    listWarehouseRegionBindingsSchema,
    listBindingsByRegionSchema,
} from './warehouse.types';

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

class WarehouseValidator {
    validateCreate = runValidator(createWarehouseSchema);
    validateUpdate = runValidator(updateWarehouseSchema);
    validateGet = runValidator(getWarehouseSchema);
    validateGetWarehouseById = runValidator(getWarehouseSchema);
    validateDelete = runValidator(deleteWarehouseSchema);
    validateList = runValidator(listWarehousesSchema);
    validateGetHistory = runValidator(getWarehouseHistorySchema);

    // ---- Region bindings
    validateUpsertRegionBinding = runValidator(upsertWarehouseRegionBindingSchema);
    validateDeleteRegionBinding = runValidator(deleteWarehouseRegionBindingSchema);
    validateListRegionBindings = runValidator(listWarehouseRegionBindingsSchema);
    validateListBindingsByRegion = runValidator(listBindingsByRegionSchema);
}

export default new WarehouseValidator();
