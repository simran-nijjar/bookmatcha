import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
    const env = loadEnv(mode, process.cwd());

    if (command === 'build' && !env.VITE_API_URL) {
        throw new Error('VITE_API_URL is not set. Add it to client/.env or to the hosting settings.');
    }

    return {
        plugins: [react()],
        server: { port: 3000, strictPort: true },
        preview: { port: 3000, strictPort: true },
        test: {
            env: { VITE_API_URL: 'https://api.test/api/' },
            environment: 'jsdom',
            globals: true,
            setupFiles: './src/setupTests.js',
        },
    };
});
