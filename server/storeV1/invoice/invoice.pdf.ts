// ============================================================================
// STORE V1 / INVOICE — PDF builder (pdf-lib, hand-drawn)
//
// Mirrors the FE InvoicePreview.buildInvoiceHTML layout: header strip →
// billed-to / order block → items table → totals → amount-in-words →
// payment block → footer + watermark. A4 page, single embedded Helvetica
// font family. No SVG (pdf-lib doesn't render it); watermark is a rotated
// low-opacity text string instead.
// ============================================================================

import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { OrderRow, OrderLineRow } from '../order/order.types';
import { InvoiceRow } from './invoice.types';

export interface BuildInvoicePdfInput {
    invoice: InvoiceRow;
    order: OrderRow;
    lines: OrderLineRow[];
    patientName?: string;
}

// A4 in PDF points (1pt = 1/72 in).
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;

// Amura tenant icon — three SVG paths copied verbatim from the FE
// InvoicePreview component (viewBox 20×20). Rendered both as a 34pt logo
// in the header and a 320pt watermark behind the content, matching the FE
// `AmuraTenantIcon25` usage. pdf-lib's drawSvgPath handles the SVG→PDF
// coord inversion; we just supply the origin + scale.
const AMURA_LOGO_VIEWBOX = 20;
const AMURA_LOGO_PATHS: ReadonlyArray<{ d: string; fill: ReturnType<typeof rgb> }> = [
    // Background rounded square
    {
        d: 'M20 10C20 15.5228 15.5228 20 10 20C4.47715 20 0 15.5228 0 10C0 4.47715 4.47715 0 10 0C15.5228 0 20 4.47715 20 10Z',
        fill: rgb(0.945, 0.945, 0.945),
    },
    // Foreground glyph (lower-left + heart shape)
    {
        d: 'M8.33301 12.8438V13.3584C8.33273 14.2573 7.55656 14.996 6.58594 14.9961C6.19759 14.9961 5.80884 14.835 5.51758 14.5781C5.19416 14.2571 5.00014 13.8077 5 13.3584V9.44043L8.33301 12.8438ZM13.0176 5C13.5428 5 14.003 5.19254 14.4297 5.57812C15.1846 6.31727 15.1849 7.53909 14.4629 8.27832L14.4297 8.31055C12.657 10.1104 11.3108 11.4927 10.3916 12.3926C10.2605 12.5209 10.1291 12.649 9.99805 12.7773C9.86695 12.649 9.73559 12.5209 9.60449 12.3926C8.68536 11.4927 7.339 10.1103 5.56641 8.31055C4.81138 7.53919 4.81138 6.31734 5.56641 5.57812C5.89458 5.19276 6.38677 5.00012 6.87891 5C7.37131 5 7.83091 5.19326 8.15918 5.51465L9.93262 7.08887L11.6719 5.57812L11.7051 5.5459C12.066 5.19266 12.5255 5.00012 13.0176 5Z',
        fill: rgb(0.106, 0.106, 0.106),
    },
    // Foreground glyph (lower-right tail)
    {
        d: 'M11.6667 13.2803V12.7408L15 9.16663V13.2803C15 13.7524 14.8058 14.2244 14.4822 14.5616C14.1909 14.8314 13.8026 15 13.4142 15C12.4434 15 11.6667 14.2244 11.6667 13.2803Z',
        fill: rgb(0.106, 0.106, 0.106),
    },
];

const drawAmuraLogo = (
    page: PDFPage,
    x: number,
    yTop: number,
    size: number,
    opacity = 1,
    fillOverride?: ReturnType<typeof rgb>,
): void => {
    const scale = size / AMURA_LOGO_VIEWBOX;
    for (const { d, fill } of AMURA_LOGO_PATHS) {
        page.drawSvgPath(d, {
            x,
            y: yTop,
            scale,
            color: fillOverride ?? fill,
            opacity,
        });
    }
};

