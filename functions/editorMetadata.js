'use strict';

const EFFECT_TYPES = [
  {
    key: 'damage',
    label: 'Damage',
    description: 'Deals damage to the resolved target or targets.',
    targetHints: ['SINGLE_ENEMY', 'RANDOM_ENEMY', 'ROW_ENEMIES', 'SPREAD_ROW', 'SPREAD_ALL', 'ROW_SELECT_ENEMIES', 'ALL_ENEMIES', 'ENEMY_PLAYER']
  },
  {
    key: 'chain_damage',
    label: 'Chain Damage',
    description: 'Damages the picked target and every Siegeling directly linked to it by an active notch link.',
    targetHints: ['SINGLE_ENEMY', 'ROW_SELECT_ENEMIES', 'ALL_ENEMIES']
  },
  {
    key: 'player_damage',
    label: 'Player Damage',
    description: 'Deals direct damage to the opposing player.',
    targetHints: ['ENEMY_PLAYER']
  },
  {
    key: 'draw',
    label: 'Draw',
    description: "Draws cards from the user's deck equal to the effect value.",
    targetHints: ['SELF']
  },
  {
    key: 'heal',
    label: 'Heal',
    description: "Restores health up to the target's max health.",
    targetHints: ['SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES', 'SELF']
  },
  {
    key: 'overheal',
    label: 'Overheal',
    description: 'Heals the target; healing past full permanently raises its max health by the overflow.',
    targetHints: ['SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES', 'SELF']
  },
  {
    key: 'drain',
    label: 'Drain',
    description: 'Deals damage, then heals the attacker for the HP it actually removed.',
    targetHints: ['SINGLE_ENEMY', 'RANDOM_ENEMY', 'ROW_ENEMIES', 'ROW_SELECT_ENEMIES', 'ALL_ENEMIES']
  },
  {
    key: 'shield',
    label: 'Shield',
    description: 'Grants temporary shield health that absorbs damage before HP.',
    targetHints: ['SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES', 'SELF']
  },
  {
    key: 'freeze',
    label: 'Freeze',
    description: 'Applies the freeze status.',
    targetHints: ['SINGLE_ENEMY', 'ROW_ENEMIES', 'ROW_SELECT_ENEMIES', 'ALL_ENEMIES']
  },
  {
    key: 'speed_zero',
    label: 'Speed Zero',
    description: 'Sets effective Speed to 0 for the turn.',
    targetHints: ['SINGLE_ENEMY', 'ROW_ENEMIES', 'ROW_SELECT_ENEMIES', 'ALL_ENEMIES']
  },
  {
    key: 'slow',
    label: 'Slow',
    description: "Reduces the resolved target's Speed by the effect value for the turn.",
    targetHints: ['SINGLE_ENEMY', 'ROW_ENEMIES', 'ROW_SELECT_ENEMIES', 'ALL_ENEMIES']
  },
  {
    key: 'damage_boost',
    label: 'Damage Boost',
    description: 'Adds temporary attack damage.',
    targetHints: ['SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES', 'PASSIVE']
  },
  {
    key: 'health_boost',
    label: 'Max Health Boost',
    description: 'Permanently raises current and max health.',
    targetHints: ['SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES', 'PASSIVE']
  },
  {
    key: 'connected_allies_damage_boost',
    label: 'Connected Allies Damage Boost',
    description: 'Buffs every allied Siegeling connected to the source card through active links.',
    targetHints: ['SELF']
  },
  {
    key: 'connected_allies_health_boost',
    label: 'Connected Allies Health Boost',
    description: 'Gives directly linked allied Siegelings extra max health.',
    targetHints: ['SELF']
  },
  {
    key: 'connected_allies_heal',
    label: 'Connected Allies Heal',
    description: 'Restores current health on directly linked allied Siegelings without raising max health.',
    targetHints: ['SELF']
  },
  {
    key: 'connected_allies_shield',
    label: 'Connected Allies Shield',
    description: 'Grants temporary shield health to directly linked allied Siegelings.',
    targetHints: ['SELF']
  },
  {
    key: 'speed_boost',
    label: 'Speed Boost',
    description: 'Adds temporary speed.',
    targetHints: ['SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES', 'PASSIVE']
  },
  {
    key: 'energy_boost',
    label: 'Energy Boost',
    description: 'Generates energy with no notch link or socket needed. Pick the energy type, or leave it on Card element to generate the element of whichever card the ability names — the targeted card when it points at one, otherwise the card carrying it. Passive pays out every turn the card is on the board; an action overcharges the owner until the battle phase begins.',
    targetHints: ['PASSIVE', 'SELF', 'SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ALLIES']
  },
  {
    key: 'connected_allies_slow',
    label: 'Connected Allies Slow',
    description: "Reduces directly linked allied Siegelings' Speed by the effect value for the turn.",
    targetHints: ['SELF']
  },
  {
    key: 'connected_allies_speed_boost',
    label: 'Connected Allies Speed Boost',
    description: 'Gives connected allied Siegelings extra speed.',
    targetHints: ['SELF']
  },
  {
    key: 'destroy',
    label: 'Destroy',
    description: 'Defeats the resolved target immediately.',
    targetHints: ['SINGLE_ENEMY', 'ROW_SELECT_ENEMIES']
  },
  {
    key: 'move_link',
    label: 'Move Link',
    description: 'Moves the source card to an open linked point.',
    targetHints: ['SELF']
  }
];

