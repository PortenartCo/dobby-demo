/* The discovery follows native screens and reads the same fictional state as those screens. */
(() => {
  'use strict';
  if (!window.DobbyDiscoveryConfig || window !== window.top) return;
  const scenario = window.DobbyGlobalScenario;
  const nav = index => `[data-e01-destination="${index}"]`;
  const family = view => `famille.html#${view}`;
  const kitchen = view => `index.html#${view}`;
  const target = (action, prefix = 'fa') => `[data-${prefix}-action="${action}"]`;
  const childProfile = scenario.profiles.find(profile => profile.code === 'C');
  const assignedChild = row => [...(row.assigneeIds || []), row.assigneeId].some(id =>
    scenario.profiles.some(profile => profile.memberId === id && profile.role === 'child'));
  const person = (view, memberId) => family(`${view}?person=${encodeURIComponent(memberId)}`);
  const initialMeal = scenario.inherited.recipeIds[1];
  const recipePath = id => kitchen(`recipe?id=${encodeURIComponent(id)}`);
  const activeProfile = ctx => ctx.doc.querySelector(`[data-profile-member="${CSS.escape(ctx.profile.memberId)}"]`);
  const recipeLink = `[data-cu-action="recipe"][data-id="${CSS.escape(initialMeal)}"]`;
  const realRoute = (key, group, copy, selectors, path, complete, fallbackLabel) => ({
    key, group, copy, selectors, path, complete, fallbackLabel,
  });

  function missionFields(ctx) {
    const form = ctx.doc.querySelector('form[data-mission-step]');
    if (!form) return '';
    switch (Number(form.dataset.missionStep)) {
      case 1: return form.querySelector('#quest-title')?.value.trim() ? target('rg-mission-next') : '#quest-title';
      case 2: return [...form.querySelectorAll('[name="assigneeIds"]:checked')].some(input =>
        scenario.profiles.some(profile => profile.memberId === input.value && profile.role === 'child'))
        ? target('rg-mission-next') : `[data-e04-member-card]:has(input[value="${CSS.escape(childProfile.memberId)}"])`;
      default: return 'main [data-fa-action="rg-save"]';
    }
  }

  function newChildMission(ctx, memory) {
    if (!Array.isArray(ctx.state?.manualMissions) || !memory.missions) return false;
    return ctx.state.manualMissions.some(row => row.id && !memory.missions.includes(row.id) && assignedChild(row));
  }

  function mealFingerprint(state) {
    if (!state?.planned) return null;
    return Object.fromEntries(Object.entries(state.planned).map(([slot, row]) =>
      [slot, [row.id, row.adult, row.children, row.status].join('|')]));
  }

  function savedMeal(ctx, memory) {
    const planned = mealFingerprint(ctx.state);
    if (!memory.meals || !planned || !memory.recipeId || ctx.doc.querySelector('dialog[open]')) return false;
    const added = Object.keys(planned).find(key => planned[key] !== memory.meals[key] && ctx.state.planned[key].id === memory.recipeId);
    if (added) memory.mealSlot = added;
    return Boolean(added);
  }

  function selectedRecipe() {
    return new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  }

  function mealSlotTarget(ctx) {
    const confirm = target('e074-plan-confirm', 'cu');
    if (ctx.doc.querySelector(`dialog[open] ${confirm}:not(:disabled)`)) return confirm;
    const day = new Date(`${ctx.state?.day || ''}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1);
    const slots = `dialog[open] ${target('e074-plan-slot', 'cu')}`;
    if (!Number.isFinite(day.getTime())) return slots;
    const tomorrow = `[data-date="${day.toISOString().slice(0, 10)}"][data-slot="midi"]`;
    const choice = slots + tomorrow;
    return ctx.doc.querySelector(choice) ? choice : `dialog[open] ${target('e074-plan-shift', 'cu')}[data-delta="7"]`;
  }

  function shoppingItems(ctx) {
    return ctx.native?.grocery?.read()?.items?.filter(item => !item.deleted_at) || [];
  }

  function shoppingFingerprint(ctx) {
    if (!ctx.native?.grocery?.read()?.items) return null;
    return Object.fromEntries(shoppingItems(ctx).map(item =>
      [item.id, [item.title, item.quantity, item.unit, Boolean(item.checked)].join('|')]));
  }

  function menuImportRefs(state) {
    if (!state?.planned) return null;
    return Object.fromEntries(Object.entries(state.planned)
      .filter(([, row]) => row?._e072ImportRef).map(([slot, row]) => [slot, row._e072ImportRef]));
  }

  function importedItems(ctx) {
    if (!ctx.native?.grocery?.read()?.items) return null;
    return Object.fromEntries(shoppingItems(ctx).filter(item => item.id && item.import_source_id).map(item =>
      [item.id, JSON.stringify([item.import_source_id, item.title, item.quantity, item.unit])]));
  }

  function completedImport(ctx, memory) {
    if (ctx.doc.querySelector('dialog[open]')) return false;
    const refs = Object.entries(menuImportRefs(ctx.state) || {});
    if (memory.importRefs && refs.some(([slot, ref]) => memory.importRefs[slot] !== ref)) return true;
    return Boolean(memory.importCommitted && memory.importedItems && Object.entries(importedItems(ctx) || {}).some(
      ([id, current]) => memory.importedItems[id] !== current));
  }

  const parent = [
    realRoute('parent-missions', 0, 'Les tâches de la maisonnée vous attendent dans Missions.', nav(1), 'missions.html', ctx => ctx.screen === 'missions'),
    { ...realRoute('parent-new-mission', 0, 'Ouvrez Nouvelle mission. Dobby vous laisse inventer une tâche.', '#btn-nouvelle-mission', family('mission-edit'),
      ctx => ctx.family === 'mission-edit' && Boolean(ctx.doc.querySelector('form[data-mission-step]'))),
      remember(ctx, memory) { if (Array.isArray(ctx.state?.manualMissions)) memory.missions = ctx.state.manualMissions.map(row => row.id); } },
    realRoute('parent-save-mission', 0, 'Nommez la tâche, choisissez un enfant, puis inscrivez-la au registre. L’effort règle les runes à gagner.', missionFields,
      family('mission-edit'), newChildMission),
    realRoute('parent-runes', 0, 'Une mission accomplie peut ouvrir un palier. Retrouvez la récompense de Lou dans son profil.',
      '', person('personal', childProfile.memberId), ctx => ctx.family === 'personal' && Boolean(ctx.doc.querySelector('[data-rune-profile]')), 'Voir les Runes de Lou'),
    realRoute('parent-tavern', 1, 'Ouvrez Repas pour rejoindre la Taverne.', nav(2), kitchen('taverne'), ctx => ctx.cuisine === 'taverne'),
    realRoute('parent-recipes', 1, 'Le Grimoire réunit les recettes. Ouvrez-le.', '#v7-tab-recipes', kitchen('recipes'), ctx => ctx.cuisine === 'recipes'),
    { ...realRoute('parent-recipe', 1, 'Choisissez le gratin de la maisonnée ou une autre recette.', `${recipeLink},[data-cu-action="recipe"][data-id]`, recipePath(initialMeal),
      ctx => ctx.cuisine === 'recipe' && Boolean(selectedRecipe())),
      remember(ctx, memory) { memory.recipeId ||= selectedRecipe(); } },
    { ...realRoute('parent-plan', 1, 'Choisissez Planifier ce repas et retenez un créneau libre, aujourd’hui ou demain.',
      target('e074-plan', 'cu'), memory => recipePath(memory.recipeId || initialMeal),
      ctx => Boolean(ctx.doc.querySelector('dialog[open] [data-cu-action="e074-plan-slot"]'))),
      remember(ctx, memory) { memory.meals ||= mealFingerprint(ctx.state); } },
    realRoute('parent-save-meal', 1, 'Choisissez un créneau libre, par exemple demain midi, puis confirmez le repas.', mealSlotTarget,
      memory => recipePath(memory.recipeId || initialMeal), savedMeal),
    realRoute('parent-cook', 1, 'Ouvrez le Mode Cuisine pour voir les instructions de la recette, une étape à la fois.',
      '#cook-mode-btn, [data-cu-action="e07p01-cook-component"], [data-cu-action="e07p01-cook"]',
      memory => kitchen(`cook?id=${encodeURIComponent(memory.recipeId || initialMeal)}`), ctx => ctx.cuisine === 'cook', 'Ouvrir le Mode Cuisine'),
    realRoute('parent-shop', 2, 'La liste de courses de la maisonnée est accessible depuis le bas de l’écran.', nav(3), kitchen('shop'), ctx => ctx.cuisine === 'shop'),
    { ...realRoute('parent-import', 2, 'Ajoutez les ingrédients des menus. Vérifiez les quantités, puis confirmez l’ajout.',
      ctx => ctx.doc.querySelector('dialog[open]') ? target('e072-confirm', 'cu') : target('e072-preview', 'cu'), kitchen('shop'),
      completedImport),
      enter(ctx, memory) {
        memory.importRefs ||= menuImportRefs(ctx.state);
        memory.importedItems ||= importedItems(ctx);
      } },
    { ...realRoute('parent-check', 2, 'Cochez un produit acheté. Vous pourrez le réactiver plus tard.',
      `${target('e072-check', 'cu')}[aria-pressed="false"]`, kitchen('shop'),
      (ctx, memory) => Boolean(memory.unchecked) && shoppingItems(ctx).some(item => item.checked && memory.unchecked.includes(item.id))),
      enter(ctx, memory) { if (!memory.unchecked && shoppingFingerprint(ctx)) memory.unchecked = shoppingItems(ctx).filter(item => !item.checked).map(item => item.id); } },
    realRoute('parent-family', 3, 'Entrez dans le Salon familial.', nav(4), family('salon'), ctx => ctx.family === 'salon'),
    realRoute('parent-profile', 3, 'Ouvrez la fiche de Lou ou celle d’un autre membre de la maisonnée.', '[data-family-panel="members"] [data-fa-member]',
      person('member-detail', childProfile.memberId), ctx => ctx.family === 'member-detail'),
    realRoute('parent-events', 3, 'Revenez au Salon et ouvrez Événements & Préparatifs pour voir l’agenda.',
      '[data-family-panel="events"] > summary', family('salon'), ctx => Boolean(ctx.doc.querySelector('[data-family-panel="events"][open] .fam-salon-agenda')), 'Retour au Salon'),
    realRoute('parent-preparations', 3, 'Choisissez Mes modèles. Les listes peuvent servir de préparatifs pour un événement.',
      target('preparation-models'), family('preparation-models'), ctx => ctx.family === 'preparation-models'),
    realRoute('parent-menu', 4, 'Le Menu donne accès aux outils de la maison.', nav(5), family('menu'), ctx => ctx.family === 'menu'),
    realRoute('parent-contracts', 4, 'Retrouvez les échéances dans Contrats & Assurances.', 'main a[href$="#contracts"]', family('contracts'), ctx => ctx.family === 'contracts'),
    realRoute('parent-documents', 4, 'Ouvrez les documents. Les fiches et les pièces de cet exemple sont fictives.', '',
      family('document-library'), ctx => ctx.family === 'document-library', 'Ouvrir les documents'),
    realRoute('parent-house', 4, 'La Maison réunit les équipements du logis.', '', family('house'), ctx => ctx.family === 'house', 'Ouvrir Maison & Équipements'),
    realRoute('parent-maintenance', 4, 'Ouvrez le Four du Logis pour voir son programme d’entretien.',
      '[data-equipment-card] [data-fa-action="rg-equipment-open"]', family(`equipment?record=${encodeURIComponent(scenario.equipment.id)}`),
      ctx => ctx.family === 'equipment' && Boolean(ctx.doc.querySelector('.house-plan-summary'))),
  ];

  const child = [
    realRoute('child-profile', 0, 'Voici ton profil magique. Retrouve ta Maison et ton Patronus.', '',
      person('personal', childProfile.memberId), ctx => ctx.family === 'personal' && Boolean(activeProfile(ctx)), 'Ouvrir mon profil magique'),
    realRoute('child-missions', 1, 'Ouvre tes Missions et retrouve celle du coin lecture.', nav(1), 'missions.html', ctx => ctx.screen === 'missions'),
    realRoute('child-complete', 1, 'Termine la mission du coin lecture, puis confirme que tu l’as faite.',
      ctx => ctx.doc.querySelector('dialog[open]') ? 'dialog[open] button[type="submit"]' : `[data-dv7-complete="${CSS.escape(scenario.missions[0].id)}"]`, 'missions.html',
      ctx => ctx.state?.manualMissions?.some(row => row.id === scenario.missions[0].id && row.status === 'done') ||
        ctx.nativeWindow?.DobbySharedRunesV3?.readProgress()?.entries?.some(row => row.missionId === scenario.missions[0].id && row.memberId === ctx.profile.memberId)),
    realRoute('child-runes', 2, 'Retrouve tes runes et ton objectif dans le profil. Un parent peut confirmer la récompense.', '',
      person('personal', childProfile.memberId), ctx => ctx.family === 'personal' && Boolean(ctx.doc.querySelector('[data-rune-profile]')), 'Voir mes Runes'),
  ];

  window.DobbyDiscoveryPlan = Object.freeze({
    parent, child,
    groups: {
      parent: ['Le maître des missions', 'Bienvenue à la Taverne', 'Le panier magique', 'Le salon familial', 'Le gardien de la maison'],
      child: ['Mon profil magique', 'Ma mission', 'Mes Runes et récompenses'],
    },
  });
})();
