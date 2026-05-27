// ============================================================================
// STORE V1 / CART — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './cart.service';
import { GetCartRequest, UpsertCartItemsRequest, RemoveCartItemsRequest, ClearCartRequest } from './cart.types';

class CartController {
    public getCart = controllerWrapper('storeV1.getCart', async (req: Request) =>
        service.get(req.body.payLoad as GetCartRequest),
    );

    public upsertCartItems = controllerWrapper('storeV1.upsertCartItems', async (req: Request) =>
        service.upsertItems(req.body.payLoad as UpsertCartItemsRequest),
    );

    public removeCartItems = controllerWrapper('storeV1.removeCartItems', async (req: Request) =>
        service.removeItems(req.body.payLoad as RemoveCartItemsRequest),
    );

    public clearCart = controllerWrapper('storeV1.clearCart', async (req: Request) =>
        service.clear(req.body.payLoad as ClearCartRequest),
    );
}

export default new CartController();
