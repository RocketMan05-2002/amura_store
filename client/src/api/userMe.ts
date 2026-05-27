// Self-profile. POST /storeV1/user/me returns the RAW user object from the
// parent app's user service (not the { message, body } envelope), so field
// names can vary. normalizeUserMe() maps the likely variants into the single
// shape the UI consumes, and we push tenantId/userId back into the session so
// later storeV1 payloads carry them automatically.
import { postRaw } from './http';
import { session } from './session';

// Defensive raw shape — we only read the fields we recognise.
export interface RawUserMe {
    UserId?: string;
    userId?: string;
    UserName?: string;
    userName?: string;
    FirstName?: string;
    firstName?: string;
    LastName?: string;
    lastName?: string;
    Name?: string;
    name?: string;
    EmailId?: string;
    email?: string;
    TenantId?: string;
    tenantId?: string;
    TenantName?: string;
    tenantName?: string;
    Service?: string;
    service?: string;
    serviceType?: string;
    Role?: string;
    role?: string;
    Roles?: string[];
    roles?: string[];
    [key: string]: unknown;
}

export interface UserProfile {
    userId: string;
    displayName: string;
    email: string;
    tenantId: string;
    tenantName: string;
    service: string;
    role: string;
    initials: string;
}

function pick(...values: Array<unknown>): string {
    for (const v of values) {
        if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
}

function computeInitials(displayName: string, fallback: string): string {
    const parts = displayName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
    return (fallback || '?').slice(0, 2).toUpperCase();
}

export function normalizeUserMe(raw: RawUserMe): UserProfile {
    const first = pick(raw.FirstName, raw.firstName);
    const last = pick(raw.LastName, raw.lastName);
    const userName = pick(raw.UserName, raw.userName);
    const displayName = pick([first, last].filter(Boolean).join(' '), raw.Name, raw.name, userName, 'User');

    const role = pick(raw.Role, raw.role, raw.Roles?.[0], raw.roles?.[0]);
    const service = pick(raw.Service, raw.service, raw.serviceType, role);

    return {
        userId: pick(raw.UserId, raw.userId),
        displayName,
        email: pick(raw.EmailId, raw.email),
        tenantId: pick(raw.TenantId, raw.tenantId),
        tenantName: pick(raw.TenantName, raw.tenantName, raw.TenantId, raw.tenantId),
        service,
        role,
        initials: computeInitials(displayName, userName),
    };
}

export async function fetchUserMe(): Promise<UserProfile> {
    const raw = await postRaw<RawUserMe>('/storeV1/user/me');
    const profile = normalizeUserMe(raw);
    // Seed the session so every later payLoad carries tenantId/userId.
    session.setContext({ tenantId: profile.tenantId, userId: profile.userId });
    return profile;
}