// Colour palette mapped to the FE Mui theme gray scale used in
// InvoicePreview.styles.ts:
//   gray[900] → text   gray[500] → muted   gray[700] → soft   gray[400] → disclaimer
//   gray[200] → totalsBorder/thead    gray[100] → soft dividers    gray[50] → wordsBg
const COLOR_TEXT = rgb(0.067, 0.094, 0.153);
const COLOR_MUTED = rgb(0.42, 0.45, 0.5);
const COLOR_SOFT = rgb(0.29, 0.33, 0.39);
const COLOR_DISCLAIMER = rgb(0.61, 0.64, 0.69);
const COLOR_DIVIDER = rgb(0.93, 0.94, 0.95);
const COLOR_TOTAL_BAR = rgb(0.86, 0.88, 0.91);
const COLOR_WORDS_BG = rgb(0.97, 0.97, 0.98);

// Typography ratios mirror the FE InvoicePreview.styles.ts theme tokens:
//   caption12Regular → SIZE_CAPTION (labels, sublines, footer)
//   body15Regular    → SIZE_BODY    (items, payment values, totals rows)
//   body17Medium     → SIZE_EMPHASIS (brand wordmark, total row)
//   body15Medium     → uses SIZE_BODY with the bold font
// Reduced ~25% from raw px → pt so the rendered PDF reads at print scale.
const SIZE_CAPTION = 9;
const SIZE_BODY = 11;
const SIZE_EMPHASIS = 13;

const formatDate = (iso?: string): string => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (iso?: string): string => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const titleCase = (s?: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '');

const CURRENCY_SYMBOLS: Record<string, string> = {
    INR: 'Rs.',
    USD: '$',
    AED: 'AED ',
    EUR: 'EUR ',
    GBP: 'GBP ',
};
// pdf-lib's StandardFonts.Helvetica is WinAnsi-encoded — it doesn't ship the
// Unicode rupee glyph (U+20B9). Keep symbols inside WinAnsi (Rs. for INR) so
// the document renders without an "Unsupported character" throw.
const formatCurrency = (amount: number, currency: string): string =>
    `${CURRENCY_SYMBOLS[currency] ?? currency + ' '}${amount.toFixed(2)}`;

// INR-only — matches the FE's amountInWords semantics (returns '' otherwise).
const numberToIndianWords = (num: number): string => {
    if (!Number.isFinite(num)) return '';
    const a = [
        '',
        'One',
        'Two',
        'Three',
        'Four',
        'Five',
        'Six',
        'Seven',
        'Eight',
        'Nine',
        'Ten',
        'Eleven',
        'Twelve',
        'Thirteen',
        'Fourteen',
        'Fifteen',
        'Sixteen',
        'Seventeen',
        'Eighteen',
        'Nineteen',
    ];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const inWords = (n: number): string => {
        if (n < 20) return a[n];
        if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : '');
        if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + inWords(n % 100) : '');
        if (n < 100000) return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + inWords(n % 1000) : '');
        if (n < 10000000)
            return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + inWords(n % 100000) : '');
        return inWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + inWords(n % 10000000) : '');
    };
    const rounded = Math.round(num * 100) / 100;
    const rupees = Math.floor(rounded);
    const paise = Math.round((rounded - rupees) * 100);
    const rupeesText = rupees === 0 ? 'Zero' : inWords(rupees).trim();
    if (paise > 0) return `${rupeesText} Rupees and ${inWords(paise).trim()} Paise Only`;
    return `${rupeesText} Rupees Only`;
};

// Word-wrap a string to fit inside maxWidth using the supplied font's
// glyph metrics. Returns an array of lines (no in-word splitting).
const wrap = (text: string, font: PDFFont, size: number, maxWidth: number): string[] => {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
        const candidate = current ? `${current} ${w}` : w;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
            current = candidate;
        } else {
            if (current) lines.push(current);
            current = w;
        }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
};

interface Fonts {
    regular: PDFFont;
    bold: PDFFont;
    italic: PDFFont;
}

