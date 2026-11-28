(() => {
  'use strict';
  if (!window.DobbyDiscoveryConfig) return;
  const query = new URLSearchParams(location.search);
  const entry = new URL('./essai-stitch-v7/traverse.html', location.href);
  const from = query.get('from') === 'settings' ? 'settings' : 'welcome';
  const mode = query.get('mode');
  entry.searchParams.set('client', mode === 'child' ? 'C' : 'A');
  entry.searchParams.set('from', from);
  entry.searchParams.set('guide', ['parent', 'child', 'free'].includes(mode) ? mode : 'choose');
  location.replace(entry.href);
})();
