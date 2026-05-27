// ============================================================================
// STORE V1 / INVOICE — DB helpers + invoice-number sequencer
// ============================================================================

import { PMS_DB } from '@amurahealth/pms-utils';
import dbConstants from '../../../common/db.constants';
import logger from '../../../common/logger';
import { InvoiceRow } from './invoice.types';

// PMS_DB.update wraps the AWS SDK UpdateCommand and returns the SDK response
// shape ({ Attributes? } when ReturnValues is set). Not surfaced on the
// public PMS_DB TypeScript type, so we cast through unknown and guard for
// the function's existence — mirrors resolveTransactWriteNative in
// payment.service.ts.
type DdbUpdate = (input: unknown) => Promise<{ Attributes?: Record<string, unknown> }>;
const resolveUpdate = (): DdbUpdate => {
    const fn = (PMS_DB as unknown as { update?: DdbUpdate }).update;
    if (typeof fn !== 'function') {
        throw new Error(
            'PMS_DB.update is not available at runtime — @amurahealth/pms-utils may be outdated or mis-loaded',
        );
    }
    return fn.bind(PMS_DB);
};

export const counterKey = (tenantId: string, year: number): string => `COUNTER#${tenantId}#${year}`;

// Atomic monotonic sequence per (tenantId, year). Uses DDB UpdateExpression
// to read+increment+write in a single round-trip; strongly consistent so
// concurrent webhook handlers each get a unique value. Returns the
// formatted invoice number ready to stamp on the InvoiceRow.
export const nextInvoiceNumber = async (tenantId: string, year: number): Promise<string> => {
    const update = resolveUpdate();
    const res = await update({
        TableName: dbConstants.TABLENAMES.STORE_V1_INVOICES,
        Key: { invoiceId: counterKey(tenantId, year), sk: 'COUNTER' },
        UpdateExpression: 'SET seq = if_not_exists(seq, :zero) + :one',
        ExpressionAttributeValues: { ':zero': 0, ':one': 1 },
        ReturnValues: 'UPDATED_NEW',
    });
    const seq = Number(res.Attributes?.seq);
    if (!Number.isFinite(seq) || seq < 1) {
        throw new Error(`nextInvoiceNumber — unexpected seq value: ${res.Attributes?.seq}`);
    }
    return `INV-${year}-${String(seq).padStart(6, '0')}`;
};

export const getInvoiceById = async (invoiceId: string): Promise<InvoiceRow | null> => {
    const res = await PMS_DB.get({
        TableName: dbConstants.TABLENAMES.STORE_V1_INVOICES,
        Key: { invoiceId, sk: 'META' },
    });
    return (res as { Item?: InvoiceRow })?.Item ?? null;
};

// Look up the (sole) invoice for a given order via the orderId-index GSI.
// Returns null when no invoice has been generated yet (e.g. webhook ran but
// the invoice side-effect failed, or order is still PENDING_PAYMENT).
export const getInvoiceByOrderId = async (orderId: string): Promise<InvoiceRow | null> => {
    try {
        const res = (await PMS_DB.query({
            TableName: dbConstants.TABLENAMES.STORE_V1_INVOICES,
            IndexName: dbConstants.TABLEINDEXNAMES.STORE_V1_INVOICE_ORDER_INDEX,
            KeyConditionExpression: 'orderId = :o',
            ExpressionAttributeValues: { ':o': orderId },
            Limit: 1,
        })) as unknown as { Items?: InvoiceRow[] };
        const items = res?.Items ?? (Array.isArray(res) ? (res as unknown as InvoiceRow[]) : []);
        return items[0] ?? null;
    } catch (err) {
        logger.warn('getInvoiceByOrderId — query failed', { orderId, err: String(err) });
        return null;
    }
};

export const buildPdfS3Path = (tenantId: string, year: number, invoiceNumber: string): string =>
    `storeV1/${tenantId}/${year}/${invoiceNumber}.pdf`;
