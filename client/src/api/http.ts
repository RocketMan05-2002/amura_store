// Core HTTP layer for storeV1. Every call is a POST with a `{ payLoad }` body,
// a Bearer token, and (auto-injected) tenantId/userId from the session.
import { session } from './session';
import type { ApiErrorPayload, BasicResponse, FieldErrors } from './types';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export class ApiError extends Error {
    status: number;
    errors?: FieldErrors;

    constructor(status: number, message: string, errors?: FieldErrors) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.errors = errors;
    }
}

function buildPayLoad(payLoad: Record<string, unknown>): Record<string, unknown> {
    const { tenantId, userId } = session.getContext();
    // Schemas are non-strict (extra keys are stripped server-side), so injecting
    // ids unconditionally is safe; explicit values in `payLoad` win.
    return {
        ...(tenantId ? { tenantId } : {}),
        ...(userId ? { userId } : {}),
        ...payLoad,
    };
}

async function request(path: string, payLoad: Record<string, unknown>): Promise<unknown> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = session.getToken();
    if (token) headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;

    const res = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ payLoad: buildPayLoad(payLoad) }),
    });

    const text = await res.text();
    let json: unknown = undefined;
    try {
        json = text ? JSON.parse(text) : undefined;
    } catch {
        json = undefined;
    }

    if (!res.ok) {
        const p = (json ?? {}) as ApiErrorPayload;
        const message = p.message || p.Message || `Request failed (${res.status})`;
        throw new ApiError(res.status, message, p.errors);
    }

    return json;
}

// Standard envelope endpoints: returns the `body` only.
export async function post<T>(path: string, payLoad: Record<string, unknown> = {}): Promise<T> {
    const json = (await request(path, payLoad)) as BasicResponse<T> | undefined;
    return (json?.body ?? (undefined as unknown)) as T;
}

// Envelope-exception endpoints (/user/me, /upload/*): returns the raw JSON.
export async function postRaw<T>(path: string, payLoad: Record<string, unknown> = {}): Promise<T> {
    return (await request(path, payLoad)) as T;
}
