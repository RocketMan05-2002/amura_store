// ============================================================================
// STORE V1 / PAYMENT / GATEWAY — Razorpay client
//
// Thin REST wrapper. Single responsibility: create a payment intent and
// hand the gateway's order id back to the caller so the FE can launch the
// payment form. Signature verification + webhook handling live in
// payment.service.ts; this file is intentionally narrow so we can later
// drop in a Stripe equivalent without touching the rest of the surface.
//
// Credentials: AWS SSM params `rzp_usr` (Key ID) + `rzp_pass` (Key Secret).
// Reused from the legacy /createRazorPayOrder helper (api/payments/services.ts)
// so storeV1 stays in lock-step with the rest of the service.
// ============================================================================

import { PMS_UTIL } from '@amurahealth/pms-utils';
import logger from '../../../../common/logger';

export interface CreateOrderIntentRequest {
    amount: number; // major unit (e.g. rupees, NOT paise)
    currency: string; // ISO 4217 code, e.g. 'INR'
    receipt: string; // our orderId — Razorpay echoes this in the webhook payload
}

export interface CreateOrderIntentResponse {
    gatewayOrderId: string; // Razorpay's order_id (e.g. 'order_…')
    gatewayKey: string; // public key for the FE to initialise the Razorpay checkout
}

const RAZORPAY_BASE_URL = 'https://api.razorpay.com/v1';

class RazorpayGateway {
    public async createOrderIntent(req: CreateOrderIntentRequest): Promise<CreateOrderIntentResponse> {
        const result = (await PMS_UTIL.getParameters(['rzp_usr', 'rzp_pass'])).Parameters;
        const keyId = result.find((o) => o.Name === 'rzp_usr')?.Value;
        const keySecret = result.find((o) => o.Name === 'rzp_pass')?.Value;
        if (!keyId || !keySecret) {
            throw new Error('Razorpay credentials missing in Parameter Store (rzp_usr / rzp_pass)');
        }

        const body = {
            // Razorpay wants the minor unit (paise for INR). Multiply once here
            // so the rest of the codebase can stay in major units.
            amount: Math.round(req.amount * 100),
            currency: req.currency,
            receipt: req.receipt,
            payment_capture: 1,
        };

        const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const resp = await fetch(`${RAZORPAY_BASE_URL}/orders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Basic ${auth}`,
            },
            body: JSON.stringify(body),
        });

        if (!resp.ok) {
            const text = await resp.text();
            logger.error('razorpay.createOrderIntent — non-2xx', {
                status: resp.status,
                body: text,
                receipt: req.receipt,
            });
            throw new Error(`Razorpay createOrder ${resp.status}: ${text}`);
        }

        const data = (await resp.json()) as { id?: string };
        if (!data?.id) {
            throw new Error('Razorpay createOrder returned no id');
        }
        return { gatewayOrderId: data.id, gatewayKey: keyId };
    }
}

export default new RazorpayGateway();
