// ============================================================================
// STORE V1 / PHYSICAL_PRODUCT — Request validators (zod-backed)
// One method per endpoint; reads payload from req.body.payLoad.
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createPhysicalProductSchema,
    createPhysicalProductWithDetailsSchema,
    updatePhysicalProductSchema,
    getPhysicalProductSchema,
    deletePhysicalProductSchema,
    listPhysicalProductsSchema,
    upsertTextAttributeSchema,
    deleteTextAttributeSchema,
    listTextAttributesSchema,
    upsertImageSchema,
    deleteImageSchema,
    listImagesSchema,
    upsertDimensionSchema,
    upsertWeightSchema,
    getMeasurementsSchema,
    getPhysicalProductHistorySchema,
    upsertPhysicalProductWarehouseBindingSchema,
    deletePhysicalProductWarehouseBindingSchema,
    listPhysicalProductWarehouseBindingsSchema,
    listBindingsByWarehouseSchema,
} from './physicalProduct.types';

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
    // Replace payload with parsed (with defaults applied)
    req.body.payLoad = result.data;
    next();
};

class PhysicalProductValidator {
    // ---- Physical Product summary
    validateCreate = runValidator(createPhysicalProductSchema);
    validateCreateWithDetails = runValidator(createPhysicalProductWithDetailsSchema);
    validateUpdate = runValidator(updatePhysicalProductSchema);
    validateGet = runValidator(getPhysicalProductSchema);
    validateGetProductById = runValidator(getPhysicalProductSchema);
    validateDelete = runValidator(deletePhysicalProductSchema);
    validateList = runValidator(listPhysicalProductsSchema);

    // ---- Text attributes
    validateUpsertTextAttribute = runValidator(upsertTextAttributeSchema);
    validateDeleteTextAttribute = runValidator(deleteTextAttributeSchema);
    validateListTextAttributes = runValidator(listTextAttributesSchema);

    // ---- Images
    validateUpsertImage = runValidator(upsertImageSchema);
    validateDeleteImage = runValidator(deleteImageSchema);
    validateListImages = runValidator(listImagesSchema);

    // ---- Measurements
    validateUpsertDimension = runValidator(upsertDimensionSchema);
    validateUpsertWeight = runValidator(upsertWeightSchema);
    validateGetMeasurements = runValidator(getMeasurementsSchema);

    // ---- Warehouse bindings
    validateUpsertWarehouseBinding = runValidator(upsertPhysicalProductWarehouseBindingSchema);
    validateDeleteWarehouseBinding = runValidator(deletePhysicalProductWarehouseBindingSchema);
    validateListWarehouseBindings = runValidator(listPhysicalProductWarehouseBindingsSchema);
    validateListBindingsByWarehouse = runValidator(listBindingsByWarehouseSchema);

    // ---- History
    validateGetHistory = runValidator(getPhysicalProductHistorySchema);
}

export default new PhysicalProductValidator();
