package com.sieglings.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sieglings.model.Ability;
import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.BattleAbilityOption;
import com.sieglings.model.CardInstance;
import com.sieglings.model.GameState;
import com.sieglings.model.Notch;
import com.sieglings.model.Player;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.ElementalAffliction;
import com.sieglings.model.enums.NotchDirection;
import com.sieglings.model.enums.Phase;
import com.sieglings.model.enums.Rarity;
import com.sieglings.model.enums.Row;
import com.sieglings.model.enums.StatusEffect;
import com.sieglings.model.enums.TargetType;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BattleServiceTest {

    @Test
    void shockRaisesNextMoveThresholdThenClearsWithoutSpending() throws Exception {
        BattleService battleService = createBattleService();
        setField(battleService, "elementalAfflictionService", new ElementalAfflictionService());
        MovesPoolService pool = getField(battleService, "movesPoolService");
        String moveId = "test:shock:attack";
        pool.registerLegacyManualMove(moveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Spark", "Deal 2 damage", TargetType.SINGLE_ENEMY,
                null, null, 0, "damage", 2, false, Element.ELECTRIC, 2, null
        ), Element.ELECTRIC);
        SieglingCard card = new SieglingCard("shock-test", "Shock Test", Element.ELECTRIC,
                Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        card.setMoveIds(List.of(moveId));
        CardInstance attacker = new CardInstance(card, 1, 1, true);
        attacker.addAfflictionStacks(ElementalAffliction.SHOCK, 3, 5);
        GameState state = new GameState();
        Player player = new Player("Player", true);
        player.setElectricEnergy(5);
        state.setPlayer(player);
        state.setEnemy(new Player("AI", false));
        state.setAt(true, 1, 1, attacker);
        state.setPendingBattleInstanceId(attacker.getInstanceId());

        BattleAbilityOption option = battleService.getAvailableAbilities(state, attacker).get(0);
        assertEquals(2, option.getAbility().getRequiredEnergy());
        assertEquals(5, option.getRequiredEnergy());
        assertTrue(option.isAffordable());

        battleService.resolvePlayerAction(state, 0, -1, -1);
        assertEquals(0, attacker.getAfflictionStacks(ElementalAffliction.SHOCK));
        // Moves gate on the energy level; they do not spend it.
        assertEquals(0, player.getTemporaryEnergyAdjustment(Element.ELECTRIC));
    }

    @Test
    void everySieglingMayUseMovesAtTheSameEnergyLevel() throws Exception {
        BattleService battleService = createBattleService();
        MovesPoolService pool = getField(battleService, "movesPoolService");
        String moveId = "test:shared:attack";
        pool.registerLegacyManualMove(moveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Gust", "Deal 2 damage", TargetType.SINGLE_ENEMY,
                null, null, 0, "damage", 2, false, Element.WIND, 3, null
        ), Element.WIND);
        SieglingCard card = new SieglingCard("shared-test", "Shared Test", Element.WIND,
                Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        card.setMoveIds(List.of(moveId));
        CardInstance first = new CardInstance(card, 1, 0, true);
        CardInstance second = new CardInstance(card, 1, 2, true);
        GameState state = new GameState();
        Player player = new Player("Player", true);
        // No links on this test board: hold the level as a temporary grant so recalculation keeps it.
        player.adjustTemporaryEnergy(Element.WIND, 3);
        player.setWindEnergy(3);
        state.setPlayer(player);
        state.setEnemy(new Player("AI", false));
        state.setAt(true, 1, 0, first);
        state.setAt(true, 1, 2, second);

        state.setPendingBattleInstanceId(first.getInstanceId());
        assertTrue(battleService.getAvailableAbilities(state, first).get(0).isAffordable());
        battleService.resolvePlayerAction(state, 0, -1, -1);

        assertEquals(3, player.getTemporaryEnergyAdjustment(Element.WIND));
        assertEquals(3, player.getWindEnergy());
        assertTrue(battleService.getAvailableAbilities(state, second).get(0).isAffordable());
    }

    @Test
    void defeatedSieglingsDamageTheirOwnerByRarityBounty() {
        Object[][] cases = {
                { Rarity.COMMON, 5 },
                { Rarity.UNCOMMON, 6 },
                { Rarity.RARE, 7 },
                { Rarity.EPIC, 8 },
                { Rarity.LEGENDARY, 10 }
        };

        for (Object[] c : cases) {
            Rarity rarity = (Rarity) c[0];
            int bounty = (int) c[1];
            GameState state = new GameState();
            Player player = new Player("Player", true);
            Player enemy = new Player("AI", false);
            state.setPlayer(player);
            state.setEnemy(enemy);

            SieglingCard card = new SieglingCard(
                    rarity.name().toLowerCase() + "-test",
                    rarity.name() + " Test",
                    Element.FIRE,
                    rarity,
                    10,
                    4,
                    List.of(),
                    Row.FRONT
            );
            CardInstance defeated = new CardInstance(card, 1, 1, true);
            defeated.setCurrentHealth(0);
            state.setAt(true, 1, 1, defeated);

            state.removeDeadSieglings();

            assertEquals(50 - bounty, player.getHealth(), rarity + " bounty should damage the defeated card owner.");
            assertEquals(1, enemy.getOpponentSieglingsDefeatedThisMatch());
            assertTrue(state.getGameLog().stream().anyMatch(line ->
                    line.contains(defeated.getName() + "'s bounty deals " + bounty + " damage to Player")));
        }
    }

    @Test
    void battleDamageThatEndsGameRecordsMatchHistoryImmediately() throws Exception {
        BattleService battleService = createBattleService();
        AtomicInteger recordCalls = new AtomicInteger();
        setField(battleService, "matchHistoryService", new MatchHistoryService() {
            @Override
            public void recordCompletedGame(GameState state) {
                recordCalls.incrementAndGet();
                state.setMatchHistoryRecorded(true);
            }
        });

        GameState state = new GameState();
        Player player = new Player("Player", true);
        Player enemy = new Player("AI", false);
        enemy.setHealth(1);
        state.setPlayer(player);
        state.setEnemy(enemy);
        state.setCurrentPhase(Phase.BATTLE);

        SieglingCard attackerCard = new SieglingCard("splashfin", "Splashfin", Element.WATER, Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        CardInstance attacker = new CardInstance(attackerCard, 1, 1, true);
        state.setAt(true, 1, 1, attacker);

        battleService.initializeBattle(state);
        battleService.advanceBattle(state);
        battleService.resolvePlayerAction(state, 0, -1, -1);

        assertTrue(state.isGameOver());
        assertEquals("Player", state.getWinner());
        assertEquals(1, recordCalls.get());
        assertTrue(state.isMatchHistoryRecorded());
    }

    @Test
    void automaticBattleActionPausesBeforeNextCreatureActs() throws Exception {
        BattleService battleService = createBattleService();

        GameState state = new GameState();
        Player player = new Player("Player", true);
        Player enemy = new Player("AI", false);
        state.setPlayer(player);
        state.setEnemy(enemy);
        state.setCurrentPhase(Phase.BATTLE);

        SieglingCard playerCard = new SieglingCard("splashfin", "Splashfin", Element.WATER, Rarity.COMMON, 10, 2, List.of(), Row.FRONT);
        SieglingCard enemyCard = new SieglingCard("emberfox", "Emberfox", Element.FIRE, Rarity.COMMON, 10, 6, List.of(), Row.FRONT);
        CardInstance playerInstance = new CardInstance(playerCard, 1, 1, true);
        CardInstance enemyInstance = new CardInstance(enemyCard, 1, 1, false);
        // Water resists Fire for -1, so the poke needs a boost to still land as a
        // visible damage step rather than being reduced to nothing.
        enemyInstance.setAuraDamageBoost(1);
        state.setAt(true, 1, 1, playerInstance);
        state.setAt(false, 1, 1, enemyInstance);

        battleService.initializeBattle(state);
        battleService.advanceBattle(state);

        assertTrue(state.isBattleActionPausePending(), "The AI action should pause so the client can animate it.");
        assertEquals(1, state.getBattleCursor(), "Only one creature action should resolve in this step.");
        assertEquals(null, state.getPendingBattleInstanceId(), "The next human action should not be queued until the pause is continued.");
        assertEquals(9, playerInstance.getCurrentHealth(), "Emberfox's zero-cost poke should be visible as its own damage step.");

        battleService.advanceBattle(state);

        assertFalse(state.isBattleActionPausePending());
        assertEquals(playerInstance.getInstanceId(), state.getPendingBattleInstanceId(), "Continuing after the pause should surface the player's next action.");
    }

    @Test
    void sieglingRemovedBeforeItsTurnDoesNotGiveTheLastActorASecondTurn() throws Exception {
        BattleService battleService = createBattleService();

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));
        state.setCurrentPhase(Phase.BATTLE);

        CardInstance fast = new CardInstance(new SieglingCard("fast-test", "Quickfin", Element.WATER, Rarity.COMMON, 10, 9, List.of(), Row.FRONT), 0, 0, false);
        CardInstance doomed = new CardInstance(new SieglingCard("doomed-test", "Doomfin", Element.WATER, Rarity.COMMON, 10, 6, List.of(), Row.FRONT), 1, 0, false);
        CardInstance slow = new CardInstance(new SieglingCard("slow-test", "Slowpoke", Element.FIRE, Rarity.COMMON, 10, 4, List.of(), Row.FRONT), 2, 0, false);
        state.setAt(false, 0, 0, fast);
        state.setAt(false, 1, 0, doomed);
        state.setAt(false, 2, 0, slow);

        battleService.initializeBattle(state);
        // Destroyed before its slot comes up, as when an earlier attacker knocks it out.
        state.setAt(false, 1, 0, null);

        for (int i = 0; i < 10 && !state.getBattleQueue().isEmpty(); i++) {
            battleService.advanceBattle(state);
        }

        long slowTurns = state.getGameLog().stream().filter(line -> line.contains("] Slowpoke ")).count();
        assertEquals(1, slowTurns, "The slowest Siegling must act once per battle phase: " + state.getGameLog());
    }

    @Test
    void lastAutomaticBattleActionPausesBeforeBattleFinishes() throws Exception {
        BattleService battleService = createBattleService();

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));
        state.setCurrentPhase(Phase.BATTLE);

        SieglingCard enemyCard = new SieglingCard("emberfox", "Emberfox", Element.FIRE, Rarity.COMMON, 10, 6, List.of(), Row.FRONT);
        state.setAt(false, 1, 1, new CardInstance(enemyCard, 1, 1, false));

        battleService.initializeBattle(state);
        battleService.advanceBattle(state);

        assertTrue(state.isBattleActionPausePending(), "The final automatic action should still get a visual pause.");
        assertEquals(1, state.getBattleCursor());
        assertFalse(state.getBattleQueue().isEmpty(), "The battle queue should remain until the client advances after the visual pause.");

        battleService.advanceBattle(state);

        assertFalse(state.isBattleActionPausePending());
        assertTrue(state.getBattleQueue().isEmpty(), "The follow-up advance should finish and clear the battle queue.");
    }

    @Test
    void frozenBattleActorLogsStatusLostTurn() throws Exception {
        BattleService battleService = createBattleService();

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));
        state.setCurrentPhase(Phase.BATTLE);

        SieglingCard card = new SieglingCard("frostling", "Frostling", Element.ICE, Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        CardInstance frozen = new CardInstance(card, 1, 1, true);
        frozen.getStatusEffects().add(StatusEffect.FREEZE);
        state.setAt(true, 1, 1, frozen);

        battleService.initializeBattle(state);
        battleService.advanceBattle(state);

        assertTrue(state.getGameLog().stream().anyMatch(line -> line.contains("Frostling is Frozen and cannot act!")));
        assertFalse(frozen.getStatusEffects().contains(StatusEffect.FREEZE), "Freeze should be consumed by the lost action.");
    }

    @Test
    void stunnedBattleActorLogsStatusLostTurnWhenNoActionIsAvailable() throws Exception {
        BattleService battleService = createBattleService();

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));
        state.setCurrentPhase(Phase.BATTLE);

        SieglingCard card = new SieglingCard("zapling", "Zapling", Element.ELECTRIC, Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        CardInstance stunned = new CardInstance(card, 1, 1, true);
        stunned.getStatusEffects().add(StatusEffect.SPEED_ZERO);
        state.setAt(true, 1, 1, stunned);

        battleService.initializeBattle(state);
        battleService.advanceBattle(state);

        assertTrue(state.getGameLog().stream().anyMatch(line -> line.contains("Zapling is Stunned and cannot act!")));
    }

    @Test
    void speedChangesReorderUnactedBattleQueue() throws Exception {
        BattleService battleService = createBattleService();
        MovesPoolService pool = getField(battleService, "movesPoolService");

        String uprootMoveId = "test:dracosleaf:uproot";
        pool.registerLegacyManualMove(uprootMoveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Uproot",
                "Set 1 enemy's Speed to 0",
                TargetType.SINGLE_ENEMY,
                null,
                null,
                1,
                AbilityEffectKeys.SPEED_ZERO,
                1,
                false,
                null,
                0,
                null
        ), Element.EARTH);
        String pylmeMoveId = "test:pylme:strike";
        pool.registerLegacyManualMove(pylmeMoveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Pylme Strike",
                "Deal 1 damage to 1 enemy",
                TargetType.SINGLE_ENEMY,
                null,
                null,
                1,
                AbilityEffectKeys.DAMAGE,
                1,
                false,
                null,
                0,
                null
        ), Element.EARTH);

        GameState state = new GameState();
        Player player = new Player("Player", true);
        player.setEarthEnergy(1);
        state.setPlayer(player);
        state.setEnemy(new Player("AI", false));
        state.setCurrentPhase(Phase.BATTLE);

        SieglingCard dracosleafCard = new SieglingCard("dracosleaf", "Dracosleaf", Element.EARTH, Rarity.COMMON, 10, 12, List.of(), Row.BACK);
        dracosleafCard.setMoveIds(List.of(uprootMoveId));
        CardInstance dracosleaf = new CardInstance(dracosleafCard, 0, 1, false);
        state.setAt(false, 0, 1, dracosleaf);

        SieglingCard breezeeCard = new SieglingCard("breezee", "Breezee", Element.WIND, Rarity.COMMON, 10, 10, List.of(), Row.FRONT);
        CardInstance breezee = new CardInstance(breezeeCard, 2, 1, true);
        state.setAt(true, 2, 1, breezee);

        SieglingCard pylmeCard = new SieglingCard("pylme", "Pylme", Element.EARTH, Rarity.COMMON, 10, 9, List.of(), Row.MIDDLE);
        pylmeCard.setMoveIds(List.of(pylmeMoveId));
        CardInstance pylme = new CardInstance(pylmeCard, 1, 1, true);
        state.setAt(true, 1, 1, pylme);

        battleService.initializeBattle(state);
        battleService.advanceBattle(state);

        assertTrue(state.isBattleActionPausePending(), "The speed-zero action should pause before choosing the next actor.");
        assertEquals(0, breezee.getEffectiveSpeed(), "The first AI action should reduce Breezee's speed.");

        battleService.advanceBattle(state);

        assertEquals(pylme.getInstanceId(), state.getPendingBattleInstanceId(),
                "Remaining battle order should be rebuilt from current Speed before the next actor is selected.");
    }

    @Test
    void explicitMoveLoadoutUsesConfiguredAbilitiesAndCosts() throws Exception {
        BattleService battleService = createBattleService();
        MovesPoolService pool = getField(battleService, "movesPoolService");

        String m0 = "test:staticap:0";
        String m1 = "test:staticap:1";
        pool.registerLegacyManualMove(m0, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Quick Circuit",
                "Connected allies gain +1 Speed",
                TargetType.SELF,
                null,
                null,
                0,
                "connected_allies_speed_boost",
                1,
                false,
                null,
                0,
                null
        ), Element.ELECTRIC);
        pool.registerLegacyManualMove(m1, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Volt Crash",
                "Deal 5 damage to 1 enemy",
                TargetType.SINGLE_ENEMY,
                null,
                null,
                1,
                "damage",
                5,
                false,
                Element.ELECTRIC,
                2,
                null
        ), Element.ELECTRIC);

        SieglingCard card = new SieglingCard("staticap", "Staticap", Element.ELECTRIC, Rarity.COMMON, 12, 4, List.of(), Row.FRONT);
        card.setMoveIds(List.of(m0, m1));

        CardInstance attacker = new CardInstance(card, 1, 1, true);

        GameState state = new GameState();
        Player player = new Player("Player", true);
        player.setElectricEnergy(1);
        state.setPlayer(player);
        state.setEnemy(new Player("AI", false));

        List<BattleAbilityOption> options = battleService.getAvailableAbilities(state, attacker);

        assertEquals(2, options.size());
        assertEquals("Quick Circuit", options.get(0).getAbility().getName());
        assertEquals(0, options.get(0).getRequiredEnergy());
        assertTrue(options.get(0).isAffordable());
        assertEquals("Volt Crash", options.get(1).getAbility().getName());
        assertEquals(Element.ELECTRIC, options.get(1).getRequiredElement());
        assertEquals(2, options.get(1).getRequiredEnergy());
        assertFalse(options.get(1).isAffordable());
    }

    @Test
    void energyBoostPassiveIsNeverOfferedAsABattleAction() throws Exception {
        BattleService battleService = createBattleService();
        MovesPoolService pool = getField(battleService, "movesPoolService");

        String passiveId = "test:wellspring:passive";
        String attackId = "test:wellspring:attack";
        pool.registerLegacyManualMove(passiveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Energy Boost",
                "Passively generates 1 Water energy each turn",
                TargetType.PASSIVE,
                Element.WATER,
                null,
                0,
                AbilityEffectKeys.ENERGY_BOOST,
                1,
                true,
                null,
                0,
                null
        ), Element.WATER);
        pool.registerLegacyManualMove(attackId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Tide Jab",
                "Deal 3 damage to 1 enemy",
                TargetType.SINGLE_ENEMY,
                null,
                null,
                1,
                AbilityEffectKeys.DAMAGE,
                3,
                false,
                null,
                0,
                null
        ), Element.WATER);

        SieglingCard card = new SieglingCard("wellspring", "Wellspring", Element.WATER, Rarity.COMMON, 12, 4, List.of(), Row.FRONT);
        card.setMoveIds(List.of(passiveId, attackId));

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));

        List<BattleAbilityOption> options = battleService.getAvailableAbilities(
                state, new CardInstance(card, 1, 1, true));

        assertEquals(1, options.size(), "EnergyService keeps the passive applied; it must not also cost a turn.");
        assertEquals("Tide Jab", options.get(0).getAbility().getName());
    }

    @Test
    void loadoutOfOnlyAutoAppliedPassivesStillLeavesABattleAction() throws Exception {
        BattleService battleService = createBattleService();
        MovesPoolService pool = getField(battleService, "movesPoolService");

        String passiveId = "test:fountain:passive";
        pool.registerLegacyManualMove(passiveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Energy Boost",
                "Passively generates 1 Water energy each turn",
                TargetType.PASSIVE,
                Element.WATER,
                null,
                0,
                AbilityEffectKeys.ENERGY_BOOST,
                1,
                true,
                null,
                0,
                null
        ), Element.WATER);

        SieglingCard card = new SieglingCard("fountain", "Fountain", Element.WATER, Rarity.COMMON, 12, 4, List.of(), Row.FRONT);
        card.setMoveIds(List.of(passiveId));

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));

        List<BattleAbilityOption> options = battleService.getAvailableAbilities(
                state, new CardInstance(card, 1, 1, true));

        assertFalse(options.isEmpty(), "A passive-only loadout must fall back to generated battle options.");
        assertTrue(options.stream().noneMatch(o -> "Energy Boost".equals(o.getAbility().getName())));
    }

    @Test
    void rowSelectEnemyMoveLoadoutRemainsExplicitBattleTarget() throws Exception {
        BattleService battleService = new BattleService();
        setField(battleService, "effectService", new EffectService());
        setField(battleService, "energyService", new EnergyService(new PlacementService()));
        MovesPoolService pool = new MovesPoolService(new ObjectMapper(), null);
        setField(battleService, "movesPoolService", pool);

        String moveId = "test:wind:row-select";
        pool.registerLegacyManualMove(moveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Tornadus",
                "Deal 3 damage to the selected enemy row",
                TargetType.ROW_SELECT_ENEMIES,
                null,
                null,
                0,
                "damage",
                3,
                false,
                Element.WIND,
                1,
                null
        ), Element.WIND);

        SieglingCard card = new SieglingCard("cloudwisp", "Cloudwisp", Element.WIND, Rarity.COMMON, 10, 4, List.of(), Row.MIDDLE);
        card.setMoveIds(List.of(moveId));
        CardInstance attacker = new CardInstance(card, 1, 1, true);

        GameState state = new GameState();
        Player player = new Player("Player", true);
        player.setWindEnergy(1);
        state.setPlayer(player);
        state.setEnemy(new Player("AI", false));

        List<BattleAbilityOption> options = battleService.getAvailableAbilities(state, attacker);

        assertEquals(1, options.size());
        assertEquals(TargetType.ROW_SELECT_ENEMIES, options.get(0).getTargetType());
        assertTrue(options.get(0).isAffordable());
    }

    @Test
    void selfMoveLinkWithoutValidNotchDestinationIsUnavailable() throws Exception {
        BattleService battleService = new BattleService();
        setField(battleService, "effectService", new EffectService());
        setField(battleService, "energyService", new EnergyService(new PlacementService()));
        MovesPoolService pool = new MovesPoolService(new ObjectMapper(), null);
        setField(battleService, "movesPoolService", pool);

        String moveId = "test:mover:drift";
        pool.registerLegacyManualMove(moveId, new ManualSieglingCatalog.ManualAbilityDefinition(
                "Drift",
                "Move to an open linked point",
                TargetType.SELF,
                null,
                null,
                1,
                AbilityEffectKeys.MOVE_LINK,
                0,
                false,
                null,
                0,
                null
        ), Element.EARTH);

        SieglingCard card = new SieglingCard(
                "mover",
                "Mover",
                Element.EARTH,
                Rarity.COMMON,
                10,
                4,
                List.of(new Notch(NotchDirection.TOP, Element.EARTH)),
                Row.MIDDLE
        );
        card.setMoveIds(List.of(moveId));
        CardInstance attacker = new CardInstance(card, 1, 1, true);

        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("AI", false));
        state.setAt(true, 1, 1, attacker);

        List<BattleAbilityOption> options = battleService.getAvailableAbilities(state, attacker);

        assertEquals(1, options.size());
        assertFalse(options.get(0).isAffordable());
    }

    @Test
    void fullHealthAiPrefersAttackOverHigherScoringHeal() throws Exception {
        BattleService battleService = createBattleService();

        // Heal scores higher than the attack under the raw energy*10+value heuristic,
        // so without the full-health rule the AI would waste its turn healing.
        Ability strike = Ability.damage("Strike", "Deal 3 damage to 1 enemy", TargetType.SINGLE_ENEMY, null, 1, 3);
        Ability mend = Ability.heal("Mend", "Heal 5", TargetType.SELF, null, 1, 5);
        BattleAbilityOption attackOption = new BattleAbilityOption(0, strike, strike.getRequiredElement(), 1, true);
        BattleAbilityOption healOption = new BattleAbilityOption(1, mend, mend.getRequiredElement(), 1, true);

        SieglingCard card = new SieglingCard("medic", "Medic", Element.WATER, Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        CardInstance fullHealth = new CardInstance(card, 1, 1, false);

        BattleAbilityOption choice = invokePickAiAbility(battleService, fullHealth, List.of(attackOption, healOption));
        assertEquals(0, choice.getIndex(), "A full-health Siegeling should attack instead of healing when it can deal damage.");
    }

    @Test
    void woundedAiCanStillChooseHeal() throws Exception {
        BattleService battleService = createBattleService();

        Ability strike = Ability.damage("Strike", "Deal 3 damage to 1 enemy", TargetType.SINGLE_ENEMY, null, 1, 3);
        Ability mend = Ability.heal("Mend", "Heal 5", TargetType.SELF, null, 1, 5);
        BattleAbilityOption attackOption = new BattleAbilityOption(0, strike, strike.getRequiredElement(), 1, true);
        BattleAbilityOption healOption = new BattleAbilityOption(1, mend, mend.getRequiredElement(), 1, true);

        SieglingCard card = new SieglingCard("medic", "Medic", Element.WATER, Rarity.COMMON, 10, 4, List.of(), Row.FRONT);
        CardInstance wounded = new CardInstance(card, 1, 1, false);
        wounded.setCurrentHealth(4);

        BattleAbilityOption choice = invokePickAiAbility(battleService, wounded, List.of(attackOption, healOption));
        assertEquals(1, choice.getIndex(), "A wounded Siegeling may still pick the higher-scoring heal.");
    }

    private BattleAbilityOption invokePickAiAbility(BattleService battleService, CardInstance attacker,
                                                    List<BattleAbilityOption> options) throws Exception {
        java.lang.reflect.Method method = BattleService.class.getDeclaredMethod(
                "pickAiAbility", CardInstance.class, List.class);
        method.setAccessible(true);
        return (BattleAbilityOption) method.invoke(battleService, attacker, options);
    }

    private void setField(Object target, String fieldName, Object value) throws Exception {
        Field field = target.getClass().getDeclaredField(fieldName);
        field.setAccessible(true);
        field.set(target, value);
    }

    @SuppressWarnings("unchecked")
    private <T> T getField(Object target, String fieldName) throws Exception {
        Field field = target.getClass().getDeclaredField(fieldName);
        field.setAccessible(true);
        return (T) field.get(target);
    }

    private BattleService createBattleService() throws Exception {
        BattleService battleService = new BattleService();
        setField(battleService, "effectService", new EffectService());
        setField(battleService, "energyService", new EnergyService(new PlacementService()));
        setField(battleService, "movesPoolService", new MovesPoolService(new ObjectMapper(), null));
        return battleService;
    }
}
