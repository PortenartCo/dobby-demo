/* Guided discovery for the isolated #53 launch simulation. */
(() => {
  'use strict';
  const config = window.DobbyDiscoveryConfig;
  const demo = window.DobbyGlobalDemo;
  const plan = window.DobbyDiscoveryPlan;
  if (!config || !demo || !plan || window !== window.top || demo.realBackend !== false) return;

  const scenario = window.DobbyGlobalScenario;
  const raw = Storage.prototype.__reviewRaw;
  const intentKey = `${scenario.namespace}guide-intent`;
  const returnKey = 'dobby-discovery-navigation:entry';
  const progressKey = 'discovery-guide-v1';
  const profile = scenario.profiles.find(person => person.code === demo.client);
  const notice = 'Vous explorez une maison fictive. Vos données personnelles ne sont pas modifiées.';
  const node = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });

  function button(text, action, id = '') {
    const element = node('button', text);
    element.type = 'button';
    if (id) element.dataset.discoveryAction = id;
    element.addEventListener('click', action);
    return element;
  }

  function readProgress() {
    try {
      const value = JSON.parse(localStorage.getItem(progressKey));
      const steps = plan[value?.role];
      if (value?.version === 1 && Array.isArray(steps) && Number.isInteger(value.index) && value.index >= 0 &&
          value.index <= steps.length && ['guided', 'paused', 'done', 'completed'].includes(value.mode) && value.memory &&
          typeof value.memory === 'object' && !Array.isArray(value.memory) && Number.isInteger(value.skipped)) return value;
    } catch {}
    return null;
  }

  function visibleTarget(selectors) {
    for (const element of document.querySelectorAll(selectors || ':not(*)')) {
      const style = getComputedStyle(element);
      if (!element.closest('[hidden],[inert]') && !element.matches(':disabled,[aria-disabled="true"]') &&
          style.visibility !== 'hidden' && style.display !== 'none' && element.getClientRects().length) return element;
    }
    return null;
  }

  function nativeContext() {
    const engine = window.DobbyFamilyStitchEngine;
    const view = document.body.dataset;
    const context = { doc: document, profile, family: view.familyView, cuisine: view.cuisineView, screen: view.dv7Screen };
    if (!window.DobbyStitchV7?.ready || document.documentElement.classList.contains('dv7-loading')) return context;
    try {
      context.nativeWindow = engine.win();
      context.native = context.nativeWindow?.DobbyFamilyUI;
      context.ready = context.native?.access?.state()?.verified === true && !demo.signedOut();
      if (context.ready) context.state = engine.read().state;
    } catch {}
    return context;
  }

  function mount() {
    const banner = document.querySelector('[data-review-banner]');
    const scenarioPanel = document.querySelector('#dobby-global-panel');
    if (!banner || !scenarioPanel) return;
    const params = new URLSearchParams(location.search);
    if (['settings', 'welcome'].includes(params.get('from'))) raw.setItem.call(sessionStorage, returnKey, params.get('from'));
    const from = raw.getItem.call(sessionStorage, returnKey) === 'settings' ? 'settings' : 'welcome';
    const exitUrl = new URL(from === 'settings' ? '/essai-stitch-v7/famille.html#settings' : '/', config.applicationOrigin);
    const exit = () => location.replace(exitUrl.href);
    const firstMode = params.get('guide');
    const pendingRole = raw.getItem.call(sessionStorage, intentKey);
    raw.removeItem.call(sessionStorage, intentKey);
    if (params.has('guide') || params.has('from')) {
      const url = new URL(location.href);
      url.searchParams.delete('guide');
      url.searchParams.delete('from');
      history.replaceState(history.state, '', url.href);
    }

    banner.setAttribute('aria-label', 'Mode découverte');
    banner.querySelector('.global-demo-label strong').textContent = 'Mode découverte';
    const bannerNote = node('span', notice);
    bannerNote.className = 'dobby-discovery-notice';
    banner.querySelector('.global-demo-label').append(bannerNote);
    const toggle = banner.querySelector('[data-global-panel]');
    toggle.textContent = 'Découverte';
    const controls = node('div');
    controls.className = 'dobby-discovery-buttons';
    const discoverySection = node('section');
    discoverySection.append(node('h3', 'Bienvenue chez DOBBY'), controls);
    scenarioPanel.querySelector('.global-demo-title').after(discoverySection);

    const chooser = node('dialog');
    chooser.id = 'dobby-discovery-chooser';
    chooser.setAttribute('aria-labelledby', 'dobby-discovery-choice-title');
    const welcomeTitle = node('h2', 'Découvrir la maison de Dobby');
    welcomeTitle.id = 'dobby-discovery-choice-title';
    chooser.append(welcomeTitle, node('p', 'Choisissez une initiation ou entrez à votre rythme.'));
    const choices = node('div');
    choices.className = 'dobby-discovery-choices';
    chooser.append(choices);
    document.body.append(chooser);

    const guide = node('aside');
    guide.dataset.discoveryGuide = '';
    guide.hidden = true;
    guide.setAttribute('aria-label', 'Initiation DOBBY');
    const info = node('p');
    info.dataset.discoveryProgress = '';
    const groupTitle = node('h2');
    const description = node('p');
    description.dataset.discoveryInstruction = '';
    description.setAttribute('aria-live', 'polite');
    const actions = node('div');
    actions.className = 'dobby-discovery-buttons';
    const spotlight = node('div');
    spotlight.dataset.discoverySpot = '';
    spotlight.setAttribute('aria-hidden', 'true');
    spotlight.hidden = true;
    document.body.append(spotlight, guide);

    let progress = readProgress();
    let interval;
    let rendered = '';
    let scrolled = '';
    let highlight;
    let currentStep;
    let celebrationTimer;

    function save() {
      if (progress && !demo.resetPending()) localStorage.setItem(progressKey, JSON.stringify(progress));
    }

    function closeDialogs() {
      if (chooser.open) chooser.close();
      if (scenarioPanel.open) scenarioPanel.close();
    }

    function explore() {
      closeDialogs();
      if (progress?.mode === 'guided') {
        progress.mode = 'paused';
        save();
      }
      paint();
    }

    function start(role) {
      const code = role === 'child' ? 'C' : 'A';
      closeDialogs();
      if (demo.client !== code) {
        raw.setItem.call(sessionStorage, intentKey, role);
        demo.selectClient(code);
        return;
      }
      progress = { version: 1, role, mode: 'guided', index: 0, skipped: 0, memory: {} };
      save();
      paint();
    }

    function resume() {
      closeDialogs();
      progress.mode = 'guided';
      save();
      paint();
    }

    function choose() {
      closeDialogs();
      chooser.showModal();
      choices.replaceChildren(
        ...(progress && ['guided', 'paused'].includes(progress.mode) ? [button('Reprendre l’initiation', resume, 'resume')] : []),
        button('Initiation Parent', () => start('parent'), 'start-parent'),
        button('Initiation Enfant', () => start('child'), 'start-child'),
        button('Explorer librement', explore, 'free'),
        button('Quitter la découverte', exit, 'exit'),
      );
      paint();
    }

    controls.append(button('Relancer l’initiation', choose, 'choose'), button('Explorer librement', explore, 'free'),
      button('Quitter la découverte', exit, 'exit'));

    function removeSpot() {
      highlight?.removeAttribute('data-discovery-highlight');
      highlight = null;
      spotlight.hidden = true;
    }

    function showSpot(element, step, dialog) {
      if (element !== highlight) {
        removeSpot();
        highlight = element;
        element?.setAttribute('data-discovery-highlight', '');
      }
      if (!element || dialog) {
        spotlight.hidden = true;
        if (!dialog) guide.dataset.discoveryPlacement = 'top';
        return;
      }
      const rect = element.getBoundingClientRect();
      const isFixed = element.closest('body > header,body > nav');
      const scrollKey = `${step.key}:${element.dataset.faAction || element.dataset.cuAction || element.id || element.tagName}`;
      const active = document.activeElement;
      if (!isFixed && rect.height < innerHeight / 2 && (rect.top < banner.offsetHeight + 20 || rect.bottom > innerHeight - 75) &&
          scrollKey !== scrolled && !active?.matches('input,textarea,select')) {
        scrolled = scrollKey;
        element.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
      const bounds = element.getBoundingClientRect();
      const visible = bounds.bottom > banner.offsetHeight && bounds.top < innerHeight && bounds.right > 0 && bounds.left < innerWidth;
      spotlight.hidden = !visible;
      if (!visible) return;
      Object.assign(spotlight.style, {
        left: `${Math.max(3, bounds.left - 4)}px`, top: `${Math.max(3, bounds.top - 4)}px`,
        width: `${Math.min(innerWidth - 6, bounds.width + 8)}px`, height: `${Math.min(innerHeight - 6, bounds.height + 8)}px`,
      });
      guide.dataset.discoveryPlacement = bounds.top + bounds.height / 2 > innerHeight * 0.56 ? 'top' : 'bottom';
    }

    function navigate(step) {
      const route = typeof step.path === 'function' ? step.path(progress.memory) : step.path;
      if (!route) return;
      const url = new URL(route, location.href);
      if (url.origin === config.origin && url.pathname.startsWith('/essai-stitch-v7/')) location.assign(url.href);
    }

    function advance(skipped) {
      if (progress?.mode !== 'guided' || !currentStep) return;
      progress.skipped += Number(skipped);
      const previousGroup = currentStep.group;
      progress.index++;
      const next = plan[progress.role][progress.index];
      if (!next) progress.mode = 'done';
      save();
      if (!skipped && (!next || next.group !== previousGroup)) {
        guide.dataset.discoverySuccess = '';
        clearTimeout(celebrationTimer);
        celebrationTimer = setTimeout(() => delete guide.dataset.discoverySuccess, 1050);
      }
    }

    function paint() {
      if (demo.resetPending()) {
        guide.hidden = true;
        removeSpot();
        return;
      }
      const active = Boolean(progress && ['guided', 'done'].includes(progress.mode));
      guide.hidden = !active || chooser.open || scenarioPanel.open;
      if (guide.hidden) {
        removeSpot();
        return;
      }
      const steps = plan[progress.role];
      const context = nativeContext();
      let step = steps[progress.index];
      const initial = JSON.stringify(progress.memory);
      if (progress.mode === 'guided' && context.ready && step) {
        if (step.enter) step.enter(context, progress.memory);
        currentStep = step;
        if (step.complete(context, progress.memory)) {
          step.remember?.(context, progress.memory);
          advance(false);
          step = steps[progress.index];
          step?.enter?.(context, progress.memory);
        }
      }
      if (initial !== JSON.stringify(progress.memory)) save();
      currentStep = step;

      const dialog = document.querySelector('dialog[open]:not(#dobby-discovery-chooser):not(#dobby-global-panel)');
      if (dialog && !dialog.contains(guide)) {
        const heading = dialog.querySelector('h2, h3');
        if (heading) heading.after(guide);
        else dialog.prepend(guide);
      } else if (!dialog && guide.parentElement !== document.body) document.body.append(guide);
      if (dialog) delete guide.dataset.discoveryPlacement;
      if (progress.mode === 'done') {
        removeSpot();
        if (rendered !== 'done') {
          info.textContent = 'Initiation terminée';
          groupTitle.textContent = progress.role === 'parent' ? 'Gardien de la maison' : 'Apprenti de la maisonnée';
          description.textContent = 'Dobby vous remet cette récompense symbolique. Elle ne change aucune Rune réelle.';
          actions.replaceChildren(button('Explorer librement', () => {
            progress.mode = 'completed';
            save();
            explore();
          }, 'free'), button('Quitter la découverte', exit, 'exit'));
          guide.replaceChildren(info, groupTitle, description, actions);
          rendered = 'done';
        }
        return;
      }
      const selectors = typeof step.selectors === 'function' ? step.selectors(context) : step.selectors;
      const element = context.ready ? visibleTarget(selectors) : null;
      const fallback = !element && !dialog;
      const key = `${step.key}:${fallback}`;
      if (rendered !== key) {
        info.textContent = `${progress.role === 'parent' ? 'Mission' : 'Étape'} ${step.group + 1} sur ${plan.groups[progress.role].length}`;
        groupTitle.textContent = plan.groups[progress.role][step.group];
        guide.dataset.discoveryStep = step.key;
        description.textContent = step.copy;
        actions.replaceChildren(
          ...(fallback && step.path ? [button(step.fallbackLabel || 'Afficher la vue', () => navigate(step), 'route')] : []),
          button('Passer', () => { advance(true); paint(); }, 'skip'),
          button('Pause', explore, 'pause'),
        );
        guide.replaceChildren(info, groupTitle, description, actions);
        rendered = key;
      }
      showSpot(element, step, dialog);
    }

    chooser.addEventListener('close', paint);
    scenarioPanel.addEventListener('close', paint);
    toggle.addEventListener('click', paint);
    window.addEventListener('dobby:discovery-import-committed', () => {
      if (progress?.mode === 'guided' && currentStep?.key === 'parent-import' && progress.memory.importedItems) {
        progress.memory.importCommitted = true;
        save();
      }
    });
    window.addEventListener('resize', paint);
    window.addEventListener('dobby:demo-change', paint);
    window.addEventListener('pagehide', () => clearInterval(interval), { once: true });
    interval = setInterval(paint, 300);
    if (['parent', 'child'].includes(pendingRole)) start(pendingRole);
    else if (['parent', 'child'].includes(firstMode)) start(firstMode);
    else if (firstMode === 'choose') choose();
    else if (firstMode === 'free') explore();
    else paint();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
