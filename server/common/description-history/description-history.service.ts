import { PMS_DB } from '@amurahealth/pms-utils';
import {
    GetDescriptionHistoryRequest,
    IDescriptionHistoryItem,
    IGetDescriptionHistoryResponse,
    DescriptionHistoryType,
    DescriptionHistoryTypeValue,
} from './description-history.types';
import logger from '../../../common/logger';
import dbConstants from '../../../common/db.constants';
import { dynamoQueryAll } from '../../../common/dynamoUtils/dynamoOperations';

interface TypeConfig {
    tableName: string;
    actionFilter: string;
    useDynamoQueryAll: boolean;
}

const typeConfigMap: Record<DescriptionHistoryTypeValue, TypeConfig> = {
    [DescriptionHistoryType.HOW_TO_EAT]: {
        tableName: dbConstants.TABLENAMES.HOW_TO_EAT_CARD_AUDIT_LOG,
        actionFilter: 'descriptionUpdated',
        useDynamoQueryAll: true,
    },
    [DescriptionHistoryType.WHAT_TO_EAT]: {
        tableName: dbConstants.TABLENAMES.WHAT_TO_EAT_PROTOCOL_CARD_AUDIT_LOG,
        actionFilter: 'descriptionUpdated',
        useDynamoQueryAll: false,
    },
    [DescriptionHistoryType.FOOD_GROUP]: {
        tableName: dbConstants.TABLENAMES.FOOD_GROUP_CARD_AUDIT_LOG,
        actionFilter: 'descriptionUpdated',
        useDynamoQueryAll: false,
    },
    [DescriptionHistoryType.DIET_PROTOCOL]: {
        tableName: dbConstants.TABLENAMES.DIET_PROTOCOL_CARD_NEW_AUDIT_LOG,
        actionFilter: 'descriptionChanged',
        useDynamoQueryAll: true,
    },
};

export const getDescriptionHistory = async (
    data: GetDescriptionHistoryRequest,
): Promise<IGetDescriptionHistoryResponse> => {
    const functionName = 'getDescriptionHistory';
    const { cardId, type } = data;

    try {
        logger.info(`${functionName} called for cardId: ${cardId}, type: ${type}`);

        const config = typeConfigMap[type];
        if (!config) {
            return {
                isSuccess: false,
                message: `Invalid type: ${type}`,
            };
        }

        const queryParams = {
            TableName: config.tableName,
            KeyConditionExpression: 'cardId = :cardId',
            FilterExpression: 'actionPerformed = :actionFilter',
            ExpressionAttributeValues: {
                ':cardId': cardId,
                ':actionFilter': config.actionFilter,
            },
            ScanIndexForward: false,
        };

        let items: any[] = [];

        if (config.useDynamoQueryAll) {
            items = await dynamoQueryAll(queryParams);
        } else {
            const result = await PMS_DB.query(queryParams);
            items = result.Items || [];
        }

        if (!items || items.length === 0) {
            logger.info(`No description history found for cardId: ${cardId}, type: ${type}`);
            return {
                isSuccess: true,
                message: 'No description history found for this card',
                descriptionHistory: [],
            };
        }

        const descriptionHistory: IDescriptionHistoryItem[] = items.map((item) => ({
            timestamp: item.timestamp,
            actionPerformed: item.actionPerformed,
            previousValue: item.previousValue || null,
            newValue: item.newValue,
            actionPerformedBy: item.actionPerformedBy,
        }));

        logger.info(
            `Successfully retrieved ${descriptionHistory.length} description history entries for cardId: ${cardId}, type: ${type}`,
        );

        return {
            isSuccess: true,
            message: 'Description history retrieved successfully',
            descriptionHistory,
        };
    } catch (error) {
        logger.error(`Error in ${functionName}: ${error.message}`, error);
        return {
            isSuccess: false,
            message: 'An error occurred while retrieving description history',
        };
    }
};