interface Cursor {
    page: PDFPage;
    y: number;
}

// All draw helpers move the cursor downward in-place (y decreases).
const drawText = (
    cursor: Cursor,
    text: string,
    opts: { x: number; size: number; font: PDFFont; color?: typeof COLOR_TEXT },
): void => {
    cursor.page.drawText(text, {
        x: opts.x,
        y: cursor.y,
        size: opts.size,
        font: opts.font,
        color: opts.color ?? COLOR_TEXT,
    });
};

const drawDivider = (cursor: Cursor, color = COLOR_DIVIDER): void => {
    cursor.page.drawLine({
        start: { x: MARGIN, y: cursor.y },
        end: { x: MARGIN + CONTENT_WIDTH, y: cursor.y },
        thickness: 0.5,
        color,
    });
};

const drawWatermark = (page: PDFPage): void => {
    // 4% opacity matches the FE InvoicePreview.styles.ts `opacity: 0.04`.
    // Anchored near the top of the page so it sits behind the brand band,
    // not behind the payment IDs at the bottom (which would harm legibility).
    const size = 360;
    const x = (PAGE_WIDTH - size) / 2;
    const yTop = PAGE_HEIGHT - 40;
    drawAmuraLogo(page, x, yTop, size, 0.04);
};

const drawHeader = (cursor: Cursor, fonts: Fonts, invoice: InvoiceRow): void => {
    // Brand row: logo + wordmark (SIZE_EMPHASIS bold = body17Medium in FE);
    // right-aligned invoice meta (INVOICE caption + SIZE_BODY bold number +
    // caption date) shares the same baseline.
    const LOGO_SIZE = 22;
    const LOGO_TEXT_GAP = 8;
    const baseline = cursor.y;

    drawAmuraLogo(cursor.page, MARGIN, baseline + LOGO_SIZE * 0.78, LOGO_SIZE);
    cursor.page.drawText('Amura Health', {
        x: MARGIN + LOGO_SIZE + LOGO_TEXT_GAP,
        y: baseline,
        size: SIZE_EMPHASIS,
        font: fonts.bold,
        color: COLOR_TEXT,
    });

    const rightEdge = MARGIN + CONTENT_WIDTH;
    cursor.page.drawText('INVOICE', {
        x: rightEdge - fonts.regular.widthOfTextAtSize('INVOICE', SIZE_CAPTION),
        y: baseline + 11,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_MUTED,
    });
    cursor.page.drawText(invoice.invoiceNumber, {
        x: rightEdge - fonts.bold.widthOfTextAtSize(invoice.invoiceNumber, SIZE_BODY),
        y: baseline,
        size: SIZE_BODY,
        font: fonts.bold,
    });
    const dateStr = formatDate(invoice.invoiceDate);
    cursor.page.drawText(dateStr, {
        x: rightEdge - fonts.regular.widthOfTextAtSize(dateStr, SIZE_CAPTION),
        y: baseline - 12,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_MUTED,
    });

    const logoBottom = baseline + LOGO_SIZE * 0.78 - LOGO_SIZE;
    cursor.y = logoBottom - 16;
    drawDivider(cursor);
    cursor.y -= 20;
};

