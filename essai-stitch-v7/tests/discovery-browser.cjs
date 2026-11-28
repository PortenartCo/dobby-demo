'use strict';

const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require('playwright');

const demo = new URL(process.env.DOBBY_DISCOVERY_BASE || 'http://127.0.0.1:8784/');
const application = new URL(process.env.DOBBY_DISCOVERY_WITNESS || 'http://127.0.0.1:8785/');
assert.ok(demo.hostname === '127.0.0.1' && application.hostname === '127.0.0.1' && demo.origin !== application.origin);
const chrome = process.env.CHROMIUM_PATH;
const evidence = process.env.DOBBY_DISCOVERY_EVIDENCE;
const widths = (process.env.DOBBY_DISCOVERY_WIDTHS || '320,390,768,1440').split(',').map(Number);
const selector = name => `[data-discovery-action="${name}"]:visible`;
const active = page => page.locator('[data-discovery-guide]:visible');
const action = (page, name) => active(page).locator(selector(name));
const step = async (page, key) => {
  try {
    await page.locator(`[data-discovery-step="${key}"]:visible`).waitFor({ timeout: 10000 });
  } catch (error) {
    const debug = await page.evaluate(() => {
      const engine = window.DobbyFamilyStitchEngine;
      return { url: location.href, view: { ...document.body.dataset },
        instruction: document.querySelector('[data-discovery-instruction]')?.textContent,
        step: document.querySelector('[data-discovery-guide]')?.dataset.discoveryStep,
        notice: document.querySelector('#cu-notice')?.textContent,
        dialogue: document.querySelector('dialog[open]')?.textContent.slice(-450),
        memory: JSON.parse(localStorage.getItem('discovery-guide-v1'))?.memory,
        plans: Object.entries(engine?.read().state.planned || {}).map(([slot, row]) => [slot, Boolean(row._e072ImportRef)]),
        list: engine?.win()?.DobbyFamilyUI?.grocery?.read()?.items?.map(row => [row.id, row.quantity, Boolean(row.import_source_id), row.checked]),
      };
    });
    throw new Error(`${error.message}\nÉtat de la découverte ${JSON.stringify(debug)}`, { cause: error });
  }
};
const target = (page, name) => page.locator(name).first();
const fa = name => `[data-fa-action="${name}"]`;
const cu = name => `[data-cu-action="${name}"]`;
const nav = (page, index) => page.locator(`[data-e01-destination="${index}"]`);

async function capture(page, width, name) {
  if (evidence) await page.screenshot({ path: join(evidence, `${width}-${name}.png`), animations: 'disabled' });
  const geometry = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth,
    guideWidth: document.querySelector('[data-discovery-guide]:not([hidden])')?.getBoundingClientRect().width || 0 }));
  assert.equal(geometry.width, width);
  assert.equal(geometry.scroll, width);
  assert.ok(geometry.guideWidth <= width);
}

async function choose(page, entry, role) {
  await page.goto(new URL('/?from=' + entry, demo).href);
  const chooser = page.locator('#dobby-discovery-chooser[open]');
  await chooser.waitFor();
  await chooser.locator(selector(`start-${role}`)).click();
}

async function openDiscoveryMenu(page) {
  await page.locator('[data-global-panel]').click();
  await page.locator('#dobby-global-panel[open]').waitFor();
}

async function startParent(page, width) {
  await choose(page, 'welcome', 'parent');
  await step(page, 'parent-missions');
  await capture(page, width, 'initiation-parent');
  await nav(page, 1).click();
  await step(page, 'parent-new-mission');
  await page.locator('#btn-nouvelle-mission').click();
  await step(page, 'parent-save-mission');
  await capture(page, width, 'mission-parent');
}

