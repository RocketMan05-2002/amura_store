import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// The frontend always calls /storeV1/* on its own origin. In dev, Vite proxies
// those calls to the gateway (server/, default :8001), which serves them from
// mock data or forwards them to the real upstream. In production, set
// VITE_API_BASE to the gateway/host origin.
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: { '@': path.resolve(__dirname, 'src') },
    },
    server: {
        port: 5173,
        proxy: {
            '/storeV1': {
                target: 'http://localhost:8001',
                changeOrigin: true,
            },
        },
    },
});
