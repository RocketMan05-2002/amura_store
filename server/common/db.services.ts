import { PMS_DB, PMS_ELASTIC_SEARCH } from '@amurahealth/pms-utils';
import { ITaskDB } from '../bluedot/types/db.types';
import logger from '../../common/logger';

export const addToDB = async (data: ITaskDB, dbName: string) => {
    logger.info('Add to DB request:::', JSON.stringify({ ...data, dbName }));
    try {
        let { partKey, sortKey, eventName, ...rest } = data;
        // ES
        logger.info(
            'Request trying Add to ES:::',
            JSON.stringify({ _id: `${partKey}~${sortKey}`, index: dbName, ...rest }),
        );
        let resultFromES = await PMS_ELASTIC_SEARCH.addDataToES({
            _id: `${partKey}~${sortKey}`,
            index: dbName,
            ...rest,
            partKey,
            sortKey,
        });
        logger.info('Response after adding to ES:::', resultFromES.statusCode, resultFromES.body);
        // DDB
        let params = {
            TableName: dbName,
            Item: { ...data },
        };
        logger.info('Request trying Add to DB:::', JSON.stringify(params));
        let resultFromDB = await PMS_DB.put(params);
        logger.info('Response after adding to DB:::', JSON.stringify(resultFromDB));
    } catch (e) {
        logger.error('Error while adding entry to DB', JSON.stringify(e), JSON.stringify({ ...data, dbName }));
    }
};

export const updateDB = async (data: ITaskDB, dbName: string) => {
    logger.info('Update to DB request:::', JSON.stringify({ ...data, dbName }));
    try {
        let exp = '';
        let { partKey, sortKey, eventName, ...rest } = data;
        // ES
        logger.info(
            'Request trying update to ES:::',
            JSON.stringify({ _id: `${partKey}~${sortKey}`, index: dbName, ...rest }),
        );
        let resultFromES = await PMS_ELASTIC_SEARCH.updateDocInES({
            _id: `${partKey}~${sortKey}`,
            index: dbName,
            ...rest,
            partKey,
            sortKey,
        });
        logger.info('Response after updating in ES:::', resultFromES.statusCode, resultFromES.body);
        // DDB
        let params = {
            TableName: dbName,
            Key: {
                partKey: partKey,
                sortKey: sortKey,
            },
            UpdateExpression: '',
            ConditionExpression: '#key = :key',
            ExpressionAttributeNames: {
                '#key': 'sortKey',
            },
            ExpressionAttributeValues: {
                ':key': sortKey,
            },
            ReturnValues: 'ALL_NEW',
        };
        for (let keys of Object.keys(rest)) {
            if (exp.length > 0) {
                exp += ' , ';
            }
            exp += `#${keys}=:${keys}`;
            params.ExpressionAttributeNames['#' + keys] = keys;
            params.ExpressionAttributeValues[':' + keys] = rest[keys];
        }
        params.UpdateExpression = `SET ${exp}`;
        logger.info('Request trying update to DB:::', JSON.stringify(params));
        let resultFromDB = await PMS_DB.update(params);
        logger.info('Response after updating to DB:::', JSON.stringify(resultFromDB));
    } catch (e) {
        logger.error('Error while updating entry to DB', JSON.stringify(e), JSON.stringify({ ...data, dbName }));
    }
};

export const deleteDB = async (data: ITaskDB, dbName: string) => {
    logger.info('Delete to DB request:::', JSON.stringify({ ...data, dbName }));
    try {
        let { partKey, sortKey, eventName, ...rest } = data;
        // ES
        logger.info(
            'Request trying deleting to ES:::',
            JSON.stringify({ _id: `${partKey}~${sortKey}`, index: dbName }),
        );
        let resultFromES = await PMS_ELASTIC_SEARCH.deleteIDInES({ _id: `${partKey}~${sortKey}`, index: dbName });
        logger.info('Response after deleting to ES:::', resultFromES.statusCode, resultFromES.body);
        // DB
        let params = {
            TableName: dbName,
            Key: {
                partKey: partKey,
                sortKey: sortKey,
            },
        };
        logger.info('Request trying deleting to DB:::', JSON.stringify(params));
        let resultFromDB = await PMS_DB.delete(params);
        logger.info('Response after deleting to DB:::', JSON.stringify(resultFromDB));
    } catch (e) {
        logger.error('Error while deleting entry to DB', JSON.stringify(e), JSON.stringify({ ...data, dbName }));
    }
};