async function parent(page, width) {
  await startParent(page, width);
  await page.locator('#quest-title').fill('Démo — Ranger le livre des sorts');
  await target(page, fa('rg-mission-next')).click();
  await page.locator('label:has(input[value="review-enfant-c"])').click();
  await target(page, fa('rg-mission-next')).click();
  await target(page, `main ${fa('rg-save')}`).click();
  await step(page, 'parent-runes');
  assert.ok(await page.evaluate(() => DobbyFamilyStitchEngine.read().state.manualMissions.some(row =>
    row.title === 'Démo — Ranger le livre des sorts' && row.assigneeIds?.includes('review-enfant-c'))));
  await page.reload();
  await step(page, 'parent-runes');
  await action(page, 'route').click();
  await step(page, 'parent-tavern');
  await nav(page, 2).click();
  await step(page, 'parent-recipes');
  await page.locator('#v7-tab-recipes').click();
  await step(page, 'parent-recipe');
  await target(page, `${cu('recipe')}[data-id="review-gratin"]`).click();
  await step(page, 'parent-plan');
  await target(page, cu('e074-plan')).click();
  await step(page, 'parent-save-meal');
  await capture(page, width, 'planification-parent');
  const date = await page.evaluate(() => {
    const tomorrow = new Date(`${DobbyFamilyStitchEngine.read().state.day}T12:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });
  const slot = page.locator(`dialog[open] ${cu('e074-plan-slot')}[data-date="${date}"][data-slot="midi"]`);
  if (!await slot.count()) await page.locator(`${cu('e074-plan-shift')}[data-delta="7"]`).click();
  await slot.click();
  await target(page, cu('e074-plan-confirm')).click();
  await step(page, 'parent-cook');
  const mode = page.locator('#cook-mode-btn:visible');
  if (await mode.count()) await mode.click();
  else await action(page, 'route').click();
  await step(page, 'parent-shop');
  await nav(page, 3).click();
  await step(page, 'parent-import');
  await target(page, cu('e072-preview')).click();
  await target(page, cu('e072-confirm')).click();
  await step(page, 'parent-check');
  await capture(page, width, 'courses-parent');
  await target(page, `${cu('e072-check')}[aria-pressed="false"]`).click();
  await step(page, 'parent-family');
  await nav(page, 4).click();
  await step(page, 'parent-profile');
  await target(page, '[data-fa-member="review-enfant-c"]').click();
  await step(page, 'parent-events');
  await action(page, 'route').click();
  await target(page, '[data-family-panel="events"] > summary').click();
  await step(page, 'parent-preparations');
  await target(page, fa('preparation-models')).click();
  await step(page, 'parent-menu');
  await capture(page, width, 'preparatifs-parent');
  await nav(page, 5).click();
  await step(page, 'parent-contracts');
  const contracts = page.locator('main a[href$="#contracts"]:visible');
  if (await contracts.count()) await contracts.first().click();
  else await action(page, 'route').click();
  await step(page, 'parent-documents');
  await action(page, 'route').click();
  await step(page, 'parent-house');
  await action(page, 'route').click();
  await step(page, 'parent-maintenance');
  await target(page, fa('rg-equipment-open')).click();
  await active(page).getByRole('heading', { name: 'Gardien de la maison' }).waitFor();
  await capture(page, width, 'recompense-parent');
}

async function child(page, width) {
  await choose(page, 'settings', 'child');
  await step(page, 'child-profile');
  await capture(page, width, 'initiation-enfant');
  await action(page, 'route').click();
  await step(page, 'child-missions');
  await nav(page, 1).click();
  await step(page, 'child-complete');
  await page.locator('[data-dv7-complete="review-mission-c"]').click();
  await page.getByRole('button', { name: 'Confirmer la mission', exact: true }).click();
  await step(page, 'child-runes');
  await action(page, 'route').click();
  await page.locator('[data-rune-profile]').getByText(/En attente de confirmation parentale/i).waitFor();
  await active(page).getByRole('heading', { name: 'Apprenti de la maisonnée' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Confirmer la récompense', exact: true }).count(), 0);
  await capture(page, width, 'runes-enfant');
}

async function resume(page) {
  await choose(page, 'welcome', 'parent');
  await step(page, 'parent-missions');
  await action(page, 'pause').click();
  assert.equal(await active(page).count(), 0);
  await openDiscoveryMenu(page);
  await page.locator('#dobby-global-panel').locator(selector('choose')).click();
  await page.locator('#dobby-discovery-chooser').locator(selector('resume')).click();
  await step(page, 'parent-missions');
  await action(page, 'skip').click();
  await step(page, 'parent-new-mission');
  await page.reload();
  await step(page, 'parent-new-mission');
}

async function explore(page) {
  await action(page, 'free').click();
  assert.equal(await active(page).count(), 0);
  await openDiscoveryMenu(page);
  await page.locator('[data-global-select-client="B"]').click();
  await page.waitForFunction(() => window.DobbyGlobalDemo?.client === 'B' &&
    window.DobbyFamilyStitchEngine?.win()?.DobbyFamilyUI?.access?.state()?.profile?.memberCategory === 'parent');
  assert.equal(await active(page).count(), 0);
  await page.locator('[data-review-banner]').getByText(/Alex Démo/).waitFor();
}

async function snapshot(witness, seed = false) {
  return witness.evaluate(async seed => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('temoin-famille', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('documents');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const cache = await caches.open('pwa-famille-temoin');
    if (seed) {
      localStorage.setItem('foyer-familial', 'foyer-témoin');
      sessionStorage.setItem('session-parent', 'session-témoin');
      await navigator.serviceWorker.register('/sentinel-sw.js');
      await navigator.serviceWorker.ready;
      await cache.put('/sentinel-asset', new Response('cache-témoin'));
      await new Promise((resolve, reject) => {
        const tx = db.transaction('documents', 'readwrite');
        tx.objectStore('documents').put(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]), 'document-témoin');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    }
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction('documents').objectStore('documents').get('document-témoin');
      request.onsuccess = () => resolve([...request.result]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return { household: localStorage.getItem('foyer-familial'), session: sessionStorage.getItem('session-parent'),
      record, cache: await (await cache.match('/sentinel-asset')).text(),
      workers: (await navigator.serviceWorker.getRegistrations()).map(worker => worker.scope) };
  }, seed);
}

async function main() {
  if (evidence) await mkdir(evidence, { recursive: true });
  const server = createServer((request, response) => {
    if (request.url === '/sentinel-sw.js') response.setHeader('Content-Type', 'application/javascript');
    else response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(request.url === '/sentinel-sw.js' ? "self.addEventListener('install', () => self.skipWaiting());" : '<h1>Foyer témoin</h1>');
  });
  await new Promise(resolve => server.listen(Number(application.port), '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: chrome, args: ['--disable-background-networking'] });
  const report = [];
  try {
    for (const width of widths) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      const violations = [];
      let exitExpected = false;
      let seedingWitness = true;
      let witness;
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        const requestFromWitness = route.request().isNavigationRequest() && url.origin === application.origin && exitExpected;
        let witnessFrame = false;
        try { witnessFrame = route.request().frame().page() === witness; } catch {}
        const witnessScript = (seedingWitness || exitExpected) && url.pathname === '/sentinel-sw.js';
        if (url.origin === demo.origin || (url.origin === application.origin && (witnessFrame || requestFromWitness || witnessScript))) return route.continue();
        violations.push(url.origin + url.pathname);
        return route.abort();
      });
      witness = await context.newPage();
      await witness.goto(application.href);
      const before = await snapshot(witness, true);
      seedingWitness = false;
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.stack || error.message));
      if (width === 390) {
        await parent(page, width);
        await explore(page);
      } else await resume(page);
      await child(page, width);
      await openDiscoveryMenu(page);
      assert.equal(await page.locator('[data-global-select-client]:visible').count(), 4);
      page.once('dialog', dialog => dialog.accept());
      await Promise.all([page.waitForEvent('load'), page.locator('[data-global-reset]').click()]);
      await page.locator('[data-global-panel]:enabled').waitFor();
      assert.equal(await active(page).count(), 0);
      assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
      await nav(page, 1).click();
      await page.locator('[data-dv7-complete="review-mission-c"]').waitFor();
      assert.deepEqual(await snapshot(witness), before);
      await openDiscoveryMenu(page);
      exitExpected = true;
      await page.locator('#dobby-global-panel').locator(selector('exit')).click();
      await page.waitForURL(new URL('/essai-stitch-v7/famille.html#settings', application).href);
      assert.deepEqual(await snapshot(witness), before);
      assert.deepEqual(violations, []);
      assert.deepEqual(errors, []);
      report.push({ width, parent: width === 390 ? 'complet et exploration sous un autre parent' : 'pause, saut, reprise et rechargement', child: 'complet',
        isolation: 'session, foyer, document IndexedDB, service worker et cache témoins inchangés', reset: 'PASS', sortie: 'PASS' });
      await context.close();
      console.log(`DISCOVERY_BROWSER_PASS ${width}`);
    }
    if (evidence) await writeFile(join(evidence, 'decouverte-isolation.json'), JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
