'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { buildMetadata } = require('./editorMetadata');
const { missingStarterTrainers } = require('./dashboardStarters');

test('adds missing starter cards as editor metadata without changing stored trainers', () => {
  const stored = [
    { id: 'ser-tweeg', name: 'Ser Tweeg', cardArtUrl: '/custom/ser-tweeg.webp' },
    { id: 'ser-airek', name: 'Custom Airek', active: false },
    { id: 'pyla', name: 'Custom Pyla' }
  ];
  const copy = structuredClone(stored);
  const metadata = buildMetadata(stored);
  assert.equal(metadata.guestKnightId, 'squire-bob');
  assert.deepEqual(metadata.starterKnightIds, ['glacia', 'ser-airek', 'pyla', 'tweeg']);
  assert.deepEqual(metadata.bundledStarterTrainers.map(t => t.id), ['glacia', 'tweeg']);
  assert.deepEqual(metadata.trainers.map(t => t.id), [...stored.map(t => t.id), 'glacia', 'tweeg']);
  assert.equal(metadata.trainerActionArt.tweeg, '/img/knights/tweeg-sproutmend-action-v1.webp');
  assert.deepEqual(stored, copy);
});

test('after an intentional edit, honors the stored version and omits its bundled default', () => {
  const custom = { id: 'tweeg', name: 'Edited Tweeg', cardArtUrl: '/custom/tweeg.webp' };
  const fallback = missingStarterTrainers([custom]);
  assert.equal(fallback.some(t => t.id === 'tweeg'), false);
  assert.equal(fallback.find(t => t.id === 'glacia').activeAbility.name, 'Snowflake Seal');
  fallback[0].name = 'mutated';
  assert.equal(missingStarterTrainers([custom])[0].name, 'Glacia');
  assert.equal(buildMetadata([custom]).trainers[0].name, 'Edited Tweeg');
});

test('the editor can validate a deck with a bundled starter without writing that trainer', () => {
  const { validateEditorBundle } = require('./index')._private;
  const stored = [];
  const next = {
    cards: [], moves: [], liveElements: [{ element: 'ICE', active: true }],
    decks: [{ id: 'ice-starter', name: 'Ice Starter', recommendedTrainerId: 'glacia',
      elements: ['ICE'], active: true, cardIds: [] }],
    trainers: [...stored, ...missingStarterTrainers(stored)]
  };
  assert.doesNotThrow(() => validateEditorBundle(next));
  assert.deepEqual(stored, []);
});
