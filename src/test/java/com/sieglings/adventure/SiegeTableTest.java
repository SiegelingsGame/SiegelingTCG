package com.sieglings.adventure;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sieglings.service.AccountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The boss's table: where it stands, what it asks for, and what becomes of a move the boss wins. */
@SpringBootTest
class SiegeTableTest {

    static final Map<String, String> SAVES = new ConcurrentHashMap<>();
    static final ObjectMapper JSON = new ObjectMapper();

    @TestConfiguration
    static class Stores {
        @Bean @Primary
        SiegeCheckpointStore jsonTableStore() {
            return new SiegeCheckpointStore() {
                @Override boolean save(String token, Map<String, Object> snapshot) {
                    try { SAVES.put(token, JSON.writeValueAsString(snapshot)); return true; }
                    catch (Exception e) { throw new IllegalStateException(e); }
                }
                @Override boolean saveForUser(String userId, RunSlot slot, Map<String, Object> snapshot) { return true; }
                @Override @SuppressWarnings("unchecked") Optional<Map<String, Object>> load(String token) {
                    try {
                        String saved = SAVES.get(token);
                        return saved == null ? Optional.empty() : Optional.of(JSON.readValue(saved, Map.class));
                    } catch (Exception e) { throw new IllegalStateException(e); }
                }
                @Override void delete(String token) { SAVES.remove(token); }
            };
        }
    }

    @Autowired private SiegeService service;
    @Autowired private SiegeContentService content;
    @MockBean private AccountService accounts;

    @BeforeEach void clear() { SAVES.clear(); }

    // ---- where it stands --------------------------------------------------

    @Test
    void everyLandHasOneTableFaceUpWithAFightBesideIt() {
        int bySideRoad = 0, runs = 200;
        for (int seed = 0; seed < runs; seed++) {
            SiegeRun run = new SiegeRun("table-" + seed);
            run.getMap().addAll(content.generateMap(new Random(seed)));
            for (int land = 0; land < 3; land++) {
                run.setBossKills(land);
                SiegeLand.roll(null, land, content.defaultPalette(), new Random(seed)).themeMap(run, land, new Random(seed + land));
                SiegeTable.place(run, new Random(seed));
                SiegeTable.place(run, new Random(seed + 1)); // asking again never adds another
                SiegeNode table = tableOf(run, land);
                assertTrue(table.isRevealed());
                assertTrue(SiegeWatch.rowInLand(table) >= 2 && SiegeWatch.rowInLand(table) <= 4);
                assertTrue(run.getMap().stream().anyMatch(n -> n.getRow() == table.getRow() && n.isBattle()), "seed " + seed);
                if (run.getMap().stream().anyMatch(n -> n.getRow() == table.getRow() && n.getNext().contains(table.getId()))) bySideRoad++;
            }
        }
        assertTrue(bySideRoad > runs * 3 * .8, bySideRoad + " tables are at the end of a side road");
    }

    @Test
    void theBossNeverSealsItsOwnTableAndARiftLeavesItStanding() {
        int sealed = 0;
        for (int seed = 0; seed < 300; seed++) {
            SiegeRun run = new SiegeRun("seal-" + seed);
            run.getMap().addAll(content.generateMap(new Random(seed)));
            run.setWatcherName("Squire Vex"); // reaches for strange stops first
            SiegeTable.place(run, new Random(seed));
            int id = tableOf(run, 0).getId();
            SiegeNode from = run.getMap().get(new Random(seed).nextInt(4));
            for (int i = 0; i < 40; i++) {
                SiegeNode to = SiegeWatch.chooseSeal(run, from, new Random(i));
                if (to == null) continue;
                sealed++;
                assertNotEquals(id, to.getId());
            }
            SiegeLand.byId("relic").themeMap(run, 0, new Random(seed)); // turns fights into caches
            assertEquals(id, tableOf(run, 0).getId());
        }
        assertTrue(sealed > 1000);
    }

