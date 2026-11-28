const csp = [
  "default-src 'self' data: blob:", "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self'", "frame-src 'self' blob:", "frame-ancestors 'self'", "object-src 'none'",
  "form-action 'none'", "base-uri 'none'", "manifest-src 'none'", "worker-src 'self' blob:",
].join('; ');

function protectedResponse(body, init) {
  const headers = new Headers(init.headers);
  headers.set('Content-Security-Policy', csp);
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Permissions-Policy', 'microphone=(), camera=(), geolocation=()');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Cache-Control', 'private, no-store');
  return new Response(body, { ...init, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:' || url.origin !== env.DISCOVERY_ORIGIN || url.origin === env.DOBBY_APP_ORIGIN) {
      return protectedResponse(null, { status: 421 });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return protectedResponse(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (request.headers.get('service-worker') === 'script') return protectedResponse(null, { status: 403 });
    if (url.pathname === '/') url.pathname = '/index.html';
    const asset = await env.ASSETS.fetch(new Request(url, request));
    return protectedResponse(request.method === 'HEAD' ? null : asset.body, { status: asset.status, headers: asset.headers });
  },
};
