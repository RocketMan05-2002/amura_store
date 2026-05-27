// ============================================================================
// STORE V1 / DIGITAL PRODUCT — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './digitalProduct.service';
import {
    CreateDigitalProductRequest,
    CreateDigitalProductWithDetailsRequest,
    UpdateDigitalProductRequest,
    GetDigitalProductRequest,
    DeleteDigitalProductRequest,
    ListDigitalProductsRequest,
    GetDigitalProductHistoryRequest,
    UpsertDigitalProductWarehouseBindingRequest,
    DeleteDigitalProductWarehouseBindingRequest,
    ListDigitalProductWarehouseBindingsRequest,
    ListDigitalProductBindingsByWarehouseRequest,
} from './digitalProduct.types';

class DigitalProductController {
    // ========================================================================
    // MASTER CRUD
    // ========================================================================
    public createDigitalProduct = controllerWrapper('storeV1.createDigitalProduct', async (req: Request) =>
        service.create(req.body.payLoad as CreateDigitalProductRequest),
    );

    public createDigitalProductWithDetails = controllerWrapper(
        'storeV1.createDigitalProductWithDetails',
        async (req: Request) => service.createWithDetails(req.body.payLoad as CreateDigitalProductWithDetailsRequest),
    );

    public updateDigitalProduct = controllerWrapper('storeV1.updateDigitalProduct', async (req: Request) =>
        service.update(req.body.payLoad as UpdateDigitalProductRequest),
    );

    public getDigitalProduct = controllerWrapper('storeV1.getDigitalProduct', async (req: Request) =>
        service.get(req.body.payLoad as GetDigitalProductRequest),
    );

    public deleteDigitalProduct = controllerWrapper('storeV1.deleteDigitalProduct', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteDigitalProductRequest),
    );

    public listDigitalProducts = controllerWrapper('storeV1.listDigitalProducts', async (req: Request) =>
        service.list(req.body.payLoad as ListDigitalProductsRequest),
    );

    public getDigitalProductHistory = controllerWrapper('storeV1.getDigitalProductHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetDigitalProductHistoryRequest),
    );

    // ========================================================================
    // DIGITAL PRODUCT ↔ WAREHOUSE BINDINGS
    // ========================================================================
    public upsertWarehouseBinding = controllerWrapper(
        'storeV1.upsertDigitalProductWarehouseBinding',
        async (req: Request) =>
            service.upsertWarehouseBinding(req.body.payLoad as UpsertDigitalProductWarehouseBindingRequest),
    );

    public deleteWarehouseBinding = controllerWrapper(
        'storeV1.deleteDigitalProductWarehouseBinding',
        async (req: Request) =>
            service.deleteWarehouseBinding(req.body.payLoad as DeleteDigitalProductWarehouseBindingRequest),
    );

    public listWarehouseBindings = controllerWrapper(
        'storeV1.listDigitalProductWarehouseBindings',
        async (req: Request) =>
            service.listWarehouseBindings(req.body.payLoad as ListDigitalProductWarehouseBindingsRequest),
    );

    public listBindingsByWarehouse = controllerWrapper(
        'storeV1.listDigitalProductBindingsByWarehouse',
        async (req: Request) =>
            service.listBindingsByWarehouse(req.body.payLoad as ListDigitalProductBindingsByWarehouseRequest),
    );
}

export default new DigitalProductController();
