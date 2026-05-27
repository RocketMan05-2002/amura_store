// ============================================================================
// STORE V1 — Shared constants
// Used by every Store sub-module (physicalProduct / service / store-item / ...)
// ============================================================================

export const STORE_ENTITY_TYPES = {
    PHYSICAL_PRODUCT: 'PHYSICAL_PRODUCT',
    PHYSICAL_PRODUCT_TEXT_ATTRIBUTE: 'PHYSICAL_PRODUCT_TEXT_ATTRIBUTE',
    PHYSICAL_PRODUCT_IMAGE: 'PHYSICAL_PRODUCT_IMAGE',
    PHYSICAL_PRODUCT_MEASUREMENT: 'PHYSICAL_PRODUCT_MEASUREMENT',
    PHYSICAL_PRODUCT_WAREHOUSE_BINDING: 'PHYSICAL_PRODUCT_WAREHOUSE_BINDING',
    DIGITAL_PRODUCT: 'DIGITAL_PRODUCT',
    DIGITAL_PRODUCT_WAREHOUSE_BINDING: 'DIGITAL_PRODUCT_WAREHOUSE_BINDING',
    DIGITAL_SERVICE: 'DIGITAL_SERVICE',
    REGION: 'REGION',
    REGION_COUNTRY_BINDING: 'REGION_COUNTRY_BINDING',
    WAREHOUSE: 'WAREHOUSE',
    WAREHOUSE_REGION_BINDING: 'WAREHOUSE_REGION_BINDING',
    STORE: 'STORE',
    CAMPAIGN: 'CAMPAIGN',
    COUPON: 'COUPON',
    PERMISSION_PERIOD: 'PERMISSION_PERIOD',
    PRICING: 'PRICING',
    STORE_ITEM: 'STORE_ITEM',
    OFFERING: 'OFFERING',
    OFFERING_PP_BINDING: 'OFFERING_PP_BINDING',
    OFFERING_DP_BINDING: 'OFFERING_DP_BINDING',
    OFFERING_DS_BINDING: 'OFFERING_DS_BINDING',
    CART: 'CART',
    CART_LINE: 'CART_LINE',
    ORDER: 'ORDER',
    ORDER_LINE: 'ORDER_LINE',
    ORDER_STATUS_CHANGE: 'ORDER_STATUS_CHANGE',
    ORDER_PAYMENT_EVENT: 'ORDER_PAYMENT_EVENT',
    ORDER_ROOM: 'ORDER_ROOM',
} as const;

// Parent types for the cross-cutting permission/pricing tables
export const PRICING_PARENT_TYPES = {
    PHYSICAL_PRODUCT: 'PHYSICAL_PRODUCT',
    DIGITAL_PRODUCT: 'DIGITAL_PRODUCT',
    DIGITAL_SERVICE: 'DIGITAL_SERVICE',
    STORE_ITEM: 'STORE_ITEM',
} as const;
export type PricingParentType = (typeof PRICING_PARENT_TYPES)[keyof typeof PRICING_PARENT_TYPES];

export const STORE_AUDIT_ACTIONS = {
    CREATE: 'CREATE',
    UPDATE: 'UPDATE',
    DELETE: 'DELETE',
} as const;

// Measurement record sort-key values (one row per type per physical product)
export const MEASUREMENT_TYPES = {
    DIMENSION: 'DIMENSION',
    WEIGHT: 'WEIGHT',
} as const;

// Allowed unit values
export const DIMENSION_UNITS = ['Millimeters', 'Centimeters', 'Meters', 'Inches', 'Feet'] as const;
export const WEIGHT_UNITS = ['Milliliters', 'Milligrams', 'Liters', 'Grams', 'Kilograms', 'Pound', 'Ounces'] as const;