    // ---- what it asks for --------------------------------------------------

    @Test
    void theBossAsksForTheStrongestMovesFromDifferentSiegelings() throws Exception {
        SiegeRun run = atTable(0);
        List<SiegeTable.Offer> offers = run.getTable().offers;
        assertEquals(3, offers.size());
        assertEquals(run.getParty().size(), offers.stream().map(SiegeTable.Offer::ownerId).distinct().count());
        assertNotEquals("shout", offers.get(0).specId());
        assertNotEquals("shout", offers.get(1).specId());
        for (SiegeTable.Offer offer : offers) {
            for (SiegeCard card : SiegeTable.copies(run, offer)) {
                assertTrue(List.of(Effect.DAMAGE, Effect.HEAL, Effect.SHIELD).contains(card.getSpec().effect()));
                assertFalse(card.getOwnerId().startsWith("knight-"));
            }
        }
    }

    @Test
    void itLeavesAloneTheFallenTheLastMoveAWonMoveAndAThinDeck() throws Exception {
        SiegeRun run = run(start());
        String fallen = run.getParty().get(0).getId();
        run.getParty().get(0).setHp(0);
        assertTrue(SiegeTable.offers(run).stream().noneMatch(o -> o.ownerId().equals(fallen)));

        String single = run.getParty().get(1).getId();
        String only = run.getDeckTemplates().stream().filter(c -> c.getOwnerId().equals(single)).findFirst().orElseThrow().getSpec().id();
        List<SiegeCard> deck = new ArrayList<>(run.getDeckTemplates());
        run.getDeckTemplates().removeIf(c -> c.getOwnerId().equals(single) && !c.getSpec().id().equals(only));
        SiegeTable.Offer lone = new SiegeTable.Offer(single, only);
        assertEquals(1, SiegeTable.stake(run, lone).size(), "one of its two copies stays with it");
        SiegeTable.settle(run, lone, false, false);
        assertEquals(1, SiegeTable.copies(run, lone).size());
        assertTrue(SiegeTable.stake(run, lone).isEmpty(), "and the last one is never played for");
        run.getHeldCards().clear();

        run.getDeckTemplates().clear();
        run.getDeckTemplates().addAll(deck);
        run.getParty().get(0).setHp(5);
        SiegeTable.Offer best = SiegeTable.offers(run).get(0);
        SiegeTable.settle(run, best, true, false);
        assertFalse(SiegeTable.offers(run).contains(best), "a move is won once");

        while (run.getDeckTemplates().size() > SiegeTable.MIN_DECK) run.getDeckTemplates().remove(0);
        assertTrue(SiegeTable.offers(run).isEmpty());
    }

    @Test
    void aBossWithNothingToWantPaysTheVisitOnceEvenAcrossAReload() throws Exception {
        SiegeRun run = run(start());
        while (run.getDeckTemplates().size() > SiegeTable.MIN_DECK) run.getDeckTemplates().remove(0);
        int gold = run.getGold();
        sit(run, 0);
        assertEquals(gold + SiegeTuning.TABLE_NOTHING_GOLD, run.getGold());
        run = reload(run);
        assertEquals(gold + SiegeTuning.TABLE_NOTHING_GOLD, run.getGold());
        assertTrue(String.valueOf(table(run).get("nothing")).contains("wants none of your moves"));
        String token = run.getToken();
        assertThrows(IllegalArgumentException.class, () -> service.tableStake(token, "t0", false, false));
        service.tableLeave(token);
        assertFalse(run.reachableNodeIds().isEmpty());
    }

    // ---- the stake ---------------------------------------------------------

