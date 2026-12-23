import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  authenticateDeviceRequest,
  handleApiRequest,
  type WorkerApiEnv,
} from './server/api.ts';
import { createLocalFileKV } from './server/localKv.ts';
import { createInMemoryDeviceDONamespace } from './server/studentDeviceDO.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const localKv = createLocalFileKV();
const localDeviceDO = createInMemoryDeviceDONamespace();

function buildServerEnv(): WorkerApiEnv {
  return {
    NODE_ENV: process.env.NODE_ENV,
    ENGI_LICENCE_SECRET: process.env.ENGI_LICENCE_SECRET,
    YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY,
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    ADMIN_EMAILS: process.env.ADMIN_EMAILS,
    ADMIN_BOOTSTRAP_SECRET: process.env.ADMIN_BOOTSTRAP_SECRET,
    ADMIN_BOOTSTRAP_EXPIRES_AT: process.env.ADMIN_BOOTSTRAP_EXPIRES_AT,
    REQUIRE_ADMIN_DEVICE: process.env.REQUIRE_ADMIN_DEVICE,
    DEVICE_ENFORCEMENT_MODE: process.env.DEVICE_ENFORCEMENT_MODE || 'observe',
    REQUIRE_ENROLLMENT_CODE: process.env.REQUIRE_ENROLLMENT_CODE,
    APPROVED_STUDENTS_KV: localKv,
    STUDENT_DEVICE_DO: localDeviceDO,
  };
}

function buildWebRequest(req: express.Request): Request {
  const origin = `http://${req.headers.host || `127.0.0.1:${PORT}`}`;
  const targetUrl = new URL(req.originalUrl, origin).toString();
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      headers.set(key, value.join(', '));
    }
  }

  const method = req.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const bodyText =
    hasBody && req.body !== undefined
      ? typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body)
      : undefined;

  return new Request(targetUrl, {
    method,
    headers,
    body: bodyText,
  });
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Protect private course PDFs/resources under /assets/aistudio/* with full device verification
  const privateAssetsBaseDir = path.resolve(__dirname, 'public', 'assets', 'aistudio');
  app.get('/assets/aistudio/*', async (req, res) => {
    try {
      const webReq = buildWebRequest(req);
      const auth = await authenticateDeviceRequest(webReq, buildServerEnv());
      if (!auth.ok) {
        res.status(auth.response.status);
        auth.response.headers.forEach((value, key) => res.setHeader(key, value));
        res.send(await auth.response.text());
        return;
      }

      const requestedRel = decodeURIComponent(req.path.replace(/^\/assets\/aistudio\//, ''));
      const resolvedPath = path.resolve(privateAssetsBaseDir, requestedRel);
      if (!resolvedPath.startsWith(privateAssetsBaseDir + path.sep) || !fs.existsSync(resolvedPath)) {
        res.status(404).json({ ok: false, error: 'Resource not found.' });
        return;
      }
      res.setHeader('cache-control', 'private, no-store');
      res.setHeader('x-content-type-options', 'nosniff');
      res.sendFile(resolvedPath);
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to serve private resource.' });
    }
  });

  // Delegate all /api/* routes to the shared Web-Standard handler used by Cloudflare Workers
  app.all('/api/*', async (req, res) => {
    try {
      const webReq = buildWebRequest(req);
      const webRes = await handleApiRequest(webReq, buildServerEnv());

      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const responseText = await webRes.text();
      res.send(responseText);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 still injects /@vite/client with a port-24678 WebSocket fallback even when
    // hmr/ws are disabled. Serve a clean CSS-capable shim so no failing WebSocket opens.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = url.slice(pathname.length);
  return pathname + (search ? search + '&' + queryToInject : '?' + queryToInject);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Engi Premium server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