const drawBilledTo = (
    cursor: Cursor,
    fonts: Fonts,
    invoice: InvoiceRow,
    order: OrderRow,
    patientName: string,
): void => {
    // Labels follow the FE partyTitle style (caption12Regular UPPERCASE +
    // letterSpacing 0.5). pdf-lib doesn't have character-spacing on drawText,
    // so we approximate by adding a single space between letters in the
    // short uppercase label. Skipped here to keep the source readable; the
    // weight + uppercase already give the FE feel.
    const rightEdge = MARGIN + CONTENT_WIDTH;
    cursor.page.drawText('BILLED TO', {
        x: MARGIN,
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_MUTED,
    });
    cursor.page.drawText('ORDER', {
        x: rightEdge - fonts.regular.widthOfTextAtSize('ORDER', SIZE_CAPTION),
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_MUTED,
    });
    cursor.y -= SIZE_CAPTION + 5; // matches FE partyTitle marginBottom: 4px

    drawText(cursor, patientName || 'Customer', { x: MARGIN, size: SIZE_BODY, font: fonts.bold });
    const orderShort = `Order #${order.orderId.slice(-6).toUpperCase()}`;
    cursor.page.drawText(orderShort, {
        x: rightEdge - fonts.bold.widthOfTextAtSize(orderShort, SIZE_BODY),
        y: cursor.y,
        size: SIZE_BODY,
        font: fonts.bold,
    });
    cursor.y -= SIZE_BODY + 4;

    const statusLine = `Status: ${invoice.status}`;
    cursor.page.drawText(statusLine, {
        x: rightEdge - fonts.regular.widthOfTextAtSize(statusLine, SIZE_CAPTION),
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_MUTED,
    });
    cursor.y -= 22; // matches FE partyBlock marginBottom: 20px
};

// Column geometry for the items table. Item title gets the lion's share;
// Qty/Unit/Amount are right-aligned narrow columns.
const COL_QTY_WIDTH = 40;
const COL_UNIT_WIDTH = 80;
const COL_AMOUNT_WIDTH = 90;
const COL_ITEM_RIGHT = MARGIN + CONTENT_WIDTH - COL_QTY_WIDTH - COL_UNIT_WIDTH - COL_AMOUNT_WIDTH - 16;
const COL_QTY_RIGHT = COL_ITEM_RIGHT + COL_QTY_WIDTH;
const COL_UNIT_RIGHT = COL_QTY_RIGHT + COL_UNIT_WIDTH;
const COL_AMOUNT_RIGHT = COL_UNIT_RIGHT + COL_AMOUNT_WIDTH;

const drawTableHeader = (cursor: Cursor, fonts: Fonts): void => {
    const headers: Array<{ text: string; rightEdge: number }> = [
        { text: 'ITEM', rightEdge: 0 },
        { text: 'QTY', rightEdge: COL_QTY_RIGHT },
        { text: 'UNIT', rightEdge: COL_UNIT_RIGHT },
        { text: 'AMOUNT', rightEdge: COL_AMOUNT_RIGHT },
    ];
    cursor.page.drawText(headers[0].text, {
        x: MARGIN,
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.bold, // FE th fontWeight: 500 — bold is closest standard
        color: COLOR_MUTED,
    });
    for (const h of headers.slice(1)) {
        const w = fonts.bold.widthOfTextAtSize(h.text, SIZE_CAPTION);
        cursor.page.drawText(h.text, {
            x: h.rightEdge - w,
            y: cursor.y,
            size: SIZE_CAPTION,
            font: fonts.bold,
            color: COLOR_MUTED,
        });
    }
    cursor.y -= 6;
    // FE th uses borderBottom gray[200] — slightly stronger than soft divider
    drawDivider(cursor, COLOR_TOTAL_BAR);
    cursor.y -= 10;
};

