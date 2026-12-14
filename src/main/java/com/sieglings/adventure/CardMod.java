package com.sieglings.adventure;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.Set;

/**
 * A named upgrade a card can carry on top of its numbers — a new way to play
 * the card rather than a bigger one. Picked from the level-up amplification
 * and, sometimes, the victory Upgrade spoil; stored on {@link AbilitySpec#mods()}
 * so it rides the deck templates and the run checkpoint. All rules resolve in
 * {@link SiegeCombatEngine}; this enum only says what each one is, how rare it
 * is and which cards it fits.
 *
 * <p>Siege has no board rows, so the two row upgrades from the design list are
 * read against what Siege does have: Cleave splashes the foe standing beside the
 * target in the foe line, and Sweep spreads a one-ally support card across the
 * whole warband.
 */
enum CardMod {
    // ---- targeting (a card carries at most one) ----
    SPLINTER("Splinter", "🔱", Rarity.UNCOMMON, true, "All foes · ½ power"),
    CLEAVE("Cleave", "🪓", Rarity.COMMON, true, "Splashes the next foe · ½"),
    SWEEP("Sweep", "🌊", Rarity.UNCOMMON, true, "Whole warband · ½ power"),
    CONVERGENCE("Convergence", "🎯", Rarity.RARE, true, "One foe · ×foes on field"),
    RICOCHET("Ricochet", "↪", Rarity.UNCOMMON, false, "Overkill jumps to a foe"),
    // ---- power ----
    POTENT("Potent", "☠", Rarity.COMMON, false, "+20% status chance"),
    TWIN_STRIKE("Twin Strike", "♊", Rarity.UNCOMMON, false, "Hits twice · 70% each"),
    BREACH("Breach", "🗡", Rarity.COMMON, false, "Ignores Shield"),
    COUP_DE_GRACE("Coup de Grace", "💀", Rarity.COMMON, false, "×2 vs foes under ½ HP"),
    CRESCENDO("Crescendo", "📈", Rarity.COMMON, false, "+1 power per play"),
    VANGUARD("Vanguard", "🚩", Rarity.COMMON, false, "×2 as the turn's 1st card"),
    // ---- elements ----
    INFUSE("Infuse", "🧪", Rarity.UNCOMMON, false, "Adds a second status"),
    LINGERING("Lingering", "⏳", Rarity.COMMON, false, "Statuses +1 round"),
    KINSHIP("Kinship", "🤝", Rarity.COMMON, false, "+1 per same-element ally"),
    // ---- tempo / AP ----
    SURGE("Surge", "🔋", Rarity.UNCOMMON, false, "Refunds 1 AP"),
    OVERDRIVE("Overdrive", "🔥", Rarity.RARE, false, "+1 AP to double it"),
    SWIFT("Swift", "💨", Rarity.COMMON, false, "+2 Speed on play"),
    // ---- card flow ----
    KEEPSAKE("Keepsake", "💎", Rarity.RARE, false, "Returns to hand"),
    SPARK("Spark", "✨", Rarity.UNCOMMON, false, "Draws a card"),
    RECALL("Recall", "🔁", Rarity.UNCOMMON, false, "Back on top of deck"),
    // ---- support / boons ----
    BULWARK("Bulwark", "🛡", Rarity.COMMON, false, "Shield = ½ damage dealt"),
    CLEANSE("Cleanse", "💧", Rarity.COMMON, false, "Removes a bad status"),
    TALISMAN("Talisman", "🧿", Rarity.COMMON, false, "+2 max HP while in deck");

    /** How often a mod turns up in a pick, relative to the others. */
    enum Rarity {
        COMMON(6), UNCOMMON(3), RARE(1);

        final int weight;

        Rarity(int weight) { this.weight = weight; }
    }

    /** Prefix that marks an amplification kind (or reward upgrade kind) as a mod. */
    static final String KIND_PREFIX = "MOD_";