    @Test
    void aWinMakesEveryCopyStrongerForGoodAndASecondTapPaysNothing() throws Exception {
        SiegeRun run = atTable(1);
        rig(run, 1);
        run.setGold(200);
        SiegeTable.Offer offer = run.getTable().offers.get(0);
        List<SiegeCard> before = SiegeTable.copies(run, offer);
        int cards = run.getDeckTemplates().size();
        Map<String, Object> reply = service.tableStake(run.getToken(), "t0", true, false);
        assertEquals(200 - SiegeTuning.TABLE_SAFER_COST, run.getGold());
        service.tableStake(run.getToken(), "t0", true, true);
        assertEquals(200 - SiegeTuning.TABLE_SAFER_COST, run.getGold());

        assertEquals(cards, run.getDeckTemplates().size());
        SiegeRun loaded = reload(run);
        List<SiegeCard> after = SiegeTable.copies(loaded, offer);
        for (int i = 0; i < before.size(); i++) {
            AbilitySpec was = before.get(i).getSpec(), is = after.get(i).getSpec();
            assertEquals((int) Math.ceil(was.value() * 1.5), is.value());
            assertEquals(was.actionCost(), is.actionCost());
            assertEquals(was.name() + SiegeTable.MARK, is.name());
        }
        assertEquals(true, ((Map<?, ?>) ((Map<?, ?>) reply.get("table")).get("result")).get("won"));
        assertEquals(((Map<?, ?>) ((Map<?, ?>) reply.get("table")).get("result")).get("line"),
                ((Map<?, ?>) table(loaded).get("result")).get("line"), "the answer is still on screen after a reload");
        int xp = loaded.getParty().get(0).getXp();
        service.tableLeave(loaded.getToken());
        assertEquals(xp + SiegeTuning.XP_EVENT_GOOD, loaded.getParty().get(0).getXp());
        assertNull(loaded.getTable());
        assertTrue(loaded.currentNode().isCleared());
        assertFalse(loaded.reachableNodeIds().isEmpty());
    }

    @Test
    void gapsInTheMoneyOrTheMoveCostNothingAndTheServerSetsThePrice() throws Exception {
        SiegeRun run = atTable(1);
        run.setGold(SiegeTuning.TABLE_SAFER_COST - 1);
        String token = run.getToken();
        assertThrows(IllegalArgumentException.class, () -> service.tableStake(token, "t0", true, false));
        assertThrows(IllegalArgumentException.class, () -> service.tableStake(token, "t9", false, false));
        assertThrows(IllegalArgumentException.class, () -> service.tableStake(token, null, false, false));
        assertEquals(SiegeTuning.TABLE_SAFER_COST - 1, run.getGold());
        assertNull(run.getTable().result);
        run.setGold(SiegeTable.cost(true, true));
        rig(run, SiegeTuning.TABLE_MAX_GOLD_TOKENS);
        int value = SiegeTable.copies(run, run.getTable().offers.get(0)).get(0).getSpec().value();
        SiegeTable.Offer offer = run.getTable().offers.get(0);
        service.tableStake(token, "t0", true, true);
        assertEquals(0, run.getGold());
        assertEquals((int) Math.ceil(value * SiegeTuning.TABLE_RICHER_PCT / 100.0), SiegeTable.copies(run, offer).get(0).getSpec().value());
    }

    @Test
    void theFirstTableIsFourInFiveAndGoldNeverMakesAnyTableCertain() throws Exception {
        int[] wins = new int[3];
        for (int draw = 1; draw <= SiegeTuning.TABLE_TOKENS; draw++) {
            SiegeTable.Sitting table = new SiegeTable.Sitting(List.of(), draw);
            SiegeRun first = new SiegeRun("a"), later = new SiegeRun("b");
            later.setBossKills(1);
            if (SiegeTable.wins(first, table, false)) wins[0]++;
            if (SiegeTable.wins(later, table, false)) wins[1]++;
            if (SiegeTable.wins(later, table, true)) wins[2]++;
            assertFalse(SiegeTable.canBuySafer(first), "nothing left to sell");
            assertTrue(SiegeTable.canBuySafer(later));
        }
        assertEquals(List.of(4, 3, 4), List.of(wins[0], wins[1], wins[2]));

        SiegeRun run = atTable(0);
        run.setGold(200);
        rig(run, 5);
        service.tableStake(run.getToken(), "t0", true, false);
        assertEquals(200, run.getGold(), "a flag for something not on sale is not charged");
        assertFalse(run.getHeldCards().isEmpty(), "and does not help");
    }

