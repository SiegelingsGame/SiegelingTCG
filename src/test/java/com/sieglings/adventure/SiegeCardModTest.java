package com.sieglings.adventure;

import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The 23 named card upgrades ({@link CardMod}): each one changes what its card does in
 * battle, and the fit rules keep each one off the cards it would do nothing for (or loop on).
 */
class SiegeCardModTest {

    private final SiegeCombatEngine engine = new SiegeCombatEngine();

    private static final class Fixture {
        SiegeRun run;
        SiegeBattle battle;
        Combatant ally;
        Combatant foe;
        Combatant foe2;
        Combatant foe3;
    }

    private Fixture fixture() {
        Fixture f = new Fixture();
        f.run = new SiegeRun("mod-test");
        f.battle = new SiegeBattle(NodeType.BATTLE);
        f.battle.setRoundNumber(1);
        f.battle.setPhase(BattlePhase.PLAYER_INPUT);
        f.battle.setActionPoints(5);
        f.ally = new Combatant("ally-1", "Cacty", Element.EARTH, Side.PLAYER, 60, 10, null);
        f.ally.setPosition(0);
        f.foe = new Combatant("foe-1", "Husk A", Element.FIRE, Side.ENEMY, 40, 7, null);
        f.foe2 = new Combatant("foe-2", "Husk B", Element.FIRE, Side.ENEMY, 40, 7, null);
        f.foe3 = new Combatant("foe-3", "Husk C", Element.FIRE, Side.ENEMY, 40, 7, null);
        f.battle.getCombatants().addAll(List.of(f.ally, f.foe, f.foe2, f.foe3));
        f.run.setBattle(f.battle);
        return f;
    }

    private static AbilitySpec hit(int value, TargetKind target, int cost) {
        return new AbilitySpec("hit", "Strike", Element.EARTH, Effect.DAMAGE, value, target, cost, "Hit.");
    }

    private static AbilitySpec mod(AbilitySpec spec, CardMod... mods) {
        AbilitySpec out = spec;
        for (CardMod m : mods) out = CardMod.apply(out, CardMod.KIND_PREFIX + m.name(), out.name());
        return out;
    }

    private void apply(Fixture f, Combatant attacker, AbilitySpec spec, List<Combatant> targets) {
        invoke("applyEffect", new Class<?>[]{SiegeBattle.class, Combatant.class, AbilitySpec.class, List.class,
                Random.class}, f.battle, attacker, spec, targets, new Random(7));
    }

    private Object invoke(String name, Class<?>[] types, Object... args) {
        try {
            Method m = SiegeCombatEngine.class.getDeclaredMethod(name, types);
            m.setAccessible(true);
            return m.invoke(engine, args);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private SiegeCard inHand(Fixture f, String id, AbilitySpec spec) {
        SiegeCard card = new SiegeCard(id, f.ally.getId(), spec);
        f.battle.getHand().add(card);
        return card;
    }

    private void play(Fixture f, SiegeCard card, Combatant target) {
        SiegeCombatEngine.PlayResult r = engine.playCard(f.run, card.getInstanceId(),
                target == null ? null : target.getId(), new Random(3));
        assertTrue(r.ok, "the card must play");
    }

    // ---- targeting -----------------------------------------------------------

    @Test
    void splinterHitsEveryFoeAtHalfPowerRoundedUp() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(5, TargetKind.ENEMY_SINGLE, 1), CardMod.SPLINTER);
        assertEquals(TargetKind.ALL_ENEMIES, spec.target(), "Splinter re-aims the card at every foe");
        apply(f, f.ally, spec, f.battle.living(Side.ENEMY));
        assertEquals(37, f.foe.getHp());
        assertEquals(37, f.foe2.getHp());
        assertEquals(37, f.foe3.getHp());
    }

