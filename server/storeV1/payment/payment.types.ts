// ============================================================================
// STORE V1 / PAYMENT — Types
//
// The webhook payload comes from the gateway, so the body is whatever they
// send. We only need to extract { event, payload.payment.entity.order_id,
// payload.payment.entity.id }. Validation is loose; the HMAC signature is
// the real gate.
// ============================================================================

export type WebhookEvent = 'order.paid' | 'payment.captured' | 'payment.failed' | (string & {}); // allow unknown events to pass through to "noop" handling

export interface WebhookPaymentEntity {
    id?: string; // gateway payment id
    order_id?: string; // gateway order id we set at order/create
    status?: string;
    method?: string; // razorpay payment method (card/upi/netbanking/wallet/etc); used by invoice gen
}

export interface RazorpayWebhookBody {
    event?: WebhookEvent;
    payload?: {
        payment?: { entity?: WebhookPaymentEntity };
        order?: { entity?: { id?: string; receipt?: string } };
    };
}

export interface HandleWebhookResult {
    handled: boolean; // false if event was ignored / unknown
    orderId?: string;
    idempotencyResult?: 'APPLIED' | 'NOOP_ALREADY_APPLIED' | 'NOOP_TERMINAL_STATE' | 'FAILED';
    error?: string;
}
