// ============================================================================
// STORE V1 / PAYMENT — HTTP Controller
// Webhook handler. Always responds 200 to the gateway. Errors are logged +
// audited via the payment.service handler.
// ============================================================================

import { Request, Response } from 'express';
import logger from '../../../common/logger';
import service from './payment.service';

class PaymentController {
    public async webhook(req: Request, res: Response): Promise<void> {
        try {
            const signature = (req.headers['x-razorpay-signature'] as string | undefined) ?? '';
            // The raw body is set by the express.raw middleware mounted upstream.
            const rawBody: Buffer = req.body as Buffer;

            const result = await service.handleWebhook(rawBody, signature);
            logger.info('payment.webhook — done', {
                handled: result.handled,
                orderId: result.orderId,
                idempotency: result.idempotencyResult,
            });
            res.status(200).send({ ok: true });
        } catch (err) {
            // Never propagate to the gateway — log and 200 so they don't retry.
            logger.error('payment.webhook — handler threw', { err: String(err) });
            res.status(200).send({ ok: true });
        }
    }
}

export default new PaymentController();
