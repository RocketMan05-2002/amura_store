// Offering binding row shapes + the offering dropdown item.
export interface OfferingDropdownItem {
    offeringId: string;
    offeringName: string;
    description: string;
}

interface OfferingBindingBase {
    storeId: string;
    sk: string;
    bindingId: string;
    offeringId: string;
    title?: string;
    isActive?: boolean;
    createdBy: string;
    createdOn: string;
    updatedBy?: string;
    updatedOn?: string;
}

export interface OfferingPhysicalProductBinding extends OfferingBindingBase {
    physicalProductId: string;
    qty?: number;
}
export interface OfferingDigitalProductBinding extends OfferingBindingBase {
    digitalProductId: string;
    qty?: number;
}
export interface OfferingDigitalServiceBinding extends OfferingBindingBase {
    digitalServiceId: string;
}
