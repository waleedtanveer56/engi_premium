import {
  authenticateApprovedRequest,
  handleApiRequest,
  type WorkerApiEnv,
} from '../server/api';

interface StaticAssetFetcher {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv extends WorkerApiEnv {
  ASSETS: StaticAssetFetcher;
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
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
    if (url.pathname.startsWith('/assets/aistudio/')) {
      const auth = await authenticateApprovedRequest(request, env);
      if (!auth.ok) {
        return auth.response;
      }
      const privateAsset = await env.ASSETS.fetch(request);
      return withSecurityHeaders(privateAsset);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      return withSecurityHeaders(assetResponse);
    }

    // SPA client-side route fallback to index.html
    const indexUrl = new URL('/index.html', url.origin);
    const indexResponse = await env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    return withSecurityHeaders(indexResponse);
  },
};
