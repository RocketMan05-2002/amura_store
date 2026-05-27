import { z } from 'zod';

export const DescriptionHistoryType = {
    HOW_TO_EAT: 'howToEat',
    WHAT_TO_EAT: 'whatToEat',
    FOOD_GROUP: 'foodGroup',
    DIET_PROTOCOL: 'dietProtocol',
} as const;

export type DescriptionHistoryTypeValue = (typeof DescriptionHistoryType)[keyof typeof DescriptionHistoryType];

export const getDescriptionHistoryRequestSchema = z.object({
    cardId: z.string().uuid('Invalid card ID format'),
    type: z.enum(
        [
            DescriptionHistoryType.HOW_TO_EAT,
            DescriptionHistoryType.WHAT_TO_EAT,
            DescriptionHistoryType.FOOD_GROUP,
            DescriptionHistoryType.DIET_PROTOCOL,
        ],
        {
            errorMap: () => ({ message: 'Type must be one of: howToEat, whatToEat, foodGroup, dietProtocol' }),
        },
    ),
});

export type GetDescriptionHistoryRequest = z.infer<typeof getDescriptionHistoryRequestSchema>;

export interface IDescriptionHistoryItem {
    timestamp: string;
    actionPerformed: string;
    previousValue: string | null;
    newValue: string;
    actionPerformedBy: string;
}

export interface IGetDescriptionHistoryResponse {
    isSuccess: boolean;
    message: string;
    descriptionHistory?: IDescriptionHistoryItem[];
}
