// Public surface of the storeV1 API client.
export { ApiError, post, postRaw } from './http';
export { session } from './session';
export { fetchUserMe, normalizeUserMe } from './userMe';
export type { UserProfile, RawUserMe } from './userMe';
export type { BasicResponse, FieldErrors, ListResult } from './types';
export * from './models';

export { storeApi } from './modules/store';
export { regionApi } from './modules/region';
export { warehouseApi } from './modules/warehouse';
export { campaignApi } from './modules/campaign';
export { couponApi } from './modules/coupon';
export { physicalProductApi } from './modules/physicalProduct';
export { digitalProductApi } from './modules/digitalProduct';
export { digitalServiceApi } from './modules/digitalService';
export { offeringApi } from './modules/offering';
export type { OfferingDetail, ListOfferingsInput } from './modules/offering';
export type {
    OfferingDropdownItem,
    OfferingPhysicalProductBinding,
    OfferingDigitalProductBinding,
    OfferingDigitalServiceBinding,
} from './modules/offering.bindings';
export { storeItemApi } from './modules/storeItem';
export { pricingApi } from './modules/pricing';

import { storeApi } from './modules/store';
import { regionApi } from './modules/region';
import { warehouseApi } from './modules/warehouse';
import { campaignApi } from './modules/campaign';
import { couponApi } from './modules/coupon';
import { physicalProductApi } from './modules/physicalProduct';
import { digitalProductApi } from './modules/digitalProduct';
import { digitalServiceApi } from './modules/digitalService';
import { offeringApi } from './modules/offering';
import { storeItemApi } from './modules/storeItem';
import { pricingApi } from './modules/pricing';

// Single grouped client for convenience: `api.offering.listOfferings()`.
export const api = {
    store: storeApi,
    region: regionApi,
    warehouse: warehouseApi,
    campaign: campaignApi,
    coupon: couponApi,
    physicalProduct: physicalProductApi,
    digitalProduct: digitalProductApi,
    digitalService: digitalServiceApi,
    offering: offeringApi,
    storeItem: storeItemApi,
    pricing: pricingApi,
};
