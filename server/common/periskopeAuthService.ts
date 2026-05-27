import crypto from 'crypto';
import express from 'express';
import { PMS_UTIL, PMS_SQS } from '@amurahealth/pms-utils';
import logger from '../../common/logger';
import DB_CONSTANTS from '../../common/db.constants';

class PeriskopeAuthService {
    public static validateWebhookSignature = async (
        req: express.Request,
        res: express.Response,
        next: express.NextFunction,
    ) => {
        try {
            logger.info(
                'PeriskopeAuthService::validateWebhookSignature:: Webhook event received and accepted into the system',
                JSON.stringify(req.body),
            );
            await PMS_SQS.postEventToQueue('amura-webhook-event-logger-q', {
                type: 'Periskope',
                payload: req.body,
            });
            const signingSecret = (await PMS_UTIL.getParameter(DB_CONSTANTS.PARAMETER_STORE.PERISKOPE_SIGNATURE_KEY))
                .Parameter?.Value;
            if (!signingSecret) {
                throw new Error('periskope_signature_key parameter not found or empty');
            }
            const signature = req.get('x-periskope-signature');
            if (!signature) {
                logger.warn('PeriskopeAuthService:: Missing x-periskope-signature header');
                return res.status(401).send('Unauthorized: Missing signature header');
            }

            const payloadString = JSON.stringify(req.body);

            const hmac = crypto.createHmac('sha256', signingSecret);
            hmac.update(payloadString);
            const expectedSignature = hmac.digest('hex');

            const receivedSignature = signature.startsWith('sha256=') ? signature.slice(7) : signature;

            if (expectedSignature !== receivedSignature) {
                logger.warn(
                    `PeriskopeAuthService:: Signature mismatch. Expected: ${expectedSignature} Received: ${receivedSignature}`,
                );
                return res.status(401).send('Unauthorized: Invalid signature');
            }
            next();
        } catch (error) {
            logger.error('PeriskopeAuthService:: Error during signature validation', error);
            return res.status(500).send('Internal Server Error');
        }
    };
}

export default PeriskopeAuthService;
