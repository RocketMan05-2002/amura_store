// ============================================================================
// STORE V1 / INVOICE — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './invoice.service';
import { GetInvoiceRequest, ListInvoicesRequest } from './invoice.types';

class InvoiceController {
    public getInvoice = controllerWrapper('storeV1.getInvoice', async (req: Request) =>
        service.get(req.body.payLoad as GetInvoiceRequest),
    );

    public listInvoices = controllerWrapper('storeV1.listInvoices', async (req: Request) =>
        service.list(req.body.payLoad as ListInvoicesRequest),
    );
}

export default new InvoiceController();
