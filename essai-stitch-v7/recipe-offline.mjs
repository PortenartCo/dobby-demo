/* An account-scoped local copy of explicitly selected or upcoming recipes. */
import { canonical, sha256 } from './recipe-import-format.mjs';

const imageTypes = new Set(['image/webp', 'image/jpeg', 'image/png']);
const hashPattern = /^[a-f0-9]{64}$/;
const maxImageBytes = 10 * 1024 * 1024;
const fullCatalogueBytes = 82_000_000;

export function authorizedScope(session, child) {
  if (!session?.ready || typeof session.userId !== 'string' || !session.userId ||
      typeof session.householdId !== 'string' || !session.householdId ||
      !['verified', 'cached'].includes(session.access) || (child?.restricted && !child.active)) return null;
  return JSON.stringify([session.userId, session.householdId]);
}

export function plannedRecipeIds(planned, today) {
  const endDate = new Date(today + 'T12:00:00Z');
  endDate.setUTCDate(endDate.getUTCDate() + 7);
  const end = endDate.toISOString().slice(0, 10);
  const ids = Object.entries(planned || {}).filter(([key, meal]) =>
    /^\d{4}-\d{2}-\d{2}-(midi|soir)(-dessert)?$/.test(key) &&
    key.slice(0, 10) >= today && key.slice(0, 10) < end && typeof meal?.id === 'string' && meal.status !== 'annulé');
  return [...new Set(ids.sort(([a], [b]) => a.localeCompare(b)).map(([, meal]) => meal.id))];
}

function catalogueAsset(value, base) {
  if (typeof value !== 'string') throw Error('Illustration du catalogue introuvable.');
  const url = new URL(value, base);
  const expected = new URL('images/', base);
  const name = url.pathname.slice(expected.pathname.length);
  if (url.origin !== expected.origin || !url.pathname.startsWith(expected.pathname) || url.search || url.hash ||
      url.username || url.password || !/^[a-f0-9]{64}\.webp$/.test(name)) {
    throw Error('Adresse de l’illustration hors du catalogue autorisé.');
  }
  return { id: name.slice(0, 64), url: url.href, type: 'image/webp' };
}

function privateAsset(ref) {
  if (!ref || !hashPattern.test(ref.sha256 || '') || ref.key !== 'recipe-media-' + ref.sha256 || !imageTypes.has(ref.type)) {
    throw Error('Référence privée d’illustration invalide.');
  }
  return { id: ref.sha256, ref, type: ref.type };
}

function detailsAssets(recipe, base) {
  const assets = [];
  const cover = recipe.catalogue ? catalogueAsset(recipe.image, base) : recipe.localMedia && privateAsset(recipe.localMedia);
  if (cover) assets.push(cover);
  for (const details of [recipe.importDetails?.stepDetails, recipe.catalogueTM5?.stepDetails]) {
    for (const step of details || []) {
      for (const ref of step.images || []) {
        assets.push(recipe.catalogue && (ref.url || ref.asset) ? catalogueAsset(ref.url || ref.asset, base) : privateAsset(ref));
      }
    }
  }
  return [...new Map(assets.map(item => [item.id, item])).values()];
}

export async function prepareRecipe(source, base) {
  if (!source?.id || !Array.isArray(source.steps) || !source.steps.length || !Array.isArray(source.ingredients)) {
    throw Error('La recette est incomplète sur cet appareil.');
  }
  const recipe = Object.fromEntries(['id', 'name', 'emoji', 'minutes', 'servings', 'category', 'thermomix', 'ingredients',
    'steps', 'source', 'reviewed', 'catalogue', 'localMedia', 'importDetails', 'catalogueTM5', 'baseRecipeId', 'tags',
    'keywords', 'mediaProfile'].filter(key => source[key] !== undefined).map(key => [key, source[key]]));
  if (source.catalogue || /^data:image\/(png|jpeg|webp);base64,/i.test(source.image || '')) recipe.image = source.image;
  const assets = detailsAssets(recipe, base);
  return { recipe: structuredClone({ ...recipe, fav: source.fav === true }), fingerprint: await sha256(canonical(recipe)), assets };
}