    @Test
    void theDrawNeverLeavesTheServerAndAReloadMeetsTheSameTable() throws Exception {
        SiegeRun run = atTable(1);
        int draw = run.getTable().draw;
        List<SiegeTable.Offer> offers = run.getTable().offers;
        String sent = JSON.writeValueAsString(service.state(run.getToken()));
        assertFalse(sent.contains("\"draw\""), "the browser must not hold the answer");
        assertTrue(JSON.writeValueAsString(table(run)).contains("\"gold\":3"));
        SiegeRun loaded = reload(run);
        assertEquals(draw, loaded.getTable().draw);
        assertEquals(offers, loaded.getTable().offers);
        assertTrue(loaded.reachableNodeIds().isEmpty(), "no way on while the game is open");
    }

    @Test
    void walkingAwayCostsNothingAndTeachesTheSame() throws Exception {
        SiegeRun run = atTable(1);
        int gold = run.getGold(), cards = run.getDeckTemplates().size(), xp = run.getParty().get(0).getXp(), seals = run.getWatcherSeals();
        service.tableLeave(run.getToken());
        assertEquals(List.of(gold, cards, xp + SiegeTuning.XP_EVENT_GOOD, seals),
                List.of(run.getGold(), run.getDeckTemplates().size(), run.getParty().get(0).getXp(), run.getWatcherSeals()));
        assertFalse(run.reachableNodeIds().isEmpty());
    }

    // ---- what the boss holds --------------------------------------------------

    @Test
    void aLostMoveWaitsWithTheBossThroughAReloadAndComesBackWhenItFalls() throws Exception {
        SiegeRun run = atTable(1);
        SiegeTable.Offer offer = lose(run);
        int seals = run.getWatcherSeals();
        assertTrue(SiegeTable.copies(run, offer).isEmpty());
        assertEquals(0, seals, "a lost game is no seal");
        Map<?, ?> watcher = (Map<?, ?>) service.state(run.getToken()).get("watcher");
        assertTrue(String.valueOf(watcher.get("holds")).contains("\u00D7"));
        assertEquals(offer.ownerId(), watcher.get("holdsOwner"));
        service.tableLeave(run.getToken());

        run = reload(run);
        assertFalse(run.getHeldCards().isEmpty());
        int held = run.getHeldCards().size(), cards = run.getDeckTemplates().size();
        // Its owner falls on the way: the move still comes home.
        String owner = offer.ownerId();
        Combatant down = run.getParty().stream().filter(c -> c.getId().equals(owner)).findFirst().orElseThrow();
        down.setHp(0);
        beatBoss(run, 1);
        assertTrue(run.getHeldCards().isEmpty());
        assertTrue(run.getDeckTemplates().size() >= cards + held);
        assertEquals(held, SiegeTable.copies(run, offer).size());
        assertTrue(run.getLastReward().contains("back in your deck"));
        assertFalse(run.getPendingRewards().isEmpty(), "the spoils came after");
    }

