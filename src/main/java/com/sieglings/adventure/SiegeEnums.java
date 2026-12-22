package com.sieglings.adventure;

/**
 * Shared enums for the Siege roguelike mode. Kept as package-private top-level
 * types in one file to avoid sprawl; all Siege classes live in this package.
 */

/** Which team a combatant fights for. */
enum Side { PLAYER, ENEMY }

/**
 * What a card / enemy ability does when resolved. Each value is the Siege
 * translation of a battle-table effect key (see {@code AbilityEffectKeys} and
 * the Siege column in {@code ABILITY_EFFECT_KEYS.md}) — a card should do the
 * same thing here that its text promises on the board.
 */
enum Effect {
    DAMAGE,       // damage       — deal value damage (through shield first)
    HEAL,         // heal         — restore value HP up to max
    SHIELD,       // shield       — temporary shield HP, gone at the start of your next turn
    MAX_HP_BOOST, // health_boost — raise max HP for the battle and heal the same amount
    BUFF_ATK,     // damage_boost — grant target +value flat attack for a few rounds (AbilitySpec#durationRounds)
    BUFF_SPD,     // speed_boost  — grant target +value speed for a few rounds (AbilitySpec#durationRounds)
    SLOW,         // slow/speed_zero — apply the Slow status
    STUN,         // freeze       — the target skips its next action
    DRAW,         // draw         — pull value cards into the hand
    GAIN_AP,      // energy_boost — AP is Siege's energy, so the turn gets value more of it
    EXECUTE,      // destroy      — defeat the target outright (capped against elites/bosses)
    SWAP,         // move_link    — move to a new notch: swap positions with another Siegeling
    EVOLVE        // evolution card: transform the owner into its next stage (this battle)
}

/**
 * Elemental status effects. Elements have no rock-paper-scissors weakness
 * chart — they only carry these statuses, applied by chance written on cards.
 * Identity is shared with battle-table {@code ElementalAfflictionCatalog};
 * timing/numbers stay Siege-specific.
 */
enum StatusKind {
    // Each does the same thing to a Siegeling and to a foe, and owns one territory.
    BURN,       // Fire:     damage over time — 1 at the end of each round
    SLOW,       // Ice:      speed — −2 Speed for 2 rounds; reapply freezes (Stun)
    STUN,       // Freeze:   actions — skip the next one
    LEECH,      // Earth:    lifesteal — the attacker heals for the HP damage dealt
    SHOCK,      // Electric: acting — takes 2 damage when it next acts, then clears
    DISORIENT,  // Wind:     targeting — next single-target action hits a random target
    POISON,     // Poison:   healing — the next heal is absorbed and cures it
    SOAK,       // Water:    damage taken — +1 from every hit
    RUST,       // Metal:    Shield — cannot gain Shield
    CURSE,      // Shadow:   Advantage — its Advantage riders do not fire
    INSIGHT,    // Psychic:  inflicting — its next action applies no statuses
    BLIND,      // Light:    ability values — outgoing values −1
    WITHER      // Undead:   max HP — −2 max HP at its turn open, then clears
}

/** Who a card / enemy ability can be aimed at. */
enum TargetKind {
    ENEMY_SINGLE,
    ALL_ENEMIES,
    ALLY_SINGLE,
    ALLY_ALL,
    SELF
}

/** Map node categories for a Siege run. */
enum NodeType { BATTLE, ELITE, REST, TREASURE, BROKER, SMITH, CARAVAN, EVENT, RIFT, TABLE, BOSS }

/**
 * A SiegeKnight's run-long leadership passive — every knight grants a different
 * one instead of the same +shield. SHIELD/ATTACK/SPEED apply at the start of
 * each battle; HEALTH raises every Siegeling's max HP for the whole run; LOOT
 * boosts gold earned from spoils and caches.
 */
enum KnightPassive { SHIELD, ATTACK, SPEED, HEALTH, LOOT, MARSHAL }

/**
 * How a run plays out: a fixed 3-boss expedition, score-chasing endless loops, or
 * BATTLEGROUNDS — the secondary "extraction" mode fought with a squad of banked
 * veterans for greater rewards (higher difficulty, gold/score multipliers).
 */
enum RunMode { STANDARD, ENDLESS, BATTLEGROUNDS }

/**
 * Which account save a run occupies. Every mode gets its own slot so a player can
 * hold an expedition, an Endless run and a Battlegrounds march at the same time —
 * a single account checkpoint meant starting one mode silently threw another away.
 * Endless runs started before it had a slot of its own sit in the EXPEDITION
 * pointer; {@link #legacyOf} names that so ending one clears it too.
 */
enum RunSlot {
    EXPEDITION("siege", "Siege Expedition"),
    BATTLEGROUNDS("bg", "Battlegrounds"),
    ENDLESS("endless", "Endless Siege"),
    /** The weekly seeded Endless run: its own save, so it never displaces a player's own Endless run. */
    CHALLENGE("weekly", "Weekly Challenge");

    private final String suffix;
    private final String label;

    RunSlot(String suffix, String label) {
        this.suffix = suffix;
        this.label = label;
    }

    String suffix() { return suffix; }
    String label() { return label; }

    static RunSlot of(RunMode mode) {
        if (mode == RunMode.BATTLEGROUNDS) return BATTLEGROUNDS;
        return mode == RunMode.ENDLESS ? ENDLESS : EXPEDITION;
    }

    /** A weekly challenge run is Endless by mode but keeps its own save. */
    static RunSlot of(SiegeRun run) {
        return run.getChallengeWeek() != null ? CHALLENGE : of(run.getMode());
    }

    /** The slot an older build saved this mode's runs in, when that differs from {@link #of}. */
    static RunSlot legacyOf(RunMode mode) {
        return mode == RunMode.ENDLESS ? EXPEDITION : null;
    }
}

/** Battle turn phase driving what the client may submit. */
enum BattlePhase { PLAYER_INPUT, ENEMY_RESOLVING, WON, LOST }

/** Overall run lifecycle state. */
enum RunStatus { ACTIVE, WON, LOST }
