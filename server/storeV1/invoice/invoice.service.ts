// ============================================================================
// STORE V1 / INVOICE — Service
//
// Three responsibilities:
//   1. generateForOrder() — called from the payment webhook as a best-effort
//      side-effect; allocates an invoice number, draws the PDF, uploads to
//      S3, writes the META row.
//   2. get() — resolves an invoice by invoiceId OR orderId, returns the row
//      plus a fresh presigned PDF URL (300s default).
//   3. list() — paginated patient-scoped list via patientId-invoiceDate-index.
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { PMS_DB, PMS_S3 } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import { NotFoundError } from '../../../common/errors';
import { getUserDataFromES } from '../../../common/util';
import {
    BasicResponse,
    GetInvoiceRequest,
    InvoiceGetResponseBody,
    InvoiceRow,
    ListInvoicesRequest,
} from './invoice.types';
import { buildPdfS3Path, getInvoiceById, getInvoiceByOrderId, nextInvoiceNumber } from './invoice.utils';
import { buildInvoicePdf } from './invoice.pdf';
import { OrderLineRow, OrderRow } from '../order/order.types';
import { getOrderById, listOrderLines } from '../order/order.utils';
import { STORE_ERROR_MESSAGES } from '../common/store.constants';

const PDF_URL_DEFAULT_TTL = 300; // seconds — mirrors presignedUrl/controller default
const DEFAULT_LIST_LIMIT = 50;
// Shared storeV1 bucket — same one used for other storeV1 image/file assets.
// Objects land under `storeV1/{tenantId}/{YYYY}/{invoiceNumber}.pdf` so
// invoices are clearly partitioned from other storeV1 artifacts in the bucket.
const INVOICE_BUCKET = dbConstants.S3_BUCKETS.STORE_V1_INVOICES; // 'amura-pms-store-images'

class InvoiceService {
    // ------------------------------------------------------------------------
    // GENERATE — called from payment webhook on order.paid. Best-effort: any
    // failure is logged but does NOT block the webhook handler. Idempotent
    // via getInvoiceByOrderId pre-check, so webhook replays don't duplicate.

    public async generateForOrder(
        order: OrderRow,
        lines: OrderLineRow[],
        paymentMethod: string | undefined,
    ): Promise<InvoiceRow | null> {
        const existing = await getInvoiceByOrderId(order.orderId);
        if (existing) {
            logger.info('invoice.generateForOrder — invoice already exists, skipping', {
                orderId: order.orderId,
                invoiceId: existing.invoiceId,
                invoiceNumber: existing.invoiceNumber,
            });
            return existing;
        }

        const now = new Date().toISOString();
        const year = new Date(now).getUTCFullYear();
        const invoiceNumber = await nextInvoiceNumber(order.tenantId, year);
        const patientName = await this.resolvePatientName(order.patientId);
        const pdfS3Path = buildPdfS3Path(order.tenantId, year, invoiceNumber);

        const invoice: InvoiceRow = {
            invoiceId: uuidv4(),
            sk: 'META',
            invoiceNumber,
            invoiceDate: now,
            status: 'ISSUED',
            orderId: order.orderId,
            tenantId: order.tenantId,
            patientId: order.patientId,
            patientName,
            storeId: order.storeId,
            storeNameSnapshot: order.storeNameSnapshot,
            regionNameSnapshot: order.regionNameSnapshot,
            currencyCode: order.currencyCode,
            subtotal: order.subtotal,
            taxAmount: order.taxAmount,
            total: order.total,
            gatewayProvider: 'RAZORPAY',
            gatewayOrderId: order.gatewayOrderId,
            gatewayPaymentId: order.gatewayPaymentId,
            paymentMethod,
            pdfS3Bucket: INVOICE_BUCKET,
            pdfS3Path,
            createdBy: 'SYSTEM_WEBHOOK',
            createdOn: now,
        };

        // 1) Draw PDF (pure transform; fatal if it throws).
        const pdfBytes = await buildInvoicePdf({ invoice, order, lines, patientName });

        // 2) Write the DDB META row FIRST. The FE InvoicePreview renders from
        // the invoice DATA (it can produce its own printable HTML); the PDF
        // is only for archival + email + download. A successful invoice
        // issue depends on the row landing, not on the S3 object existing.
        // If we gated DDB on S3 success a transient S3 outage (or an IAM
        // gap) would mean no invoice record at all for a PAID order —
        // operationally worse than a row with a temporarily-missing PDF.
        await PMS_DB.put({ TableName: dbConstants.TABLENAMES.STORE_V1_INVOICES, Item: invoice });

        // 3) Upload PDF best-effort. invoice.get already tolerates a missing
        // S3 object (returns empty pdfUrl), and a future retry/repair job
        // can re-upload from the persisted invoice rows.
        try {
            const body = Buffer.from(pdfBytes);
            await (
                PMS_S3 as unknown as {
                    uploadToS3: (bucket: string, key: string, body: Buffer, contentType: string) => Promise<unknown>;
                }
            ).uploadToS3(INVOICE_BUCKET, pdfS3Path, body, 'application/pdf');
            logger.info('invoice.generateForOrder — issued + uploaded', {
                orderId: order.orderId,
                invoiceId: invoice.invoiceId,
                invoiceNumber: invoice.invoiceNumber,
                pdfS3Path,
            });
        } catch (err) {
            logger.warn('invoice.generateForOrder — DDB row written, S3 upload failed', {
                orderId: order.orderId,
                invoiceId: invoice.invoiceId,
                invoiceNumber: invoice.invoiceNumber,
                pdfS3Path,
                err: String(err),
            });
        }

        return invoice;
    }

