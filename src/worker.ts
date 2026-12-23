import {
  authenticateDeviceRequest,
  handleApiRequest,
  jsonResponse,
  type WorkerApiEnv,
} from '../server/api';
import { StudentDeviceDO } from '../server/studentDeviceDO';

export { StudentDeviceDO };

interface StaticAssetFetcher {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv extends WorkerApiEnv {
  ASSETS: StaticAssetFetcher;
}

const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.youtube.com https://s.ytimg.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https://i.ytimg.com https://lh3.googleusercontent.com",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://accounts.google.com https://*.firebaseapp.com",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://*.firebaseio.com",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

function withSecurityHeaders(response: Response, options: { privateNoStore?: boolean; isHtml?: boolean } = {}): Response {
  const headers = new Headers(response.headers);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  if (options.privateNoStore) {
    headers.set('cache-control', 'private, no-store');
  }
  if (options.isHtml) {
    headers.set('content-security-policy-report-only', CSP_REPORT_ONLY);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    // Protect private course PDFs/resources under /assets/aistudio/* at the Worker edge
    // Requires verified Firebase token + KV approval + device proof (per enforcement mode)
    if (url.pathname.startsWith('/assets/aistudio/')) {
      const auth = await authenticateDeviceRequest(request, env);
      if (!auth.ok) {
        return auth.response;
      }

      const rawKey = decodeURIComponent(url.pathname.slice('/assets/aistudio/'.length));
      if (!rawKey || rawKey.includes('..') || rawKey.includes('\\')) {
        return jsonResponse({ ok: false, error: 'Resource not found.' }, 404);
      }

      // Prefer private R2 bucket when configured; fall back safely to ASSETS during migration
      if (env.PRIVATE_RESOURCES_R2) {
        const obj = await env.PRIVATE_RESOURCES_R2.get(`aistudio/${rawKey}`);
        if (!obj) {
          return jsonResponse({ ok: false, error: 'Resource not found.' }, 404);
        }
        return withSecurityHeaders(
          new Response(obj.body as BodyInit, {
            status: 200,
            headers: {
              'content-type': obj.httpMetadata?.contentType || 'application/pdf',
            },
          }),
          { privateNoStore: true }
        );
      }

      const privateAsset = await env.ASSETS.fetch(request);
      if (privateAsset.status === 404) {
        return jsonResponse({ ok: false, error: 'Resource not found.' }, 404);
      }
      return withSecurityHeaders(privateAsset, { privateNoStore: true });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      const ct = assetResponse.headers.get('content-type') || '';
      return withSecurityHeaders(assetResponse, { isHtml: ct.includes('text/html') });
    }

    // SPA client-side route fallback to index.html
    const indexUrl = new URL('/index.html', url.origin);
    const indexResponse = await env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    return withSecurityHeaders(indexResponse, { isHtml: true });
  },
};
