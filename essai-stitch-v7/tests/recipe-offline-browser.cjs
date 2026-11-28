/* Exercise actual IndexedDB and network disconnection using an isolated fixture. */
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const http = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', '..');
const publicAssets = ['/harness', '/essai-stitch-v7/recipe-offline.mjs', '/essai-stitch-v7/recipe-import-format.mjs', '/essai-stitch-v7/recipe-import-zip.mjs'];
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const assets = new Map();
const counts = new Map();
const blocked = new Set();
function media(mark) {
  const bytes = Buffer.concat([webp, Buffer.from([mark])]);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const name = 'images/' + hash + '.webp';
  const url = '/essai-stitch-v5-famille/catalogue/' + name;
  assets.set(url, bytes);
  return { url, asset: name, hash, bytes: [...bytes] };
}
const automaticCover = media(1), automaticStep = media(2), privateCover = media(3), extraCover = media(4);
const updatedCover = media(5);
const automatic = { id: 'upcoming', name: 'Soupe programmée', servings: 4, ingredients: [['Eau', 1, 'l']], steps: ['Mélanger.'],
  catalogue: { collection: 'classic' }, image: automaticCover.url,
  importDetails: { stepDetails: [{ method: 'classic', stepIndex: 0, images: [automaticStep] }] } };
const individual = { id: 'personal', name: 'Recette à moi', servings: 2, ingredients: [['Farine', 200, 'g']], steps: ['Pétrir.'], fav: true,
  localMedia: { key: 'recipe-media-' + privateCover.hash, sha256: privateCover.hash, type: 'image/webp' } };
const extra = { ...automatic, id: 'extra', name: 'Recette du lot complet', image: extraCover.url, importDetails: { stepDetails: [] } };

