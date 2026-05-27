// Gateway configuration, resolved once at boot from environment variables.
import 'dotenv/config';

export type StoreMode = 'mock' | 'live';

function resolveMode(): StoreMode {
    const raw = (process.env.STORE_MODE ?? 'mock').toLowerCase();
    return raw === 'live' ? 'live' : 'mock';
}

export const config = {
    port: Number(process.env.PORT ?? 8001),
    mode: resolveMode(),
    storeV1Base: (process.env.STORE_V1_BASE ?? '').replace(/\/+$/, ''),
    ngrokSkipWarning: (process.env.NGROK_SKIP_WARNING ?? 'true') === 'true',
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
};