const TARGET_RULES = {
  SINGLE_ENEMY: {
    requiresRow: false,
    fixedTargetCount: 1,
    helperText: 'Pick one enemy.'
  },
  ALL_ENEMIES: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Hits every enemy, so no extra target fields are needed.'
  },
  RANDOM_ENEMY: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Randomly picks one enemy.'
  },
  ROW_ENEMIES: {
    requiresRow: true,
    fixedTargetCount: 0,
    helperText: 'Choose which enemy row the ability hits.'
  },
  SPREAD_ROW: {
    requiresRow: true,
    fixedTargetCount: 0,
    helperText: 'Splits total damage among enemies in the chosen row.'
  },
  SPREAD_ALL: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Splits total damage among all enemies.'
  },
  SINGLE_ALLY: {
    requiresRow: false,
    fixedTargetCount: 1,
    helperText: 'Pick one ally.'
  },
  ALL_ALLIES: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Affects every ally, so no target count is needed.'
  },
  ROW_ALLIES: {
    requiresRow: true,
    fixedTargetCount: 0,
    helperText: 'Choose which allied row the ability affects.'
  },
  ROW_SELECT_ENEMIES: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Player selects which enemy row to hit at battle time. No pre-set row needed.'
  },
  ROW_SELECT_ALLIES: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Player selects which allied row to affect at battle time. No pre-set row needed.'
  },
  ENEMY_PLAYER: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Targets the opposing player directly.'
  },
  SELF: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'The card affects itself.'
  },
  PASSIVE: {
    requiresRow: false,
    fixedTargetCount: 0,
    helperText: 'Always active with no manual targeting.'
  }
};

const { guestKnightId, starterKnightIds, trainerActionArt, missingStarterTrainers } = require('./dashboardStarters');

function buildMetadata(trainers) {
  const bundledStarterTrainers = missingStarterTrainers(trainers);
  const trainerOptions = [...(Array.isArray(trainers) ? trainers : []), ...bundledStarterTrainers];
  return {
    guestKnightId, starterKnightIds, trainerActionArt, bundledStarterTrainers,
    elements: ['FIRE', 'EARTH', 'WIND', 'ICE', 'WATER', 'ELECTRIC', 'METAL', 'POISON', 'PSYCHIC', 'LIGHT', 'SHADOW', 'UNDEAD', 'NEUTRAL'],
    cardTypes: ['SIEGLING', 'SPELL', 'TRAP'],
    rarities: ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'],
    rows: ['BACK', 'MIDDLE', 'FRONT'],
    targetTypes: ['SINGLE_ENEMY', 'RANDOM_ENEMY', 'ALL_ENEMIES', 'ROW_ENEMIES', 'SPREAD_ROW', 'SPREAD_ALL', 'SINGLE_ALLY', 'ALL_ALLIES', 'ROW_ALLIES', 'ROW_SELECT_ENEMIES', 'ROW_SELECT_ALLIES', 'ENEMY_PLAYER', 'SELF', 'PASSIVE'],
    notchDirections: ['TOP', 'TOP_RIGHT', 'RIGHT', 'BOTTOM_RIGHT', 'BOTTOM', 'BOTTOM_LEFT', 'LEFT', 'TOP_LEFT'],
    reactions: ['MIST'],
    trainers: trainerOptions.map((trainer) => ({
      id: String(trainer?.id || '').trim(),
      name: String(trainer?.name || '').trim(),
      element: trainer?.element || null,
      rarity: trainer?.rarity || null,
      tier: trainer?.tier || 'SiegeKnight',
      active: trainer?.active !== false,
      oncePerGame: Boolean(trainer?.oncePerGame)
    })),
    deckRules: {
      minDeckSize: 30,
      maxCopies: 3,
      recommendedPresetSize: 40
    },
    effectTypes: EFFECT_TYPES,
    targetRules: TARGET_RULES,
    moveCategories: ['STANDARD', 'SPECIALITY', 'UTILITY']
  };
}

module.exports = {
  buildMetadata
};
