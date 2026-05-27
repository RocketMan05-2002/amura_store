// ============================================================================
// STORE V1 / PHYSICAL_PRODUCT — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './physicalProduct.service';
import {
    CreatePhysicalProductRequest,
    CreatePhysicalProductWithDetailsRequest,
    UpdatePhysicalProductRequest,
    GetPhysicalProductRequest,
    DeletePhysicalProductRequest,
    ListPhysicalProductsRequest,
    UpsertTextAttributeRequest,
    DeleteTextAttributeRequest,
    ListTextAttributesRequest,
    UpsertImageRequest,
    DeleteImageRequest,
    ListImagesRequest,
    UpsertDimensionRequest,
    UpsertWeightRequest,
    GetMeasurementsRequest,
    UpsertPhysicalProductWarehouseBindingRequest,
    DeletePhysicalProductWarehouseBindingRequest,
    ListPhysicalProductWarehouseBindingsRequest,
    ListBindingsByWarehouseRequest,
    GetPhysicalProductHistoryRequest,
} from './physicalProduct.types';

class PhysicalProductController {
    public createPhysicalProduct = controllerWrapper('storeV1.createPhysicalProduct', async (req: Request) =>
        service.create(req.body.payLoad as CreatePhysicalProductRequest),
    );
    public createPhysicalProductWithDetails = controllerWrapper(
        'storeV1.createPhysicalProductWithDetails',
        async (req: Request) => service.createWithDetails(req.body.payLoad as CreatePhysicalProductWithDetailsRequest),
    );
    public updatePhysicalProduct = controllerWrapper('storeV1.updatePhysicalProduct', async (req: Request) =>
        service.update(req.body.payLoad as UpdatePhysicalProductRequest),
    );
    public getPhysicalProduct = controllerWrapper('storeV1.getPhysicalProduct', async (req: Request) =>
        service.get(req.body.payLoad as GetPhysicalProductRequest),
    );
    public getPhysicalProductById = controllerWrapper('storeV1.getPhysicalProductById', async (req: Request) =>
        service.getProductById(req.body.payLoad as GetPhysicalProductRequest),
    );
    public deletePhysicalProduct = controllerWrapper('storeV1.deletePhysicalProduct', async (req: Request) =>
        service.delete(req.body.payLoad as DeletePhysicalProductRequest),
    );
    public listPhysicalProducts = controllerWrapper('storeV1.listPhysicalProducts', async (req: Request) =>
        service.list(req.body.payLoad as ListPhysicalProductsRequest),
    );

    public upsertTextAttribute = controllerWrapper('storeV1.upsertTextAttribute', async (req: Request) =>
        service.upsertTextAttribute(req.body.payLoad as UpsertTextAttributeRequest),
    );
    public deleteTextAttribute = controllerWrapper('storeV1.deleteTextAttribute', async (req: Request) =>
        service.deleteTextAttribute(req.body.payLoad as DeleteTextAttributeRequest),
    );
    public listTextAttributes = controllerWrapper('storeV1.listTextAttributes', async (req: Request) =>
        service.listTextAttributes(req.body.payLoad as ListTextAttributesRequest),
    );

    public upsertImage = controllerWrapper('storeV1.upsertImage', async (req: Request) =>
        service.upsertImage(req.body.payLoad as UpsertImageRequest),
    );
    public deleteImage = controllerWrapper('storeV1.deleteImage', async (req: Request) =>
        service.deleteImage(req.body.payLoad as DeleteImageRequest),
    );
    public listImages = controllerWrapper('storeV1.listImages', async (req: Request) =>
        service.listImages(req.body.payLoad as ListImagesRequest),
    );

    public upsertDimension = controllerWrapper('storeV1.upsertDimension', async (req: Request) =>
        service.upsertDimension(req.body.payLoad as UpsertDimensionRequest),
    );
    public upsertWeight = controllerWrapper('storeV1.upsertWeight', async (req: Request) =>
        service.upsertWeight(req.body.payLoad as UpsertWeightRequest),
    );
    public getMeasurements = controllerWrapper('storeV1.getMeasurements', async (req: Request) =>
        service.getMeasurements(req.body.payLoad as GetMeasurementsRequest),
    );

    public upsertWarehouseBinding = controllerWrapper('storeV1.upsertWarehouseBinding', async (req: Request) =>
        service.upsertWarehouseBinding(req.body.payLoad as UpsertPhysicalProductWarehouseBindingRequest),
    );
    public deleteWarehouseBinding = controllerWrapper('storeV1.deleteWarehouseBinding', async (req: Request) =>
        service.deleteWarehouseBinding(req.body.payLoad as DeletePhysicalProductWarehouseBindingRequest),
    );
    public listWarehouseBindings = controllerWrapper('storeV1.listWarehouseBindings', async (req: Request) =>
        service.listWarehouseBindings(req.body.payLoad as ListPhysicalProductWarehouseBindingsRequest),
    );
    public listBindingsByWarehouse = controllerWrapper('storeV1.listBindingsByWarehouse', async (req: Request) =>
        service.listBindingsByWarehouse(req.body.payLoad as ListBindingsByWarehouseRequest),
    );

    public getPhysicalProductHistory = controllerWrapper('storeV1.getPhysicalProductHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetPhysicalProductHistoryRequest),
    );
}

export default new PhysicalProductController();
