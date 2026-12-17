'use strict';

const { guestKnightId, starterKnightIds, missingStarterTrainers } = require('./dashboardStarters');

const canonicalId = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

const gameplayElements = new Set(['FIRE', 'ICE', 'EARTH', 'WIND', 'WATER', 'ELECTRIC', 'METAL', 'POISON',
  'PSYCHIC', 'UNDEAD', 'LIGHT', 'SHADOW']);

function eligibleKnights(trainers, liveElements) {
  const toggles = new Map((Array.isArray(liveElements) ? liveElements : [])
    .map(row => [String(row?.element || '').trim().toUpperCase(), row?.active !== false])
    .filter(([element]) => gameplayElements.has(element)));
  const rows = Array.isArray(trainers) ? trainers : [];
  const byId = new Map();
  for (const row of [...rows, ...missingStarterTrainers(rows)]) {
    const id = canonicalId(row?.id);
    const element = String(row?.element || 'NEUTRAL').trim().toUpperCase();
    if (element !== 'NEUTRAL' && toggles.size && toggles.get(element) !== true) continue;
    // Cloud Run deliberately retains the bundled starters as active definitions.
    if (!id || id === guestKnightId || (row.active === false && !starterKnightIds.includes(id)) || byId.has(id)) continue;
    byId.set(id, { id, name: String(row.name || id), element });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function validateRoster(ids, trainers, liveElements) {
  const values = Array.isArray(ids) ? ids.map(canonicalId) : [];
  if (!values.length || values.length > 4) throw new Error('Choose one to four starter SiegeKnights.');
  if (values.some(id => !id || id === guestKnightId) || new Set(values).size !== values.length) {
    throw new Error('Choose distinct SiegeKnights. Squire Bob is reserved for guests.');
  }
  const eligible = new Set(eligibleKnights(trainers, liveElements).map(row => row.id));
  if (values.some(id => !eligible.has(id))) throw new Error('Choose published, active SiegeKnights from live elements.');
  return values;
}

function rosterIds(snapshot) {
  return snapshot.exists ? snapshot.get('ids') : [...starterKnightIds];
}

module.exports = { eligibleKnights, validateRoster, rosterIds };
