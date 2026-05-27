// ============================================================================
// STORE V1 / REGION — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './region.service';
import {
    CreateRegionRequest,
    UpdateRegionRequest,
    GetRegionRequest,
    DeleteRegionRequest,
    ListRegionsRequest,
    GetRegionHistoryRequest,
    UpsertRegionCountryBindingRequest,
    DeleteRegionCountryBindingRequest,
    ListRegionCountryBindingsRequest,
    ListBindingsByCountryRequest,
} from './region.types';

class RegionController {
    // ========================================================================
    // ROUTES
    // ========================================================================
    public createRegion = controllerWrapper('storeV1.createRegion', async (req: Request) =>
        service.create(req.body.payLoad as CreateRegionRequest),
    );

    public updateRegion = controllerWrapper('storeV1.updateRegion', async (req: Request) =>
        service.update(req.body.payLoad as UpdateRegionRequest),
    );

    public getRegion = controllerWrapper('storeV1.getRegion', async (req: Request) =>
        service.get(req.body.payLoad as GetRegionRequest),
    );

    public getRegionById = controllerWrapper('storeV1.getRegionById', async (req: Request) =>
        service.getRegionWithDetails(req.body.payLoad as GetRegionRequest),
    );

    public deleteRegion = controllerWrapper('storeV1.deleteRegion', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteRegionRequest),
    );

    public listRegions = controllerWrapper('storeV1.listRegions', async (req: Request) =>
        service.list(req.body.payLoad as ListRegionsRequest),
    );

    public getRegionHistory = controllerWrapper('storeV1.getRegionHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetRegionHistoryRequest),
    );

    // ========================================================================
    // REGION ↔ COUNTRY BINDINGS
    // ========================================================================
    public upsertCountryBinding = controllerWrapper('storeV1.upsertCountryBinding', async (req: Request) =>
        service.upsertCountryBinding(req.body.payLoad as UpsertRegionCountryBindingRequest),
    );

    public deleteCountryBinding = controllerWrapper('storeV1.deleteCountryBinding', async (req: Request) =>
        service.deleteCountryBinding(req.body.payLoad as DeleteRegionCountryBindingRequest),
    );

    public listCountryBindings = controllerWrapper('storeV1.listCountryBindings', async (req: Request) =>
        service.listCountryBindings(req.body.payLoad as ListRegionCountryBindingsRequest),
    );

    public listBindingsByCountry = controllerWrapper('storeV1.listBindingsByCountry', async (req: Request) =>
        service.listBindingsByCountry(req.body.payLoad as ListBindingsByCountryRequest),
    );
}

export default new RegionController();