    /** A card holds this many named upgrades at most, so its face stays readable. */
    static final int MAX_PER_CARD = 3;

    /** Statuses Infuse can add: the ones that hurt a foe without locking it down. */
    static final List<StatusKind> INFUSE_POOL = List.of(StatusKind.BURN, StatusKind.SLOW,
            StatusKind.SHOCK, StatusKind.POISON, StatusKind.SOAK, StatusKind.RUST,
            StatusKind.BLIND, StatusKind.WITHER, StatusKind.DISORIENT, StatusKind.CURSE);

    private final String displayName;
    private final String icon;
    private final Rarity rarity;
    private final boolean targeting;
    private final String shortText;

    CardMod(String displayName, String icon, Rarity rarity, boolean targeting, String shortText) {
        this.displayName = displayName;
        this.icon = icon;
        this.rarity = rarity;
        this.targeting = targeting;
        this.shortText = shortText;
    }

    String displayName() { return displayName; }
    String icon() { return icon; }
    Rarity rarity() { return rarity; }
    boolean targeting() { return targeting; }
    /** The few words the card face and the pick chip print. */
    String shortText() { return shortText; }

    // ---- which cards a mod fits -------------------------------------------

    private static boolean scaling(Effect e) {
        return e == Effect.DAMAGE || e == Effect.HEAL || e == Effect.SHIELD || e == Effect.MAX_HP_BOOST;
    }

    private static boolean support(Effect e) {
        return e == Effect.HEAL || e == Effect.SHIELD || e == Effect.MAX_HP_BOOST
                || e == Effect.BUFF_ATK || e == Effect.BUFF_SPD;
    }

    private static boolean inflicts(AbilitySpec s) {
        return (s.status() != null && s.statusChance() > 0) || s.infuse() != null;
    }

    /** Whether this mod does something on this card. Special cards never take one. */
    boolean fits(AbilitySpec s) {
        if (s == null || s.effect() == Effect.EVOLVE || SiegeContentService.isSignature(s)) return false;
        if (s.hasMod(this) || s.mods().size() >= MAX_PER_CARD) return false;
        if (targeting && s.mods().stream().anyMatch(CardMod::targeting)) return false;
        Effect e = s.effect();
        boolean damage = e == Effect.DAMAGE;
        return switch (this) {
            case SPLINTER, CLEAVE -> damage && s.target() == TargetKind.ENEMY_SINGLE;
            case SWEEP -> support(e) && (s.target() == TargetKind.ALLY_SINGLE || s.target() == TargetKind.SELF);
            case CONVERGENCE -> damage && s.target() == TargetKind.ALL_ENEMIES;
            case RICOCHET, TWIN_STRIKE, BREACH, COUP_DE_GRACE, BULWARK -> damage;
            case POTENT -> inflicts(s) && Math.max(s.statusChance(), SiegeTuning.MOD_INFUSE_CHANCE) < 100;
            case INFUSE -> damage && s.infuse() == null;
            case LINGERING -> inflicts(s) || e == Effect.SLOW;
            case CRESCENDO, KINSHIP -> scaling(e);
            case VANGUARD -> damage || e == Effect.HEAL || e == Effect.SHIELD;
            case OVERDRIVE -> scaling(e) || e == Effect.BUFF_ATK || e == Effect.BUFF_SPD;
            // An AP card that refunds, or comes straight back, would loop a turn forever.
            case SURGE, KEEPSAKE -> s.actionCost() >= 1 && e != Effect.GAIN_AP;
            case SPARK -> e != Effect.DRAW;
            case CLEANSE -> e == Effect.HEAL;
            case SWIFT, RECALL, TALISMAN -> true;
        };
    }

    /** Every mod that fits the card. */
    static List<CardMod> fitting(AbilitySpec s) {
        List<CardMod> out = new ArrayList<>();
        for (CardMod m : values()) if (m.fits(s)) out.add(m);
        return out;
    }

