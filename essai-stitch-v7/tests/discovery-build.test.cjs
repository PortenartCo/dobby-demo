'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');

const repo = path.resolve(__dirname, '../..');
const build = path.join(repo, 'scripts/build-dobby-global-review.cjs');
const demo = 'https://discovery.example.test';
const application = 'https://family.example.test';

function generate(t, discoveryOrigin, appOrigin) {
  const dir = mkdtempSync(path.join(tmpdir(), 'dobby-discovery-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bundle = path.join(dir, 'bundle');
  const result = spawnSync(process.execPath, [build, '--scenario', 'launch', '--output', bundle,
    '--allow-dirty', '--discovery-origin', discoveryOrigin, '--discovery-app-origin', appOrigin],
  { cwd: repo, encoding: 'utf8' });
  return { result, bundle };
}

test('la découverte refuse une origine commune avec le foyer réel', t => {
  const { result } = generate(t, demo, demo);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /origines distinctes/);
});

test('le build découverte réutilise la fixture launch, protège son origine et livre seulement le runtime fictif', t => {
  const { result, bundle } = generate(t, demo, application);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const read = file => readFileSync(path.join(bundle, file), 'utf8');
  const manifest = JSON.parse(read('review-manifest.json'));
  assert.equal(manifest.scenario, 'launch');
  assert.equal(manifest.publication, 'discovery-isolated-origin');
  assert.equal(manifest.realBackend, false);
  assert.equal(manifest.discovery.origin, demo);
  assert.equal(manifest.discovery.applicationOrigin, application);
  for (const file of ['discovery-config.js', 'discovery-entry.js', 'discovery-guide.js', 'discovery-guide.css']) {
    assert.ok(manifest.files.some(asset => asset.path === file), file);
  }
  const index = read('index.html');
  assert.match(index, /discovery-entry\.js/);
  assert.doesNotMatch(index, /http-equiv="refresh"/);
  assert.match(read('essai-stitch-v7/chrome.js'), /#dobby-discovery-chooser,\[data-discovery-guide\]/);
  assert.match(read('essai-stitch-v7/cuisine-shopping.js'), /added>0\)window\.dispatchEvent\(new Event\('dobby:discovery-import-committed'\)\)/);
  for (const file of ['famille.html', 'missions.html', 'traverse.html', 'index.html']) {
    const html = read(`essai-stitch-v7/${file}`);
    assert.ok(html.indexOf('discovery-config.js') < html.indexOf('review-runtime.js'));
    assert.ok(html.indexOf('discovery-guide.js') > html.indexOf('global-controls.js'));
    assert.doesNotMatch(html, /manifest\.webmanifest|pwa-install\.js/);
  }
});
