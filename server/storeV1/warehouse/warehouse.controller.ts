// ============================================================================
// STORE V1 / WAREHOUSE — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './warehouse.service';
import {
    CreateWarehouseRequest,
    UpdateWarehouseRequest,
    GetWarehouseRequest,
    DeleteWarehouseRequest,
    ListWarehousesRequest,
    GetWarehouseHistoryRequest,
    UpsertWarehouseRegionBindingRequest,
    DeleteWarehouseRegionBindingRequest,
    ListWarehouseRegionBindingsRequest,
    ListBindingsByRegionRequest,
} from './warehouse.types';

class WarehouseController {
    // ========================================================================
    // ROUTES
    // ========================================================================
    public createWarehouse = controllerWrapper('storeV1.createWarehouse', async (req: Request) =>
        service.create(req.body.payLoad as CreateWarehouseRequest),
    );

    public updateWarehouse = controllerWrapper('storeV1.updateWarehouse', async (req: Request) =>
        service.update(req.body.payLoad as UpdateWarehouseRequest),
    );

    public getWarehouse = controllerWrapper('storeV1.getWarehouse', async (req: Request) =>
        service.get(req.body.payLoad as GetWarehouseRequest),
    );

    public getWarehouseById = controllerWrapper('storeV1.getWarehouseById', async (req: Request) =>
        service.getWarehouseWithDetails(req.body.payLoad as GetWarehouseRequest),
    );

    public deleteWarehouse = controllerWrapper('storeV1.deleteWarehouse', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteWarehouseRequest),
    );

    public listWarehouses = controllerWrapper('storeV1.listWarehouses', async (req: Request) =>
        service.list(req.body.payLoad as ListWarehousesRequest),
    );

    public getWarehouseHistory = controllerWrapper('storeV1.getWarehouseHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetWarehouseHistoryRequest),
    );

    // ========================================================================
    // WAREHOUSE ↔ REGION BINDINGS
    // ========================================================================
    public upsertRegionBinding = controllerWrapper('storeV1.upsertWarehouseRegionBinding', async (req: Request) =>
        service.upsertRegionBinding(req.body.payLoad as UpsertWarehouseRegionBindingRequest),
    );

    public deleteRegionBinding = controllerWrapper('storeV1.deleteWarehouseRegionBinding', async (req: Request) =>
        service.deleteRegionBinding(req.body.payLoad as DeleteWarehouseRegionBindingRequest),
    );

    public listRegionBindings = controllerWrapper('storeV1.listWarehouseRegionBindings', async (req: Request) =>
        service.listRegionBindings(req.body.payLoad as ListWarehouseRegionBindingsRequest),
    );

    public listBindingsByRegion = controllerWrapper('storeV1.listWarehousesByRegion', async (req: Request) =>
        service.listBindingsByRegion(req.body.payLoad as ListBindingsByRegionRequest),
    );
}

export default new WarehouseController();
