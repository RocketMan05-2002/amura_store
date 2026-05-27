// ============================================================================
// STORE V1 / DIGITAL SERVICE — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './digitalService.service';
import {
    CreateDigitalServiceRequest,
    UpdateDigitalServiceRequest,
    GetDigitalServiceRequest,
    DeleteDigitalServiceRequest,
    ListDigitalServicesRequest,
    GetDigitalServiceHistoryRequest,
} from './digitalService.types';

class DigitalServiceController {
    // ========================================================================
    // MASTER CRUD
    // ========================================================================
    public createDigitalService = controllerWrapper('storeV1.createDigitalService', async (req: Request) =>
        service.create(req.body.payLoad as CreateDigitalServiceRequest),
    );

    public updateDigitalService = controllerWrapper('storeV1.updateDigitalService', async (req: Request) =>
        service.update(req.body.payLoad as UpdateDigitalServiceRequest),
    );

    public getDigitalService = controllerWrapper('storeV1.getDigitalService', async (req: Request) =>
        service.get(req.body.payLoad as GetDigitalServiceRequest),
    );

    public deleteDigitalService = controllerWrapper('storeV1.deleteDigitalService', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteDigitalServiceRequest),
    );

    public listDigitalServices = controllerWrapper('storeV1.listDigitalServices', async (req: Request) =>
        service.list(req.body.payLoad as ListDigitalServicesRequest),
    );

    public getDigitalServiceHistory = controllerWrapper('storeV1.getDigitalServiceHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetDigitalServiceHistoryRequest),
    );
}

export default new DigitalServiceController();