export const STORE_ERROR_MESSAGES = {
    PHYSICAL_PRODUCT_NOT_FOUND: 'Physical product not found',
    DUPLICATE_PHYSICAL_PRODUCT_TITLE: 'A physical product with this title already exists for the tenant',
    DIGITAL_PRODUCT_NOT_FOUND: 'Digital product not found',
    DUPLICATE_DIGITAL_PRODUCT_TITLE: 'A digital product with this title already exists for the tenant',
    DIGITAL_PRODUCT_BINDING_NOT_FOUND: 'Digital product–warehouse binding not found',
    DIGITAL_SERVICE_NOT_FOUND: 'Digital service not found',
    DUPLICATE_DIGITAL_SERVICE_TITLE: 'A digital service with this title already exists for the tenant',
    REGION_NOT_FOUND: 'Region not found',
    DUPLICATE_REGION_NAME: 'A region with this name already exists for the tenant',
    WAREHOUSE_NOT_FOUND: 'Warehouse not found',
    DUPLICATE_WAREHOUSE_NAME: 'A warehouse with this name already exists for the tenant',
    BINDING_NOT_FOUND: 'Physical product–warehouse binding not found',
    COUNTRY_BINDING_NOT_FOUND: 'Region–country binding not found',
    WAREHOUSE_REGION_BINDING_NOT_FOUND: 'Warehouse–region binding not found',
    STORE_NOT_FOUND: 'Store not found',
    DUPLICATE_STORE_NAME: 'A store with this name already exists for the tenant',
    CAMPAIGN_NOT_FOUND: 'Campaign not found',
    DUPLICATE_CAMPAIGN_NAME: 'A campaign with this name already exists for the tenant',
    COUPON_NOT_FOUND: 'Coupon not found',
    DUPLICATE_COUPON_NAME: 'A coupon with this name already exists for the tenant',
    PERMISSION_PERIOD_NOT_FOUND: 'Permission period not found',
    PRICING_NOT_FOUND: 'Pricing row not found',
    UNSUPPORTED_PARENT_TYPE: 'Unsupported parentType',
    STORE_ITEM_NOT_FOUND: 'StoreItem not found',
    OFFERING_NOT_FOUND: 'Offering not found',
    OFFERING_PP_BINDING_NOT_FOUND: 'Physical product binding not found',
    OFFERING_DP_BINDING_NOT_FOUND: 'Digital product binding not found',
    OFFERING_DS_BINDING_NOT_FOUND: 'Digital service binding not found',
    DUPLICATE_OFFERING_IN_STORE: 'This offering is already added to the store',
    DUPLICATE_OFFERING_PP_BINDING: 'This physical product is already linked to the offering',
    DUPLICATE_OFFERING_DP_BINDING: 'This digital product is already linked to the offering',
    DUPLICATE_OFFERING_DS_BINDING: 'This digital service is already linked to the offering',
    ROOM_CONFIG_NOT_FOUND: 'Room config not found',
    STORE_ITEM_BINDING_NOT_FOUND: 'StoreItem binding not found',
    DUPLICATE_STORE_ITEM_PHYSICAL_PRODUCT_BINDING: 'This physical product is already linked to the storeItem',
    DUPLICATE_STORE_ITEM_DIGITAL_PRODUCT_BINDING: 'This digital product is already linked to the storeItem',
    DUPLICATE_STORE_ITEM_DIGITAL_SERVICE_BINDING: 'This digital service is already linked to the storeItem',
    INVALID_DATE_RANGE: 'validTill must be on or after validFrom',
    NOTHING_TO_UPDATE: 'No fields provided to update',
    CART_NOT_FOUND: 'Cart not found',
    CART_EMPTY: 'Cart has no line items',
    CART_LINE_NOT_FOUND: 'Cart line item not found',
    ORDER_NOT_FOUND: 'Order not found',
    INVALID_ORDER_STATUS_TRANSITION: 'Invalid order status transition',
    ORDER_BOTH_CART_AND_DIRECT_BUY: 'Pass either cartId OR storeItemId+qty, not both',
    ORDER_MISSING_SOURCE: 'Either cartId or storeItemId+qty is required',
    INSUFFICIENT_STOCK: 'Insufficient stock to fulfil one or more line items',
    WEBHOOK_SIGNATURE_INVALID: 'Webhook signature verification failed',
    GATEWAY_INTENT_FAILED: 'Failed to create payment gateway intent',
    INVOICE_NOT_FOUND: 'Invoice not found',
} as const;

// Order lifecycle FSM (storeV1).
// Manual updateStatus rejects target statuses NOT listed in MANUAL_ALLOWED_TARGETS
// (those are webhook-only). Webhook accepts targets in WEBHOOK_ALLOWED_TARGETS.
export const ORDER_STATUSES = {
    PENDING_PAYMENT: 'PENDING_PAYMENT',
    PAID: 'PAID',
    FAILED: 'FAILED',
    CANCELLED: 'CANCELLED',
    FULFILLED: 'FULFILLED',
    REFUNDED: 'REFUNDED',
} as const;
export type OrderStatus = (typeof ORDER_STATUSES)[keyof typeof ORDER_STATUSES];

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
    PENDING_PAYMENT: ['PAID', 'FAILED', 'CANCELLED'],
    PAID: ['FULFILLED', 'REFUNDED'],
    FAILED: ['CANCELLED'],
    CANCELLED: [],
    FULFILLED: ['REFUNDED'],
    REFUNDED: [],
};
// Statuses the manual /order/updateStatus endpoint is allowed to set. PAID and
// FAILED are webhook-only.
export const ORDER_STATUS_MANUAL_ALLOWED: OrderStatus[] = ['CANCELLED', 'FULFILLED', 'REFUNDED'];

export const ORDER_SOURCES = {
    CART: 'CART',
    DIRECT_BUY: 'DIRECT_BUY',
} as const;
export type OrderSource = (typeof ORDER_SOURCES)[keyof typeof ORDER_SOURCES];

export const PAYMENT_GATEWAYS = {
    RAZORPAY: 'RAZORPAY',
} as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[keyof typeof PAYMENT_GATEWAYS];

// offeringId used for the patient-facing "order room" created on payment
// success. Matches the chat-service convention.
export const ORDER_ROOM_OFFERING_ID = 'StoreOrder' as const;

// S3 path prefix for physical product image uploads (resolve bucket from env)
export const STORE_S3_PATHS = {
    PHYSICAL_PRODUCT_PROFILE_IMAGE: 'storeV1/physicalProduct/profile',
    PHYSICAL_PRODUCT_TAGGED_IMAGE: 'storeV1/physicalProduct/tagged',
} as const;