    /** A level-up writes over the last reward line, so the move's return is told on its own until the next step. */
    @Test
    void theReturnedMoveIsToldEvenWhenALevelUpComesFirst() throws Exception {
        SiegeRun run = atTable(1);
        lose(run);
        String boss = run.getWatcherName();
        service.tableLeave(run.getToken());
        assertNull(service.state(run.getToken()).get("moveBack"), "the boss still has it");
        beatBoss(run, 1);
        run.setLastReward("Cacty reached Lv 2."); // what a level-up pick leaves behind
        run.setPendingRecruit(null);
        for (int look = 0; look < 2; look++) {
            Map<?, ?> back = (Map<?, ?>) service.state(run.getToken()).get("moveBack");
            assertEquals(boss, back.get("boss"));
            assertTrue(String.valueOf(back.get("names")).contains("\u00D7"));
            assertNotNull(back.get("face"), "with the card itself");
        }
        run.getPendingRewards().clear();
        run.getLandBoonOffer().clear();
        run.setAwaitingBoonPick(false);
        service.saveRun(run.getToken());
        run = reload(run);
        assertNotNull(service.state(run.getToken()).get("moveBack"), "a restart keeps the news");
        service.enterNode(run.getToken(), run.reachableNodeIds().get(0));
        assertNull(service.state(run.getToken()).get("moveBack"), "and the next step ends it");
    }

    @Test
    void aSwappedOutSiegelingTakesItsHeldMoveWithIt() throws Exception {
        SiegeRun run = atTable(1);
        SiegeTable.Offer offer = lose(run);
        service.tableLeave(run.getToken());
        openBroker(run);
        CampOption recruit = run.getBrokerOptions().stream().filter(CampOption::choosesLeaver).findFirst()
                .orElseGet(() -> run.getBrokerOptions().stream().filter(o -> "BROKER".equals(o.kind)).findFirst().orElseThrow());
        run.setGold(500);
        String other = run.getParty().stream().map(Combatant::getId).filter(id -> !id.equals(offer.ownerId())).findFirst().orElseThrow();
        service.brokerHire(run.getToken(), recruit.id, other);
        assertFalse(run.getHeldCards().isEmpty(), "someone else left");
        recruit.used = false;
        service.brokerHire(run.getToken(), recruit.id, offer.ownerId());
        assertTrue(run.getHeldCards().isEmpty());
        assertNull(((Map<?, ?>) service.state(run.getToken()).get("watcher")).get("holds"));
    }

    @Test
    void theLastBossAndALostRunBothSettleTheTable() throws Exception {
        SiegeRun won = atTable(2);
        SiegeTable.Offer offer = lose(won);
        service.tableLeave(won.getToken());
        beatBoss(won, 2);
        assertEquals(RunStatus.WON, won.getStatus());
        String team = JSON.writeValueAsString(won.getVeteranTeam());
        assertTrue(team.contains("\"id\":\"" + offer.specId() + "\""), "the banked team keeps its move");

        SiegeRun lost = atTable(1);
        lose(lost);
        service.tableLeave(lost.getToken());
        standBefore(lost, NodeType.BOSS, 1);
        service.enterNode(lost.getToken(), lost.reachableNodeIds().get(0));
        lost.getBattle().setPhase(BattlePhase.LOST);
        service.continueRun(lost.getToken(), null);
        assertEquals(RunStatus.LOST, lost.getStatus());
        assertTrue(lost.getHeldCards().isEmpty());
    }

    @Test
    void endingAnEndlessRunBanksTheHeldMoveToo() throws Exception {
        SiegeRun run = atTable(1, "ENDLESS");
        SiegeTable.Offer offer = lose(run);
        service.tableLeave(run.getToken());
        service.extract(run.getToken(), null);
        assertTrue(run.getHeldCards().isEmpty());
        assertTrue(JSON.writeValueAsString(run.getVeteranTeam()).contains("\"id\":\"" + offer.specId() + "\""));
    }

