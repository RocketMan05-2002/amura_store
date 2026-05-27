// ============================================================================
// STORE V1 / CAMPAIGN — HTTP Controller
// ============================================================================

import { Request } from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import service from './campaign.service';
import {
    CreateCampaignRequest,
    UpdateCampaignRequest,
    GetCampaignRequest,
    DeleteCampaignRequest,
    ListCampaignsRequest,
    GetCampaignHistoryRequest,
} from './campaign.types';

class CampaignController {
    public createCampaign = controllerWrapper('storeV1.createCampaign', async (req: Request) =>
        service.create(req.body.payLoad as CreateCampaignRequest),
    );
    public updateCampaign = controllerWrapper('storeV1.updateCampaign', async (req: Request) =>
        service.update(req.body.payLoad as UpdateCampaignRequest),
    );
    public getCampaign = controllerWrapper('storeV1.getCampaign', async (req: Request) =>
        service.get(req.body.payLoad as GetCampaignRequest),
    );
    public deleteCampaign = controllerWrapper('storeV1.deleteCampaign', async (req: Request) =>
        service.delete(req.body.payLoad as DeleteCampaignRequest),
    );
    public listCampaigns = controllerWrapper('storeV1.listCampaigns', async (req: Request) =>
        service.list(req.body.payLoad as ListCampaignsRequest),
    );
    public getCampaignHistory = controllerWrapper('storeV1.getCampaignHistory', async (req: Request) =>
        service.getHistory(req.body.payLoad as GetCampaignHistoryRequest),
    );
}

export default new CampaignController();
