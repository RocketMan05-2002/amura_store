// ============================================================================
// STORE V1 / OFFERING — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './offering.service';
import {
    GetOfferingRequest,
    UpsertOfferingPhysicalProductRequest,
    DeleteOfferingPhysicalProductRequest,
    ListOfferingPhysicalProductsRequest,
    UpsertOfferingDigitalProductRequest,
    DeleteOfferingDigitalProductRequest,
    ListOfferingDigitalProductsRequest,
    UpsertOfferingDigitalServiceRequest,
    DeleteOfferingDigitalServiceRequest,
    ListOfferingDigitalServicesRequest,
    ListOfferingsRequest,
    ListPhysicalServicesRequest,
} from './offering.types';

class OfferingController {
    public getOffering = controllerWrapper('storeV1.getOffering', async (req: Request) =>
        service.get(req.body.payLoad as GetOfferingRequest),
    );

    public upsertPhysicalProduct = controllerWrapper('storeV1.upsertPhysicalProduct', async (req: Request) =>
        service.upsertPhysicalProductBinding(req.body.payLoad as UpsertOfferingPhysicalProductRequest),
    );

    public deletePhysicalProduct = controllerWrapper('storeV1.deletePhysicalProduct', async (req: Request) =>
        service.deletePhysicalProductBinding(req.body.payLoad as DeleteOfferingPhysicalProductRequest),
    );

    public listPhysicalProducts = controllerWrapper('storeV1.listPhysicalProducts', async (req: Request) =>
        service.listPhysicalProductBindings(req.body.payLoad as ListOfferingPhysicalProductsRequest),
    );

    public upsertDigitalProduct = controllerWrapper('storeV1.upsertDigitalProduct', async (req: Request) =>
        service.upsertDigitalProductBinding(req.body.payLoad as UpsertOfferingDigitalProductRequest),
    );

    public deleteDigitalProduct = controllerWrapper('storeV1.deleteDigitalProduct', async (req: Request) =>
        service.deleteDigitalProductBinding(req.body.payLoad as DeleteOfferingDigitalProductRequest),
    );

    public listDigitalProducts = controllerWrapper('storeV1.listDigitalProducts', async (req: Request) =>
        service.listDigitalProductBindings(req.body.payLoad as ListOfferingDigitalProductsRequest),
    );

    public upsertDigitalService = controllerWrapper('storeV1.upsertDigitalService', async (req: Request) =>
        service.upsertDigitalServiceBinding(req.body.payLoad as UpsertOfferingDigitalServiceRequest),
    );

    public deleteDigitalService = controllerWrapper('storeV1.deleteDigitalService', async (req: Request) =>
        service.deleteDigitalServiceBinding(req.body.payLoad as DeleteOfferingDigitalServiceRequest),
    );

    public listDigitalServices = controllerWrapper('storeV1.listDigitalServices', async (req: Request) =>
        service.listDigitalServiceBindings(req.body.payLoad as ListOfferingDigitalServicesRequest),
    );

    public listOfferings = controllerWrapper('storeV1.listOfferings', async (req: Request) =>
        service.list(req.body.payLoad as ListOfferingsRequest),
    );

    public listPhysicalServices = controllerWrapper('storeV1.listPhysicalServices', async (req: Request) =>
        service.listPhysicalServices(req.body.payLoad as ListPhysicalServicesRequest),
    );
}

export default new OfferingController();
