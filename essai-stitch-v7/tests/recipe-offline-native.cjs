'use strict';
/* Actual V7 shell, native engine and Mode Cuisine on an isolated loopback. */
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const { startServer } = require('./helpers/pwa-server.cjs');

const repository = resolve(process.env.DOBBY_TEST_ROOT || resolve(__dirname, '../..'));
const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const catalogue = 'essai-stitch-v5-famille/catalogue/';
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const asset = 'images/' + createHash('sha256').update(webp).digest('hex') + '.webp';
const recipe = {
  id: 'catalogue-offline-fixture', name: 'Semoule du laboratoire', emoji: '🥣', minutes: 20, servings: 4,
  category: 'Entrées', fav: true, thermomix: false, ingredients: [['Semoule', 400, 'g']],
  steps: ['Hydrater la semoule fictive.'], catalogue: { collection: 'classic' }, image: asset,
  importDetails: { ingredientIds: ['semolina'], ingredientWeightBases: { semolina:'dry' }, stepDetails: [{ method: 'classic', stepIndex: 0,
    ingredients: [{ ingredientId: 'semolina', useTotal: true }], images: [{ asset, description: 'Étape fictive' }] }] }
};

function virtualFile(name) {
  if (name === catalogue + asset) return webp;
  if (name !== catalogue + 'recipes.js') return undefined;
  return `(() => {
    const recipe = ${JSON.stringify(recipe)};
    const url = asset => new URL(asset, document.currentScript.src).href;
    recipe.image = url(recipe.image);
    recipe.importDetails.stepDetails[0].images[0].url = url(${JSON.stringify(asset)});
    window.DobbyIntegratedRecipes = [recipe];
  })();`;
}

function transform(name, body) {
  if (name !== 'essai-stitch-v5-famille/family-v2.js') return body;
  // Supply a native context for this fixture without configuring external Auth.
  return `${body}\n{
    const native = window.DobbyFamilyUI;
    window.DobbyFamilyUI = Object.freeze({ ...native,
      connectionState: () => ({ ...native.connectionState(), ready: true, epoch: 1,
        userId: 'fixture-parent', householdId: 'fixture-household', access: navigator.onLine ? 'verified' : 'cached' }),
      childAccessState: () => ({ restricted: false })
    });
  }`;
}

async function run() {
  const shell = require(resolve(repository, 'essai-stitch-v7/pwa-shell.js'));
  assert.ok(shell.includes('essai-stitch-v7/recipe-offline.mjs'), 'Run this test after registering the offline module in the production shell');
  const fixture = await startServer({ repository, virtualFile, transform });
  let browser;
  try {
    browser = await chromium.launch({ executablePath });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', route => new URL(route.request().url()).origin === fixture.origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const entry = path => new URL('essai-stitch-v7/' + path, fixture.base).href;
    const title = page.getByRole('heading', { name: recipe.name, exact: true });
    await page.goto(entry('index.html#recipe?id=' + recipe.id));
    await title.waitFor();
    await page.getByRole('button', { name: 'Téléchargement hors ligne : ' + recipe.name }).click();
    await page.getByRole('status').filter({ hasText: 'Cette recette est disponible hors ligne.' }).first().waitFor();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    assert.ok(await page.evaluate(async url => !await caches.match(url), new URL(catalogue + asset, fixture.base).href),
      'editorial images belong to the account store outside CacheStorage');

    await context.setOffline(true);
    const navigation = await page.reload();
    assert.ok(navigation.fromServiceWorker());
    await title.waitFor();
    assert.ok((await page.locator('.e074-cover img').getAttribute('src')).startsWith('blob:'));
    await page.getByRole('button', { name: 'Augmenter les portions' }).click();
    await page.getByText('500 g', { exact: true }).waitFor();
    await page.locator('#ingredients-list').getByText('Poids sec', { exact:true }).waitFor();
    await page.getByRole('tab', { name: 'Préparation' }).click();
    await page.getByText(recipe.steps[0], { exact: true }).waitFor();
    assert.ok((await page.locator('.e074-step-photos img').getAttribute('src')).startsWith('blob:'));

    const planning = () => page.evaluate(() => window.DobbyCuisineEngine.evaluate('return JSON.stringify(st.planned);'));
    const prior = await planning();
    await page.getByRole('button', { name: 'Cuisiner hors ligne' }).click();
    const instruction = page.locator('[data-e074-instruction]');
    await instruction.waitFor();
    assert.equal(await instruction.textContent(), recipe.steps[0]);
    await page.locator('[data-e074-step-ingredients]').getByText('Poids sec', { exact:true }).waitFor();
    assert.ok((await page.locator('[data-e074-step-hero] img').getAttribute('src')).startsWith('blob:'));
    await page.getByRole('button', { name: 'Terminer la recette' }).click();
    await page.getByRole('heading', { name: 'Bon appétit !' }).waitFor();
    assert.equal(await planning(), prior);

    await page.goto(entry('famille.html#access'));
    await page.getByRole('button', { name: 'Ouvrir le Grimoire hors ligne' }).click();
    await page.getByText(recipe.name, { exact: true }).first().waitFor();
    assert.deepEqual(pageErrors, []);
    console.log('NATIVE_OFFLINE_RECIPE_PASS shell, adjusted portions, cover and steps, Cuisine, unchanged planning, PWA entry');
  } finally {
    await browser?.close();
    await fixture.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