const drawTableRow = (cursor: Cursor, fonts: Fonts, line: OrderLineRow, currency: string): void => {
    const itemSize = SIZE_BODY;
    const subSize = SIZE_CAPTION;
    const itemName = line.snapshot?.offeringName ?? `Item ${line.storeItemId.slice(0, 6)}`;
    const itemNameLines = wrap(itemName, fonts.regular, itemSize, COL_ITEM_RIGHT - MARGIN - 4);
    // sublines: offeringDescription if present, then a comma-joined list of
    // bound product/service titles (capped to 3 for readability).
    const subParts: string[] = [];
    if (line.snapshot?.offeringDescription) subParts.push(line.snapshot.offeringDescription);
    const bound = [
        ...(line.snapshot?.physicalProducts?.map((p) => p.title) ?? []),
        ...(line.snapshot?.digitalProducts?.map((p) => p.title) ?? []),
        ...(line.snapshot?.digitalServices?.map((p) => p.title) ?? []),
    ].slice(0, 3);
    if (bound.length) subParts.push(bound.join(', '));
    const subLine = subParts.join(' • ');
    const subLines = subLine ? wrap(subLine, fonts.regular, subSize, COL_ITEM_RIGHT - MARGIN - 4) : [];

    // Right-aligned numeric columns sit on the first text line.
    for (const t of itemNameLines) {
        drawText(cursor, t, { x: MARGIN, size: itemSize, font: fonts.regular });
        cursor.y -= itemSize + 2;
    }
    cursor.y += itemSize + 2; // reset to first-line baseline before drawing numerics
    const qty = String(line.qty);
    const unit = formatCurrency(line.unitPriceLocked, currency);
    const amount = formatCurrency(line.lineTotal, currency);
    cursor.page.drawText(qty, {
        x: COL_QTY_RIGHT - fonts.regular.widthOfTextAtSize(qty, itemSize),
        y: cursor.y,
        size: itemSize,
        font: fonts.regular,
    });
    cursor.page.drawText(unit, {
        x: COL_UNIT_RIGHT - fonts.regular.widthOfTextAtSize(unit, itemSize),
        y: cursor.y,
        size: itemSize,
        font: fonts.regular,
    });
    cursor.page.drawText(amount, {
        x: COL_AMOUNT_RIGHT - fonts.regular.widthOfTextAtSize(amount, itemSize),
        y: cursor.y,
        size: itemSize,
        font: fonts.regular,
    });
    cursor.y -= (itemNameLines.length - 0) * (itemSize + 2);
    for (const t of subLines) {
        drawText(cursor, t, { x: MARGIN, size: subSize, font: fonts.regular, color: COLOR_MUTED });
        cursor.y -= subSize + 2;
    }
    cursor.y -= 6;
    drawDivider(cursor);
    cursor.y -= 10;
};

const drawTotals = (cursor: Cursor, fonts: Fonts, invoice: InvoiceRow): void => {
    const totalsWidth = 240;
    const labelX = MARGIN + CONTENT_WIDTH - totalsWidth;
    const valueRightEdge = MARGIN + CONTENT_WIDTH;
    const rowSize = SIZE_BODY;
    const taxRatePct = invoice.subtotal > 0 ? Math.round((invoice.taxAmount / invoice.subtotal) * 100) : 0;
    const taxLabel = taxRatePct > 0 && taxRatePct <= 100 ? `Tax (${taxRatePct}%)` : 'Tax';
    const lines: Array<[string, string, boolean]> = [
        ['Subtotal', formatCurrency(invoice.subtotal, invoice.currencyCode), false],
        [taxLabel, formatCurrency(invoice.taxAmount, invoice.currencyCode), false],
    ];
    for (const [label, value, _bold] of lines) {
        cursor.page.drawText(label, {
            x: labelX,
            y: cursor.y,
            size: rowSize,
            font: fonts.regular,
            color: COLOR_MUTED,
        });
        const w = fonts.regular.widthOfTextAtSize(value, rowSize);
        cursor.page.drawText(value, {
            x: valueRightEdge - w,
            y: cursor.y,
            size: rowSize,
            font: fonts.regular,
        });
        cursor.y -= rowSize + 6;
    }
    cursor.y -= 2;
    cursor.page.drawLine({
        start: { x: labelX, y: cursor.y },
        end: { x: valueRightEdge, y: cursor.y },
        thickness: 0.7,
        color: COLOR_TOTAL_BAR,
    });
    cursor.y -= 12;
    const totalLabel = 'Total';
    const totalValue = formatCurrency(invoice.total, invoice.currencyCode);
    cursor.page.drawText(totalLabel, { x: labelX, y: cursor.y, size: SIZE_EMPHASIS, font: fonts.bold });
    cursor.page.drawText(totalValue, {
        x: valueRightEdge - fonts.bold.widthOfTextAtSize(totalValue, SIZE_EMPHASIS),
        y: cursor.y,
        size: SIZE_EMPHASIS,
        font: fonts.bold,
    });
    cursor.y -= 22;
};

