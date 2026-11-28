import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../../scripts/review/discovery-worker.mjs';

const demo = 'https://discovery.example.test';
const real = 'https://family.example.test';

test('la diffusion rejette l’origine réelle, les aperçus, les écritures et les service workers', async () => {
  let fetched = 0;
  const env = { DISCOVERY_ORIGIN: demo, DOBBY_APP_ORIGIN: real, ASSETS: { fetch() { fetched++; } } };
  for (const [url, options, code] of [[real, {}, 421], ['https://preview.example.test', {}, 421],
    [demo, { method: 'POST' }, 405], [demo + '/dobby-sw.js', { headers: { 'Service-Worker': 'script' } }, 403]]) {
    assert.equal((await worker.fetch(new Request(url, options), env)).status, code);
  }
  assert.equal(fetched, 0);
  assert.equal((await worker.fetch(new Request(demo), { ...env, DOBBY_APP_ORIGIN: demo })).status, 421);
});

test('la diffusion sert les octets statiques sans cache ni accès réseau applicatif', async () => {
  const requests = [];
  const env = { DISCOVERY_ORIGIN: demo, DOBBY_APP_ORIGIN: real, ASSETS: {
    fetch(request) {
      assert.equal(new URL(request.url).origin, demo);
      requests.push(request.url);
      return new Response('donnée fictive', { status: 200, headers: { 'Content-Type': 'text/html' } });
    },
  } };
  const response = await worker.fetch(new Request(`${demo}/?from=settings`), env);
  assert.deepEqual(requests, [`${demo}/index.html?from=settings`]);
  assert.equal(await response.text(), 'donnée fictive');
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  const csp = response.headers.get('Content-Security-Policy');
  for (const directive of ["connect-src 'self'", "form-action 'none'", "frame-ancestors 'self'", "manifest-src 'none'"]) {
    assert.ok(csp.includes(directive));
  }
  assert.equal(await (await worker.fetch(new Request(demo, { method: 'HEAD' }), env)).text(), '');
  await worker.fetch(new Request(`${demo}/essai-stitch-v7/index.html`), env);
  assert.equal(requests.at(-1), `${demo}/essai-stitch-v7/index.html`);
});