    @Test
    void cleaveSplashesTheFoeBesideTheTargetForHalf() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(6, TargetKind.ENEMY_SINGLE, 1), CardMod.CLEAVE);
        apply(f, f.ally, spec, List.of(f.foe2));
        assertEquals(34, f.foe2.getHp());
        assertEquals(37, f.foe3.getHp(), "the next foe along takes half");
        assertEquals(40, f.foe.getHp());
    }

    @Test
    void sweepSpreadsAOneAllySupportCardAcrossTheWarbandAtHalf() {
        Fixture f = fixture();
        Combatant friend = new Combatant("ally-2", "Pebble", Element.WATER, Side.PLAYER, 60, 8, null);
        f.battle.getCombatants().add(friend);
        f.ally.setHp(30);
        friend.setHp(30);
        AbilitySpec heal = new AbilitySpec("mend", "Mend", Element.WATER, Effect.HEAL, 8,
                TargetKind.ALLY_SINGLE, 1, "Heal.");
        AbilitySpec spec = mod(heal, CardMod.SWEEP);
        assertEquals(TargetKind.ALLY_ALL, spec.target());
        apply(f, f.ally, spec, f.battle.living(Side.PLAYER));
        assertEquals(34, f.ally.getHp());
        assertEquals(34, friend.getHp());
    }

    @Test
    void convergenceHitsOneFoeTimesTheFoesStanding() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(3, TargetKind.ALL_ENEMIES, 1), CardMod.CONVERGENCE);
        assertEquals(TargetKind.ENEMY_SINGLE, spec.target());
        apply(f, f.ally, spec, List.of(f.foe));
        assertEquals(31, f.foe.getHp(), "3 power x 3 foes");
        assertEquals(40, f.foe2.getHp());
    }

    @Test
    void ricochetSendsOverkillToAnotherFoe() {
        Fixture f = fixture();
        f.foe.setHp(2);
        f.foe3.setHp(0);
        AbilitySpec spec = mod(hit(6, TargetKind.ENEMY_SINGLE, 1), CardMod.RICOCHET);
        apply(f, f.ally, spec, List.of(f.foe));
        assertFalse(f.foe.isAlive());
        assertEquals(36, f.foe2.getHp(), "the 4 left over jump to the only other foe");
    }

    // ---- power ---------------------------------------------------------------

    @Test
    void potentRaisesStatusChance() {
        AbilitySpec base = new AbilitySpec("hit", "Strike", Element.FIRE, Effect.DAMAGE, 3,
                TargetKind.ENEMY_SINGLE, 1, "Hit.", StatusKind.BURN, 30, AmpRider.NONE, 0, 0);
        assertEquals(50, CardMod.statusChance(mod(base, CardMod.POTENT)));
        assertEquals(30, CardMod.statusChance(base));
    }

    @Test
    void twinStrikeHitsTwiceAtSeventyPercent() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(10, TargetKind.ENEMY_SINGLE, 1), CardMod.TWIN_STRIKE);
        apply(f, f.ally, spec, List.of(f.foe));
        assertEquals(26, f.foe.getHp(), "two hits of 7");
        long hits = f.battle.getEvents().stream().filter(e -> "hit".equals(e.get("type"))).count();
        assertEquals(2, hits);
    }

    @Test
    void breachGoesPastShield() {
        Fixture f = fixture();
        f.foe.setShield(5);
        apply(f, f.ally, mod(hit(4, TargetKind.ENEMY_SINGLE, 1), CardMod.BREACH), List.of(f.foe));
        assertEquals(36, f.foe.getHp());
        assertEquals(5, f.foe.getShield(), "the shield is left standing");
    }

    @Test
    void coupDeGraceDoublesAgainstAWoundedFoe() {
        Fixture f = fixture();
        f.foe.setHp(15);
        f.foe2.setHp(30);
        AbilitySpec spec = mod(hit(4, TargetKind.ENEMY_SINGLE, 1), CardMod.COUP_DE_GRACE);
        apply(f, f.ally, spec, List.of(f.foe));
        apply(f, f.ally, spec, List.of(f.foe2));
        assertEquals(7, f.foe.getHp(), "under half HP: 8 damage");
        assertEquals(26, f.foe2.getHp(), "above half HP: 4 damage");
    }

    @Test
    void crescendoGrowsEachTimeTheCardIsPlayed() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(3, TargetKind.ENEMY_SINGLE, 1), CardMod.CRESCENDO, CardMod.KEEPSAKE);
        SiegeCard card = inHand(f, "c1", spec);
        play(f, card, f.foe);
        play(f, card, f.foe);
        play(f, card, f.foe);
        assertEquals(40 - 3 - 4 - 5, f.foe.getHp());
    }

    @Test
    void vanguardDoublesOnlyTheFirstCardOfTheTurn() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(4, TargetKind.ENEMY_SINGLE, 1), CardMod.VANGUARD);
        SiegeCard first = inHand(f, "c1", spec);
        SiegeCard second = inHand(f, "c2", spec);
        play(f, first, f.foe);
        assertEquals(32, f.foe.getHp());
        play(f, second, f.foe);
        assertEquals(28, f.foe.getHp());
    }

    // ---- elements --------------------------------------------------------------

    @Test
    void infuseAddsASecondStatus() {
        Fixture f = fixture();
        AbilitySpec base = new AbilitySpec("hit", "Strike", Element.FIRE, Effect.DAMAGE, 3,
                TargetKind.ENEMY_SINGLE, 1, "Hit.", StatusKind.BURN, 100, AmpRider.NONE, 0, 0);
        AbilitySpec spec = CardMod.apply(base, "MOD_INFUSE_SOAK", base.name());
        assertEquals(StatusKind.SOAK, spec.infuse());
        assertEquals(100, CardMod.infuseChance(spec));
        apply(f, f.ally, spec, List.of(f.foe));
        assertTrue(f.foe.has(StatusKind.BURN));
        assertTrue(f.foe.has(StatusKind.SOAK));
    }

    @Test
    void lingeringStatusesLastOneMoreRound() {
        Fixture f = fixture();
        AbilitySpec slow = new AbilitySpec("chill", "Chill", Element.ICE, Effect.SLOW, 0,
                TargetKind.ENEMY_SINGLE, 1, "Slow.");
        SiegeCard plain = inHand(f, "c1", slow);
        SiegeCard lingering = inHand(f, "c2", mod(slow, CardMod.LINGERING));
        play(f, plain, f.foe);
        play(f, lingering, f.foe2);
        assertEquals(f.foe.getStatuses().get(StatusKind.SLOW) + 1, f.foe2.getStatuses().get(StatusKind.SLOW));
    }

    @Test
    void kinshipAddsOnePerAllyOfTheCardsElement() {
        Fixture f = fixture();
        f.battle.getCombatants().add(new Combatant("ally-2", "Pebble", Element.EARTH, Side.PLAYER, 60, 8, null));
        f.battle.getCombatants().add(new Combatant("ally-3", "Drip", Element.WATER, Side.PLAYER, 60, 8, null));
        apply(f, f.ally, mod(hit(3, TargetKind.ENEMY_SINGLE, 1), CardMod.KINSHIP), List.of(f.foe));
        assertEquals(36, f.foe.getHp(), "one other Earth ally: +1");
    }

    // ---- tempo / AP ----------------------------------------------------------

    @Test
    void surgeRefundsOneAp() {
        Fixture f = fixture();
        play(f, inHand(f, "c1", mod(hit(3, TargetKind.ENEMY_SINGLE, 2), CardMod.SURGE)), f.foe);
        assertEquals(4, f.battle.getActionPoints());
    }

    @Test
    void overdriveSpendsASpareApToDoubleTheCard() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(4, TargetKind.ENEMY_SINGLE, 1), CardMod.OVERDRIVE);
        play(f, inHand(f, "c1", spec), f.foe);
        assertEquals(32, f.foe.getHp());
        assertEquals(3, f.battle.getActionPoints());
        f.battle.setActionPoints(1);
        f.battle.getHand().add(new SiegeCard("filler", f.ally.getId(), hit(1, TargetKind.ENEMY_SINGLE, 0)));
        play(f, inHand(f, "c2", spec), f.foe);
        assertEquals(28, f.foe.getHp(), "without a spare AP it plays at normal power");
    }

    @Test
    void swiftGivesItsSiegelingSpeed() {
        Fixture f = fixture();
        int before = f.ally.effectiveSpeed();
        play(f, inHand(f, "c1", mod(hit(1, TargetKind.ENEMY_SINGLE, 1), CardMod.SWIFT)), f.foe);
        assertEquals(before + SiegeTuning.MOD_SWIFT_SPEED, f.ally.effectiveSpeed());
    }

    // ---- card flow -------------------------------------------------------------

    @Test
    void keepsakeReturnsToHandButNeverForFree() {
        Fixture f = fixture();
        SiegeCard paid = inHand(f, "c1", mod(hit(1, TargetKind.ENEMY_SINGLE, 1), CardMod.KEEPSAKE));
        play(f, paid, f.foe);
        assertTrue(f.battle.getHand().contains(paid));

        AbilitySpec cheap = mod(hit(1, TargetKind.ENEMY_SINGLE, 1), CardMod.KEEPSAKE, CardMod.SURGE);
        SiegeCard refunded = inHand(f, "c2", cheap);
        play(f, refunded, f.foe);
        assertFalse(f.battle.getHand().contains(refunded), "a Keepsake that cost nothing net is discarded");
        assertTrue(f.battle.getDiscard().contains(refunded));
        assertFalse(CardMod.KEEPSAKE.fits(hit(1, TargetKind.ENEMY_SINGLE, 0)), "never on a free card");
    }

    @Test
    void sparkDrawsACard() {
        Fixture f = fixture();
        SiegeCard waiting = new SiegeCard("deck-1", f.ally.getId(), hit(1, TargetKind.ENEMY_SINGLE, 1));
        f.battle.getDeck().add(waiting);
        play(f, inHand(f, "c1", mod(hit(1, TargetKind.ENEMY_SINGLE, 1), CardMod.SPARK)), f.foe);
        assertTrue(f.battle.getHand().contains(waiting));
    }

    @Test
    void recallPutsTheCardBackOnTopOfTheDeck() {
        Fixture f = fixture();
        f.battle.getDeck().add(new SiegeCard("deck-1", f.ally.getId(), hit(1, TargetKind.ENEMY_SINGLE, 1)));
        SiegeCard card = inHand(f, "c1", mod(hit(1, TargetKind.ENEMY_SINGLE, 1), CardMod.RECALL));
        play(f, card, f.foe);
        List<SiegeCard> deck = f.battle.getDeck();
        assertSame(card, deck.get(deck.size() - 1), "the end of the deck list is the next draw");
        assertFalse(f.battle.getDiscard().contains(card));
    }

    // ---- support / boons -------------------------------------------------------

    @Test
    void bulwarkShieldsForHalfTheDamageDealt() {
        Fixture f = fixture();
        apply(f, f.ally, mod(hit(6, TargetKind.ENEMY_SINGLE, 1), CardMod.BULWARK), List.of(f.foe));
        assertEquals(3, f.ally.getShield());
    }

    @Test
    void cleanseRemovesABadStatusFromTheHealed() {
        Fixture f = fixture();
        f.ally.setHp(30);
        f.ally.applyStatus(StatusKind.BURN, 3);
        AbilitySpec heal = new AbilitySpec("mend", "Mend", Element.WATER, Effect.HEAL, 5,
                TargetKind.ALLY_SINGLE, 1, "Heal.");
        apply(f, f.ally, mod(heal, CardMod.CLEANSE), List.of(f.ally));
        assertEquals(35, f.ally.getHp());
        assertFalse(f.ally.has(StatusKind.BURN));
    }

    @Test
    void talismanAddsMaxHpForEachCopyInTheDeck() {
        Fixture f = fixture();
        AbilitySpec spec = mod(hit(1, TargetKind.ENEMY_SINGLE, 1), CardMod.TALISMAN);
        f.run.getDeckTemplates().add(new SiegeCard("t1", f.ally.getId(), spec));
        f.run.getDeckTemplates().add(new SiegeCard("t2", f.ally.getId(), spec));
        int before = f.ally.getMaxHp();
        invoke("applyTalismans", new Class<?>[]{SiegeRun.class, SiegeBattle.class}, f.run, f.battle);
        assertEquals(before + 2 * SiegeTuning.MOD_TALISMAN_HP, f.ally.getMaxHp());
    }

    // ---- fit rules and faces ---------------------------------------------------

    @Test
    void fitRulesKeepModsWhereTheyDoSomething() {
        AbilitySpec single = hit(3, TargetKind.ENEMY_SINGLE, 1);
        AbilitySpec all = hit(3, TargetKind.ALL_ENEMIES, 1);
        assertTrue(CardMod.SPLINTER.fits(single));
        assertFalse(CardMod.SPLINTER.fits(all));
        assertTrue(CardMod.CONVERGENCE.fits(all));
        assertFalse(CardMod.CONVERGENCE.fits(single));
        AbilitySpec splintered = mod(single, CardMod.SPLINTER);
        assertFalse(CardMod.CLEAVE.fits(splintered), "one targeting upgrade per card");
        AbilitySpec full = mod(single, CardMod.BREACH, CardMod.RICOCHET, CardMod.SWIFT);
        assertTrue(CardMod.fitting(full).isEmpty(), "three upgrades is the most a card holds");
        AbilitySpec gainAp = new AbilitySpec("rally", "Rally", Element.LIGHT, Effect.GAIN_AP, 2,
                TargetKind.SELF, 1, "AP.");
        assertFalse(CardMod.SURGE.fits(gainAp));
        assertFalse(CardMod.KEEPSAKE.fits(gainAp));
    }

    @Test
    void everyModHasANameIconRarityAndSentence() {
        AbilitySpec base = hit(3, TargetKind.ENEMY_SINGLE, 1);
        assertEquals(23, CardMod.values().length);
        for (CardMod m : CardMod.values()) {
            assertFalse(m.displayName().isBlank());
            assertFalse(m.icon().isBlank());
            assertFalse(m.shortText().isBlank());
            assertFalse(CardMod.describe(base, CardMod.KIND_PREFIX + m.name()).isBlank(), m.name());
        }
        assertEquals(CardMod.Rarity.RARE, CardMod.KEEPSAKE.rarity());
        assertEquals(CardMod.Rarity.RARE, CardMod.OVERDRIVE.rarity());
        assertEquals(CardMod.Rarity.RARE, CardMod.CONVERGENCE.rarity());
        List<Map<String, Object>> faces = CardMod.describeAll(mod(base, CardMod.BREACH));
        assertEquals("Breach", faces.getFirst().get("name"));
        assertNotNull(faces.getFirst().get("icon"));
    }

    @Test
    void rarePicksTurnUpLessOftenThanCommonOnes() {
        List<CardMod> pool = List.of(CardMod.KEEPSAKE, CardMod.BREACH);
        Random rng = new Random(11);
        int rare = 0;
        for (int i = 0; i < 7000; i++) if (CardMod.weightedPick(pool, rng) == CardMod.KEEPSAKE) rare++;
        assertTrue(rare > 700 && rare < 1300, "about 1 in 7: " + rare);
        assertEquals(null, CardMod.weightedPick(new ArrayList<>(), rng));
    }
}
