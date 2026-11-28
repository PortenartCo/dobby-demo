const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = new URL(process.env.DOBBY_TEST_ORIGIN || 'http://127.0.0.1:8831').origin;
const scope = process.argv[2] || 'all';
const root = '/essai-stitch-v7/';
const oldState = 'dobby-v5-familial-preview-20261108';

async function boot(browser, path, seed) {
  const context = await browser.newContext({ viewport: { width: 390, height: 850 }, locale: 'fr-BE', timezoneId: 'Europe/Brussels' });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  if (seed) {
    await context.addInitScript(({ key, value }) => {
      if ((location.pathname.startsWith('/essai-stitch-v7/') || location.pathname === '/essai-stitch-v5-famille/index.html') && !localStorage.getItem(key)) {
        localStorage.setItem(key, JSON.stringify(value));
      }
    }, { key: oldState, value: seed });
  }
  const page = await context.newPage();
  page.on('pageerror', error => console.error('Browser error:', error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) console.error(message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).origin === origin) {
      console.error('Local HTTP error:', response.status(), new URL(response.url()).pathname);
    }
  });
  await page.goto(origin + root + path);
  return { context, page };
}

async function missions(browser) {
  const members = [
    { id: 'fixture-parent', name: 'Parent témoin', memberCategory: 'parent' },
    { id: 'fixture-child', name: 'Enfant témoin', memberCategory: 'child' },
  ];
  const { context, page } = await boot(browser, 'missions.html', { familyMembers: members });
  try {
    await page.waitForFunction(() => window.DobbyStitchV7?.ready);
    await page.locator('#btn-nouvelle-mission').click();
    await page.locator('#quest-title').waitFor();
    await page.evaluate(async () => {
      const native = DobbyFamilyStitchEngine.win();
      native.__missionTestApi = native.DobbyFamilyUI;
      const identity = { userId: 'fixture-auth', householdId: 'fixture-house', memberId: 'fixture-parent' };
      const establish = verified => {
        const api = native.__missionTestApi;
        native.DobbyFamilyUI = Object.freeze({
          ...api, getContext: () => ({ ...identity, identityVerified: verified }), isModuleConfigured: () => false,
          access: { ...api.access, state: () => ({ ...identity, authenticated: true, verified,
            profile: { id: identity.memberId, memberCategory: 'parent' }, permissions: { canEdit: verified } }) },
        });
      };
      native.__establishMissionContext = establish;
      establish(false);
      await DobbyFamilyStitch.open('mission-edit');
    });
    assert.equal(await page.locator('#quest-title').isDisabled(), true);
    await page.evaluate(async () => {
      DobbyFamilyStitchEngine.win().__establishMissionContext(true);
      await DobbyFamilyStitch.refresh();
    });
    assert.equal(await page.locator('#quest-title').isEnabled(), true, 'permission readiness unlocks the open wizard');
    await page.locator('#quest-title').fill('Mission après fermeture des portes');
    await page.getByRole('button', {name: 'Suivant', exact: true}).click();
    await page.locator('label:has(input[value="fixture-parent"])').click();
    await page.locator('label:has(input[value="fixture-child"])').click();
    await page.getByRole('button', {name: 'Hebdomadaire', exact: true}).click();
    await page.getByRole('button', {name: 'Suivant', exact: true}).click();
    await page.locator('#custom-runes').fill('9');
    await page.evaluate(() => {
      const native = DobbyFamilyStitchEngine.win();
      const api = native.DobbyFamilyUI;
      const identity = { userId: 'fixture-auth', householdId: 'fixture-house', memberId: 'fixture-parent', identityVerified: true };
      native.DobbyFamilyUI = Object.freeze({ ...api, getContext: () => identity,
        isModuleConfigured: name => name === 'missions',
        access: { ...api.access, state: () => ({ ...identity, authenticated: true, verified: true,
          profile: { id: identity.memberId, memberCategory: 'parent' }, permissions: { canEdit: true } }) } });
      native.dispatchEvent(new Event('dobby:missions-capability'));
    });
    const explanation = page.locator('[data-mission-sharing]');
    await explanation.getByText(/validation serveur/i).waitFor({ timeout: 4000 });
    await page.getByRole('button', {name: 'Inscrire la mission au registre'}).click();
    await page.locator('#fa-notice').getByText(/aucune modification enregistrée/i).waitFor();
    assert.equal(await page.inputValue('#quest-title'), 'Mission après fermeture des portes');
    assert.equal(await page.inputValue('#custom-runes'), '9');
    assert.equal(await page.evaluate(() => DobbyFamilyStitchEngine.read().state.manualMissions.length), 0);
  } finally { await context.close(); }
}

