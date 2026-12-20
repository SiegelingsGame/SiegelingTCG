'use strict';

// Match the bundled Arena definitions in TrainerCatalogService. These are
// display defaults, not live Firestore overrides.
const guestKnightId = 'squire-bob';
const starterKnightIds = ['glacia', 'ser-airek', 'pyla', 'tweeg'];
const trainerActionArt = { tweeg: '/img/knights/tweeg-sproutmend-action-v1.webp' };
const ability = (name, description, effectType, effectValue, targetType, targetCount = 0) => ({
  name, description, effectType, effectValue, effectValueMax: effectValue,
  effectValueMode: 'FIXED', targetType, targetCount, requiredEnergy: 0, passive: targetType === 'PASSIVE'
});
const trainer = (id, name, element, rarity, art, passiveAbility, activeAbility) => ({
  id, name, element, rarity, active: true, oncePerGame: false, holographic: true,
  tier: rarity === 'UNCOMMON' ? 'SiegeSquire' : 'SiegeKnight',
  cardArtMode: 'FULL_CARD', cardArtUrl: '/img/knights/' + art,
  passiveAbility, activeAbility
});
const bundled = [
  trainer('glacia', 'Glacia', 'ICE', 'RARE', 'glacia-full-card.png',
    ability('Frost Mantle', 'All Ice allies gain +2 Shield', 'shield', 2, 'PASSIVE'),
    ability('Snowflake Seal', 'Freeze 1 enemy', 'freeze', 1, 'SINGLE_ENEMY', 1)),
  trainer('ser-airek', 'Ser Airek', 'WIND', 'RARE', 'ser-airek-full-card.png',
    ability('Wind Warden', 'All Wind allies gain +2 max HP', 'health_boost', 2, 'PASSIVE'),
    ability('Aero Sphere', 'Grant a select row of allies +2 Shield', 'shield', 2, 'ROW_SELECT_ALLIES')),
  trainer('pyla', 'Lady Pyla', 'FIRE', 'RARE', 'lady-pyla-full-card.png',
    ability('Heat Shield', 'All Fire allies gain +2 Shield', 'shield', 2, 'PASSIVE'),
    ability('Kindlers Touch', 'Heal A select row of Allies +1', 'heal', 1, 'ROW_SELECT_ALLIES')),
  trainer('tweeg', 'Tweeg', 'EARTH', 'UNCOMMON', 'tweeg-sproutmend-card-v2.png',
    ability('Moss Mantle', 'All Earth allies gain +2 max HP', 'health_boost', 2, 'PASSIVE'),
    ability('Sproutmend', 'Heal 1 ally for 4', 'heal', 4, 'SINGLE_ALLY', 1))
];

function missingStarterTrainers(trainers) {
  const ids = new Set((Array.isArray(trainers) ? trainers : [])
    .map(row => String(row?.id || '').trim().toLowerCase()));
  return bundled.filter(row => !ids.has(row.id)).map(row => structuredClone(row));
}

module.exports = { guestKnightId, starterKnightIds, trainerActionArt, missingStarterTrainers };
