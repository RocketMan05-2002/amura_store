import express from 'express';
import { controllerWrapper } from '../../../common/controllerWrapper';
import { GetDescriptionHistoryRequest } from './description-history.types';
import { getDescriptionHistory } from './description-history.service';

class DescriptionHistoryController {
    public getDescriptionHistory = controllerWrapper(
        'getDescriptionHistory',
        async (req: express.Request) => {
            return await getDescriptionHistory(req.body.payLoad as GetDescriptionHistoryRequest);
        },
        {
            successStatus: 200,
        },
    );
}

export default new DescriptionHistoryController();
