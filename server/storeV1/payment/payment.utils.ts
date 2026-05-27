// ============================================================================
// STORE V1 / PAYMENT — Utilities
// HMAC-SHA256 signature verification for Razorpay webhooks.
// ============================================================================

import crypto from 'crypto';

// Razorpay sends X-Razorpay-Signature = HMAC_SHA256(rawBody, webhookSecret).
// Verify with a timing-safe compare so we don't leak constant-time information.
export const verifyRazorpaySignature = (rawBody: Buffer | string, signature: string, secret: string): boolean => {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (signature.length !== expected.length) return false;
    try {
        return crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expected, 'utf8'));
    } catch {
        return false;
    }
};
