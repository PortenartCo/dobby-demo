'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scripts = path.join(__dirname, '../../scripts/review');
const scenario = require(path.join(scripts, 'global-scenario.js'));
const source = readFileSync(path.join(scripts, 'discovery-plan.js'), 'utf8');

function fixture() {
  const window = { DobbyDiscoveryConfig: {}, DobbyGlobalScenario: scenario };
  window.top = window;
  vm.runInNewContext(source, { window, CSS: { escape: value => value } });
  const step = window.DobbyDiscoveryPlan.parent.find(item => item.key === 'parent-import');
  const previous = { id: 'past', import_source_id: 'past', title: 'Carottes', quantity: 100, unit: 'g', checked: false };
  let items = [previous];
  let open = false;
  const context = { doc: { querySelector: () => open }, state: { planned: {} }, native: { grocery: { read: () => ({ items }) } } };
  const memory = {};
  step.enter(context, memory);
  return { step, memory, context, previous, setItems(value) { items = value; }, setOpen(value) { open = value; } };
}

test('les ingrédients confirmés avancent le guide même si la projection du planning est vide', () => {
  const f = fixture();
  const added = { id: 'new', import_source_id: 'new', title: 'Farine', quantity: 400, unit: 'g' };
  f.setItems([f.previous, added]);
  assert.equal(f.step.complete(f.context, f.memory), false, 'une modification venue d’un autre onglet ne termine pas l’étape');
  f.memory.importCommitted = true;
  f.setOpen(true);
  assert.equal(f.step.complete(f.context, f.memory), false, 'le récapitulatif natif doit avoir fermé');
  f.setOpen(false);
  assert.equal(f.step.complete(f.context, f.memory), true);
  f.setItems([{ ...f.previous, quantity: 200 }]);
  assert.equal(f.step.complete(f.context, f.memory), true, 'un apport existant peut être mis à jour par un nouvel import');
});

test('les articles manuels, la coche et les apports inchangés ne déclenchent aucun passage', () => {
  const f = fixture();
  f.memory.importCommitted = true;
  f.setItems([{ ...f.previous, checked: true }, { id: 'manual', title: 'Café', quantity: 1 }]);
  assert.equal(f.step.complete(f.context, f.memory), false);
  f.setItems([{ ...f.previous, deleted_at: '2026-11-28' }]);
  assert.equal(f.step.complete(f.context, f.memory), false);
});

test('la référence d’import du planning reste un signal suffisant', () => {
  const f = fixture();
  f.context.state.planned = { '2026-11-29-midi': { _e072ImportRef: 'menu-a' } };
  assert.equal(f.step.complete(f.context, f.memory), true);
});
