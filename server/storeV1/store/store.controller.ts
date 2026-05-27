// ============================================================================
// STORE V1 / STORE — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './store.service';
import {
    CreateStoreRequest,
    UpdateStoreRequest,
    GetStoreRequest,
    DeleteStoreRequest,
    ListStoresRequest,
    GetStoreHistoryRequest,
    GetDefaultStoreRequest,
    SetDefaultStoreRequest,
} from './store.types';

class StoreController {
    public createStore = controllerWrapper('storeV1.createStore', async (req: Request) =>
        service.create(req.body.payLoad as CreateStoreRequest),
    );

    public updateStore = controllerWrapper('storeV1.updateStore', async (req: Request) =>
        service.update(req.body.payLoad as UpdateStoreRequest),
    );

    public getStore = controllerWrapper('storeV1.getStore', async (req: Request) =>
        service.get(req.body.payLoad as GetStoreRequest),
    );

    public deleteStore = controllerWrapper('storeV1.deleteStore', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteStoreRequest),
    );

    public listStores = controllerWrapper('storeV1.listStores', async (req: Request) =>
        service.list(req.body.payLoad as ListStoresRequest),
    );

    public getDefaultStore = controllerWrapper('storeV1.getDefaultStore', async (req: Request) =>
        service.getDefault(req.body.payLoad as GetDefaultStoreRequest),
    );

    public setDefaultStore = controllerWrapper('storeV1.setDefaultStore', async (req: Request) =>
        service.setDefault(req.body.payLoad as SetDefaultStoreRequest),
    );

    public getStoreHistory = controllerWrapper('storeV1.getStoreHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetStoreHistoryRequest),
    );
}

export default new StoreController();
