/// <reference types="vite/client" />

interface ImportMetaEnv {
    // Origin the API client prefixes onto /storeV1/* requests. Empty in dev
    // (relative → handled by Vite proxy). Set to the gateway/host in prod.
    readonly VITE_API_BASE?: string;
    // Optional bootstrap Bearer token for local dev so /user/me resolves.
    readonly VITE_DEV_TOKEN?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