function bitmapSignature(bytes, type) {
  const ascii = start => String.fromCharCode(...bytes.subarray(start, start + 4));
  if (type === 'image/webp') return ascii(0) === 'RIFF' && ascii(8) === 'WEBP';
  if (type === 'image/png') return bytes[0] === 137 && ascii(1).slice(0, 3) === 'PNG';
  return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
}

export async function readVerifiedImage(asset, { fetchImage, readPersonal }) {
  let blob;
  if (asset.url) {
    let response;
    try { response = await fetchImage(asset.url, { credentials: 'same-origin', mode: 'same-origin', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
    catch { throw Error('Illustration inaccessible. Ouvrez DOBBY en ligne pour vérifier l’accès.'); }
    if (!response.ok || response.redirected || response.type === 'opaque' ||
        response.headers.get('content-type')?.split(';')[0].trim() !== asset.type ||
        Number(response.headers.get('content-length')) > maxImageBytes) {
      throw Error('Illustration inaccessible. Ouvrez DOBBY en ligne pour vérifier l’accès.');
    }
    blob = await response.blob();
  } else blob = await readPersonal(asset.ref);
  if (!blob || blob.type !== asset.type || blob.size > maxImageBytes) throw Error('Illustration indisponible ou de format inattendu.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (!bitmapSignature(bytes, asset.type) || await sha256(bytes) !== asset.id) throw Error('L’illustration reçue ne correspond pas à la recette.');
  return blob;
}

function openLibrary(indexedDB) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dobby-v7-grimoire-hors-ligne', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ['recipes', 'images', 'preferences']) {
        const store = db.createObjectStore(name, { keyPath: ['scope', 'id'] });
        store.createIndex('scope', 'scope');
        if (name === 'images') store.createIndex('recipe', ['scope', 'recipeId']);
      }
    };
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Fermez les anciens onglets pour ouvrir les téléchargements.'));
  });
}

function library(indexedDB) {
  let opening;
  async function use(name, mode, operation) {
    opening ||= openLibrary(indexedDB).catch(error => { opening = null; throw error; });
    const db = await opening;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const result = operation(tx.objectStore(name));
      tx.oncomplete = () => resolve(result?.result);
      tx.onabort = () => reject(tx.error || Error('Stockage local indisponible.'));
    });
  }
  return {
    get: (name, scope, id) => use(name, 'readonly', store => store.get([scope, id])),
    list: (name, scope) => use(name, 'readonly', store => store.index('scope').getAll(scope)),
    put: (name, entry) => use(name, 'readwrite', store => store.put(entry)),
    clear: (name, scope, accept = () => true, recipeId) => use(name, 'readwrite', store => {
      const req = recipeId === undefined ? store.index('scope').openKeyCursor(scope) : store.index('recipe').openKeyCursor([scope, recipeId]);
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (accept(cursor.primaryKey[1])) store.delete(cursor.primaryKey);
        cursor.continue();
      };
    })
  };
}

function readNative(E) {
  return E.evaluate(`const localIds=new Set(custom.map(r=>r.id));
    const examples=PRIVATE_DOBBY_LAUNCH?[...BUILT_IN_RECIPE_EXAMPLES].filter(id=>!localIds.has(id)):[];
    return {planned:st.planned||{},examples,recipes:[...custom,...BASE.filter(r=>!localIds.has(r.id))]
    .filter(r=>!r.removedAt&&!r.archive?.archivedAt)
    .map(r=>st.tmAdaptations?.[r.id]?{...r,catalogueTM5:st.tmAdaptations[r.id]}:r)};`);
}

function plainPrefs() { return { id: 'settings', manual: [], excluded: [], all: false }; }

