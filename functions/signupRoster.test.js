'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { eligibleKnights, validateRoster, rosterIds } = require('./signupRoster');

const trainers = [
  { id: 'squire-bob', name: 'Squire Bob', active: true },
  { id: 'aldera', name: 'Aldera', element: 'EARTH', active: true },
  { id: 'inactive', name: 'Inactive', active: false }
];

test('signup settings allow a suggested order of active knights while keeping bundled defaults', () => {
  assert.deepEqual(rosterIds({ exists: false }), ['glacia', 'ser-airek', 'pyla', 'tweeg']);
  assert.deepEqual(eligibleKnights(trainers).map(row => row.id), ['aldera', 'glacia', 'pyla', 'ser-airek', 'tweeg']);
  assert.deepEqual(validateRoster(['ALDERA', 'tweeg'], trainers), ['aldera', 'tweeg']);
  assert.deepEqual(rosterIds({ exists: true, get: key => key === 'ids' ? ['aldera'] : null }), ['aldera']);
});

test('rejects empty, duplicate, guest, inactive, missing and overfilled lineups', () => {
  for (const invalid of [[], ['aldera', 'ALDERA'], ['squire-bob'], ['inactive'], ['missing'],
    ['aldera', 'tweeg', 'pyla', 'ser-airek', 'glacia'], [42], 'tweeg']) {
    assert.throws(() => validateRoster(invalid, trainers));
  }
});

test('only includes trainers whose element is live when the live-elements list is configured', () => {
  const live = [{ element: 'EARTH', active: true }, { element: 'FIRE', active: false }];
  assert.deepEqual(eligibleKnights(trainers, live).map(row => row.id), ['aldera', 'tweeg']);
  assert.throws(() => validateRoster(['pyla'], trainers, live));
});