    /** One of {@code pool}, weighted by rarity; null when the pool is empty. */
    static CardMod weightedPick(List<CardMod> pool, Random rng) {
        int total = 0;
        for (CardMod m : pool) total += m.rarity.weight;
        if (total <= 0) return null;
        int ticket = rng.nextInt(total);
        for (CardMod m : pool) {
            ticket -= m.rarity.weight;
            if (ticket < 0) return m;
        }
        return pool.get(pool.size() - 1);
    }

    // ---- kinds: how a picked mod travels through an offer -----------------

    /** "MOD_SPLINTER", or "MOD_INFUSE_BURN" — Infuse names its status so a pick applies what was shown. */
    static String kindFor(CardMod mod, AbilitySpec s, Random rng) {
        if (mod != INFUSE) return KIND_PREFIX + mod.name();
        List<StatusKind> pool = new ArrayList<>(INFUSE_POOL);
        pool.remove(s.status());
        return KIND_PREFIX + "INFUSE_" + pool.get(rng.nextInt(pool.size())).name();
    }

    static boolean isModKind(String kind) {
        return kind != null && kind.startsWith(KIND_PREFIX);
    }

    static CardMod fromKind(String kind) {
        if (!isModKind(kind)) return null;
        String rest = kind.substring(KIND_PREFIX.length());
        if (rest.startsWith("INFUSE_")) return INFUSE;
        try {
            return valueOf(rest);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    /** The status an Infuse kind adds, or null. */
    static StatusKind infuseOf(String kind) {
        if (!isModKind(kind) || !kind.startsWith(KIND_PREFIX + "INFUSE_")) return null;
        try {
            return StatusKind.valueOf(kind.substring((KIND_PREFIX + "INFUSE_").length()));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    /**
     * The card with the mod on it. Targeting mods also re-aim the card so every
     * path that reads {@link AbilitySpec#target()} — the hand, the aim tray and
     * the server's own target check — agrees with what the card now does.
     */
    static AbilitySpec apply(AbilitySpec s, String kind, String name) {
        CardMod mod = fromKind(kind);
        if (mod == null) return s;
        TargetKind target = switch (mod) {
            case SPLINTER -> TargetKind.ALL_ENEMIES;
            case SWEEP -> TargetKind.ALLY_ALL;
            case CONVERGENCE -> TargetKind.ENEMY_SINGLE;
            default -> s.target();
        };
        StatusKind infuse = mod == INFUSE ? infuseOf(kind) : s.infuse();
        java.util.EnumSet<CardMod> mods = s.mods().isEmpty()
                ? java.util.EnumSet.noneOf(CardMod.class) : java.util.EnumSet.copyOf(s.mods());
        mods.add(mod);
        return s.with(name, s.value(), target, s.actionCost(), s.rider(), s.riderValue(), mods, infuse);
    }

    /** Status chance as the card actually rolls it (Potent included). */
    static int statusChance(AbilitySpec s) {
        if (s.status() == null || s.statusChance() <= 0) return 0;
        return Math.min(100, s.statusChance() + (s.hasMod(POTENT) ? SiegeTuning.MOD_POTENT_BONUS : 0));
    }

    /** Chance the Infuse status lands: the card's own odds, or a floor when it has none. */
    static int infuseChance(AbilitySpec s) {
        if (s.infuse() == null) return 0;
        int base = Math.max(s.statusChance(), SiegeTuning.MOD_INFUSE_CHANCE);
        return Math.min(100, base + (s.hasMod(POTENT) ? SiegeTuning.MOD_POTENT_BONUS : 0));
    }

    /** The sentence a pick shows: what the card does once it carries the mod. */
    static String describe(AbilitySpec before, String kind) {
        CardMod mod = fromKind(kind);
        if (mod == null) return "";
        String n = before.name();
        return switch (mod) {
            case SPLINTER -> n + " hits every foe at half power instead of one foe.";
            case CLEAVE -> n + " also hits the foe beside its target for half.";
            case SWEEP -> n + " reaches the whole warband at half power.";
            case CONVERGENCE -> n + " hits one foe, multiplied by how many foes are on the field.";
            case RICOCHET -> "Damage past a foe's last HP jumps to another foe.";
            case POTENT -> n + "'s status chance rises by " + SiegeTuning.MOD_POTENT_BONUS + "%.";
            case TWIN_STRIKE -> n + " hits twice, each at " + SiegeTuning.MOD_TWIN_STRIKE_PCT + "% power.";
            case BREACH -> n + "'s damage goes straight past Shield.";
            case COUP_DE_GRACE -> n + " deals double damage to a foe under half HP.";
            case CRESCENDO -> n + " gains +" + SiegeTuning.MOD_CRESCENDO_STEP
                    + " power every time it is played this battle.";
            case VANGUARD -> n + " is twice as strong when it is the first card you play in a turn.";
            case INFUSE -> {
                StatusKind st = infuseOf(kind);
                yield n + " can also inflict " + (st == null ? "a second status" : statusName(st))
                        + " (" + Math.max(before.statusChance(), SiegeTuning.MOD_INFUSE_CHANCE) + "%).";
            }
            case LINGERING -> "Statuses from " + n + " last one more round.";
            case KINSHIP -> n + " gains +1 power for each other ally of its element.";
            case SURGE -> "Playing " + n + " refunds " + SiegeTuning.MOD_SURGE_REFUND + " AP.";
            case OVERDRIVE -> "If you have the AP, " + n + " spends 1 extra to double its power.";
            case SWIFT -> "Playing " + n + " gives its Siegeling +" + SiegeTuning.MOD_SWIFT_SPEED
                    + " Speed for " + SiegeTuning.MOD_SWIFT_ROUNDS + " rounds, so your side acts first more often.";
            case KEEPSAKE -> n + " comes back to your hand after you play it, so you can play it again.";
            case SPARK -> "Playing " + n + " draws you a card.";
            case RECALL -> "After you play " + n + ", it goes back on top of your deck.";
            case BULWARK -> "Its Siegeling gains Shield equal to half the damage " + n + " deals.";
            case CLEANSE -> n + " also removes one bad status from each Siegeling it heals.";
            case TALISMAN -> "Its Siegeling starts every battle with +" + SiegeTuning.MOD_TALISMAN_HP
                    + " max HP while " + n + " is in the deck.";
        };
    }

    /** The chip text of a mod on this card; Infuse names the status it adds. */
    static String shortTextOn(CardMod mod, AbilitySpec s) {
        if (mod == INFUSE && s.infuse() != null) return "+" + statusName(s.infuse()) + " status";
        return mod.shortText();
    }

    static String statusName(StatusKind st) {
        String n = st.name().toLowerCase();
        return Character.toUpperCase(n.charAt(0)) + n.substring(1);
    }

    /** Client-facing list of a card's mods, in a stable order. */
    static List<java.util.Map<String, Object>> describeAll(AbilitySpec s) {
        List<java.util.Map<String, Object>> out = new ArrayList<>();
        for (CardMod m : values()) {
            if (!s.hasMod(m)) continue;
            out.add(face(m, s));
        }
        return out;
    }

    static java.util.Map<String, Object> face(CardMod m, AbilitySpec s) {
        java.util.Map<String, Object> f = new java.util.LinkedHashMap<>();
        f.put("id", m.name());
        f.put("name", m.displayName());
        f.put("icon", m.icon());
        f.put("short", shortTextOn(m, s));
        f.put("rarity", m.rarity().name());
        return f;
    }

    /** Names of a mod set for the save file. */
    static List<String> names(Set<CardMod> mods) {
        List<String> out = new ArrayList<>();
        for (CardMod m : values()) if (mods.contains(m)) out.add(m.name());
        return out;
    }
}