const drawWordsRow = (cursor: Cursor, fonts: Fonts, invoice: InvoiceRow): void => {
    if (invoice.currencyCode !== 'INR') return;
    const text = numberToIndianWords(invoice.total);
    if (!text) return;
    const label = `Amount in words: ${text}`;
    const size = SIZE_CAPTION;
    const wrapped = wrap(label, fonts.italic, size, CONTENT_WIDTH - 24);
    const padding = 8; // matches FE amountInWords padding: 8px 12px
    const lineHeight = size + 3;
    const blockHeight = wrapped.length * lineHeight + 2 * padding;
    cursor.page.drawRectangle({
        x: MARGIN,
        y: cursor.y - blockHeight + size + 4,
        width: CONTENT_WIDTH,
        height: blockHeight,
        color: COLOR_WORDS_BG,
    });
    cursor.y -= padding;
    for (const t of wrapped) {
        cursor.page.drawText(t, {
            x: MARGIN + 12,
            y: cursor.y,
            size,
            font: fonts.italic, // FE amountInWords fontStyle: italic + gray[700]
            color: COLOR_SOFT,
        });
        cursor.y -= lineHeight;
    }
    cursor.y -= padding + 8;
};

// Cell shape mirrors the FE InvoicePreview payment-block schema. Each row
// is either a `split` (label/value pair in left column + optional in right)
// or a `full` row that spans both columns (used for the mono-styled IDs).
type PayCell = { label: string; value: string } | null;
type PayRow = { kind: 'split'; left: PayCell; right: PayCell } | { kind: 'full'; cell: NonNullable<PayCell> };

const drawPayment = (cursor: Cursor, fonts: Fonts, invoice: InvoiceRow): void => {
    // FE paymentBlock: marginTop: 20px, paddingTop: 16px, borderTop gray[100].
    cursor.y -= 4;
    drawDivider(cursor);
    cursor.y -= 14;
    cursor.page.drawText('PAYMENT DETAILS', {
        x: MARGIN,
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.bold,
        color: COLOR_MUTED,
    });
    cursor.y -= SIZE_CAPTION + 7; // FE sectionHeading marginBottom: 8px

    // Build rows in FE order: (Method | Payment Status), (Paid On | Country),
    // Order ID (full), Razorpay Order ID (full).
    const rows: PayRow[] = [];
    if (invoice.paymentMethod) {
        rows.push({
            kind: 'split',
            left: { label: 'Method', value: titleCase(invoice.paymentMethod) },
            right: {
                label: 'Payment Status',
                value: titleCase(invoice.status === 'ISSUED' ? 'PAID' : invoice.status),
            },
        });
    } else {
        rows.push({
            kind: 'split',
            left: { label: 'Payment Status', value: titleCase(invoice.status === 'ISSUED' ? 'PAID' : invoice.status) },
            right: null,
        });
    }
    rows.push({
        kind: 'split',
        left: { label: 'Paid On', value: formatDateTime(invoice.invoiceDate) },
        right: invoice.regionNameSnapshot ? { label: 'Country', value: invoice.regionNameSnapshot } : null,
    });
    if (invoice.orderId) rows.push({ kind: 'full', cell: { label: 'Order ID', value: invoice.orderId } });
    if (invoice.gatewayOrderId) {
        rows.push({ kind: 'full', cell: { label: 'Razorpay Order ID', value: invoice.gatewayOrderId } });
    }
    if (invoice.gatewayPaymentId) {
        rows.push({ kind: 'full', cell: { label: 'Razorpay Payment ID', value: invoice.gatewayPaymentId } });
    }

    // FE infoLabel = caption12Regular, infoValue = body15Regular.
    // PDF point sizes are SIZE_CAPTION (9) + SIZE_BODY (11) — same hierarchy
    // as item rows, so payment values don't visually dominate the invoice.
    const labelSize = SIZE_CAPTION;
    const valueSize = SIZE_BODY;
    const colWidth = CONTENT_WIDTH / 2;
    // Per row: label (9) + gap (4) + value (11) + breathing (10) = 34pt.
    // Maps to FE infoGrid rowGap: 12px + caption + value heights.
    const ROW_GAP = 32;

    for (const row of rows) {
        const rowTop = cursor.y;
        if (row.kind === 'split') {
            const cells: Array<{ cell: PayCell; x: number; w: number }> = [
                { cell: row.left, x: MARGIN, w: colWidth - 8 },
                { cell: row.right, x: MARGIN + colWidth, w: colWidth - 8 },
            ];
            for (const { cell, x, w } of cells) {
                if (!cell) continue;
                cursor.page.drawText(cell.label, {
                    x,
                    y: rowTop,
                    size: labelSize,
                    font: fonts.regular,
                    color: COLOR_MUTED,
                });
                const valueLines = wrap(cell.value, fonts.regular, valueSize, w);
                let yy = rowTop - labelSize - 4;
                for (const t of valueLines) {
                    cursor.page.drawText(t, { x, y: yy, size: valueSize, font: fonts.regular });
                    yy -= valueSize + 2;
                }
            }
        } else {
            cursor.page.drawText(row.cell.label, {
                x: MARGIN,
                y: rowTop,
                size: labelSize,
                font: fonts.regular,
                color: COLOR_MUTED,
            });
            cursor.page.drawText(row.cell.value, {
                x: MARGIN,
                y: rowTop - labelSize - 4,
                size: valueSize,
                font: fonts.regular,
            });
        }
        cursor.y -= ROW_GAP;
    }
    cursor.y -= 6;
};

