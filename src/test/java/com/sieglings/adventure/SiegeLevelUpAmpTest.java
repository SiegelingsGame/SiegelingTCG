package com.sieglings.adventure;

import com.sieglings.model.TrainerCard;
import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A level-up pays a Siegeling three ways: flat max HP, a full heal, and one of
 * three of its own cards amplified by the player's choice. Driven through a real
 * won battle so the offer, the pick and the rewritten deck all go through the
 * paths the client actually hits.
 */
@SpringBootTest
class SiegeLevelUpAmpTest {

    @Autowired
    private SiegeService siegeService;

    @Autowired
    private SiegeContentService content;

    private static final String SWAP_MOVE_ID = "test-move-link";

    private String startRunInBattle() {
        TrainerCard knight = SiegeStarterTestSupport.starterKnight(content);
        List<String> warband = SiegeStarterTestSupport.starterIds(
                content, knight, SiegeStarterTestSupport.freeSelectable(content).getFirst());
        String token = (String) siegeService.newRun(null, knight.getId(), warband, "STANDARD").get("token");
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        siegeService.enterNode(token, run.reachableNodeIds().stream().findFirst().orElseThrow());
        assertNotNull(run.getBattle(), "row 0 is a battle node");
        SiegeStarterTestSupport.shakeOffOpeningTurn(run);
        return token;
    }

    /** Wins the current battle outright and collects the post-battle state. */
    private Map<String, Object> winBattle(String token, SiegeRun run) {
        for (Combatant foe : run.getBattle().getCombatants()) {
            if (foe.getSide() == Side.ENEMY) foe.setHp(0);
        }
        siegeService.endTurn(token);
        return siegeService.continueRun(token, null);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> ampChoice(Map<String, Object> state) {
        return (Map<String, Object>) state.get("ampChoice");
    }

    private static AbilitySpec swapSpec(SiegeRun run) {
        return run.getDeckTemplates().stream().filter(c -> SWAP_MOVE_ID.equals(c.getSpec().id()))
                .findFirst().orElseThrow().getSpec();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> options(Map<String, Object> offer) {
        return (List<Map<String, Object>>) offer.get("options");
    }

    @Test
    void levellingGrantsHpAFullHealAndAThreeCardAmpChoice() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        Combatant hero = run.getParty().getFirst();

        // A swap move in the deck proves the swap-only amplifications are offered.
        run.getDeckTemplates().add(new SiegeCard(hero.getId() + "-swap", hero.getId(),
                new AbilitySpec(SWAP_MOVE_ID, "Move Link", Element.NEUTRAL, Effect.SWAP, 0,
                        TargetKind.ALLY_SINGLE, 1, "Trade notches with an ally.")));

        // One XP short of level 2, and wounded, so both level-up payouts show.
        hero.addXp(SiegeTuning.xpForLevel(2) - hero.getXp() - 1);
        int maxHpBefore = hero.getMaxHp();
        hero.setHp(1);

        Map<String, Object> state = winBattle(token, run);

        assertEquals(2, hero.getLevel(), "the battle XP must carry the hero to level 2");
        assertTrue(hero.getMaxHp() >= maxHpBefore + SiegeTuning.LEVELUP_BONUS_HP,
                "a level-up pays flat max HP on top of the curve: " + maxHpBefore + " -> " + hero.getMaxHp());
        assertEquals(hero.getMaxHp(), hero.getHp(), "a level-up heals the unit to full");

        Map<String, Object> offer = ampChoice(state);
        assertNotNull(offer, "a levelled Siegeling must be offered an amplification");
        assertEquals(hero.getId(), offer.get("unitId"));
        List<Map<String, Object>> opts = options(offer);
        assertEquals(3, opts.size(), "the player picks one of three cards: " + opts);
        assertEquals(3, opts.stream().map(o -> o.get("id")).distinct().count(), "options must be distinct");

        // Swap cards never deal damage, so their only amps are a heal or a shield rider.
        List<Map<String, Object>> swapOpts = opts.stream()
                .filter(o -> SWAP_MOVE_ID.equals(o.get("moveId"))).toList();
        // A named upgrade (CardMod) is allowed on any card it fits; it never adds damage to a swap.
        for (Map<String, Object> o : swapOpts) {
            String kind = String.valueOf(o.get("kind"));
            assertTrue(List.of("SWAP_HEAL", "SWAP_SHIELD").contains(kind)
                            || (CardMod.isModKind(kind) && CardMod.fromKind(kind).fits(swapSpec(run))),
                    "a swap amp must heal or shield, never attack: " + o);
        }
        for (Map<String, Object> o : opts) {
            if (SWAP_MOVE_ID.equals(o.get("moveId"))) continue;
            String kind = String.valueOf(o.get("kind"));
            assertTrue(List.of("VALUE", "COST").contains(kind) || CardMod.isModKind(kind),
                    "a normal amp raises the value, drops the cost or adds a named upgrade: " + o);
        }
    }

    @Test
    void pickingAnAmpRewritesEveryCopyOfThatCardForTheRestOfTheRun() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        Combatant hero = run.getParty().getFirst();
        run.getDeckTemplates().add(new SiegeCard(hero.getId() + "-swap", hero.getId(),
                new AbilitySpec(SWAP_MOVE_ID, "Move Link", Element.NEUTRAL, Effect.SWAP, 0,
                        TargetKind.ALLY_SINGLE, 1, "Trade notches with an ally.")));
        hero.addXp(SiegeTuning.xpForLevel(2) - hero.getXp() - 1);

        Map<String, Object> state = winBattle(token, run);
        Map<String, Object> offer = ampChoice(state);
        assertNotNull(offer);
        Map<String, Object> pick = options(offer).getFirst();
        String moveId = String.valueOf(pick.get("moveId"));
        AbilitySpec before = run.getDeckTemplates().stream()
                .filter(c -> c.getSpec().id().equals(moveId)).findFirst().orElseThrow().getSpec();

        Map<String, Object> after = siegeService.chooseAmp(token, String.valueOf(pick.get("id")));

        List<SiegeCard> copies = run.getDeckTemplates().stream()
                .filter(c -> c.getOwnerId().equals(hero.getId()) && c.getSpec().id().equals(moveId)).toList();
        assertTrue(copies.size() >= 1, "the move must still be in the deck");
        for (SiegeCard copy : copies) {
            AbilitySpec spec = copy.getSpec();
            boolean stronger = spec.value() > before.value()
                    || spec.actionCost() < before.actionCost()
                    || spec.hasRider()
                    || spec.mods().size() > before.mods().size();
            assertTrue(stronger, "every copy of the picked card must be amplified: " + spec);
            assertTrue(spec.name().endsWith("★"), "an amplified card is marked: " + spec.name());
        }
        assertNull(ampChoice(after), "one Siegeling, one pick — the offer is spent");
    }

