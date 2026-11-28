/* Native ceremony and verified family HTTP fixture, isolated from real accounts. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { canonicalGroceryFixture } = require('./helpers/canonical-grocery-fixture.cjs');

const origin = process.env.DOBBY_TEST_ORIGIN || 'http://127.0.0.1:8765';
const householdId = '00000000-0000-4000-8000-000000000010';
const users = { A: '00000000-0000-4000-8000-000000000001', B: '00000000-0000-4000-8000-000000000002' };
const revisedQuestion = 'Tu dois organiser une soirée dans une salle du château. Mais la salle choisie disparaît et réapparaît de manière imprévisible. Comment réagis-tu ?';
const widths = (process.env.DOBBY_CEREMONY_WIDTHS || '320,390').split(',').map(Number);

async function attach(context, { legacy = false } = {}) {
  const fixture = canonicalGroceryFixture(householdId, users);
  const { familyRow, profiles } = fixture;
  profiles.A.magicProfile = { version: 1 };
  const attempts = [];
  let changeBeforeWrite;
  const access = () => ({ ...fixture.context('A'), pendingCeremony: profiles.A.magicProfile.ceremonyStatus !== 'complete' });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (!['/auth/v1/', '/rest/v1/'].some(prefix => url.pathname.startsWith(prefix))) return route.abort();
    const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/auth/v1/token') return reply({ access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, user: { id: users.A, email: 'ceremonie@fixture.example.test' } });
    if (url.pathname.endsWith('/dobby_v2_memberships')) return reply([{ household_id: householdId, active: true, user_id: users.A, role: 'owner' }]);
    if (url.pathname.endsWith('/dobby_v2_households')) return reply([{ id: householdId }]);
    if (url.pathname.endsWith('/dobby_v2_grocery')) return reply([]);
    if (url.pathname.endsWith('/dobby_v7_context')) return reply(access());
    if (url.pathname.endsWith('/dobby_v2_modules')) {
      assert.equal(request.method(), 'GET', 'The verified ceremony uses the scoped RPC, not a full registry write');
      return reply(url.searchParams.get('module') === 'eq.family' ? [familyRow] : url.searchParams.has('module') ? [] : [{ module: 'family' }]);
    }
    if (!url.pathname.endsWith('/dobby_v7_update_magic')) return reply({ code: 'PGRST205', message: 'Optional fixture module unavailable' }, 404);
    const body = request.postDataJSON();
    assert.equal(request.headers().authorization, 'Bearer fixture-access');
    assert.equal(body.p_member_id, profiles.A.id);
    attempts.push(body);
    if (changeBeforeWrite) {
      changeBeforeWrite();
      changeBeforeWrite = null;
      familyRow.revision++;
    }
    if (body.p_expected_revision !== familyRow.revision) return reply({ code: '40001', message: 'Conflit de révision Famille : rechargez sans écraser' }, 409);
    const values = body.p_values;
    if (legacy && values.magicHouseAlgorithm === 'e06-v2') return reply({ code: '22023', message: 'Résultat et version E06 requis ensemble' }, 400);
    for (const [kind, input] of [['house', 'House'], ['patronus', 'Patronus']]) {
      if (!values['magic' + input + 'Id']) continue;
      profiles.A.magicProfile[kind + 'Id'] = values['magic' + input + 'Id'];
      const version = values['magic' + input + 'Algorithm'];
      profiles.A.magicProfile[kind + 'SelectionSource'] = version ? 'calculated' : 'manual';
      if (version) profiles.A.magicProfile[kind + 'AlgorithmVersion'] = version;
      else delete profiles.A.magicProfile[kind + 'AlgorithmVersion'];
    }
    profiles.A.magicProfile.ceremonyStatus = profiles.A.magicProfile.houseId && profiles.A.magicProfile.patronusId ? 'complete' : 'deferred';
    familyRow.revision++;
    return reply({ protocol: 1, replayed: false, context: access(), module: familyRow });
  });
  return { attempts, profiles, advanceOnWrite(change) { changeBeforeWrite = change; } };
}

async function open(browser, width, options) {
  const context = await browser.newContext({ viewport: { width, height: 460 }, hasTouch: true, isMobile: true, locale: 'fr-BE', reducedMotion: 'reduce', serviceWorkers: 'block' });
  const server = await attach(context, options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.goto(origin + '/essai-stitch-v7/traverse.html');
  await page.waitForFunction(() => window.DobbyStitchV7?.ready).catch(async error => {
    const engine = await page.evaluate(() => {
      const w = document.getElementById('dv7-engine')?.contentWindow;
      return [typeof w?.DobbyFamilyHealth, typeof w?.DobbyFamilyAgenda, typeof w?.DobbyFamilyMissions, typeof window.DobbyStitchV7];
    });
    throw Error(`Native bootstrap ${engine.join(', ')} (${errors.join('; ')})`, { cause: error });
  });
  await page.evaluate(async () => {
    const api = DobbyFamilyStitchEngine.win().DobbyFamilyUI;
    try { await api.access.signIn('ceremonie@fixture.example.test', 'fixture-only-password'); }
    catch (error) {
      if (!api.connectionState().userId || !/Le contexte d’identité a changé|Contexte du foyer non vérifié/.test(error.message)) throw error;
      await api.grocery.sync();
      await api.access.refresh();
    }
    await DobbyCeremonies.openPending();
  });
  await page.getByRole('heading', { name: 'La cérémonie de la Maison' }).waitFor();
  return { context, page, server, errors };
}

async function startQuiz(page) {
  await page.getByRole('button', { name: 'Passer le test', exact: true }).tap();
  await page.getByRole('radio').first().waitFor();
}

async function checkTouchSelection(page, kind) {
  const dialog = page.locator('#dobby-ceremonies');
  await dialog.evaluate(node => node.addEventListener('change', () => { window.__ceremonyScrollBefore = node.scrollTop; }, { capture: true, once: true }));
  await page.locator('.dc-answer').last().tap();
  await page.waitForFunction(kind => !DobbyRegister.busy && DobbyOnboardingEngine.drafts.read()[kind][0] === 'D', kind);
  const observed = await dialog.evaluate(node => ({ before: window.__ceremonyScrollBefore, after: node.scrollTop, focused: document.activeElement?.value }));
  assert.ok(observed.before > 30, kind + ': selection begins below the top');
  assert.ok(Math.abs(observed.before - observed.after) <= 2, kind + ': answer keeps the dialog scroll ' + JSON.stringify(observed));
  assert.equal(observed.focused, 'D', kind + ': checked radio keeps focus');
  assert.equal(await page.getByRole('button', { name: 'Continuer', exact: true }).isEnabled(), true);
}

async function reveal(page, kind, checkVersionedQuestion = true) {
  const name = kind === 'house' ? 'Confirmer ma Maison' : 'Confirmer mon Patronus';
  await startQuiz(page);
  const count = kind === 'house' ? 6 : 5;
  for (let index = 0; index <= count; index++) {
    if (await page.getByRole('button', { name, exact: true }).count()) return;
    if (kind === 'house' && index === 1 && checkVersionedQuestion) {
      assert.equal(await page.locator('#dobby-ceremony-title').innerText(), 'Une salle capricieuse');
      assert.equal(await page.locator('#dobby-ceremony-prompt').innerText(), revisedQuestion);
    }
    await page.locator('.dc-answer').first().tap();
    await page.waitForFunction(() => !DobbyRegister.busy && !document.querySelector('#dobby-ceremonies')?.hasAttribute('aria-busy'));
    await page.getByRole('button', { name: 'Continuer', exact: true }).tap();
    if (index < count - 1) await page.waitForFunction(({ index, count }) => document.querySelector('.dc-progress')?.textContent === `Question ${index + 2} sur ${count}`, { index, count });
    else await page.getByText(/Question complémentaire|Résultat du questionnaire natif/).waitFor();
  }
  await page.getByRole('button', { name, exact: true }).waitFor();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const testCase = process.env.DOBBY_REAL_CEREMONY_CASE || '';
  try {
    for (const width of widths) {
      if (!testCase || testCase === 'scroll') {
        const { context, page, server, errors } = await open(browser, width);
        try {
          await startQuiz(page);
          await checkTouchSelection(page, 'house');
          await page.getByRole('button', { name: 'Retour', exact: true }).tap();
          await page.getByRole('button', { name: 'Choisir directement', exact: true }).tap();
          await page.locator('[data-ceremony-choice="ravenclaw"]').tap();
          await page.getByRole('button', { name: 'Confirmer ma Maison', exact: true }).tap();
          await page.getByRole('heading', { name: 'Découvrir mon Patronus' }).waitFor();
          await startQuiz(page);
          await checkTouchSelection(page, 'patronus');
          assert.equal(server.profiles.A.magicProfile.houseId, 'ravenclaw');
          assert.deepEqual(errors, []);
        } finally { await context.close(); }
      }
      if (!testCase || testCase === 'confirm') {
        const { context, page, server, errors } = await open(browser, width);
        try {
          await reveal(page, 'house', !testCase);
          server.advanceOnWrite(() => { server.profiles.B.name = 'TEST — Parent B (renommé)'; });
          await page.getByRole('button', { name: 'Confirmer ma Maison', exact: true }).tap();
          await page.getByRole('heading', { name: 'Découvrir mon Patronus' }).waitFor({ timeout: 6000 }).catch(async error => {
            const message = await page.locator('.dc-error').textContent({ timeout: 100 }).catch(() => null);
            throw Error('La Maison doit avancer dès le premier geste. Erreur observée : ' + message + ' ; révisions ' + server.attempts.map(row => row.p_expected_revision).join(', '), { cause: error });
          });
          assert.equal(server.attempts.filter(row => row.p_values.magicHouseId).length, 2);
          assert.equal(server.attempts[1].p_expected_revision, server.attempts[0].p_expected_revision + 1);
          if (!testCase) assert.equal(server.profiles.A.magicProfile.houseAlgorithmVersion, 'e06-v2');
          assert.equal(server.profiles.B.name, 'TEST — Parent B (renommé)');
          await reveal(page, 'patronus');
          await page.getByRole('button', { name: 'Confirmer mon Patronus', exact: true }).tap();
          await page.locator('#dobby-ceremonies').waitFor({ state: 'detached' });
          assert.equal(server.profiles.A.magicProfile.patronusAlgorithmVersion, 'e06-v1');
          assert.equal(server.profiles.A.magicProfile.ceremonyStatus, 'complete');
          assert.equal(server.attempts.length, 3, 'The atomic writer already computed the final ceremony state');
          assert.deepEqual(errors, []);
        } finally { await context.close(); }
      }
      if (!testCase || testCase === 'legacy') {
        const { context, page, server } = await open(browser, width, { legacy: true });
        try {
          await reveal(page, 'house');
          await page.getByRole('button', { name: 'Confirmer ma Maison', exact: true }).tap();
          assert.match(await page.getByRole('alert').innerText(), /mise à jour du service familial/);
          assert.equal(server.profiles.A.magicProfile.houseId, undefined);
          assert.equal(await page.getByRole('button', { name: 'Confirmer ma Maison', exact: true }).isEnabled(), true);
        } finally { await context.close(); }
      }
      if ((!testCase || testCase === 'conflict') && width === widths[0]) {
        const { context, page, server } = await open(browser, width);
        try {
          await reveal(page, 'house', !testCase);
          server.advanceOnWrite(() => { server.profiles.A.magicProfile.houseId = 'ravenclaw'; });
          await page.getByRole('button', { name: 'Confirmer ma Maison', exact: true }).tap();
          assert.match(await page.getByRole('alert').innerText(), /ce profil a changé/);
          assert.equal(server.attempts.length, 1, 'A changed canonical target is never retried');
          assert.equal(server.profiles.A.magicProfile.houseId, 'ravenclaw');
        } finally { await context.close(); }
      }
      console.log('CEREMONIES_REAL_USE_PASS', width, testCase || 'touch, q2, verified confirmation, legacy server');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
