import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const proxy = { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } };

function localNetworkRegistration() {
  return {
    name: 'local-network-registration',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const address = req.socket.remoteAddress?.replace(/^::ffff:/, '');
        if (address === '::1' || address?.startsWith('127.')) return next();

        // Only the registration entry point and its frontend modules are shared with the LAN.
        const path = new URL(req.url, 'http://localhost').pathname;
        const read = req.method === 'GET' || req.method === 'HEAD';
        const registration = path === '/student/register' || path === '/student/register/';
        const module = path.startsWith('/src/') || path.startsWith('/node_modules/') ||
          path.startsWith('/@vite/') || path.startsWith('/@id/') || path === '/@react-refresh';
        if (path === '/api/public/student-registration' && (read || req.method === 'POST') ||
            read && (registration || module)) return next();

        res.writeHead(404).end('Open the student registration link.');
      });
    },
  };
}

export default defineConfig({
  plugins: [localNetworkRegistration(), react(), tailwindcss()],
  optimizeDeps: { exclude: ['qrcode-generator'] },
  server: { host: true, proxy },
  preview: { proxy },
});