const drawFooter = (cursor: Cursor, fonts: Fonts): void => {
    // FE footer: caption12Regular gray[500] centered, with disclaimer at
    // gray[400] below. Both at SIZE_CAPTION.
    drawDivider(cursor);
    cursor.y -= 14;
    const thanks = 'Thank you for shopping with Amura Health.';
    const disclaimer = 'This is a system-generated invoice and does not require a signature.';
    const thanksW = fonts.regular.widthOfTextAtSize(thanks, SIZE_CAPTION);
    const discW = fonts.regular.widthOfTextAtSize(disclaimer, SIZE_CAPTION);
    cursor.page.drawText(thanks, {
        x: MARGIN + (CONTENT_WIDTH - thanksW) / 2,
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_MUTED,
    });
    cursor.y -= SIZE_CAPTION + 4;
    cursor.page.drawText(disclaimer, {
        x: MARGIN + (CONTENT_WIDTH - discW) / 2,
        y: cursor.y,
        size: SIZE_CAPTION,
        font: fonts.regular,
        color: COLOR_DISCLAIMER,
    });
};

export const buildInvoicePdf = async (input: BuildInvoicePdfInput): Promise<Uint8Array> => {
    const { invoice, order, lines, patientName } = input;
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
    const fonts: Fonts = { regular, bold, italic };
    const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

    drawWatermark(page);
    const cursor: Cursor = { page, y: PAGE_HEIGHT - MARGIN };
    drawHeader(cursor, fonts, invoice);
    drawBilledTo(cursor, fonts, invoice, order, patientName ?? '');
    drawTableHeader(cursor, fonts);
    for (const line of lines) {
        drawTableRow(cursor, fonts, line, invoice.currencyCode);
    }
    cursor.y -= 6;
    drawTotals(cursor, fonts, invoice);
    drawWordsRow(cursor, fonts, invoice);
    drawPayment(cursor, fonts, invoice);
    // Push footer to a fixed offset from the page bottom.
    cursor.y = Math.min(cursor.y, MARGIN + 48);
    drawFooter(cursor, fonts);

    return doc.save();
};
