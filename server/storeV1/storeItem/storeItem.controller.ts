// ============================================================================
// STORE V1 / STORE-ITEM — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './storeItem.service';
import {
    CreateStoreItemRequest,
    UpdateStoreItemRequest,
    GetStoreItemRequest,
    DeleteStoreItemRequest,
    ListStoreItemsRequest,
    ListStoresByOfferingRequest,
} from './storeItem.types';

class StoreItemController {
    public createStoreItem = controllerWrapper('storeV1.createStoreItem', async (req: Request) =>
        service.create(req.body.payLoad as CreateStoreItemRequest),
    );

    public updateStoreItem = controllerWrapper('storeV1.updateStoreItem', async (req: Request) =>
        service.update(req.body.payLoad as UpdateStoreItemRequest),
    );

    public getStoreItem = controllerWrapper('storeV1.getStoreItem', async (req: Request) =>
        service.get(req.body.payLoad as GetStoreItemRequest),
    );

    public deleteStoreItem = controllerWrapper('storeV1.deleteStoreItem', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteStoreItemRequest),
    );

    public listStoreItems = controllerWrapper('storeV1.listStoreItems', async (req: Request) =>
        service.list(req.body.payLoad as ListStoreItemsRequest),
    );

    public listStoresByOffering = controllerWrapper('storeV1.listStoresByOffering', async (req: Request) =>
        service.listStoresByOffering(req.body.payLoad as ListStoresByOfferingRequest),
    );
}

export default new StoreItemController();