function source() {
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Grimoire isolé</title><main><div id="recipes"></div><div id="settings"></div></main>
  <script type="module">
    import { installRecipeOffline } from '/essai-stitch-v7/recipe-offline.mjs';
    const absolute = recipe => recipe.catalogue ? { ...recipe, image: location.origin + recipe.image,
      importDetails: { stepDetails: recipe.importDetails.stepDetails.map(step => ({ ...step,
        images: step.images.map(x => ({ url: location.origin + x.url, asset: x.asset })) })) } } : recipe;
    const catalogue = ${JSON.stringify([automatic, individual, extra])}.map(absolute);
    let current = sessionStorage.getItem('fixture-user') || 'parent-A';
    let epoch = 1;
    let projection = [];
    window.DobbyIntegratedRecipes = catalogue.filter(recipe => recipe.catalogue);
    window.DobbyFamilyUI = {
      connectionState: () => ({ ready: true, access: navigator.onLine ? 'verified' : 'cached', userId: current, householdId: 'fictif', epoch }),
      childAccessState: () => ({ restricted: false }),
      meta: async key => key === 'session' && !localStorage.getItem('fixture-auth-revoked') ? { user_id: current } : null
    };
    window.houseRead = async key => key === ${JSON.stringify(individual.localMedia.key)} ?
      new Blob([new Uint8Array(${JSON.stringify(privateCover.bytes)})], { type: 'image/webp' }) : null;
    const E = { win: () => window, evaluate(code, value) {
      if (code.startsWith('offlineRecipeProjection =')) { projection = value; return; }
      if (code.includes('return todayISO')) return '2026-11-28';
      if (code.includes('planned:st.planned')) return { recipes: catalogue, planned: { '2026-11-28-soir': { id: 'upcoming' } } };
      throw Error(code);
    } };
    const api = installRecipeOffline(E);
    window.fixture = { api, get: () => projection, updatedCatalogue() {
      Object.assign(catalogue[0], { image: location.origin + ${JSON.stringify(updatedCover.url)}, name: 'Soupe programmée mise à jour' });
    }, revokeFromPeer() {
      localStorage.setItem('fixture-auth-revoked', 'true');
      const channel = new BroadcastChannel('dobby-auth-session-v7');
      channel.postMessage({ type: 'auth-session-change' });
      channel.close();
    }, switch(user) {
      localStorage.removeItem('fixture-auth-revoked');
      current = user; epoch++; sessionStorage.setItem('fixture-user', user); dispatchEvent(new Event('dobby:account-change'));
    } };
    await api.start();
    api.mountRecipe(document.getElementById('recipes'), catalogue[1]);
    api.mountSettings(document.getElementById('settings'));
    if (navigator.onLine) await navigator.serviceWorker.register('/fixture-shell.js');
    document.body.dataset.ready = '';
  </script></html>`;
}

const server = http.createServer((request, response) => {
  const type = (mime, body) => { response.setHeader('Content-Type', mime); response.end(body); };
  if (request.url === '/harness') return type('text/html', source());
  if (request.url === '/fixture-shell.js') return type('text/javascript', `
    const paths=${JSON.stringify(publicAssets)};
    self.addEventListener('install', event => event.waitUntil(caches.open('shell-fixture').then(cache => cache.addAll(paths)).then(() => self.skipWaiting())));
    self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
    self.addEventListener('fetch', event => { if(paths.includes(new URL(event.request.url).pathname)) event.respondWith(caches.match(event.request)); });`);
  if (publicAssets.includes(request.url)) return type('text/javascript', readFileSync(path.join(root, request.url.slice(1))));
  if (assets.has(request.url)) {
    counts.set(request.url, (counts.get(request.url) || 0) + 1);
    if (blocked.has(request.url)) { response.statusCode = 403; return type('text/html', 'Accès Cloudflare fictif'); }
    return type('image/webp', assets.get(request.url));
  }
  response.statusCode = 404;
  response.end();
});

async function run() {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await context.newPage();
    page.on('dialog', dialog => dialog.accept());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const navigate = () => page.goto(`http://127.0.0.1:${server.address().port}/harness`);
    const expectStatus = text => page.getByRole('status').filter({ hasText: text }).first().waitFor();
    await navigate();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await expectStatus('1 recette disponible hors ligne.');
    assert.deepEqual([...counts.keys()].sort(), [automaticCover.url, automaticStep.url].sort(), 'only scheduled recipe downloads automatically');
    await page.getByRole('button', { name: 'Téléchargement hors ligne : Recette à moi' }).click();
    await expectStatus('2 recettes disponibles hors ligne.');
    blocked.add(extraCover.url);
    await page.getByRole('button', { name: 'Télécharger tout le Grimoire' }).click();
    await expectStatus('Certaines recettes restent à télécharger.');
    assert.equal(counts.get(extraCover.url), 1);
    blocked.delete(extraCover.url);
    await page.getByRole('button', { name: 'Reprendre ou actualiser le Grimoire' }).click();
    await expectStatus('3 recettes disponibles hors ligne.');
    assert.equal(counts.get(automaticCover.url), 1, 'resume does not redownload verified files');
    assert.equal(counts.get(extraCover.url), 2);
    await page.evaluate(() => window.fixture.updatedCatalogue());
    const replacement = page.waitForResponse(response => new URL(response.url()).pathname === updatedCover.url && response.ok());
    await page.getByRole('button', { name: 'Reprendre ou actualiser le Grimoire' }).click();
    await replacement;
    await expectStatus('Téléchargements à jour.');
    assert.equal(counts.get(automaticStep.url), 1, 'a revision only downloads changed assets');

    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.fixture?.get().length === 3);
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    const offline = await page.evaluate(async () => {
      const { api } = window.fixture, recipes = window.fixture.get();
      const recipe = recipes.find(row => row.id === 'upcoming');
      const cover = await api.image(recipe.id, recipe.image);
      const step = await api.image(recipe.id, recipe.importDetails.stepDetails[0].images[0]);
      const personal = recipes.find(row => row.id === 'personal');
      const privateUrl = await api.image(personal.id, personal.localMedia);
      return { recipes: recipes.length, name: recipe.name, cover: (await (await fetch(cover)).blob()).type,
        step: (await (await fetch(step)).blob()).type, hasIngredients: recipe.ingredients.length === 1,
        hasInstructions: recipe.steps.length === 1, private: (await (await fetch(privateUrl)).blob()).type };
    });
    assert.deepEqual(offline, { recipes: 3, name: 'Soupe programmée mise à jour', cover: 'image/webp', step: 'image/webp',
      hasIngredients: true, hasInstructions: true, private: 'image/webp' });
    await page.evaluate(() => window.fixture.switch('parent-B'));
    await expectStatus('0 recettes disponibles hors ligne.');
    assert.equal(await page.evaluate(async url => window.fixture.api.image('upcoming', url), automaticCover.url), null);
    await page.evaluate(() => window.fixture.switch('parent-A'));
    await expectStatus('3 recettes disponibles hors ligne.');
    const originalDocument = await page.evaluate(() => performance.timeOrigin);
    await page.evaluate(() => window.fixture.revokeFromPeer());
    await page.waitForFunction(previousOrigin => performance.timeOrigin === previousOrigin && window.fixture.get().length === 0, originalDocument);
    assert.equal(await page.evaluate(() => window.fixture.api.canOpen()), false);
    await page.evaluate(() => window.fixture.switch('parent-A'));
    await expectStatus('3 recettes disponibles hors ligne.');
    await page.getByRole('button', { name: 'Supprimer les téléchargements' }).click();
    await expectStatus('Téléchargements supprimés de cet appareil.');
    await page.reload();
    await expectStatus('0 recettes disponibles hors ligne.');
    assert.deepEqual(errors, []);
    console.log('RECIPE_OFFLINE_BROWSER_PASS automatic, individual, global, denied content, resume, disconnected reload, text and images, account isolation and deletion');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
