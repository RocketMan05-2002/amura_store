// ============================================================================
// STORE V1 / STOREFRONT — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './storefront.service';
import { ListStorefrontRequest } from './storefront.types';

class StorefrontController {
    public listStorefront = controllerWrapper('storeV1.listStorefront', async (req: Request) =>
        service.list(req.body.payLoad as ListStorefrontRequest),
    );
}

export default new StorefrontController();