    @Test
    @SuppressWarnings("unchecked")
    void warbandMoveSheetIncludesAddedCardWithItsSwapAmplification() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        Combatant hero = run.getParty().getFirst();
        AbilitySpec swap = new AbilitySpec(SWAP_MOVE_ID, "Move Link ★", Element.NEUTRAL, Effect.SWAP, 0,
                TargetKind.ALLY_SINGLE, 1, "Trade notches with an ally.");
        AbilitySpec amplified = swap.with(swap.name(), swap.value(), swap.target(), swap.actionCost(),
                AmpRider.HEAL, 3, swap.mods(), swap.infuse());
        run.getDeckTemplates().add(new SiegeCard(hero.getId() + "-swap", hero.getId(), amplified));

        List<Map<String, Object>> party = (List<Map<String, Object>>) siegeService.serialize(run).get("party");
        Map<String, Object> member = party.stream().filter(p -> hero.getId().equals(p.get("id"))).findFirst().orElseThrow();
        List<Map<String, Object>> moves = (List<Map<String, Object>>) member.get("cards");
        Map<String, Object> extra = moves.stream().filter(m -> "Move Link ★".equals(m.get("name"))).findFirst().orElseThrow();
        assertEquals("HEAL", extra.get("rider"));
        assertEquals(3, extra.get("riderValue"));
        assertEquals(1, extra.get("actionCost"));
    }

    /**
     * The picker draws the real cards: each option carries the move's face now
     * and after the amp, and a new-card reward carries the face it will have in
     * the hand. The faces are presentation only and must stay out of the save.
     */
    @Test
    @SuppressWarnings("unchecked")
    void ampOptionsAndCardRewardsCarryTheirCardFaces() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        Combatant hero = run.getParty().getFirst();
        hero.addXp(SiegeTuning.xpForLevel(2) - hero.getXp() - 1);

        Map<String, Object> state = winBattle(token, run);
        Map<String, Object> offer = ampChoice(state);
        assertNotNull(offer);
        for (Map<String, Object> o : options(offer)) {
            Map<String, Object> from = (Map<String, Object>) o.get("faceFrom");
            Map<String, Object> to = (Map<String, Object>) o.get("faceTo");
            assertNotNull(from, "each amp option carries the card as it is now: " + o);
            assertNotNull(to, "each amp option carries the amplified card: " + o);
            assertEquals(o.get("beforeValue"), from.get("value"));
            assertEquals(o.get("afterValue"), to.get("value"));
            assertEquals(o.get("beforeCost"), from.get("actionCost"));
            assertEquals(o.get("afterCost"), to.get("actionCost"));
            assertEquals(hero.getId(), to.get("ownerId"));
        }
        for (Map<String, Object> stored : run.getPendingAmps()) {
            for (Map<String, Object> o : (List<Map<String, Object>>) stored.get("options")) {
                assertNull(o.get("faceTo"), "card faces must not be written into the saved offer");
            }
        }

        Map<String, Object> afterPick = siegeService.chooseAmp(token, "skip");
        List<Map<String, Object>> rewards = (List<Map<String, Object>>) afterPick.get("pendingRewards");
        List<Map<String, Object>> cards = rewards.stream().filter(r -> "CARD".equals(r.get("kind"))).toList();
        assertTrue(!cards.isEmpty(), "a won battle offers new cards: " + rewards);
        for (Map<String, Object> r : cards) {
            Map<String, Object> face = (Map<String, Object>) r.get("cardFace");
            assertNotNull(face, "a new-card reward carries its card face: " + r);
            assertEquals(r.get("cardValue"), face.get("value"));
            assertEquals(r.get("cardCost"), face.get("actionCost"));
        }
    }

    @Test
    void aSwapRiderPaysBothSiegelingsWhenTheMoveResolves() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        SiegeBattle battle = run.getBattle();
        List<Combatant> allies = battle.living(Side.PLAYER);
        if (allies.size() < 2) return; // a solo warband cannot trade notches

        Combatant mover = allies.get(0), partner = allies.get(1);
        mover.setHp(Math.max(1, mover.getMaxHp() - 12));
        partner.setHp(Math.max(1, partner.getMaxHp() - 12));
        int moverHp = mover.getHp(), partnerHp = partner.getHp();

        SiegeCard amped = new SiegeCard("swap-amped", mover.getId(),
                new AbilitySpec(SWAP_MOVE_ID, "Move Link ★", Element.NEUTRAL, Effect.SWAP, 0,
                        TargetKind.ALLY_SINGLE, 0, "Trade notches with an ally.",
                        null, 0, AmpRider.HEAL, SiegeTuning.AMP_SWAP_HEAL));
        battle.getHand().add(amped);

        SiegeStarterTestSupport.play(siegeService, token, amped, partner);

        assertTrue(mover.getHp() > moverHp, "the HEAL rider must heal the mover: " + moverHp + " -> " + mover.getHp());
        assertTrue(partner.getHp() > partnerHp,
                "the HEAL rider must heal its partner too: " + partnerHp + " -> " + partner.getHp());
    }

    /** Every level-up offers at least one named upgrade, and picking it puts the mod on every copy. */
    @Test
    void levelUpAlwaysOffersANamedUpgradeAndItSurvivesTheSave() throws Exception {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        Combatant hero = run.getParty().getFirst();
        hero.addXp(SiegeTuning.xpForLevel(2) - hero.getXp() - 1);

        Map<String, Object> offer = ampChoice(winBattle(token, run));
        assertNotNull(offer);
        Map<String, Object> modPick = options(offer).stream()
                .filter(o -> CardMod.isModKind(String.valueOf(o.get("kind")))).findFirst().orElse(null);
        assertNotNull(modPick, "one of the three picks must be a named upgrade: " + options(offer));
        assertNotNull(modPick.get("modName"));
        assertNotNull(modPick.get("modIcon"));
        assertNotNull(modPick.get("modRarity"));

        CardMod mod = CardMod.fromKind(String.valueOf(modPick.get("kind")));
        String moveId = String.valueOf(modPick.get("moveId"));
        siegeService.chooseAmp(token, String.valueOf(modPick.get("id")));
        List<SiegeCard> copies = run.getDeckTemplates().stream()
                .filter(c -> c.getOwnerId().equals(hero.getId()) && c.getSpec().id().equals(moveId)).toList();
        assertTrue(copies.stream().allMatch(c -> c.getSpec().hasMod(mod)), "every copy carries " + mod);

        // The checkpoint writes mods by name and reads them back.
        AbilitySpec spec = copies.getFirst().getSpec();
        java.lang.reflect.Method toMap = SiegeService.class.getDeclaredMethod("specToMap", AbilitySpec.class);
        java.lang.reflect.Method fromMap = SiegeService.class.getDeclaredMethod("specFromMap", Map.class);
        toMap.setAccessible(true);
        fromMap.setAccessible(true);
        AbilitySpec back = (AbilitySpec) fromMap.invoke(siegeService, toMap.invoke(siegeService, spec));
        assertEquals(spec.mods(), back.mods());
        assertEquals(spec.infuse(), back.infuse());
        assertEquals(spec.target(), back.target());
    }
}
