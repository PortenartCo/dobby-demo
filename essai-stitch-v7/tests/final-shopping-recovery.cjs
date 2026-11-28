const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.DOBBY_TEST_ORIGIN || 'http://127.0.0.1:8765';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 850 } });
    await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin + '/essai-stitch-v7/famille.html#menu');
    await page.waitForFunction(() => window.DobbyFamilyStitch?.ready && document.body.dataset.familyView === 'menu');
    await page.locator('main .module-item').filter({ hasText: 'Notes du foyer' }).click();
    const notes = page.locator('main [data-rg-memos]');
    await notes.waitFor();
    assert.equal(await notes.getAttribute('aria-label'), 'Notes du foyer');
    await page.evaluate(() => DobbyFamilyStitch.open('menu'));
    await page.locator('main .module-item').filter({ hasText: 'Paramètres' }).click();
    const copy = page.getByRole('button', { name: /Copier les articles de cet appareil/ });
    await page.waitForFunction(() => document.body.dataset.familyView === 'settings');
    assert.equal(await copy.count(), 0, 'no permanent shopping recovery setting');
    await page.evaluate(() => {
      const E = DobbyCuisineEngine;
      const engine = E.win();
      E.evaluate(`st.shopFinal={e072:true,id:'local-list',items:[{id:'local-1',name:'Article conservé',qty:2,unit:'g',done:false}],imports:[],meals:[]}; save();`);
      const boundary = { scope: 'fixture-A', imported: [] };
      window.testGroceryBoundary = boundary;
      engine.DobbyFamilyUI = {
        ...engine.DobbyFamilyUI,
        getContext: () => ({ householdId: boundary.scope }),
        getModuleStatus: () => 'à jour',
        grocery: {
          read: () => ({ context: boundary.scope, items: [], error: '', homeSupported: true }),
          importRows: async (rows, scope) => {
            boundary.imported.push({ rows, scope });
            return rows.length;
          }
        }
      };
    });
    await copy.waitFor({ timeout: 3500 });
    await page.context().setOffline(true);
    await copy.waitFor({ state: 'hidden' });
    await page.context().setOffline(false);
    await copy.waitFor({ timeout: 3500 });
    await copy.click();
    assert.equal(await page.evaluate(() => testGroceryBoundary.imported.length), 0);
    const cancel = page.getByRole('button', { name: 'Annuler', exact: true });
    await cancel.click();
    assert.equal(await page.evaluate(() => testGroceryBoundary.imported.length), 0);
    await copy.click();
    await page.evaluate(() => {
      testGroceryBoundary.scope = 'fixture-B';
      document.querySelector('[data-shopping-setting=confirm-transfer]').click();
    });
    await page.getByText(/foyer actif a changé/i).waitFor();
    assert.equal(await page.evaluate(() => testGroceryBoundary.imported.length), 0);
    if (await cancel.isVisible()) await cancel.click();
    await copy.click();
    await page.getByRole('button', { name: 'Confirmer la copie', exact: true }).click();
    await page.getByText(/copie enregistrée/i).waitFor();
    const result = await page.evaluate(() => ({
      imported: testGroceryBoundary.imported,
      local: DobbyCuisineEngine.read().state.shopFinal.items
    }));
    assert.equal(result.imported.length, 1);
    assert.equal(result.imported[0].rows[0].token, 'local|local-list|local-1');
    assert.equal(result.imported[0].scope, 'fixture-B');
    assert.equal(result.local[0].name, 'Article conservé');
    assert.equal(await copy.count(), 0);
    assert.equal(await page.locator('main [data-settings-card]').count(), 3);
    assert.equal(await page.getByText('Options de la liste', { exact: true }).count(), 0);
    process.stdout.write('FINAL_SHOPPING_RECOVERY_MENU_PASS\n');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
