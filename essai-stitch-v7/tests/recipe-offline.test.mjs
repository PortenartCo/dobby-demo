import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { authorizedScope, plannedRecipeIds, prepareRecipe, readVerifiedImage } from '../recipe-offline.mjs';

const site = 'https://dobby.test/dobby/essai-stitch-v5-famille/catalogue/';
const webp = Buffer.from('524946460400000057454250', 'hex');
const hash = createHash('sha256').update(webp).digest('hex');
const url = site + 'images/' + hash + '.webp';
const recipe = {
  id: 'catalogue-fixture', name: 'Recette fictive', servings: 4,
  ingredients: [['Eau', 1, 'l']], steps: ['Mélanger.'], catalogue: { collection: 'classic' }, image: url,
  importDetails: { stepDetails: [{ method: 'classic', stepIndex: 0, images: [{ asset: 'images/' + hash + '.webp', url }] }] }
};

test('retains the next seven calendar days, both meal components, and deduplicates active recipes', () => {
  assert.deepEqual(plannedRecipeIds({
    '2026-12-28-midi': { id: 'old' }, '2026-12-29-midi': { id: 'one' },
    '2026-12-29-soir-dessert': { id: 'two' }, '2026-12-31-midi': { id: 'one' },
    '2027-01-02-midi': { id: 'cancelled', status: 'annulé' }, '2027-01-04-soir': { id: 'last' },
    '2027-01-05-soir': { id: 'outside' }, '__dobbyDessertPreparationsV1': { id: 'registry' }
  }, '2026-12-29'), ['one', 'two', 'last']);
});

test('offline identity uses verified or previously bound native identities and preserves child restrictions', () => {
  const session = { ready: true, userId: 'A', householdId: 'X', access: 'verified' };
  assert.notEqual(authorizedScope(session, {}), authorizedScope({ ...session, userId: 'B' }, {}));
  assert.notEqual(authorizedScope(session, {}), authorizedScope({ ...session, householdId: 'Y' }, {}));
  assert.equal(authorizedScope({ ...session, access: 'cached' }, {}), authorizedScope(session, {}));
  assert.equal(authorizedScope({ ...session, access: 'rejected' }, {}), null);
  assert.equal(authorizedScope({ ...session, userId: null }, {}), null);
  assert.equal(authorizedScope(session, { restricted: true }), null);
});

test('prepares complete text and content-addressed cover and step metadata with stable fingerprints', async () => {
  const first = await prepareRecipe(recipe, site);
  const favorite = await prepareRecipe({ ...recipe, fav: true }, site);
  const replacement = await prepareRecipe({ ...recipe, steps: ['Cuire.'] }, site);
  assert.deepEqual(first.assets, [{ id: hash, url, type: 'image/webp' }]);
  assert.equal(first.fingerprint, favorite.fingerprint);
  assert.notEqual(first.fingerprint, replacement.fingerprint);
  assert.deepEqual(first.recipe.ingredients, recipe.ingredients);
  await assert.rejects(prepareRecipe({ ...recipe, image: 'https://elsewhere.test/' + hash + '.webp' }, site));
  await assert.rejects(prepareRecipe({ ...recipe, image: url + '?private=x' }, site));
});

test('catalogue fetch requests same-origin credentials and rejects Access redirects, HTML and bad content', async () => {
  const [asset] = (await prepareRecipe(recipe, site)).assets;
  const good = async (requested, options) => {
    assert.equal(requested, url);
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.redirect, 'error');
    return new Response(webp, { headers: { 'Content-Type': 'image/webp' } });
  };
  assert.equal((await readVerifiedImage(asset, { fetchImage: good })).size, webp.length);
  await assert.rejects(readVerifiedImage(asset, { fetchImage: async () => Response.redirect('https://tenant.cloudflareaccess.com/login') }));
  await assert.rejects(readVerifiedImage(asset, { fetchImage: async () => new Response('<html>Access</html>', { headers: { 'Content-Type': 'text/html' } }) }));
  await assert.rejects(readVerifiedImage(asset, { fetchImage: async () => new Response(webp.slice(1), { headers: { 'Content-Type': 'image/webp' } }) }));
});
