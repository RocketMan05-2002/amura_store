// ============================================================================
// STORE V1 / ORDER — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './order.service';
import { CreateOrderRequest, ListOrdersRequest, GetOrderRequest, UpdateOrderStatusRequest } from './order.types';

class OrderController {
    public createOrder = controllerWrapper('storeV1.createOrder', async (req: Request) =>
        service.create(req.body.payLoad as CreateOrderRequest),
    );

    public listOrders = controllerWrapper('storeV1.listOrders', async (req: Request) =>
        service.list(req.body.payLoad as ListOrdersRequest),
    );

    public getOrder = controllerWrapper('storeV1.getOrder', async (req: Request) =>
        service.get(req.body.payLoad as GetOrderRequest),
    );

    public getOrderSummary = controllerWrapper('storeV1.getOrderSummary', async (req: Request) =>
        service.summary(req.body.payLoad as GetOrderRequest),
    );

    public updateOrderStatus = controllerWrapper('storeV1.updateOrderStatus', async (req: Request) =>
        service.updateStatus(req.body.payLoad as UpdateOrderStatusRequest),
    );
}

export default new OrderController();