    @Test
    void aWonMoveIsStillThereInAFightWhereItsOwnerEvolves() throws Exception {
        SiegeRun run = atTable(1);
        rig(run, 1);
        SiegeTable.Offer offer = run.getTable().offers.get(0);
        service.tableStake(run.getToken(), "t0", false, false);
        service.tableLeave(run.getToken());
        standBefore(run, NodeType.BATTLE, 1);
        SiegeNode fight = run.getMap().stream().filter(n -> run.reachableNodeIds().contains(n.getId()) && n.isBattle()).findFirst().orElseThrow();
        service.enterNode(run.getToken(), fight.getId());
        SiegeBattle battle = run.getBattle();
        SiegeCard evolution = java.util.stream.Stream.of(battle.getHand(), battle.getDeck()).flatMap(List::stream)
                .filter(c -> c.getSpec().effect() == Effect.EVOLVE && c.getOwnerId().equals(offer.ownerId())).findFirst().orElseThrow();
        if (!battle.getHand().contains(evolution)) { battle.getDeck().remove(evolution); battle.getHand().add(evolution); }
        while (battle.getPhase() != BattlePhase.PLAYER_INPUT && !battle.isOver()) service.endTurn(run.getToken());
        battle.findCombatant(offer.ownerId()).addApSpent(SiegeBattle.EVOLVE_GAUGE);
        battle.setActionPoints(SiegeBattle.ACTIONS_PER_TURN);
        service.playCard(run.getToken(), evolution.getInstanceId(), offer.ownerId());
        assertNotNull(battle.findCombatant(offer.ownerId()).getEvolvedFrom(), "it evolved, under the same id");
        assertTrue(java.util.stream.Stream.of(battle.getHand(), battle.getDeck(), battle.getDiscard()).flatMap(List::stream)
                .anyMatch(c -> offer.covers(c) && c.getSpec().name().contains(SiegeTable.MARK)), "and still holds the stronger move");
        run.getBattle().setPhase(BattlePhase.WON);
        service.continueRun(run.getToken(), null);
        assertTrue(SiegeTable.copies(run, offer).stream().allMatch(c -> c.getSpec().name().contains(SiegeTable.MARK)));
    }

    // ---- weekly and old saves ----------------------------------------------------

