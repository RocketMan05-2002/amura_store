// Amura store dev gateway.
//
// One process that the frontend always talks to at /storeV1/*. Depending on
// STORE_MODE it either serves canned data (mock) or transparently forwards to
// the real upstream storeV1 host (live). This keeps the frontend's API base URL
// identical in both modes — only an env var changes.
import express from 'express';
import cors from 'cors';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { config } from './config.js';
import { handleMock } from './mock/router.js';

const app = express();

app.use(
    cors({
        origin: config.corsOrigins.length ? config.corsOrigins : true,
        credentials: true,
    }),
);

// Liveness probe — handy for the frontend to detect the gateway and its mode.
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', mode: config.mode, upstream: config.mode === 'live' ? config.storeV1Base : null });
});

if (config.mode === 'live') {
    if (!config.storeV1Base) {
        // Fail fast rather than silently proxying to nowhere.
        console.error('[gateway] STORE_MODE=live but STORE_V1_BASE is empty. Set it in .env');
        process.exit(1);
    }

    // Forward /storeV1/* verbatim to the upstream host. Body is streamed through
    // untouched, so we deliberately do NOT mount a JSON body parser on this path.
    app.use(
        '/storeV1',
        createProxyMiddleware({
            target: config.storeV1Base,
            changeOrigin: true,
            pathRewrite: (path) => `/storeV1${path}`,
            on: {
                proxyReq: (proxyReq) => {
                    if (config.ngrokSkipWarning) {
                        proxyReq.setHeader('ngrok-skip-browser-warning', 'true');
                    }
                },
            },
        }),
    );
} else {
    // Mock mode needs the parsed JSON body.
    app.use(express.json({ limit: '5mb' }));
    app.all('/storeV1/*', handleMock);
}

app.listen(config.port, () => {
    console.log(`[gateway] listening on http://localhost:${config.port}  (mode=${config.mode})`);
    if (config.mode === 'live') {
        console.log(`[gateway] forwarding /storeV1/* → ${config.storeV1Base}/storeV1/*`);
    }
});
