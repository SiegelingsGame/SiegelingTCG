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
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The map's rules: real forks, face-down cards nobody can read off the wire, the
 * lantern's oil, the bounty for a step in the dark and the boss's seals, all of it
 * surviving a save and a reload.
 */
@SpringBootTest
class SiegeMapNavigationTest {

    /** Keeps each save as JSON, the way it would leave the process. */
    static final Map<String, String> SAVES = new ConcurrentHashMap<>();
    static final ObjectMapper JSON = new ObjectMapper();

    @TestConfiguration
    static class Stores {
        @Bean @Primary
        SiegeCheckpointStore jsonStore() {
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

    // ---- the shape of a Land -----------------------------------------------

    @Test
    void neighboursDisagreeAndOnlyLandmarksAreDealtFaceUp() {
        int calls = 0, forks = 0;
        for (int seed = 0; seed < 200; seed++) {
            SiegeRun run = new SiegeRun("shape-" + seed);
            List<SiegeNode> map = run.getMap();
            map.addAll(content.generateMap(new Random(seed)));
            for (int land = 0; land < 3; land++) {
                SiegeLand.roll(null, land, content.defaultPalette(), new Random(seed)).themeMap(run, land, new Random(seed + land));
            }
            Set<Integer> led = new HashSet<>(), landmarks = new HashSet<>();
            for (SiegeNode node : map) {
                led.addAll(node.getNext());
                node.getNext().stream().filter(id -> run.nodeById(id).getRow() == node.getRow() + 2).forEach(landmarks::add);
            }
            for (SiegeNode node : map) {
                int row = SiegeWatch.rowInLand(node);
                boolean landmark = landmarks.contains(node.getId());
                assertEquals(row < 1 || row > 5 || landmark, node.isRevealed(), "only openers, camps, bosses and landmarks are face-up");
                if (landmark) assertTrue(node.getType() != NodeType.ELITE, "a shortcut never ends on an Elite");
                if (row > 4 || node.getNext().size() < 2) continue;
                forks++;
                if (node.getNext().stream().map(id -> SiegeWatch.Sign.of(run.nodeById(id).getType())).distinct().count() > 1) calls++;
            }
            for (int r = 0; r < 24; r++) {
                int row = r, inLand = r % SiegeContentService.SEGMENT_ROWS;
                if (inLand < 1 || inLand > 5) continue;
                List<SiegeNode> stops = map.stream().filter(n -> n.getRow() == row).toList();
                assertTrue(stops.stream().anyMatch(SiegeNode::isBattle), "row " + r + " has a fight (seed " + seed + ")");
                assertTrue(stops.stream().anyMatch(n -> !n.isBattle()), "row " + r + " has somewhere else to go (seed " + seed + ")");
                assertTrue(stops.stream().allMatch(n -> led.contains(n.getId())), "nothing on row " + r + " is cut off");
                for (int i = 1; i < stops.size(); i++) {
                    assertTrue(SiegeWatch.Sign.of(stops.get(i).getType()) != SiegeWatch.Sign.of(stops.get(i - 1).getType()),
                            "neighbours on row " + r + " show the same sign (seed " + seed + ")");
                }
            }
        }
        // The rest are a lone way up beside a pass or a side road, which differ in length instead.
        assertTrue(calls > forks * .9, calls + " of " + forks + " forks offer two different signs");
    }

    @Test
    void theOnlyWayOnTurnsOverAsTheStopClosesAndIsNoStepInTheDark() throws Exception {
        SiegeRun run = run(start());
        SiegeNode from = run.getMap().stream().filter(n -> SiegeWatch.rowInLand(n) >= 1 && SiegeWatch.rowInLand(n) <= 3
                && run.nodeById(n.getNext().get(0)).getType() != NodeType.TABLE).findFirst().orElseThrow(); // a table with nothing to want pays
        SiegeNode only = run.nodeById(from.getNext().get(0));
        from.getNext().subList(1, from.getNext().size()).clear();
        only.setRevealed(false);
        run.setCurrentNodeId(from.getId());
        run.setInSmith(true);
        service.smithLeave(run.getToken());
        assertTrue(only.isRevealed());
        assertTrue(reload(run).nodeById(only.getId()).isRevealed(), "saved with the stop it follows");
        int gold = run.getGold();
        SiegeRun now = runs(run.getToken());
        service.enterNode(now.getToken(), only.getId());
        assertEquals(0, now.getWatcherSeals());
        assertEquals(gold, now.getGold());
    }

    @Test
    void theLightFollowsStepsAlongASideRoadAndOverAPass() throws Exception {
        SiegeRun run = run(start());
        SiegeNode at = run.getMap().stream().filter(n -> SiegeWatch.landOf(n) == 0 && n.getNext().stream()
                .anyMatch(id -> run.nodeById(id).getRow() == n.getRow())).findFirst().orElseThrow();
        run.getMap().stream().filter(n -> SiegeWatch.rowInLand(n) >= 1 && SiegeWatch.rowInLand(n) <= 5).forEach(n -> n.setRevealed(false));
        at.setCleared(true);
        run.setCurrentNodeId(at.getId());
        Set<Integer> want = new HashSet<>(at.getNext());
        at.getNext().forEach(id -> want.addAll(run.nodeById(id).getNext()));
        want.removeIf(id -> run.nodeById(id).isRevealed());
        assertEquals(want, new HashSet<>(SiegeWatch.lanternReach(run).stream().map(SiegeNode::getId).toList()));
        assertTrue(SiegeWatch.landIsDark(run));
    }

    // ---- secrets -------------------------------------------------------------

    @Test
    void aFaceDownStopLeavesTheServerAsItsSignAndNothingElse() throws Exception {
        for (int i = 0; i < 12; i++) {
            Map<String, Object> response = start();
            SiegeRun run = run(response);
            assertHidden(run, response);
            assertHidden(run, service.enterNode(run.getToken(), run.reachableNodeIds().get(0)));
        }
    }

    /** Every face-down node carries only these keys, and no name of a hidden stop appears near the map. */
    private void assertHidden(SiegeRun run, Map<String, Object> response) throws Exception {
        int faceDown = 0;
        for (Map<String, Object> n : maps(response.get("map"))) {
            SiegeNode node = run.nodeById((Integer) n.get("id"));
            if (node.isRevealed()) { assertEquals(node.getType().name(), n.get("type")); continue; }
            faceDown++;
            assertEquals(Set.of("id", "row", "col", "type", "sign", "label", "cleared", "current", "reachable", "next"), n.keySet());
            assertEquals("HIDDEN", n.get("type"));
            boolean here = SiegeWatch.landOf(node) == run.getBossKills();
            SiegeWatch.Sign sign = here ? SiegeWatch.Sign.of(node.getType()) : SiegeWatch.Sign.UNKNOWN;
            assertEquals(sign.name(), n.get("sign"), "a Land not yet reached does not even show its signs");
            assertEquals(sign.label, n.get("label"));
        }
        assertTrue(faceDown > 0);
        Map<String, Object> rest = new LinkedHashMap<>(response);
        rest.keySet().removeAll(Set.of("map", "land", "landHistory"));
        String wire = JSON.writeValueAsString(rest);
        for (SiegeNode node : run.getMap()) {
            if (node.isRevealed() || node.isBattle() || node.getType() == NodeType.REST) continue;
            assertFalse(wire.contains("\"" + node.getLabel() + "\""), node.getLabel() + " leaked outside the map");
        }
    }

    // ---- lantern ---------------------------------------------------------------

    @Test
    void aLightTurnsTwoRowsCostsOneOilAndIsSaved() throws Exception {
        SiegeRun run = run(start());
        run.setPathfinderUsed(true);
        int oil = run.getOil();
        List<SiegeNode> reach = SiegeWatch.lanternReach(run);
        assertFalse(reach.isEmpty());
        assertTrue(reach.stream().noneMatch(n -> SiegeWatch.rowInLand(n) == 0),
                "from the start the openers are already showing, so the light looks past them");

        Map<String, Object> lit = service.lightLantern(run.getToken());

        assertEquals(oil - 1, run.getOil());
        assertTrue(reach.stream().allMatch(SiegeNode::isRevealed));
        assertEquals("LIGHT", ((Map<?, ?>) lit.get("mapEvent")).get("kind"));
        SiegeRun loaded = reload(run);
        assertEquals(oil - 1, loaded.getOil());
        assertTrue(reach.stream().allMatch(n -> loaded.nodeById(n.getId()).isRevealed()));
        assertThrows(IllegalArgumentException.class, () -> service.lightLantern(run.getToken()), "nothing left in reach");
        assertEquals(oil - 1, loaded.getOil(), "a refused light is free");
    }

    @Test
    void thePathfinderLightsOncePerLandForFree() throws Exception {
        SiegeRun run = run(start());
        run.setPathfinderUsed(false);
        var home = run.getParty().getFirst().getElement();
        SiegeLand land = null;
        for (int seed = 0; land == null; seed++) {
            SiegeLand roll = SiegeLand.roll(null, 0, content.defaultPalette(), new Random(seed));
            if (roll.favors(home)) land = roll;
        }
        run.setLand(land);
        run.setOil(0);
        service.lightLantern(run.getToken());
        assertEquals(0, run.getOil());
        assertTrue(run.isPathfinderUsed());
        step(run, 0);
        clearStop(run);
        step(run, run.reachableNodeIds().size() - 1);
        assertThrows(IllegalArgumentException.class, () -> service.lightLantern(run.getToken()));
    }

    @Test
    void theLanternRefusesWhenDryAndDuringAFight() throws Exception {
        SiegeRun run = run(start());
        run.setPathfinderUsed(true);
        run.setOil(0);
        assertTrue(assertThrows(IllegalArgumentException.class, () -> service.lightLantern(run.getToken()))
                .getMessage().contains("dry"));
        run.setOil(2);
        service.enterNode(run.getToken(), run.reachableNodeIds().get(0));
        assertNotNull(run.getBattle());
        assertThrows(IllegalArgumentException.class, () -> service.lightLantern(run.getToken()));
        assertEquals(2, run.getOil());
    }

    @Test
    void oilNeverPassesTheCapAndTheLampAndTheBedAreOneChoice() throws Exception {
        SiegeRun run = run(start());
        run.setOil(99);
        assertEquals(SiegeTuning.LANTERN_MAX_OIL, run.getOil());
        run.setOil(1);
        SiegeNode camp = standBefore(run, NodeType.REST);
        service.enterNode(run.getToken(), camp.getId());
        CampOption lamp = option(run, "TRIM_LAMP");
        service.campChoose(run.getToken(), lamp.id);
        assertEquals(Math.min(SiegeTuning.LANTERN_MAX_OIL, 1 + SiegeTuning.LANTERN_TRIM_OIL), run.getOil());
        assertTrue(option(run, "REST").used, "nobody rests on a night spent on the lamp");
        assertThrows(IllegalArgumentException.class, () -> service.campChoose(run.getToken(), option(run, "REST").id));
    }

    @Test
    void aFightTheLanternShowedStartsWithAShieldAndNoOtherDoes() throws Exception {
        SiegeRun run = run(start());
        run.setPathfinderUsed(true);
        service.lightLantern(run.getToken());
        clearOpener(run);
        service.saveRun(run.getToken());
        SiegeRun now = reload(run);
        SiegeNode lit = now.getMap().stream().filter(n -> n.isLit() && n.isBattle()).findFirst().orElseThrow();
        assertEquals(true, onMap(now, lit.getId()).get("lit"));
        now.nodeById(now.getCurrentNodeId()).getNext().add(lit.getId());
        service.enterNode(now.getToken(), lit.getId());
        int withLight = now.getParty().getFirst().getShield();
        clearStop(now);
        assertNull(onMap(now, lit.getId()).get("lit"), "spent with the fight");

        // Turned up without the lantern: the same fight, no head start.
        SiegeNode seen = now.reachableNodeIds().stream().map(now::nodeById).findFirst().orElseThrow();
        now.replaceNode(seen.retyped(NodeType.BATTLE, "Skirmish"));
        now.nodeById(seen.getId()).setRevealed(true);
        now.nodeById(seen.getId()).setLit(false);
        service.enterNode(now.getToken(), seen.getId());
        assertEquals(SiegeTuning.LANTERN_FIGHT_SHIELD, withLight - now.getParty().getFirst().getShield());
    }

    @Test
    void theCampBeforeABossAlwaysSellsOilUnlessTheLanternIsFull() throws Exception {
        for (int i = 0; i < 12; i++) {
            SiegeRun run = run(start());
            SiegeNode camp = run.getMap().stream().filter(n -> SiegeWatch.rowInLand(n) == 6).findFirst().orElseThrow();
            SiegeNode before = run.getMap().stream().filter(n -> n.getNext().contains(camp.getId())).findFirst().orElseThrow();
            before.setCleared(true);
            run.setCurrentNodeId(before.getId());
            run.setOil(2);
            run.addGold(100);
            service.enterNode(run.getToken(), camp.getId());
            int gold = run.getGold();
            assertTrue(run.getCampOptions().stream().noneMatch(o -> "SHOP_HEAL".equals(o.kind)), "a camp heals by resting only");
            service.campChoose(run.getToken(), option(run, "SHOP_OIL").id);
            assertEquals(3, run.getOil());
            assertEquals(gold - SiegeTuning.LANTERN_OIL_COST, run.getGold());
            // The lamp was offered while there was room; now it would spend the night for nothing.
            assertThrows(IllegalArgumentException.class, () -> service.campChoose(run.getToken(), option(run, "TRIM_LAMP").id));
            assertFalse(option(run, "REST").used);
            assertNotNull(serialized(run).get("lantern"), "the oil stays on show where nothing is left to light");
        }
    }

    // ---- scouts and repeats ----------------------------------------------------------

    @Test
    @SuppressWarnings("unchecked")
    void aSiegelingScoutsOneCardItsElementKnowsOncePerLand() throws Exception {
        SiegeRun run = atAForkNobodyIsHomeIn();
        var scouts = SiegeWatch.scouts(run);
        SiegeNode card = scouts.keySet().iterator().next();
        Map<String, Object> lantern = (Map<String, Object>) serialized(run).get("lantern");
        assertEquals(scouts.size(), ((List<?>) lantern.get("readers")).size());
        int oil = run.getOil();

        Map<String, Object> after = service.scoutCard(run.getToken(), card.getId());

        assertTrue(card.isRevealed());
        assertFalse(card.isLit(), "a look is not a light, so no shield");
        assertEquals(oil, run.getOil());
        assertEquals(0, run.getWatcherSeals());
        assertEquals("SCOUT", ((Map<?, ?>) after.get("mapEvent")).get("kind"));
        SiegeRun loaded = reload(run);
        assertTrue(loaded.nodeById(card.getId()).isRevealed(), "saved, so closing the app gives no second look");
        assertTrue(loaded.isPathfinderUsed());
        assertTrue(SiegeWatch.scouts(loaded).isEmpty());
        assertThrows(IllegalArgumentException.class, () -> service.scoutCard(loaded.getToken(), card.getId()));
    }

    @Test
    void onlyTheLivingScoutAndOnlyACardBesideThePartyTheyKnow() throws Exception {
        SiegeRun run = atAForkNobodyIsHomeIn();
        SiegeNode card = SiegeWatch.scouts(run).keySet().iterator().next();
        int far = run.getMap().stream().filter(n -> !run.reachableNodeIds().contains(n.getId()) && !n.isRevealed()).findFirst().orElseThrow().getId();
        assertThrows(IllegalArgumentException.class, () -> service.scoutCard(run.getToken(), far));
        run.getParty().forEach(c -> c.setHp(0));
        assertThrows(IllegalArgumentException.class, () -> service.scoutCard(run.getToken(), card.getId()));
        assertFalse(card.isRevealed());
        assertFalse(run.isPathfinderUsed());
    }

    @Test
    void aLandDealsNoMinigameAndNoEventTwice() throws Exception {
        for (int i = 0; i < 40; i++) {
            SiegeRun run = run(start());
            List<String> seen = new ArrayList<>();
            // More strange stops than any road through a Land can hold.
            for (int stop = 0; stop < 6; stop++) {
                SiegeNode at = run.getMap().get(stop);
                SiegeNode next = run.getMap().get(stop + 1).retyped(stop % 2 == 0 ? NodeType.TREASURE : NodeType.EVENT, "stop");
                run.replaceNode(next);
                next.setRevealed(true);
                at.setCleared(true);
                at.getNext().add(next.getId());
                run.setCurrentNodeId(at.getId());
                service.enterNode(run.getToken(), next.getId());
                seen.add(run.isInMinigame() ? run.getMinigameType() : run.isInCache() ? run.getCacheGame() : run.getEventTitle());
                run.setInMinigame(false);
                run.setInEvent(false);
                clearStop(run);
                service.saveRun(run.getToken());
                run = reload(run);
            }
            assertEquals(seen.size(), new HashSet<>(seen).size(), "dealt twice: " + seen);
        }
    }

    /** Past the opener, at a fork with a card somebody knows, in a Land that is home to none of them. */
    private SiegeRun atAForkNobodyIsHomeIn() throws Exception {
        for (int i = 0; i < 60; i++) {
            SiegeRun run = run(start());
            clearOpener(run);
            if (SiegeWatch.pathfinder(run) == null && !SiegeWatch.scouts(run).isEmpty()) return run;
        }
        throw new IllegalStateException("no such start in 60");
    }

    // ---- the step in the dark ----------------------------------------------------

    @Test
    void aStepInTheDarkPaysOnceAndGrowsUntilTheLanternIsLit() throws Exception {
        SiegeRun run = run(start());
        assertEquals(SiegeTuning.darkStepGold(0) + SiegeTuning.DARK_STEP_GOLD_GROWTH, SiegeTuning.darkStepGold(1));
        clearOpener(run);
        int gold = run.getGold();
        int promised = (Integer) ((Map<?, ?>) serialized(run).get("lantern")).get("darkGold");
        int id = darkStop(run);

        Map<String, Object> response = service.enterNode(run.getToken(), id);

        assertEquals(gold + promised, run.getGold(), "the tray's price is the price paid");
        assertEquals("DARK", ((Map<?, ?>) response.get("mapEvent")).get("kind"));
        assertEquals(1, run.getDarkStreak());
        assertEquals(1, run.getWatcherSeals());
        // A second tap: a fight hands back the fight, any other stop refuses. Neither pays.
        if (run.getBattle() != null) service.enterNode(run.getToken(), id);
        else assertThrows(IllegalArgumentException.class, () -> service.enterNode(run.getToken(), id));
        assertEquals(gold + promised, run.getGold());
        clearStop(run);
        run.setOil(1);
        service.lightLantern(run.getToken());
        assertEquals(0, run.getDarkStreak());
    }

    @Test
    void theBossDoesNotSeeASideRoad() throws Exception {
        for (int i = 0; i < 40; i++) {
            SiegeRun run = run(start());
            SiegeNode to = run.getMap().stream().filter(n -> n.getRow() >= 1 && n.getRow() <= 5)
                    .flatMap(n -> n.getNext().stream().map(run::nodeById).filter(m -> m.getRow() == n.getRow()))
                    .findFirst().orElse(null);
            if (to == null) continue;
            SiegeNode from = run.getMap().stream().filter(n -> n.getRow() == to.getRow() && n.getNext().contains(to.getId())).findFirst().orElseThrow();
            from.setCleared(true);
            run.setCurrentNodeId(from.getId());
            to.setRevealed(false);
            int gold = run.getGold();

            Map<?, ?> event = (Map<?, ?>) service.enterNode(run.getToken(), to.getId()).get("mapEvent");

            assertTrue(run.getGold() > gold, "the nerve is still paid");
            assertEquals(Boolean.TRUE, event.get("unseen"));
            assertEquals(0, run.getWatcherSeals());
            assertTrue(run.getMap().stream().noneMatch(SiegeNode::isSealed));
            SiegeRun loaded = reload(run);
            assertEquals(0, loaded.getWatcherSeals());
            return;
        }
        throw new AssertionError("no side road in 40 maps");
    }

    @Test
    void quittingOnTheTurnedCardNeitherUndoesTheStepNorPaysItTwice() throws Exception {
        SiegeRun run;
        // A few cards have a single way on, where quitting could not change the choice anyway.
        do { run = run(start()); clearOpener(run); } while (run.reachableNodeIds().size() < 2);
        int before = run.getCurrentNodeId();
        int id = darkStop(run);
        int gold = run.getGold();
        service.enterNode(run.getToken(), id);
        int paid = run.getGold();
        assertTrue(paid > gold);

        SAVES.put(run.getToken(), SAVES.get(run.getToken())); // whatever was on disk when the app died
        SiegeRun loaded = reload(run);
        if (loaded.getCurrentNodeId() == before) {
            assertEquals(List.of(id), loaded.reachableNodeIds(), "the only way on is the card that was turned");
            assertEquals(paid, loaded.getGold());
            assertEquals(1, loaded.getWatcherSeals());
            service.enterNode(loaded.getToken(), id);
        }
        assertEquals(id, loaded.getCurrentNodeId());
        assertEquals(paid, loaded.getGold(), "the bounty is paid once");
        assertEquals(1, loaded.getWatcherSeals(), "and answered once");
    }

    // ---- seals ---------------------------------------------------------------------

    @Test
    void aSealNeverClosesTheLastOpenRoad() throws Exception {
        for (int i = 0; i < 40; i++) {
            SiegeRun run = run(start());
            Random walk = new Random(i);
            clearOpener(run);
            int unseen = 0;
            for (int row = 1; row <= 5; row++) {
                List<Integer> open = run.reachableNodeIds();
                SiegeNode to = run.nodeById(open.get(walk.nextInt(open.size())));
                to.setRevealed(false);
                if (to.getRow() == run.currentNode().getRow()) unseen++;
                service.enterNode(run.getToken(), to.getId());
                assertTrue(SiegeWatch.sealsOnBoard(run, 0) <= SiegeTuning.SEALS_ON_BOARD);
                assertSomeRoadIsOpen(run, to);
                clearStop(run);
            }
            assertEquals(5 - unseen, run.getWatcherSeals(), "every dark step up the road gives the boss a seal, on the board or not");
        }
    }

    /** From here and from every stop still ahead there is an exit without a seal on it. */
    private void assertSomeRoadIsOpen(SiegeRun run, SiegeNode from) {
        List<SiegeNode> ahead = new ArrayList<>(List.of(from));
        for (int i = 0; i < ahead.size(); i++) {
            SiegeNode node = ahead.get(i);
            if (SiegeWatch.rowInLand(node) >= 6) continue;
            assertTrue(node.getNext().stream().anyMatch(id -> !run.nodeById(id).isSealed()), "walled in at row " + node.getRow());
            node.getNext().stream().map(run::nodeById).filter(n -> !ahead.contains(n)).forEach(ahead::add);
        }
    }

    @Test
    void breakingASealPaysAnItemAndTheBossWearsWhatIsLeft() throws Exception {
        SiegeRun run = run(start());
        run.setWatcherSeals(2);
        SiegeNode stop = standBefore(run, NodeType.BATTLE);
        SiegeNode sealed = stop.retyped(NodeType.BATTLE, "Sealed");
        sealed.setSealed(true);
        sealed.setSealedOver("Buried Cache");
        sealed.setRevealed(true);
        run.replaceNode(sealed);
        service.enterNode(run.getToken(), sealed.getId());
        assertTrue(run.getBattle().getCombatants().stream().filter(c -> c.getSide() == Side.ENEMY).allMatch(c -> c.getShield() >= 6),
                "a sealed stop is an ambush");
        int items = run.getInventory().size() + run.getKnightBag().size();
        run.getBattle().setPhase(BattlePhase.WON);
        service.continueRun(run.getToken(), null);
        assertEquals(1, run.getWatcherSeals());
        assertEquals(items + 1, run.getInventory().size() + run.getKnightBag().size());

        int plain = bossHealth(0), worn = bossHealth(2);
        assertEquals(Math.round(plain * (1 + 2 * SiegeTuning.SEAL_BOSS_HP_PCT / 100.0)), worn, 1.0);
    }

    /** The leader's health for the same seeded boss fight, wearing this many seals. */
    private int bossHealth(int seals) throws Exception {
        SiegeRun run = run(start());
        run.setSeed(4242L);
        run.setLand(null);
        run.getParty().subList(1, run.getParty().size()).clear();
        SiegeNode boss = standBefore(run, NodeType.BOSS);
        run.setEnemiesDefeated(1);
        run.setWatcherSeals(seals);
        setRngStep(run, 100);
        Map<String, Object> state = service.enterNode(run.getToken(), boss.getId());
        String named = (String) ((Map<?, ?>) state.get("watcher")).get("name");
        Combatant leader = run.getBattle().getCombatants().stream().filter(Combatant::isLeader).findFirst().orElseThrow();
        assertTrue(leader.getName().contains(named), "the boss in the fight is the one that watched");
        return leader.getMaxHp();
    }

    // ---- weekly and old saves ---------------------------------------------------------

    @Test
    void aWeeklyMapIsTheSameForEveryoneSealsAndAll() throws Exception {
        var player = new com.sieglings.persistence.entity.AccountUser();
        player.setId("weekly-map");
        org.mockito.Mockito.when(accounts.findUser("Bearer weekly-map")).thenReturn(player);
        List<String> seen = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            SiegeRun run = run(service.newWeeklyRun("Bearer weekly-map"));
            StringBuilder story = new StringBuilder(run.getWatcherName());
            run.getMap().forEach(n -> story.append(n.getType()).append(n.getNext()));
            clearOpener(run);
            for (int row = 1; row <= 4; row++) {
                // One player lights, the other does not: the seals must not care.
                if (i == 1 && row == 3) run.nextRngStep();
                SiegeNode to = run.nodeById(run.reachableNodeIds().get(0));
                to.setRevealed(false);
                service.enterNode(run.getToken(), to.getId());
                run.getMap().stream().filter(SiegeNode::isSealed).forEach(n -> story.append('|').append(n.getId()).append(n.getSealedOver()));
                clearStop(run);
            }
            seen.add(story.toString());
        }
        assertEquals(seen.get(0), seen.get(1));
        assertTrue(seen.get(0).contains("|"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void aSaveFromBeforeTheLanternLoadsFaceUpAndPlaysOn() throws Exception {
        SiegeRun run = run(start());
        clearOpener(run);
        service.saveRun(run.getToken());
        Map<String, Object> old = JSON.readValue(SAVES.get(run.getToken()), Map.class);
        List.of("oil", "pathfinderUsed", "watcherName", "watcherSeals", "darkStreak", "committedNodeId").forEach(old::remove);
        for (Map<String, Object> n : (List<Map<String, Object>>) old.get("map")) {
            List.of("revealed", "sealed", "sealedOver", "darkSpoils", "lit").forEach(n::remove);
        }
        SAVES.put(run.getToken(), JSON.writeValueAsString(old));

        SiegeRun loaded = reload(run);
        assertTrue(loaded.getMap().stream().allMatch(SiegeNode::isRevealed));
        Map<String, Object> state = serialized(loaded);
        assertNull(state.get("lantern"), "nothing to turn over, so no lantern");
        assertNotNull(((Map<?, ?>) state.get("watcher")).get("name"));
        int gold = loaded.getGold();
        service.enterNode(loaded.getToken(), loaded.reachableNodeIds().get(0));
        assertEquals(gold, loaded.getGold());
        assertEquals(0, loaded.getWatcherSeals());
        assertThrows(IllegalArgumentException.class, () -> service.lightLantern(loaded.getToken()));
    }

    /** A save written by the first lantern-and-seals build: every road one row long, two sealed stops, one oil. */
    @Test
    void aSaveFromTheFirstLanternBuildKeepsItsRoadsOilAndSealsAndReachesTheBoss() throws Exception {
        try (var in = getClass().getResourceAsStream("/siege/round1-save.json")) {
            SAVES.put("round1-save", new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
        Map<String, Object> state = service.state("round1-save");
        SiegeRun run = runs("round1-save");
        assertEquals(1, run.getOil());
        assertEquals(2, run.getWatcherSeals());
        assertEquals(2, SiegeWatch.sealsOnBoard(run, 0));
        assertNull(state.get("landRoads"), "an old map has no shortcuts to name");
        assertNotNull(state.get("lantern"));
        Set<Integer> reach = new HashSet<>(SiegeWatch.lanternReach(run).stream().map(SiegeWatch::rowInLand).toList());
        assertEquals(Set.of(3, 4), reach);
        service.lightLantern(run.getToken());
        assertEquals(0, run.getOil());
        while (run.currentNode().getType() != NodeType.BOSS) {
            SiegeNode to = run.nodeById(run.reachableNodeIds().get(0));
            service.enterNode(run.getToken(), to.getId());
            if (to.getType() != NodeType.BOSS) { clearStop(run); service.saveRun(run.getToken()); run = reload(run); }
        }
        run.getBattle().setPhase(BattlePhase.WON);
        service.continueRun(run.getToken(), null);
        assertEquals(1, run.getBossKills());
        assertEquals(RunStatus.ACTIVE, run.getStatus());
    }

    /** A run in progress when the boss's table shipped: no table on its first map, one in every Land after it. */
    @Test
    void aSaveFromBeforeTheTableFinishesItsLandAndMeetsATableInTheNext() throws Exception {
        try (var in = getClass().getResourceAsStream("/siege/round2-save.json")) {
            SAVES.put("round2-save", new String(in.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
        Map<String, Object> state = service.state("round2-save");
        SiegeRun run = runs("round2-save");
        assertNotNull(state.get("landRoads"));
        assertTrue(run.getMap().stream().noneMatch(n -> n.getType() == NodeType.TABLE));
        assertTrue(run.getMap().stream().anyMatch(SiegeNode::isCleared), "it kept its place on the road");
        for (int land = 1; land <= 2; land++) {
            while (true) {
                SiegeNode to = run.nodeById(run.reachableNodeIds().get(0));
                service.enterNode(run.getToken(), to.getId());
                if (to.getType() == NodeType.BOSS) break;
                if (run.getBattle() == null && run.nodeById(to.getId()).getType() == NodeType.TABLE) service.tableLeave(run.getToken());
                else clearStop(run);
                service.saveRun(run.getToken());
                run = reload(run);
            }
            run.getBattle().setPhase(BattlePhase.WON);
            service.continueRun(run.getToken(), null);
            assertEquals(land, run.getBossKills());
            int here = land;
            assertEquals(1, run.getMap().stream().filter(n -> n.getType() == NodeType.TABLE && SiegeWatch.landOf(n) == here).count());
            SiegeRoads.Lean roads = SiegeRoads.leanOf(run.getMap().stream().filter(n -> SiegeWatch.landOf(n) == here).toList());
            assertTrue(run.getLand().roads() == null || run.getLand().roads() == roads, "the new Land fits the roads the old build drew");
            run.setAwaitingBoonPick(false);
            run.setPendingRecruit(null);
            run.getLandBoonOffer().clear();
            clearStop(run);
            service.saveRun(run.getToken());
            run = reload(run);
        }
    }

    @Test
    void theMapSaysWhatLevelItsBossExpects() throws Exception {
        Map<String, Object> state = start();
        Map<?, ?> watcher = (Map<?, ?>) state.get("watcher");
        assertEquals(SiegeTuning.bossLevel(0), watcher.get("levelAim"));
        assertEquals(1, watcher.get("warbandLevel"));
        assertNotNull(state.get("landRoads"));
        SiegeRun run = run(state);
        run.setBossKills(3);
        assertNull(((Map<?, ?>) serialized(run).get("watcher")).get("levelAim"), "nobody measured a fourth Land");
    }

    @Test
    void theMapCountsTheFallenBeforeABoss() throws Exception {
        SiegeRun run = run(start());
        assertEquals(0, ((Map<?, ?>) serialized(run).get("watcher")).get("fallen"));
        run.getParty().getFirst().setHp(0);
        Map<?, ?> watcher = (Map<?, ?>) serialized(run).get("watcher");
        assertEquals(1, watcher.get("fallen"), "the level only averages the living, so an empty place needs its own count");
        assertEquals(run.getParty().size(), watcher.get("warbandSize"));
        run.setBossKills(3);
        assertEquals(1, ((Map<?, ?>) serialized(run).get("watcher")).get("fallen"), "and it counts in every Land");
    }

    // ---- helpers ------------------------------------------------------------------------

    private Map<String, Object> start() {
        var bob = content.selectableKnights().stream().filter(k -> "squire-bob".equals(k.getId())).findFirst().orElseThrow();
        return service.newRun(null, bob.getId(),
                SiegeStarterTestSupport.starterIds(content, bob, SiegeStarterTestSupport.freeSelectable(content).getFirst()), "STANDARD");
    }

    private Map<String, Object> serialized(SiegeRun run) { return service.state(run.getToken()); }

    @SuppressWarnings("unchecked")
    private Map<String, Object> onMap(SiegeRun run, int id) {
        return ((List<Map<String, Object>>) serialized(run).get("map")).stream().filter(n -> n.get("id").equals(id)).findFirst().orElseThrow();
    }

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

    /** The process restarts: whatever the last save held is all there is. */
    private SiegeRun reload(SiegeRun run) throws Exception {
        sessions().remove(run.getToken());
        service.state(run.getToken());
        return runs(run.getToken());
    }

    private void step(SiegeRun run, int index) { service.enterNode(run.getToken(), run.reachableNodeIds().get(index)); }

    private void clearOpener(SiegeRun run) { step(run, 0); clearStop(run); }

    /** Settles whatever stop is open without playing it. */
    private void clearStop(SiegeRun run) {
        run.setBattle(null);
        run.currentNode().setCleared(true);
        run.getCampOptions().clear();
        run.getBrokerOptions().clear();
        run.getSmithOptions().clear();
        run.getCaravanOptions().clear();
        run.getPendingRewards().clear();
        run.setInCamp(false);
        run.setInCache(false);
        run.setInBroker(false);
        run.setInSmith(false);
        run.setInCaravan(false);
        run.setInEvent(false);
        run.setInRift(false);
        run.setTable(null);
        run.setInMinigame(false);
        run.getParty().forEach(c -> c.setHp(c.getMaxHp()));
        assertFalse(run.reachableNodeIds().isEmpty(), "the road must be open again");
    }

    private int darkStop(SiegeRun run) {
        int row = run.currentNode().getRow();
        List<Integer> ahead = run.reachableNodeIds().stream().filter(id -> run.nodeById(id).getRow() > row).toList();
        // Side roads are the exception, so a step in the dark here goes up the road.
        return ahead.stream().filter(id -> !run.nodeById(id).isRevealed()).findFirst().orElseGet(() -> {
            run.nodeById(ahead.get(0)).setRevealed(false);
            return ahead.get(0);
        });
    }

    /** Puts the party on a cleared stop with a stop of this type next, and returns that stop. */
    private SiegeNode standBefore(SiegeRun run, NodeType type) {
        for (SiegeNode node : run.getMap()) {
            if (node.getType() != type || node.getRow() == 0) continue;
            SiegeNode from = run.getMap().stream().filter(n -> n.getNext().contains(node.getId())).findFirst().orElseThrow();
            node.setRevealed(true);
            from.setCleared(true);
            run.setCurrentNodeId(from.getId());
            run.setBossKills(SiegeWatch.landOf(node));
            return node;
        }
        throw new IllegalStateException("no " + type + " on this map");
    }

    private static CampOption option(SiegeRun run, String kind) {
        return run.getCampOptions().stream().filter(o -> kind.equals(o.kind)).findFirst().orElseThrow();
    }

    private static void setRngStep(SiegeRun run, int step) throws Exception {
        Field f = SiegeRun.class.getDeclaredField("rngStep");
        f.setAccessible(true);
        if (f.getType() == long.class) f.setLong(run, step); else f.setInt(run, step);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> maps(Object list) { return (List<Map<String, Object>>) list; }
}
