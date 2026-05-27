// Shared API contract types for the storeV1 backend.
//
// Conventions (from the storeV1 Postman collection):
//   - Every endpoint is POST and accepts `{ payLoad: {...} }` (capital L).
//   - 2xx responses use the envelope `{ message: string, body: T }`.
//   - 400 responses use `{ message: string, errors?: FieldErrors }`
//     (Zod flatten().fieldErrors).
//   - A few endpoints (/user/me, /upload/*) bypass the envelope entirely.

export interface BasicResponse<T = unknown> {
    message: string;
    body: T;
}

export type FieldErrors = Record<string, string[]>;

export interface ApiErrorPayload {
    message?: string;
    errors?: FieldErrors;
    // /user/me + upload error shape
    Status?: string;
    Message?: string;
}

// Most list endpoints return a paginated body of this shape.
export interface ListResult<T> {
    items: T[];
    nextToken?: string | null;
}

// Request fields the client injects automatically from the active session.
// Module callers may omit them (and may override by passing explicitly).
export type WithSessionIds<T> = Omit<T, 'tenantId' | 'userId'> &
    Partial<Pick<T & { tenantId?: string; userId?: string }, 'tenantId' | 'userId'>>;
