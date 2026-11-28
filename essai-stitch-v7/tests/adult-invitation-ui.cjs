'use strict';
/* Adult invitation recovery with the native client and the launch gates closed. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startServer } = require('./helpers/pwa-server.cjs');
const { canonicalGroceryFixture } = require('./helpers/canonical-grocery-fixture.cjs');

const project = 'https://pqcdkrwljgvgagzwrcmg.supabase.co';
const familyId = '00000000-0000-4000-8000-000000000010';
const users = { A: '00000000-0000-4000-8000-000000000001', B: '00000000-0000-4000-8000-000000000002' };
const token = 'fixture-adult-invitation-only';

async function mockFamily(context, site) {
  const canonical = canonicalGroceryFixture(familyId, users);
  canonical.familyRow.revision = 21;
  const fixture = { member: false, writes: 0, previewFailure: false, lostReceipt: false,
    contextFailures: 0, blockTraverse: false, traverseRequests: 0, waitForAcceptance: null, calls: [] };
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    if (url.origin === site.origin) {
      if (url.pathname.endsWith('/essai-stitch-v7/traverse.html')) {
        fixture.traverseRequests++;
        if (fixture.blockTraverse) return route.abort();
      }
      return route.continue();
    }
    if (url.origin !== project) return route.abort();
    const reply = (data, status = 200) => route.fulfill({ status, json: data });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: {
      'Access-Control-Allow-Origin': site.origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || '*'
    } });
    if (url.pathname === '/auth/v1/token') return reply({ access_token: 'fixture-token-B', refresh_token: 'fixture-refresh-B',
      expires_in: 3600, user: { id: users.B, email: 'b@example.test' } });
    const name = url.pathname.split('/').pop();
    fixture.calls.push([method, name]);
    if (name === 'dobby_v7_preview_invitation') {
      assert.equal(request.postDataJSON().p_token, token);
      if (fixture.previewFailure) return reply({ message: 'Fixture preview temporarily unavailable' }, 503);
      return reply(fixture.member ? { status: 'invalid' } : { status: 'valid', household: { id: familyId, name: 'Foyer de test' },
        inviter: { name: 'Parent du foyer' } });
    }
    if (request.headers().authorization !== 'Bearer fixture-token-B') return reply({}, 401);
    if (name === 'dobby_v7_accept_invitation') {
      const payload = request.postDataJSON();
      assert.equal(payload.p_token, token);
      assert.match(payload.p_operation_id, /^[a-f0-9-]{36}$/);
      await fixture.waitForAcceptance;
      fixture.writes++;
      fixture.member = true;
      if (fixture.lostReceipt) return route.abort();
      return reply({ protocol: 1 });
    }
    if (name === 'dobby_v7_context') {
      if (fixture.member && fixture.contextFailures > 0) {
        fixture.contextFailures--;
        return reply({ message: 'Fixture context temporarily unavailable' }, 503);
      }
      return reply(fixture.member ? { ...canonical.context('B'), pendingCeremony: true } : { protocol: 1, phase: 'household', userId: users.B,
        profile: { firstName: 'Parent', lastName: 'de test' } });
    }
    if (name === 'dobby_v2_memberships') return reply(fixture.member ? [{ household_id: familyId, user_id: users.B, active: true, role: 'member' }] : []);
    if (name === 'dobby_v2_households') return reply([{ id: familyId }]);
    if (name === 'dobby_v2_grocery') return reply([]);
    if (name === 'dobby_v2_modules') {
      assert.equal(method, 'GET', 'fixture already has a family registry');
      const module = url.searchParams.get('module');
      return reply(module === 'eq.family' ? [canonical.familyRow] : module ? [] : [{ module: 'family' }]);
    }
    if (name === 'dobby_v7_family_capabilities') return reply({ protocol: 2, installed: true,
      familyRolesAvailable: true, familyRolesVerified: false, storagePoliciesVerified: false,
      childAccountLinkAvailable: true, childAccountLinkVerified: false });
    return reply({ message: 'Fixture endpoint unavailable' }, 404);
  });
  return fixture;
}

async function run(browser, site, scenario) {
  const context = await browser.newContext({ viewport: { width: scenario.width, height: 844 }, locale: 'fr-BE', serviceWorkers: 'block' });
  try {
    const fixture = await mockFamily(context, site);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(6500);
    const button = name => page.getByRole('button', { name, exact: true });
    const url = new URL(site.base);
    url.searchParams.set('invite', token);
    await page.goto(url.href);
    await page.getByRole('heading', { name: 'Foyer de test', exact: true }).waitFor();
    assert.doesNotMatch(page.url(), /invite=|fixture-adult-invitation-only/);
    await button('Me connecter pour rejoindre').click();
    await page.getByLabel('Adresse e-mail', { exact: true }).fill('b@example.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill('fixture-password-only');
    await button('Se connecter').click();
    await button('Rejoindre ce foyer').waitFor();
    assert.equal(await page.evaluate(() => window.DobbyPublicConfig.childAccountsAvailable), false);
    await page.evaluate(() => localStorage.setItem('fixture-preserved-data', 'keep-on-device'));
    Object.assign(fixture, scenario);
    let releaseAcceptance;
    fixture.waitForAcceptance = new Promise(resolve => { releaseAcceptance = resolve; });
    try {
      await button('Rejoindre ce foyer').click();
      await page.getByRole('status').filter({ hasText: 'Rattachement à votre foyer en cours…' }).waitFor();
      assert.equal(await button('Rejoindre ce foyer').isDisabled(), true);
    } finally { releaseAcceptance(); }
    if (scenario.lostReceipt) {
      await page.getByRole('button', { name: 'Vérifier mon accès au foyer', exact: true }).waitFor();
      assert.equal(await button('Rejoindre ce foyer').count(), 0);
      fixture.contextFailures = 50;
      await page.evaluate(() => history.replaceState(null, '', '#access'));
      await page.reload();
      const resume = button('Vérifier mon accès au foyer');
      await resume.waitFor();
      fixture.contextFailures = 0;
      await resume.click();
    }
    try {
      await page.locator('body:not(.dv7-loading) main').getByRole('heading', { name: /(?:Salon des Curiosités|Chemin de Traverse)/i }).first().waitFor();
    } catch (error) {
      console.error(await page.evaluate(() => ({ path: location.pathname + location.hash,
        gate: document.querySelector('#dv7-engine')?.contentWindow?.DobbyFamilyUI?.access.state(),
        visible: document.body.innerText.slice(0, 650) })), errors, fixture.calls.slice(-15), fixture.writes);
      throw error;
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('fixture-preserved-data')), 'keep-on-device');
    const scope = await page.evaluate(() => {
      const native = document.querySelector('#dv7-engine').contentWindow.DobbyFamilyUI;
      return native.access.state();
    });
    assert.equal(scope.userId, users.B);
    assert.equal(scope.householdId, familyId);
    assert.equal(scope.verified, true);
    assert.equal(scope.capabilities.familyRolesReady, false);
    assert.equal(scope.capabilities.childAccountLinkReady, false);
    assert.equal(fixture.writes, 1, 'do not replay the already committed invitation');
    assert.deepEqual(errors, []);
    if (scenario.blockTraverse) assert.match(page.url(), /\/famille\.html#salon(?:\?|$)/);
    else assert.match(page.url(), /\/traverse\.html$/);
    if (scenario.blockTraverse && !scenario.lostReceipt) assert.equal(fixture.traverseRequests, 1);
    console.log('ADULT_INVITATION_UI_PASS', scenario.width, scenario.name);
  } finally { await context.close(); }
}

async function main() {
  const site = await startServer();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    await run(browser, site, { name: 'accept and open', width: 390 });
    await run(browser, site, { name: 'unavailable Traverse', width: 390, blockTraverse: true });
    await run(browser, site, { name: 'lost receipt and reload', width: 320, lostReceipt: true,
      contextFailures: 1, previewFailure: true, blockTraverse: true });
  } finally {
    await browser?.close();
    await site.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