export function installRecipeOffline(E, { redraw = () => {} } = {}) {
  const storage = library(window.indexedDB);
  const base = new URL('../essai-stitch-v5-famille/catalogue/', import.meta.url);
  const objectURLs = new Map();
  const bindings = new Set();
  const libraryChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('dobby-grimoire-hors-ligne-v7') : null;
  let frame, scope, activeTicket, restoring, prefs = plainPrefs(), busy, wake, catalogueReload, deniedTicket, clearingTicket;
  let redrawOnRestore = false;
  let lastAutomaticRun = '', nextAutomaticRun = 0, runAgain = false;
  let records = new Map(), status = { completed: 0, total: 0, message: '' };

  function identity() {
    try {
      const engine = E.win();
      if (window.DobbyGlobalLaunch || window.DobbyReview || window.DobbyReviewConfig || engine.DobbyGlobalLaunch || engine.DobbyGlobalDemo) return {};
      const session = engine.DobbyFamilyUI?.connectionState?.();
      const value = authorizedScope(session, engine.DobbyFamilyUI?.childAccessState?.());
      const ticket = value && JSON.stringify([value, session.epoch]);
      return ticket && ticket === deniedTicket ? {} : { value, ticket, userId: session?.userId, verified: session?.access === 'verified' && !session.verifying };
    } catch { return {}; }
  }
  function activeProjection() {
    const who = identity();
    return navigator.onLine === false && Boolean(who.ticket && who.ticket === activeTicket);
  }
  function canCook(id) { return activeProjection() && records.has(id); }
  function guard(who) {
    if (!who.ticket || who.ticket !== identity().ticket) throw Error('Le compte ou le foyer a changé.');
  }
  function guardTransfer(who) {
    guard(who);
    if (clearingTicket === who.ticket) throw Error('Téléchargement interrompu pour supprimer les copies locales.');
  }
  function clearObjectURLs() {
    for (const url of objectURLs.values()) URL.revokeObjectURL(url);
    objectURLs.clear();
  }
  function project(rows) {
    try { E.evaluate('offlineRecipeProjection = p;', rows); } catch { /* V5 is initializing. */ }
  }
  function showSavedRecipes() {
    const offline = navigator.onLine === false;
    project(offline ? [...records.values()].map(entry => entry.recipe) : []);
  }
  function paintRecipe(control) {
    const id = control.dataset.offlineRecipe;
    const available = records.has(id), progress = status.recipeId === id && status.total && status.completed < status.total;
    if (control.dataset.offlineAction !== 'download') { control.hidden = !available; return; }
    control.disabled = !canDownload(identity()) || progress;
    control.textContent = progress ? `Téléchargement ${status.completed}/${status.total}` :
      available ? '✓ Disponible hors ligne' : 'Télécharger hors ligne';
  }
  function inform() {
    for (const update of bindings) update();
    for (const control of document.querySelectorAll('[data-offline-recipe]')) paintRecipe(control);
  }
  function restore() {
    const who = identity();
    if (who.ticket === activeTicket) return restoring || Promise.resolve();
    activeTicket = who.ticket;
    scope = who.value;
    lastAutomaticRun = '';
    nextAutomaticRun = 0;
    records = new Map(); prefs = plainPrefs();
    clearObjectURLs(); project([]);
    status = { completed: 0, total: 0, message: '' }; inform();
    if (!scope) { restoring = null; return Promise.resolve(); }
    restoring = Promise.all([storage.list('recipes', scope), storage.get('preferences', scope, 'settings')]).then(([rows, saved]) => {
      guard(who);
      records = new Map(rows.map(entry => [entry.id, entry]));
      prefs = saved || plainPrefs();
      showSavedRecipes(); inform();
    }).catch(error => {
      if (who.ticket === identity().ticket) { status.message = 'Téléchargements locaux indisponibles. ' + error.message; inform(); }
    });
    return restoring;
  }
  function setStatus(who, values) {
    if (who.ticket === identity().ticket) { Object.assign(status, values); inform(); }
  }
  async function savePrefs(who, next) {
    guard(who);
    await storage.put('preferences', { ...next, scope: who.value });
    guard(who); prefs = next;
  }
  function canDownload(who) { return Boolean(who.ticket && who.verified && navigator.onLine); }
  function queue(operation) {
    const previous = busy || Promise.resolve();
    const next = previous.catch(() => {}).then(operation);
    busy = next;
    next.finally(() => {
      if (busy !== next) return;
      busy = null;
      if (runAgain) { runAgain = false; schedule(); }
    }).catch(() => {});
    return next;
  }
  async function locked(who, operation) {
    await restore(); guard(who);
    const execute = async () => {
      guard(who);
      const [rows, saved] = await Promise.all([storage.list('recipes', who.value), storage.get('preferences', who.value, 'settings')]);
      guard(who);
      records = new Map(rows.map(entry => [entry.id, entry])); prefs = saved || plainPrefs();
      return operation();
    };
    return navigator.locks ? navigator.locks.request('dobby-grimoire-' + who.value, execute) : execute();
  }
  async function storeRecipe(who, recipe, prepared, progress = () => {}) {
    const old = records.get(recipe.id);
    if (old?.fingerprint === prepared.fingerprint) {
      if (old.recipe.fav !== prepared.recipe.fav) {
        const update = { ...old, recipe: prepared.recipe };
        await storage.put('recipes', update);
        guard(who); records.set(recipe.id, update);
        return true;
      }
      return false;
    }
    const { assets } = prepared;
    progress(0, assets.length);
    for (let i = 0; i < assets.length; i += 4) {
      const results = await Promise.allSettled(assets.slice(i, i + 4).map(async asset => {
        guardTransfer(who);
        const key = recipe.id + '|' + asset.id;
        if (await storage.get('images', who.value, key)) return;
        const blob = await readVerifiedImage(asset, {
          fetchImage: window.fetch.bind(window),
          readPersonal: async ref => {
            const engine = E.win();
            return await engine.houseRead?.(ref.key).catch(() => null) || await engine.DobbySharedRecipeImages?.read(ref).catch(() => null);
          }
        });
        guardTransfer(who);
        await storage.put('images', { scope: who.value, recipeId: recipe.id, id: key, blob });
      }));
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
      progress(Math.min(i + 4, assets.length), assets.length);
    }
    guardTransfer(who);
    const entry = { scope: who.value, id: recipe.id, recipe: prepared.recipe, fingerprint: prepared.fingerprint,
      assets: assets.map(asset => recipe.id + '|' + asset.id) };
    await storage.put('recipes', entry);
    guard(who); records.set(recipe.id, entry);
    const keep = new Set(entry.assets);
    if (old) await storage.clear('images', who.value, key => !keep.has(key), recipe.id);
    return true;
  }
  async function download(who, { id, all = false } = {}) {
    if (!canDownload(who)) throw Error('Reconnectez-vous pour télécharger les recettes.');
    const native = readNative(E);
    const byId = new Map(native.recipes.map(recipe => [recipe.id, recipe]));
    const planned = plannedRecipeIds(native.planned, E.evaluate('return todayISO();'));
    const automatic = !id && !all;
    const timestamp = Date.now();
    const automaticKey = JSON.stringify([who.ticket, planned, byId.size, prefs.all, prefs.manual]);
    if (automatic && automaticKey === lastAutomaticRun && timestamp < nextAutomaticRun) return;
    lastAutomaticRun = automaticKey;
    nextAutomaticRun = timestamp + 30_000;
    let manual = [...new Set([...prefs.manual, ...(id ? [id] : [])])];
    const enabled = prefs.all || all;
    const excluded = prefs.excluded.filter(key => planned.includes(key) && key !== id);
    if (id && !byId.has(id)) throw Error('Cette recette n’est pas disponible sur cet appareil.');
    if (all && !native.recipes.some(recipe => recipe.catalogue) && !await reloadCatalogue(who)) {
      throw Error('Le catalogue commun est indisponible. Vérifiez votre accès puis actualisez DOBBY.');
    }
    if (all && !native.recipes.some(recipe => recipe.catalogue)) return download(who, { id, all });
    let changed = enabled !== prefs.all || manual.length !== prefs.manual.length || excluded.length !== prefs.excluded.length;
    if (changed) {
      await savePrefs(who, { ...prefs, manual, all: enabled, excluded });
    }
    const maintained = [...records.keys()].filter(key => byId.has(key));
    if (native.recipes.some(recipe => recipe.catalogue)) {
      const withdrawn = new Set([...records.values()].filter(entry => entry.recipe.catalogue && !byId.has(entry.id)).map(entry => entry.id));
      if (withdrawn.size) {
        await storage.clear('recipes', who.value, key => withdrawn.has(key));
        await storage.clear('images', who.value, key => withdrawn.has(key.slice(0, key.lastIndexOf('|'))));
        guard(who);
        for (const key of withdrawn) records.delete(key);
        clearObjectURLs();
        inform();
        changed = true;
      }
    }
    const examples = new Set(native.examples);
    const wanted = [...new Set([...manual, ...planned.filter(key => !excluded.includes(key)), ...maintained,
      ...(enabled ? [...byId.keys()].filter(key => !examples.has(key)) : [])])].filter(key => byId.has(key));
    if (!wanted.length) {
      if (changed) libraryChannel?.postMessage({ scope: who.value });
      return;
    }
    let completed = 0, failed = 0;
    const skipped = [];
    for (const key of wanted) {
      guardTransfer(who);
      if (!navigator.onLine) throw Error('Téléchargement interrompu. Il reprendra au retour de la connexion.');
      try {
        const recipe = byId.get(key);
        const progress = key === id ? (completed, total) => setStatus(who, { recipeId: id, completed, total, message: '' }) : undefined;
        changed = await storeRecipe(who, recipe, await prepareRecipe(recipe, base), progress) || changed;
        manual = manual.filter(value => value !== key);
      } catch (error) {
        guardTransfer(who);
        if (error.name === 'QuotaExceededError') throw Error('Espace disponible insuffisant. Supprimez des téléchargements avant de reprendre.');
        if (key === id) skipped.push(error.message);
        failed++;
      }
      completed++;
      if (all || id || failed || completed === wanted.length) setStatus(who, { recipeId: null, completed, total: wanted.length, message: '' });
    }
    if (manual.length !== prefs.manual.length) { await savePrefs(who, { ...prefs, manual }); changed = true; }
    if (who.ticket === identity().ticket) showSavedRecipes();
    const message = failed ? (skipped[0] || 'Certaines recettes restent à télécharger. Réessayez après avoir vérifié votre accès.') : 'Téléchargements à jour.';
    setStatus(who, { completed, total: wanted.length, message });
    if (changed) libraryChannel?.postMessage({ scope: who.value });
  }
  function run(options) {
    const who = identity();
    if (!who.ticket) return Promise.reject(Error('Connectez votre foyer pour gérer ses téléchargements.'));
    return queue(() => locked(who, () => download(who, options))).catch(error => {
      setStatus(who, { recipeId: null, message: error.message }); throw error;
    });
  }
  function schedule() {
    clearTimeout(wake);
    wake = setTimeout(() => {
      if (!canDownload(identity())) return;
      if (busy) runAgain = true;
      else run().catch(() => {});
    }, 650);
  }
  async function reloadCatalogue(who) {
    if (!canDownload(who)) return false;
    const engine = E.win();
    if (Array.isArray(engine.DobbyIntegratedRecipes) && engine.DobbyIntegratedRecipes.length) return true;
    if (catalogueReload) return catalogueReload;
    catalogueReload = new Promise(resolve => {
      const script = engine.document.createElement('script');
      script.src = new URL('recipes.js', base).href;
      script.referrerPolicy = 'no-referrer';
      const finish = value => { clearTimeout(timer); script.remove(); resolve(value); };
      const timer = setTimeout(() => finish(false), 12_000);
      script.addEventListener('error', () => finish(false), { once: true });
      script.addEventListener('load', () => {
        if (!engine.DobbyIntegratedRecipes?.length || who.ticket !== identity().ticket) { finish(false); return; }
        try { E.evaluate(`const known=new Set(BASE.map(r=>r.id));for(const recipe of window.DobbyIntegratedRecipes){
          if(!known.has(recipe.id)){if(typeof st.baseRecipeFavorites?.[recipe.id]==='boolean')recipe.fav=st.baseRecipeFavorites[recipe.id];BASE.push(recipe);}}`); }
        catch { finish(false); return; }
        finish(true);
      }, { once: true });
      engine.document.head.append(script);
    }).finally(() => { catalogueReload = null; });
    return catalogueReload;
  }
  async function refresh({ render = false } = {}) {
    await restore();
    showSavedRecipes(); inform(); schedule();
    if (render) redraw();
  }
  function attach() {
    const next = E.win();
    if (!next?.DobbyFamilyUI || next === frame) return;
    frame = next;
    const update = () => refresh({ render: redrawOnRestore }).catch(() => {});
    for (const name of ['dobby:access-change', 'dobby:account-change', 'dobby:recipe-share']) frame.addEventListener(name, update);
    update();
  }
  async function image(id, ref) {
    const who = identity();
    if (!who.ticket || who.ticket !== activeTicket || !ref || !records.has(id)) return null;
    let asset;
    try { asset = typeof ref === 'string' ? catalogueAsset(ref, base) : ref.key ? privateAsset(ref) : catalogueAsset(ref.url || ref.asset, base); }
    catch { return null; }
    const key = id + '|' + asset.id;
    if (!records.get(id)?.assets.includes(key)) return null;
    let url = objectURLs.get(key);
    if (!url) {
      const record = await storage.get('images', who.value, key).catch(() => null);
      if (!record || who.ticket !== identity().ticket) return null;
      url = objectURLs.get(key);
      if (!url) { url = URL.createObjectURL(record.blob); objectURLs.set(key, url); }
    }
    return who.ticket === identity().ticket ? url : null;
  }
  function removeAll() {
    const who = identity();
    if (!who.ticket) return Promise.reject(Error('Connectez votre foyer pour gérer ses téléchargements.'));
    clearingTicket = who.ticket;
    return queue(() => locked(who, async () => {
      const native = readNative(E);
      const excluded = plannedRecipeIds(native.planned, E.evaluate('return todayISO();'));
      await savePrefs(who, { ...plainPrefs(), excluded });
      await storage.clear('recipes', who.value);
      await storage.clear('images', who.value);
      guard(who); records.clear(); clearObjectURLs(); showSavedRecipes();
      setStatus(who, { completed: 0, total: 0, message: 'Téléchargements supprimés de cet appareil.' }); redraw();
      libraryChannel?.postMessage({ scope: who.value });
    })).catch(error => { setStatus(who, { message: error.message }); throw error; })
      .finally(() => { if (clearingTicket === who.ticket) clearingTicket = null; });
  }
  function el(tag, value, attrs = {}) {
    const node = document.createElement(tag);
    node.textContent = value;
    for (const [key, text] of Object.entries(attrs)) node.setAttribute(key, text);
    return node;
  }
  function button(label, action) {
    const node = el('button', label, { type: 'button', class: 'cu-button', 'data-offline-control': '' });
    node.addEventListener('click', event => {
      event.stopPropagation();
      Promise.resolve(action()).catch(() => {});
    });
    return node;
  }
  function mountSettings(host) {
    attach();
    const section = el('section', '', { class: 'dobby-offline-settings' });
    const progress = el('progress', '', { 'aria-label': 'Téléchargement des recettes' });
    const message = el('p', '', { role: 'status' });
    const size = el('p', 'Environ 82 Mo pour le catalogue commun, plus les recettes personnelles et leurs images.');
    navigator.storage?.estimate().then(({ quota, usage }) => {
      if (Number.isFinite(quota) && Number.isFinite(usage)) size.textContent += ' Estimation du navigateur : ' +
        new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.max(0, quota - usage) / 1_000_000) + ' Mo disponibles.';
    }).catch(() => {});
    const all = button('Télécharger tout le Grimoire', () => {
      if (!prefs.all && !window.confirm('Télécharger tout le Grimoire sur cet appareil ? Le catalogue commun occupe environ ' + fullCatalogueBytes / 1_000_000 + ' Mo, auxquels peuvent s’ajouter vos recettes personnelles.')) return;
      return run({ all: true });
    });
    const remove = button('Supprimer les téléchargements', () => {
      if (window.confirm('Supprimer les copies hors ligne du Grimoire sur cet appareil ?')) return removeAll();
    });
    section.append(el('h2', 'Grimoire hors ligne'), el('p', 'Les recettes programmées pour les sept prochains jours se téléchargent quand DOBBY est en ligne.'), size, progress, message, all, remove);
    host.append(section);
    const update = () => {
      if (!section.isConnected && section.dataset.mounted) { bindings.delete(update); return; }
      if (section.isConnected) section.dataset.mounted = '';
      all.disabled = !canDownload(identity());
      all.textContent = prefs.all ? 'Reprendre ou actualiser le Grimoire' : 'Télécharger tout le Grimoire';
      remove.disabled = !scope;
      progress.hidden = !status.total;
      progress.max = status.total || 1;
      progress.value = status.completed;
      message.textContent = (!scope ? 'Connectez votre foyer pour gérer les téléchargements.' :
        new Intl.NumberFormat('fr-FR').format(records.size) + (records.size === 1 ? ' recette disponible hors ligne.' : ' recettes disponibles hors ligne.') +
        (status.total ? ` ${status.completed}/${status.total} traitées.` : '') + (status.message ? ' ' + status.message : ''));
    };
    bindings.add(update); update();
    return () => { bindings.delete(update); section.remove(); };
  }
  function mountRecipe(host, recipe, { action = true } = {}) {
    if (!host || !recipe || !scope || identity().ticket !== activeTicket) return;
    const control = action ? button('Télécharger hors ligne', async () => {
      control.disabled = true;
      const result = el('p', '', { role: 'status' });
      control.nextElementSibling?.matches('[data-offline-recipe-status]') && control.nextElementSibling.remove();
      result.dataset.offlineRecipeStatus = '';
      control.after(result);
      try {
        await run({ id: recipe.id });
        result.textContent = records.has(recipe.id) ? 'Cette recette est disponible hors ligne.' : status.message;
      } catch (error) { result.textContent = error.message; }
      finally { inform(); }
    }) : el('span', '✓ Disponible hors ligne', { class: 'dobby-offline-badge' });
    control.dataset.offlineRecipe = recipe.id;
    if (action) {
      control.dataset.offlineAction = 'download';
      control.setAttribute('aria-label', 'Téléchargement hors ligne : ' + recipe.name);
      if (recipe.catalogue) {
        const count = (recipe.importDetails?.stepDetails || []).reduce((sum, step) => sum + (step.images?.length || 0), 1);
        const estimate = `Taille indicative de cette recette avec illustrations : ${Math.round(38 * count)} ko.`;
        control.setAttribute('aria-description', estimate);
        control.title = estimate;
      }
    }
    host.append(control); paintRecipe(control);
  }
  function start() { redrawOnRestore = true; attach(); return refresh(); }
  async function canOpen() {
    await restore();
    return navigator.onLine === false && identity().ticket === activeTicket && records.size > 0;
  }
  window.addEventListener('online', async () => {
    nextAutomaticRun = 0;
    await reloadCatalogue(identity()).catch(() => false);
    refresh({ render: redrawOnRestore }).catch(() => {});
  });
  window.addEventListener('offline', () => refresh({ render: redrawOnRestore }).catch(() => {}));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { attach(); schedule(); } });
  document.getElementById('dv7-engine')?.addEventListener('load', attach);
  libraryChannel?.addEventListener('message', event => {
    if (event.data?.scope !== scope || !scope) return;
    activeTicket = null;
    refresh({ render: redrawOnRestore }).catch(() => {});
  });
  if (typeof BroadcastChannel === 'function') {
    const channel = new BroadcastChannel('dobby-auth-session-v7');
    channel.addEventListener('message', async event => {
      const who = identity(), native = frame?.DobbyFamilyUI;
      if (event.data?.type !== 'auth-session-change' || !who.ticket || typeof native?.meta !== 'function') return;
      const saved = await native.meta('session').catch(() => null);
      if (who.ticket !== identity().ticket || saved?.user_id === who.userId) return;
      const viewingOffline = document.body.dataset.cuisineView && records.size > 0 &&
        (activeProjection() || E.offlineCookingActive?.());
      deniedTicket = who.ticket;
      if (viewingOffline) {
        document.querySelector('body > main')?.replaceChildren(el('p',
          'La session a changé. Rouvrez DOBBY pour retrouver votre grimoire.', { role: 'status' }));
      }
      await restore();
    });
    window.addEventListener('pagehide', event => { if (!event.persisted) { channel.close(); libraryChannel?.close(); } });
  }
  attach();
  return Object.freeze({ start, restore, schedule, image, mountSettings, mountRecipe, canOpen, activeProjection, canCook });
}
