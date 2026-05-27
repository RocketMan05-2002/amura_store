// ============================================================================
// STORE V1 / CAMPAIGN — Request validators
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import {
    createCampaignSchema,
    updateCampaignSchema,
    getCampaignSchema,
    deleteCampaignSchema,
    listCampaignsSchema,
    getCampaignHistorySchema,
} from './campaign.types';

const runValidator = (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    if (!req?.body?.payLoad) return res.status(400).send({ message: 'Missing required fields' });
    const result = schema.safeParse(req.body.payLoad);
    if (!result.success) {
        return res.status(400).send({ message: 'Validation failed', errors: result.error.flatten().fieldErrors });
    }
    req.body.payLoad = result.data;
    next();
};

class CampaignValidator {
    validateCreate = runValidator(createCampaignSchema);
    validateUpdate = runValidator(updateCampaignSchema);
    validateGet = runValidator(getCampaignSchema);
    validateDelete = runValidator(deleteCampaignSchema);
    validateList = runValidator(listCampaignsSchema);
    validateGetHistory = runValidator(getCampaignHistorySchema);
}

export default new CampaignValidator();