async function menus(browser) {
  const { context, page } = await boot(browser, 'index.html#taverne');
  try {
    await page.waitForFunction(() => window.DobbyCuisine?.ready);
    await page.evaluate(() => {
      const native = DobbyCuisineEngine.win(), api = native.DobbyFamilyUI;
      native.DobbyFamilyUI = Object.freeze({ ...api, getContext: () => ({ householdId: 'fixture-house' }),
        getModuleStatus: name => name === 'menus' ? 'Modifications locales à envoyer' : 'Partage désactivé' });
      return DobbyCuisine.refresh();
    });
    await page.locator('main').getByText(/Modifications locales à envoyer/i).waitFor({ timeout: 4000 });
    assert.equal(await page.locator('main').getByText(/^Partage désactivé$/).count(), 0);
  } finally { await context.close(); }
}

async function catalogue(browser) {
  const prior = { '2026-11-28-soir': { id: 'chicken', people: 4, status: 'prévu' },
    '2026-11-30-soir': { id: 'pasta', people: 4, status: 'prévu' },
    '2026-12-02-midi': { id: 'toast', people: 2, status: 'prévu' },
    '2026-11-29-midi': { id: 'fixture-private-recipe', adult: 1, children: 0, status: 'prévu' } };
  const recipe = { id: 'fixture-private-recipe', name: 'Recette personnelle témoin', servings: 1, ingredients: [['Eau', 20, 'ml']], steps: ['Verser.'] };
  const denied = { ...recipe, id: 'fixture-other-household', name: 'Recette d’un autre foyer', householdId: 'fixture-other-house' };
  const { context, page } = await boot(browser, 'index.html#recipes', { demoInitialized: true, planned: prior, customRecipes: [recipe, denied] });
  try {
    await page.waitForFunction(() => window.DobbyCuisine?.ready);
    await page.locator('#recipes-list').waitFor();
    const lists = await page.evaluate(() => ({
      visible: [...document.querySelectorAll('#recipes-list [data-cu-recipe]')].map(card => card.dataset.cuRecipe),
      all: DobbyCuisineEngine.read().recipes.filter(row => row.catalogue).length,
      meals: DobbyCuisineEngine.read().state.planned,
      old: DobbyCuisineEngine.evaluate('return st.retiredExampleMeals;'),
    }));
    assert.equal(lists.visible.length, 1, 'personal Grimoire omits launch and editorial fixtures');
    assert.deepEqual(lists.visible, [recipe.id]);
    assert.equal(lists.all, 400, 'editorial recipes remain available for legitimate detailed workflows');
    assert.deepEqual(lists.meals, { '2026-11-29-midi': prior['2026-11-29-midi'] });
    assert.deepEqual(lists.old, Object.fromEntries(Object.entries(prior).slice(0, 3)), 'original examples are retained in local recovery data');
    const result = await page.evaluate(() => {
      const engine = DobbyCuisineEngine;
      const editorial = engine.read().recipes.find(row => row.catalogue);
      const searchable = query => engine.evaluate('st.globalQuery = p.query; return xsearch();', {query});
      return { id: editorial.id, name: editorial.name, global: searchable(editorial.name), personal: searchable('personnelle témoin') };
    });
    assert.equal(result.global.includes(result.id), false, 'global search does not enumerate the editorial collection');
    assert.equal(result.personal.includes(recipe.id), true);
    await page.locator('#recipe-search').fill('autre foyer');
    await page.locator('#recipes-list').getByText('Aucune recette pour ces critères.').waitFor();
    assert.equal(await page.locator('[data-cu-recipe="'+denied.id+'"]').count(), 0);
    await page.goto(origin + root + 'index.html#recipe?id=' + encodeURIComponent(result.id));
    await page.getByRole('heading', {name: result.name, exact: true}).waitFor();
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
  try {
    for (const check of [missions, menus, catalogue]) {
      if (scope === 'all' || scope === check.name) {
        await check(browser);
        console.log('REAL_USE_PASS', check.name);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
