import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const backendUrl = process.env.VITE_API_URL ?? parseEnv(readFileSync('.env.production', 'utf8')).VITE_API_URL;
const backendOrigin = new URL(backendUrl).origin;

export const config = {
  installCommand: 'npm install --package-lock=false --include=optional',
  rewrites: [
    { source: '/api/:path*', destination: `${backendOrigin}/api/:path*` },
    { source: '/:role(student|staff|superadmin)/login', destination: '/index.html' },
  ],
};
