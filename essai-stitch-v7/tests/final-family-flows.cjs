const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const F = require('./e07-p01-fixture.cjs');

const origin = process.env.DOBBY_TEST_ORIGIN || 'http://127.0.0.1:8765';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    const context = await F.context(browser, origin, 320);
    const page = await context.newPage();
    await page.goto(origin + '/essai-stitch-v7/index.html#taverne');
    await F.ready(page);
    await F.seed(page);
    await F.native(page, `
      st.familyMembers=[
        {id:'parent',memberCategory:'parent'},
        {id:'adult',memberCategory:'adult'},
        {id:'child',memberCategory:'child'},
        {id:'baby',memberCategory:'baby',birthdate:'2019-11-01'},
        {id:'pet',memberCategory:'pet',birthdate:''},
        {id:'legacy',birthdate:'2000-11-01'}
      ];
      st.tmAdaptations={'p01-fish':{steps:[{text:'Étape Thermomix de recette'}]}};
      save();
    `);
    const counts = await page.evaluate(() => DobbyCuisineEngine.familyCounts());
    assert.deepEqual(
      [counts.adult, counts.children, counts.babies, counts.unknown, counts.total],
      [2, 1, 1, 1, 3],
      'explicit categories determine portions, irrespective of birth dates'
    );
    await F.open(page, 'pick', { date: '2026-11-16', slot: 'soir', component: 'dessert' });
    await page.locator('#p01-search').fill('p01fixture');
    assert.equal(await page.locator('#adultCount').innerText(), '2');
    assert.equal(await page.locator('#childCount').innerText(), '1');
    assert.match(await page.locator('#ratioSummary').innerText(), /2[,.]65/);
    assert.equal(await page.locator('[data-p01-confirm-guests]').count(), 1);
    await page.locator('[data-cu-action=p01-count][data-key=adult][data-delta="1"]').click();
    await page.locator('[data-p01-confirm-guests]').click();
    assert.equal(await page.locator('#adultCount').innerText(), '3', 'guests can be added manually');
    await F.open(page, 'pick', { date: F.day, slot: 'midi' });
    assert.equal(await page.locator('#adultCount').innerText(), '3');
    assert.equal(await page.locator('#childCount').innerText(), '2');
    assert.match(await page.locator('#ratioSummary').innerText(), /4 portions/);
    assert.equal(await page.locator('[data-p01-confirm-guests]').count(), 0);
    await F.open(page, 'recipe', { id: 'p01-fish' });
    await page.locator('[data-cu-action=e074-plan]').click();
    assert.equal(await page.locator('#e074-plan-adults').inputValue(), '2');
    assert.equal(await page.locator('#e074-plan-children').inputValue(), '1');
    await page.locator('[data-cu-action=e074-plan-slot][data-date="2026-11-14"][data-slot=soir]').click();
    await page.locator('#e074-plan-adults').fill('3');
    assert.ok(await page.locator('[data-cu-action=e074-plan-confirm]').isDisabled());
    await page.locator('#e074-confirm-guests').check();
    await page.locator('[data-cu-action=e074-plan-confirm]').click();
    await page.locator('[data-e074-dialog]').waitFor({ state: 'detached' });
    const planned = await page.evaluate(() => DobbyCuisineEngine.read().state.planned['2026-11-14-soir']);
    assert.deepEqual([planned.adult, planned.children, planned.childFactor], [3, 1, 0.65]);

    await F.open(page, 'taverne');
    const reuse = page.locator('[data-e07-dinner] [data-e073-meal-slot=midi] [data-cu-action=e07p01-dessert-reuse]');
    await reuse.click();
    assert.equal(await page.locator('#v7-dessert-allocation').inputValue(), '');
    await page.getByRole('button', { name: 'Fermer', exact: true }).click();
    await F.native(page, "st.familyMembers=st.familyMembers.filter(x=>x.id!=='legacy');save();");
    await reuse.click();
    assert.equal(await page.locator('#v7-dessert-allocation').inputValue(), '2.65');
    await page.getByRole('button', { name: 'Fermer', exact: true }).click();

    await page.goto(origin + '/essai-stitch-v7/index.html#tm5?id=p01-fish');
    await F.ready(page);
    await page.waitForURL(url => url.hash === '#recipe?id=p01-fish&method=tm5');
    assert.equal(await page.locator('#mode-tm5-btn').getAttribute('aria-pressed'), 'true');
    await page.reload();
    await F.ready(page);
    assert.equal(await page.locator('#mode-tm5-btn').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('main h1').innerText(), /Poisson brocoli/);
    await page.goto(origin + '/essai-stitch-v7/missions.html');
    const band = page.locator('.e011-band-section');
    await band.waitFor();
    assert.ok(await band.evaluate(node => getComputedStyle(node).textOverflow !== 'ellipsis' && node.scrollWidth <= node.clientWidth + 1));
    process.stdout.write('FINAL_FAMILY_PORTIONS_TITLES_TM5_PASS\n');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