    @Test
    void aWeeklyTableIsTheSameForEveryone() throws Exception {
        var player = new com.sieglings.persistence.entity.AccountUser();
        player.setId("weekly-table");
        org.mockito.Mockito.when(accounts.findUser("Bearer weekly-table")).thenReturn(player);
        List<List<Integer>> seen = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            SiegeRun run = run(service.newWeeklyRun("Bearer weekly-table"));
            for (int k = 0; k < i * 7; k++) run.nextRngStep(); // one player has rolled more on the way
            SiegeNode table = tableOf(run, 0);
            sit(run, 0);
            seen.add(List.of(table.getId(), run.getTable().draw));
        }
        assertEquals(seen.get(0), seen.get(1));
    }

    @Test
    @SuppressWarnings("unchecked")
    void aSaveFromBeforeTheTableMeetsItsFirstOneInTheNextLand() throws Exception {
        SiegeRun run = run(start());
        service.saveRun(run.getToken());
        Map<String, Object> old = JSON.readValue(SAVES.get(run.getToken()), Map.class);
        for (Map<String, Object> n : (List<Map<String, Object>>) old.get("map")) {
            if ("TABLE".equals(n.get("type"))) { n.put("type", "EVENT"); n.put("label", "Event"); }
        }
        assertFalse(old.containsKey("heldCards") || old.containsKey("table"), "nothing is written that a run does not use");
        SAVES.put(run.getToken(), JSON.writeValueAsString(old));
        SiegeRun loaded = reload(run);
        assertTrue(loaded.getMap().stream().noneMatch(n -> n.getType() == NodeType.TABLE));
        beatBoss(loaded, 0);
        assertEquals(1, loaded.getBossKills());
        assertNotNull(tableOf(loaded, 1));
    }

    // ---- helpers -----------------------------------------------------------------

    private Map<String, Object> start() { return start("STANDARD"); }

    private Map<String, Object> start(String mode) {
        var bob = content.selectableKnights().stream().filter(k -> "squire-bob".equals(k.getId())).findFirst().orElseThrow();
        Map<String, Object> reply = service.newRun(null, bob.getId(),
                SiegeStarterTestSupport.starterIds(content, bob, SiegeStarterTestSupport.freeSelectable(content).getFirst()), mode);
        try { teach(run(reply)); } catch (Exception e) { throw new IllegalStateException(e); }
        return reply;
    }

    /** A second move for each Siegeling, as a few spoils would have given it: a starter has one. */
    private static void teach(SiegeRun run) {
        for (Combatant c : run.getParty()) {
            AbilitySpec shout = new AbilitySpec("shout", "Shout", c.getElement(), Effect.DAMAGE, 1, TargetKind.ENEMY_SINGLE, 1, "Loud.");
            for (int i = 0; i < 2; i++) run.getDeckTemplates().add(new SiegeCard("shout-" + c.getId() + i, c.getId(), shout));
        }
    }

    private SiegeRun atTable(int land) throws Exception { return atTable(land, "STANDARD"); }

    private SiegeRun atTable(int land, String mode) throws Exception {
        SiegeRun run = run(start(mode));
        sit(run, land);
        return run;
    }

    /** Walks onto this Land's table. */
    private void sit(SiegeRun run, int land) {
        run.setBossKills(land);
        run.setWatcherName(null);
        SiegeTable.place(run, new Random(5));
        standBefore(run, NodeType.TABLE, land);
        service.enterNode(run.getToken(), tableOf(run, land).getId());
        assertNotNull(run.getTable());
    }

    private static void standBefore(SiegeRun run, NodeType type, int land) {
        for (SiegeNode node : run.getMap()) {
            if (node.getType() != type || SiegeWatch.landOf(node) != land || node.getRow() == 0) continue;
            SiegeNode from = run.getMap().stream().filter(n -> n.getNext().contains(node.getId())).findFirst().orElseThrow();
            node.setRevealed(true);
            from.setCleared(true);
            run.setCurrentNodeId(from.getId());
            return;
        }
        throw new IllegalStateException("no " + type + " in Land " + land);
    }

    private void beatBoss(SiegeRun run, int land) {
        standBefore(run, NodeType.BOSS, land);
        service.enterNode(run.getToken(), run.reachableNodeIds().get(0));
        run.getBattle().setPhase(BattlePhase.WON);
        service.continueRun(run.getToken(), null);
    }

    /** Stakes the strongest move against a black token. */
    private SiegeTable.Offer lose(SiegeRun run) throws Exception {
        rig(run, SiegeTuning.TABLE_TOKENS);
        SiegeTable.Offer offer = run.getTable().offers.get(0);
        service.tableStake(run.getToken(), "t0", false, false);
        assertFalse(run.getHeldCards().isEmpty());
        return offer;
    }

    private static void rig(SiegeRun run, int draw) { run.setTable(new SiegeTable.Sitting(run.getTable().offers, draw)); }

    private void openBroker(SiegeRun run) throws Exception {
        var open = SiegeService.class.getDeclaredMethod("openBroker", SiegeRun.class);
        open.setAccessible(true);
        open.invoke(service, run);
    }

    private static SiegeNode tableOf(SiegeRun run, int land) {
        List<SiegeNode> found = run.getMap().stream().filter(n -> n.getType() == NodeType.TABLE && SiegeWatch.landOf(n) == land).toList();
        assertEquals(1, found.size(), "one table in Land " + land);
        return found.get(0);
    }

    private Map<?, ?> table(SiegeRun run) { return (Map<?, ?>) service.state(run.getToken()).get("table"); }

    private SiegeRun run(Map<String, Object> response) throws Exception { return runs((String) response.get("token")); }

    private SiegeRun runs(String token) throws Exception {
        Object session = sessions().get(token);
        Field f = session.getClass().getDeclaredField("run");
        f.setAccessible(true);
        return (SiegeRun) f.get(session);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> sessions() throws Exception {
        Field f = SiegeService.class.getDeclaredField("runs");
        f.setAccessible(true);
        return (Map<String, Object>) f.get(service);
    }

    private SiegeRun reload(SiegeRun run) throws Exception {
        sessions().remove(run.getToken());
        service.state(run.getToken());
        return runs(run.getToken());
    }
}
