// ============================================================================
// STORE V1 / PRICING — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './pricing.service';
import {
    UpsertPricingRequest,
    DeletePricingRequest,
    ListPricingRequest,
    ListPricingByRegionRequest,
} from './pricing.types';

class PricingController {
    public upsert = controllerWrapper('storeV1.upsertPricing', async (req: Request) =>
        service.upsert(req.body.payLoad as UpsertPricingRequest),
    );
    public delete = controllerWrapper('storeV1.deletePricing', async (req: Request) =>
        service.delete(req.body.payLoad as DeletePricingRequest),
    );
    public list = controllerWrapper('storeV1.listPricing', async (req: Request) =>
        service.list(req.body.payLoad as ListPricingRequest),
    );
    public listByRegion = controllerWrapper('storeV1.listPricingByRegion', async (req: Request) =>
        service.listByRegion(req.body.payLoad as ListPricingByRegionRequest),
    );
}

export default new PricingController();
