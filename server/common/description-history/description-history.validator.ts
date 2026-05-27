import express from 'express';
import { getDescriptionHistoryRequestSchema } from './description-history.types';

class DescriptionHistoryValidator {
    getDescriptionHistoryValidator = (
        req: express.Request,
        res: express.Response,
        next: express.NextFunction,
    ): void | express.Response => {
        if (req.body?.payLoad) {
            const result = getDescriptionHistoryRequestSchema.safeParse(req.body.payLoad);
            if (!result.success) {
                const errors = result.error.flatten();
                return res.status(400).json({ message: 'Validation failed', errors: errors.fieldErrors });
            }
            next();
        } else {
            return res.status(400).json({ message: 'Invalid request payload for getDescriptionHistory' });
        }
    };
}

export default new DescriptionHistoryValidator();