    // ------------------------------------------------------------------------
    // GET — accept invoiceId OR orderId (zod-enforced exactly one), return
    // row + fresh presigned URL. Tenancy enforced.

    public async get(data: GetInvoiceRequest): Promise<BasicResponse<InvoiceGetResponseBody>> {
        const invoice = data.invoiceId
            ? await getInvoiceById(data.invoiceId)
            : await getInvoiceByOrderId(data.orderId as string);

        if (!invoice || invoice.tenantId !== data.tenantId) {
            throw new NotFoundError(STORE_ERROR_MESSAGES.INVOICE_NOT_FOUND);
        }

        // Best-effort URL mint. If S3 object is missing (shouldn't happen but
        // belt-and-braces) return an empty pdfUrl rather than throwing.
        let pdfUrl = '';
        try {
            const exists = await (
                PMS_S3 as unknown as { objectExists: (bucket: string, key: string) => Promise<boolean> }
            ).objectExists(invoice.pdfS3Bucket, invoice.pdfS3Path);
            if (exists) {
                pdfUrl = await (
                    PMS_S3 as unknown as {
                        getPresignedDownloadUrl: (bucket: string, key: string, ttlSec: number) => Promise<string>;
                    }
                ).getPresignedDownloadUrl(invoice.pdfS3Bucket, invoice.pdfS3Path, PDF_URL_DEFAULT_TTL);
            }
        } catch (err) {
            logger.warn('invoice.get — presigned URL generation failed', {
                invoiceId: invoice.invoiceId,
                err: String(err),
            });
        }

        return {
            message: 'Invoice retrieved',
            body: {
                invoice,
                pdfUrl,
                pdfUrlExpiresInSeconds: pdfUrl ? PDF_URL_DEFAULT_TTL : 0,
            },
        };
    }

    // ------------------------------------------------------------------------
    // LIST — patient's invoices newest-first via patientId-invoiceDate-index.
    // Does NOT include presigned URLs (would balloon the response payload
    // for a long history); FE calls /invoice/get on selection to mint one.

    public async list(data: ListInvoicesRequest): Promise<BasicResponse<{ items: InvoiceRow[]; nextToken?: string }>> {
        const params: Record<string, unknown> = {
            TableName: dbConstants.TABLENAMES.STORE_V1_INVOICES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_INVOICE_PATIENT_DATE_INDEX,
            KeyConditionExpression: 'patientId = :p',
            ExpressionAttributeValues: { ':p': data.patientId },
            ScanIndexForward: false, // newest first
            Limit: data.limit ?? DEFAULT_LIST_LIMIT,
        };
        if (data.nextToken) {
            params.ExclusiveStartKey = JSON.parse(Buffer.from(data.nextToken, 'base64').toString('utf8'));
        }
        const res = (await PMS_DB.query(params)) as unknown as {
            Items?: InvoiceRow[];
            LastEvaluatedKey?: Record<string, unknown>;
        };
        const items = (res?.Items ?? (Array.isArray(res) ? (res as unknown as InvoiceRow[]) : [])).filter(
            (r) => r.tenantId === data.tenantId,
        );
        const nextToken = res?.LastEvaluatedKey
            ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
            : undefined;
        return { message: 'Invoices retrieved', body: { items, nextToken } };
    }

    // ------------------------------------------------------------------------

    private async resolvePatientName(patientId: string): Promise<string | undefined> {
        try {
            const data = (await getUserDataFromES(patientId, ['profile'])) as
                | { profile?: { first_name?: string; last_name?: string; full_name?: string } }
                | undefined;
            const profile = data?.profile;
            if (!profile) return undefined;
            if (profile.full_name) return profile.full_name;
            const parts = [profile.first_name, profile.last_name].filter(Boolean);
            return parts.length ? parts.join(' ') : undefined;
        } catch (err) {
            logger.warn('invoice.resolvePatientName — ES lookup failed', { patientId, err: String(err) });
            return undefined;
        }
    }

    // Helper for callers that have an orderId but not the full order/lines —
    // e.g. retry / backfill scripts. Loads everything and delegates.
    public async generateForOrderId(orderId: string, paymentMethod?: string): Promise<InvoiceRow | null> {
        const order = await getOrderById(orderId);
        if (!order) {
            logger.warn('invoice.generateForOrderId — order not found', { orderId });
            return null;
        }
        const lines = await listOrderLines(orderId);
        return this.generateForOrder(order, lines, paymentMethod);
    }
}

export default new InvoiceService();
