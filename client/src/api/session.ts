// Active back-office session: the Bearer token plus the tenant/user context
// that the storeV1 payloads require. Token is persisted to localStorage; the
// tenant/user ids are populated once /user/me resolves and then auto-injected
// into every subsequent payLoad by the HTTP layer.

const TOKEN_KEY = 'amura.store.token';

interface SessionContext {
    tenantId?: string;
    userId?: string;
}

let token: string | null =
    (typeof localStorage !== 'undefined' && localStorage.getItem(TOKEN_KEY)) ||
    import.meta.env.VITE_DEV_TOKEN ||
    null;

let context: SessionContext = {};

export const session = {
    getToken(): string | null {
        return token;
    },
    setToken(next: string | null): void {
        token = next;
        if (typeof localStorage === 'undefined') return;
        if (next) localStorage.setItem(TOKEN_KEY, next);
        else localStorage.removeItem(TOKEN_KEY);
    },
    getContext(): SessionContext {
        return context;
    },
    setContext(next: SessionContext): void {
        context = { ...context, ...next };
    },
    clear(): void {
        token = null;
        context = {};
        if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
    },
};
