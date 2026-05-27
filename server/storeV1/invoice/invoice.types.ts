// ============================================================================
// STORE V1 / INVOICE — Types
//
// Invoices are issued as a side-effect of the order.paid webhook. One META
// row per invoice (PK=invoiceId, SK='META'), plus per-(tenant,year) COUNTER
// rows (PK='COUNTER#{tenantId}#{YYYY}', SK='COUNTER') used purely for the
// atomic invoice-number sequence. Counter rows carry only the `seq` field
// and aren't projected into any GSI.
//
// PDF lives in S3 (bucket = PMS_PAYMENTS_INVOICES, reused from legacy
// payments flow). Invoice row stores the bucket + key reference; presigned
// download URLs are minted per /invoice/get call.
// ============================================================================

import { z } from 'zod';

export type InvoiceStatus = 'ISSUED' | 'CANCELLED';

export interface InvoiceRow {
    invoiceId: string; // PK (UUID for META, `COUNTER#{tenantId}#{YYYY}` for counters)
    sk: 'META' | 'COUNTER';
    invoiceNumber: string; // 'INV-2026-000147' — also projected into GSI tenantId-invoiceNumber-index
    invoiceDate: string; // ISO timestamp (= moment the order was marked PAID)
    status: InvoiceStatus;
    orderId: string; // GSI PK (orderId-index) — sparse on META; 1:1 with order
    tenantId: string; // GSI PK (tenantId-invoiceNumber-index)
    patientId: string; // GSI PK (patientId-invoiceDate-index)

    // ---- Snapshots — frozen at gen-time so master renames/deletes don't
    // mutate historical invoices.
    patientName?: string;
    storeId: string;
    storeNameSnapshot?: string;
    regionNameSnapshot?: string;

    currencyCode: string;
    subtotal: number;
    taxAmount: number;
    total: number;

    gatewayProvider: 'RAZORPAY';
    gatewayOrderId?: string;
    gatewayPaymentId?: string;
    paymentMethod?: string; // razorpay payment.entity.method (card/upi/netbanking/etc)

    pdfS3Bucket: string;
    pdfS3Path: string; // 'storeV1/{tenantId}/{YYYY}/{invoiceNumber}.pdf'

    createdBy: 'SYSTEM_WEBHOOK';
    createdOn: string;
}

// COUNTER row carries just a monotonic seq. Stored in the same table to
// keep the per-tenant ops surface small (one create-table call) and to
// avoid an extra deploy step.
export interface InvoiceCounterRow {
    invoiceId: string; // `COUNTER#{tenantId}#{YYYY}`
    sk: 'COUNTER';
    seq: number;
}

// ----- Request schemas ------------------------------------------------------

export const getInvoiceSchema = z
    .object({
        tenantId: z.string().min(1),
        invoiceId: z.string().uuid().optional(),
        orderId: z.string().uuid().optional(),
    })
    .refine((d) => !!d.invoiceId !== !!d.orderId, {
        message: 'Pass exactly one of invoiceId or orderId',
        path: ['invoiceId'],
    });
export type GetInvoiceRequest = z.infer<typeof getInvoiceSchema>;

export const listInvoicesSchema = z.object({
    tenantId: z.string().min(1),
    patientId: z.string().min(1),
    limit: z.number().int().positive().max(200).optional(),
    nextToken: z.string().optional(),
});
export type ListInvoicesRequest = z.infer<typeof listInvoicesSchema>;

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}

// Response shape for /invoice/get — returns the row plus a fresh
// time-bounded presigned URL the FE can hit to download the PDF.
export interface InvoiceGetResponseBody {
    invoice: InvoiceRow;
    pdfUrl: string;
    pdfUrlExpiresInSeconds: number;
}
