package com.sieglings.campaign;

import com.sieglings.adventure.CampaignWildSupport;
import com.sieglings.model.GameState;
import com.sieglings.model.enums.Element;
import com.sieglings.service.CardDefinitionService;
import com.sieglings.service.GameService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CampaignServiceTest {

    @Mock CardDefinitionService cardDefs;
    @Mock GameService gameService;
    @Mock CampaignWildSupport wildSupport;
    @Mock com.sieglings.service.MovesPoolService movesPool;
    @Mock CampaignRunStore store;

    @InjectMocks CampaignService campaign;

    @BeforeEach
    void cards() {
        lenient().when(cardDefs.findCardCopy(anyString())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            if (List.of("sundile", "cacty", "fawny", "breezee", "pylord").contains(id)) {
                com.sieglings.model.SieglingCard card = new com.sieglings.model.SieglingCard();
                card.setId(id);
                card.setName(id);
                return Optional.of(card);
            }
            return Optional.empty();
        });
        lenient().when(store.latestTokenFor(anyString())).thenReturn(Optional.empty());
    }

    @Test
    void debugGrantOpensEveryLegendaryThenGivesTheSigils() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        campaign.debugGrant(run.token, "legendaries");
        for (String land : CampaignService.DEBUG_CORE_LANDS) {
            assertTrue(run.ralliedLandIds.contains(land), land);
            assertEquals("LEGENDARY", CampaignService.templeNext(run, com.sieglings.adventure.SiegeLand.byId(land)), land);
        }
        assertTrue(run.sigils.isEmpty());

        campaign.debugGrant(run.token, "sigils");
        assertEquals(Set.of("fire", "earth", "ice", "wind"), Set.copyOf(run.sigils));
        assertEquals("DONE", CampaignService.templeNext(run, com.sieglings.adventure.SiegeLand.byId("fire")));
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e).contains("all four Sigils")));
        assertThrows(IllegalArgumentException.class, () -> campaign.debugGrant(run.token, "gold"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void debugJumpsLandOnTheStoryBeatsAndCanRewind() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");

        campaign.debugGrant(run.token, "sigils");
        assertEquals("fire", run.area);
        assertEquals(CampaignRun.Phase.LAND, run.phase);
        assertEquals(Boolean.TRUE, story(run).get("ceremonyReady"));
        assertNull(run.outerKnightId);

        campaign.debugGrant(run.token, "squire");
        assertEquals("sanctuary", run.area);
        assertEquals("MEET", story(run).get("outerNext"));
        campaign.swearSquire(run.token);
        assertTrue(run.squireSworn);

        campaign.debugGrant(run.token, "ceremony");
        assertEquals("CEREMONY", story(run).get("outerNext"));
        assertFalse(run.actOneComplete);
        campaign.knightingCeremony(run.token);
        assertTrue(run.actOneComplete);

        campaign.debugGrant(run.token, "elders");
        assertEquals("sanctuary", run.area);
        assertEquals("LORD", ((Map<String, Object>) story(run).get("act2")).get("next"));
        assertEquals(0, run.lordTrials);

        campaign.debugGrant(run.token, "lords");
        assertEquals("ITERNITY", ((Map<String, Object>) story(run).get("act2")).get("next"));

        campaign.debugGrant(run.token, "cosmosis");
        assertTrue(run.iternityBonded);
        assertTrue(run.act2Hunted);
        assertEquals("COSMOSIS", ((Map<String, Object>) story(run).get("act2")).get("next"));
        assertEquals("sanctuary", run.area);

        // A later save can jump back to the interrupted knighting.
        campaign.debugGrant(run.token, "ceremony");
        assertFalse(run.actOneComplete);
        assertFalse(run.iternityBonded);
        assertFalse(run.sigils.contains("light"));
        assertEquals("CEREMONY", story(run).get("outerNext"));
        assertEquals(4, run.sigils.size());
    }

    @Test
    void debugSigilsLetTheHomeKnightEndQuestOne() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        campaign.debugGrant(run.token, "sigils");
        campaign.enterLand(run.token, "fire");
        campaign.showSigil(run.token);
        assertEquals("trainer04", run.outerKnightId);
        assertEquals("MEET", CampaignService.outerNext(run));
    }

    @Test
    void debugGateIsOffWithoutAHashAndRejectsWrongPasswords() {
        assertThrows(IllegalStateException.class, () -> new CampaignDebugGate("").check("anything"));
        String hash = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4).encode("test-only-pw");
        CampaignDebugGate gate = new CampaignDebugGate(hash);
        gate.check("test-only-pw");
        assertThrows(IllegalArgumentException.class, () -> gate.check("nope"));
        for (int i = 1; i < CampaignDebugGate.MAX_FAILURES_PER_WINDOW; i++) {
            assertThrows(IllegalArgumentException.class, () -> gate.check("nope"));
        }
        assertThrows(IllegalStateException.class, () -> gate.check("test-only-pw"), "locked after too many tries");
    }

    @Test
    void sigilFightsScaleWithPartySize() {
        // One and two get the tougher two-escort or warded fight, three is the expected party, four and five add
        // escorts and health. Parties above the Arena max count as the max.
        assertEquals(2, CampaignContent.legendaryEscorts(1));
        assertEquals(1, CampaignContent.legendaryEscorts(2));
        assertEquals(1, CampaignContent.legendaryEscorts(3));
        assertEquals(2, CampaignContent.legendaryEscorts(4));
        assertEquals(CampaignContent.legendaryEscorts(CampaignRun.ARENA_PARTY_MAX), CampaignContent.legendaryEscorts(9));
        assertEquals(CampaignContent.legendaryEscorts(1), CampaignContent.legendaryEscorts(0));
        assertTrue(CampaignContent.legendaryEscorts(CampaignRun.ARENA_PARTY_MAX) + 1 <= CampaignRun.ARENA_PARTY_MAX);
        assertTrue(CampaignContent.legendaryWard(5) > CampaignContent.legendaryWard(3));

        com.sieglings.model.SieglingCard legend = new com.sieglings.model.SieglingCard();
        legend.setRarity(com.sieglings.model.enums.Rarity.LEGENDARY);
        com.sieglings.model.SieglingCard escort = new com.sieglings.model.SieglingCard();
        escort.setRarity(com.sieglings.model.enums.Rarity.COMMON);
        List<GameService.GauntletPlacement> board = List.of(
                new GameService.GauntletPlacement(legend, 0, 2), new GameService.GauntletPlacement(escort, 0, 1),
                new GameService.GauntletPlacement(escort, 0, 3));
        assertEquals(0, CampaignService.legendaryWardTotal(board, 3));
        assertEquals(CampaignContent.legendaryWard(5) + 2 * CampaignContent.legendaryEscortWard(5),
                CampaignService.legendaryWardTotal(board, 5));
    }

    @Test
    void startSeedsSquireRosterAndHomeLand() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertEquals(CampaignRun.Phase.WORLD, run.phase);
        assertEquals("sundile", run.starterId);
        assertEquals("squire-bob", run.trainerId);
        assertEquals(List.of("sundile"), run.roster);
        assertEquals(List.of("sundile"), run.arenaPreset);
        assertTrue(run.unlockedLandIds.contains("fire"));
        assertEquals("fire", run.currentLandId);
    }

    @Test
    @SuppressWarnings("unchecked")
    void theKnightsWaitInTheCityUntilYouTalkOrLeave() {
        CampaignRun run = campaign.start(null, "cacty", "Test Squire");
        assertEquals(List.of("ser-airek", "pyla", "tweeg", "glacia"), List.copyOf(run.cityKnights));
        assertEquals(List.of("ser-airek", "pyla", "tweeg", "glacia"), campaign.runView(run).get("cityKnights"));

        campaign.meetCityKnight(run.token, "pyla");
        assertEquals(List.of("ser-airek", "tweeg", "glacia"), List.copyOf(run.cityKnights));
        assertTrue(run.lastMessage.startsWith("Pyla heads out"), run.lastMessage);
        campaign.meetCityKnight(run.token, "pyla");   // already gone: no change
        assertEquals(3, run.cityKnights.size());

        campaign.setArea(run.token, "sanctuary");
        assertEquals(3, run.cityKnights.size());
        campaign.setArea(run.token, "wildlands");
        assertTrue(run.cityKnights.isEmpty(), "the rest set off for their realms when Bob leaves the city");
    }

    @Test
    @SuppressWarnings("unchecked")
    void theStartersKnightInvitesYouToTheirLand() {
        CampaignRun run = campaign.start(null, "fawny", "Test Squire");
        assertEquals("ice", run.currentLandId);
        assertTrue(run.lastMessage.startsWith("Glacia is waiting for you in Frostveil"), run.lastMessage);
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e).contains("Glacia sensed your shared affinity")),
                "journal: " + run.journal);

        Map<String, Object> opening = (Map<String, Object>) campaign.runView(run).get("opening");
        assertEquals("Glacia", opening.get("knight"));
        assertEquals("ice", opening.get("landId"));
        assertEquals("Frostveil", opening.get("landName"));
        assertEquals("ICE", opening.get("element"));
        assertEquals(CampaignContent.OPENING_RALLY_TARGET, opening.get("rallyTarget"));

        CampaignRun fire = campaign.start(null, "sundile", "Test Squire");
        assertTrue(fire.lastMessage.startsWith("Pyla is waiting for you in Emberfall"), fire.lastMessage);
    }

    @Test
    void everyElementalCityHasLocalShopsBrokersTradersAndResidents() {
        CampaignRun run = campaign.start(null, "sundile", "Bob");
        for (var land : CampaignContent.elementalLands()) {
            run.unlockedLandIds.add(land.id());
            campaign.enterLand(run.token, land.id());
            for (String kind : List.of("shop", "broker", "trader", "home")) {
                String id = land.id() + "-" + kind;
                campaign.visitRoom(run.token, id);
                assertEquals(kind, CampaignPlaces.room(id).kind());
                assertTrue(CampaignPlaces.roomsView(land.id()).stream().anyMatch(row -> id.equals(row.get("id"))));
                assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "sanctuary-home"));
                campaign.visitRoom(run.token, null);
                assertEquals(land.id(), run.area);
            }
        }
        campaign.enterLand(run.token, "fire");
        campaign.visitRoom(run.token, "fire-shop");
        campaign.buyRoomItem(run.token, "vital-seed");
        assertTrue(run.items.contains("vital-seed"));
        assertThrows(IllegalArgumentException.class, () -> campaign.buyRoomItem(run.token, "oak-charm"));
    }

    @Test
    void everyLandmarkIsATempleHallThatOpensOnceItsKnightIsBeaten() {
        CampaignRun run = campaign.start(null, "sundile", "Bob");
        for (var land : CampaignContent.elementalLands()) {
            String hall = land.id() + "-temple";
            assertEquals("temple", CampaignPlaces.room(hall).kind());
            assertEquals(CampaignContent.templeName(land.id(), land.name()), CampaignPlaces.room(hall).name());
            run.unlockedLandIds.add(land.id());
            campaign.enterLand(run.token, land.id());
            assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, hall), land.id() + " is sealed");
            assertNull(run.interior);
            run.ralliedLandIds.add(land.id());
            campaign.visitRoom(run.token, hall);
            assertEquals(hall, run.interior);
            campaign.visitRoom(run.token, null);
            assertEquals(land.id(), run.area);
        }
        assertNull(CampaignPlaces.room("sanctuary-temple"));
    }

    @Test
    void everyHomeOnATownsBlocksOpensButSellsNothing() {
        CampaignRun run = campaign.start(null, "sundile", "Bob");
        campaign.visitRoom(run.token, "sanctuary-house-1");   // Sanctuary City's own rows of houses
        assertEquals("sanctuary-house-1", run.interior);
        campaign.visitRoom(run.token, null);
        assertNull(run.interior);
        for (var land : CampaignContent.elementalLands()) {
            run.unlockedLandIds.add(land.id());
            campaign.enterLand(run.token, land.id());
            campaign.visitRoom(run.token, land.id() + "-house-12");
            assertEquals(land.id() + "-house-12", run.interior);
            assertThrows(IllegalArgumentException.class, () -> campaign.buyRoomItem(run.token, "vital-seed"));
            campaign.runView(run);
            campaign.visitRoom(run.token, null);
            assertNull(run.interior);
        }
        // a hamlet's houses open off the hamlet, and leaving one is back in the hamlet
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "dewmoor-house-2"));
        campaign.visitRoom(run.token, "dewmoor");
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "windrow-house-2"));
        campaign.visitRoom(run.token, "dewmoor-house-2");
        assertEquals("dewmoor-house-2", run.interior);
        assertThrows(IllegalArgumentException.class, () -> campaign.useVillagePoint(run.token, "save"));
        campaign.runView(run);
        campaign.visitRoom(run.token, null);
        assertEquals("dewmoor", run.interior);
        campaign.visitRoom(run.token, null);
        assertNull(run.interior);
        for (String bad : List.of("fire-house-0", "fire-house-100", "fire-house-", "nowhere-house-1", "wildlands-house-3", "dewmoor-house-7")) assertNull(CampaignPlaces.room(bad), bad);
        campaign.enterLand(run.token, "fire");
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "ice-house-1"));
    }

    @Test
    void aTempleTrialStartsAtTheAltarAndLeavesBobInTheHall() {
        CampaignRun run = campaign.start(null, "sundile", "Bob");
        run.unlockedLandIds.add("fire");
        campaign.enterLand(run.token, "fire");
        run.ralliedLandIds.add("fire");
        campaign.visitRoom(run.token, "fire-temple");
        assertEquals("SIEGE", CampaignService.templeNext(run, com.sieglings.adventure.SiegeLand.byId("fire")));
        when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(new com.sieglings.model.TrainerCard()));
        campaign.startTempleSiege(run.token);
        assertEquals("fire", run.pendingTempleLandId);
        assertEquals("fire-temple", run.interior);
    }

    @Test
    void brokerAndTraderCheckTheLocationQuoteAndBagBeforeRecruitingOnce() {
        var card = (com.sieglings.model.SieglingCard) cardDefs.findCardCopy("cacty").orElseThrow();
        card.setElement(com.sieglings.model.enums.Element.EARTH);
        card.setRarity(com.sieglings.model.enums.Rarity.COMMON);
        when(cardDefs.getDeckBuilderCatalog()).thenReturn(List.of(card));
        CampaignRun run = campaign.start(null, "sundile", "Bob");
        String broker = "sanctuary-broker";
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(run.token, "cacty", broker, null, 20));
        campaign.visitRoom(run.token, broker);
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(run.token, "cacty", broker, null, 1));
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(run.token, "pylord", broker, null, 20));
        run.gold = 19;
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(run.token, "cacty", broker, null, 20));
        run.gold = 40;
        campaign.recruit(run.token, "cacty", broker, null, 20);
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(run.token, "cacty", broker, null, 20));
        assertEquals(20, run.gold);
        assertTrue(run.seen.contains("cacty") && run.roster.contains("cacty"));
        assertTrue(run.siegeSquad.contains("cacty") && run.arenaPreset.contains("cacty"));
        assertEquals(List.of(), campaign.runView(run).get("roomOffers"));

        CampaignRun other = campaign.start(null, "sundile", "Bob");
        campaign.enterLand(other.token, "earth");
        String trader = "earth-trader";
        campaign.visitRoom(other.token, trader);
        other.equipped.put("sundile", "oak-charm");
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(other.token, "cacty", trader, "oak-charm", 2));
        other.items.add("oak-charm");
        assertThrows(IllegalArgumentException.class, () -> campaign.recruit(other.token, "cacty", trader, null, 2));
        campaign.recruit(other.token, "cacty", trader, "oak-charm", 2);
        assertFalse(other.items.contains("oak-charm"));
        assertEquals("oak-charm", other.equipped.get("sundile"));
        assertTrue(other.roster.contains("cacty"));
        assertEquals(20, other.gold);
    }

    @Test
    void roomsSaveTheInteriorWithoutChangingTheOutdoorArea() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        campaign.visitRoom(run.token, "forge");
        assertEquals("forge", campaign.runView(run).get("interior"));
        assertEquals("sanctuary", run.area);
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "lodge"));
        campaign.visitRoom(run.token, null);
        assertNull(run.interior);
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "forge"));
    }

    @Test
    void villageRestSuppliesAreOneTimeAndWaystoneResumesTheCurrentVisit() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertThrows(IllegalArgumentException.class, () -> campaign.useVillagePoint(run.token, "save"));
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "dewmoor"));
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "dewmoor");
        campaign.useVillagePoint(run.token, "rest");
        campaign.useVillagePoint(run.token, "rest");
        assertEquals(List.of("oak-charm", "vital-seed"), run.items);

        campaign.useVillagePoint(run.token, "save");
        assertEquals("dewmoor", campaign.runView(run).get("villageSave"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startRaider(run.token));
        campaign.visitRoom(run.token, null);
        campaign.visitRoom(run.token, "dewmoor");
        assertNull(run.villageSave);
        campaign.useVillagePoint(run.token, "rest");
        assertEquals(List.of("oak-charm", "vital-seed"), run.items);
    }

    @Test
    void caveChestsPayOnceAndOnlyInsideTheirCave() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertThrows(IllegalArgumentException.class, () -> campaign.visitRoom(run.token, "hollow-gaze"));
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "hollow-gaze");
        assertEquals("hollow-gaze", run.interior);
        assertThrows(IllegalArgumentException.class, () -> campaign.lootChest(run.token, "cinder-maw-a"));
        int gold = run.gold;
        campaign.lootChest(run.token, "hollow-gaze-c");
        assertEquals(gold + 30, run.gold);
        assertTrue(run.items.contains("swift-feather"));
        assertThrows(IllegalArgumentException.class, () -> campaign.lootChest(run.token, "hollow-gaze-c"));
        assertEquals(gold + 30, run.gold);
        campaign.visitRoom(run.token, null);
        assertThrows(IllegalArgumentException.class, () -> campaign.lootChest(run.token, "hollow-gaze-a"));
    }

    /** Springs a raider's Siege where Bob is and ends it. */
    private void raiderSiege(CampaignRun run, String point, boolean won) {
        lenient().when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(new com.sieglings.model.TrainerCard()));
        lenient().when(wildSupport.isOver(run.token)).thenReturn(false);
        campaign.startRaider(run.token, point);
        assertEquals(CampaignRun.Phase.WILD_BATTLE, run.phase);
        lenient().when(wildSupport.isOver(run.token)).thenReturn(true);
        lenient().when(wildSupport.won(run.token)).thenReturn(won);
        campaign.finishWild(run.token);
        assertNull(run.pendingAmbushPoint);
    }

    @Test
    void aCaveRaiderCanBeFoughtAgainAndAgainForLess() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "ambush"));
        run.outerKnightId = "outer-knight";   // sworn in: the caves are his training now
        run.squireSworn = true;
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "cinder-maw");

        int gold = run.gold;
        raiderSiege(run, null, false);
        assertEquals(gold, run.gold, "a loss pays nothing");
        assertTrue(run.ambushCleared.isEmpty(), "and clears nothing");

        raiderSiege(run, null, true);
        assertEquals(gold + 20, run.gold);
        assertEquals(Set.of("cinder-maw"), run.ambushCleared);
        assertTrue(run.lastMessage.contains("Training: 1/2"), run.lastMessage);
        gold = run.gold;
        int xp = run.xp;

        raiderSiege(run, null, true);
        assertEquals(gold + CampaignService.REPEAT_RAIDER_GOLD, run.gold);
        assertEquals(xp + CampaignService.REPEAT_RAIDER_XP, run.xp);
        assertEquals(1, run.ambushCleared.size(), "the same cave is one cave of training");
        assertFalse(run.lastMessage.contains("Training"), run.lastMessage);
        assertEquals("TRAINING", story(run).get("outerNext"));

        campaign.visitRoom(run.token, null);
        campaign.visitRoom(run.token, "frozen-gullet");
        raiderSiege(run, null, true);
        assertEquals(2, run.ambushCleared.size());
        assertEquals("SIEGE", story(run).get("outerNext"), "two different caves open the Outer trials");
    }

    @Test
    void raidersInAHovelPayInFullOnceAndAreNoTraining() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.outerKnightId = "outer-knight";
        run.squireSworn = true;
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "trapper-hovel");
        assertThrows(IllegalArgumentException.class, () -> campaign.startWild(run.token), "raiders live here, not Siegelings");

        int gold = run.gold;
        raiderSiege(run, null, true);
        int first = run.gold - gold;
        assertTrue(first > CampaignService.REPEAT_RAIDER_GOLD, "the first win pays as a camp does");
        assertEquals(Set.of("trapper-hovel"), run.ambushPointsBeaten);
        assertTrue(run.ambushCleared.isEmpty(), "a hovel is not one of the training caves");
        gold = run.gold;
        raiderSiege(run, null, true);
        assertEquals(gold + CampaignService.REPEAT_RAIDER_GOLD, run.gold);

        gold = run.gold;
        campaign.lootChest(run.token, "trapper-hovel-a");
        assertEquals(gold + 18, run.gold);
        assertThrows(IllegalArgumentException.class, () -> campaign.lootChest(run.token, "trapper-hovel-a"));
    }

    @Test
    void aNestHovelHasWildSiegelingsAndNoRaiders() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "goatherd-hovel");
        assertThrows(IllegalArgumentException.class, () -> campaign.startRaider(run.token));
        assertTrue(((Map<?, ?>) campaign.runView(run).get("wilds")).containsKey("cave"));
        assertFalse(run.visitedAreas.contains("goatherd-hovel"), "it has no map of its own");
    }

    @Test
    void aCaveRaidersArenaRematchPaysLessToo() {
        CampaignRun run = runWith();
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "cinder-maw");
        run.ambushCleared.add("cinder-maw");
        when(gameService.newCampaignGame(any(), any(), any(), eq(false), eq(true), eq(0)))
                .thenReturn(new GameService.SoloHandle("battle-1", null));
        int gold = run.gold, xp = run.xp;
        campaign.startArena(run.token, "ambush");
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(gold + CampaignService.REPEAT_RAIDER_GOLD, run.gold);
        assertEquals(xp + CampaignService.REPEAT_RAIDER_XP, run.xp);
        assertEquals(1, run.ambushCleared.size());
    }

    @Test
    void raiderCampsPayInFullOnceAndNeverCountAsTraining() {
        CampaignRun run = runWith();
        run.outerKnightId = "outer-knight";   // sworn in: the caves are his training now
        run.squireSworn = true;
        assertThrows(IllegalArgumentException.class, () -> campaign.startRaider(run.token, "camp-maw"), "not in the city");
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.startRaider(run.token, "camp-nowhere"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "ambush", null, null, null, null, "camp-nowhere"));

        int gold = run.gold, items = run.items.size();
        raiderSiege(run, "camp-maw", true);
        assertEquals(gold + 20, run.gold);
        assertEquals(items + 1, run.items.size(), "the first win always leaves an item");
        raiderSiege(run, "camp-maw", true);
        assertEquals(gold + 20 + CampaignService.REPEAT_RAIDER_GOLD, run.gold);

        // The other way to fight shares the post: beaten by Siege, its Arena duel is a repeat.
        when(gameService.newCampaignGame(any(), any(), any(), eq(false), eq(true), eq(0)))
                .thenReturn(new GameService.SoloHandle("battle-1", null));
        campaign.startArena(run.token, "ambush", null, null, null, null, "camp-maw");
        assertEquals("fire", run.pendingArenaLandId, "the camp's own element, whatever Bob has opened");
        assertEquals("camp-maw", run.pendingAmbushPoint);
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(gold + 20 + 2 * CampaignService.REPEAT_RAIDER_GOLD, run.gold);

        for (String point : CampaignPlaces.ambushPoints()) raiderSiege(run, point, true);
        assertEquals(CampaignPlaces.ambushPoints(), Set.copyOf(run.ambushPointsBeaten));
        assertTrue(run.ambushCleared.isEmpty());
        assertEquals("TRAINING", story(run).get("outerNext"), "camps never open the Outer trials");
        campaign.visitRoom(run.token, "cinder-maw");
        assertThrows(IllegalArgumentException.class, () -> campaign.startRaider(run.token, "camp-maw"), "nor from inside a cave");
    }

    private void wellFight(CampaignRun run, String well, boolean won) {
        when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(new com.sieglings.model.TrainerCard()));
        lenient().when(wildSupport.start(any(), any(), any(), any(), any(), any()))
                .thenReturn(new CampaignWildSupport.StartResult("sundile", "Sundile"));
        lenient().when(wildSupport.isOver(run.token)).thenReturn(false);
        campaign.startWell(run.token, well);
        assertEquals(well, run.pendingWell);
        lenient().when(wildSupport.isOver(run.token)).thenReturn(true);
        lenient().when(wildSupport.won(run.token)).thenReturn(won);
        campaign.finishWild(run.token);
        assertNull(run.pendingWell);
    }

    @Test
    void aWellWakesOnceAndAWholeRegionLeavesAnItem() {
        CampaignRun run = runWith();
        assertThrows(IllegalArgumentException.class, () -> campaign.startWell(run.token, "well-ice-1"), "wells stand in the Wildlands");
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.startWell(run.token, "well-moon-1"));
        campaign.visitRoom(run.token, "cinder-maw");
        assertThrows(IllegalArgumentException.class, () -> campaign.startWell(run.token, "well-ice-1"), "not from inside a cave");
        campaign.visitRoom(run.token, null);

        int gold = run.gold;
        wellFight(run, "well-ice-1", false);
        assertTrue(run.wells.isEmpty());
        assertEquals(gold, run.gold);
        verify(wildSupport).start(eq(run.token), any(), any(), eq(com.sieglings.adventure.SiegeLand.byId("ice")), any(), eq(null));

        wellFight(run, "well-ice-1", true);
        assertEquals(Set.of("well-ice-1"), run.wells);
        assertEquals(gold + 5 + 15, run.gold);
        assertFalse(run.lastMessage.contains("Every well"), run.lastMessage);
        gold = run.gold;
        wellFight(run, "well-ice-1", true);
        assertEquals(gold + 5, run.gold, "an awake well pays like any wild fight");

        wellFight(run, "well-ice-2", true);
        assertTrue(run.lastMessage.contains("Every well of this land"), run.lastMessage);
        assertTrue(run.items.contains("ironbark-plate"));
    }

    @Test
    void sightsPayOnceAndOnlyWhereTheyStand() {
        CampaignRun run = runWith();
        int gold = run.gold;
        campaign.findSights(run.token, List.of("fallen-arch"));
        assertEquals(gold, run.gold, "not from the city");
        campaign.setArea(run.token, "wildlands");
        campaign.findSights(run.token, List.of("fallen-arch", "fallen-arch", "kiln-3720", "fire-t", "nonsense"));
        assertEquals(gold + 2 * CampaignPlaces.SIGHT_GOLD, run.gold);
        assertEquals(Set.of("fallen-arch", "kiln-3720"), run.sights);
        campaign.findSights(run.token, List.of("fallen-arch"));
        assertEquals(gold + 2 * CampaignPlaces.SIGHT_GOLD, run.gold);
        assertTrue(CampaignPlaces.isSight("fire", "fire-t"));
        assertFalse(CampaignPlaces.isSight("ice", "fire-t"));
        assertFalse(CampaignPlaces.isSight("fire", "fire-g"));
    }

    @Test
    void everyRealmCityHasOnePracticeRingThatPaysOnce() {
        CampaignRun run = runWith();
        run.sparDone = true;
        assertNull(CampaignChallengers.ringView(run), "none in Sanctuary City");
        for (var land : CampaignContent.elementalLands()) {
            run.area = land.id();
            assertEquals(land.id() + "-ring", CampaignChallengers.ringView(run).get("id"));
        }
        run.area = "fire";
        assertThrows(IllegalArgumentException.class, () -> CampaignChallengers.require("ice-ring", run));
        assertEquals("fire", CampaignChallengers.require("fire-ring", run).area());
        assertNull(CampaignChallengers.forId("nowhere-ring"));
    }

    @Test
    void savesFromBeforeTheCampsAndWellsLoadWithNoneOfThem() throws Exception {
        var json = new com.fasterxml.jackson.databind.ObjectMapper()
                .configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        CampaignRun run = runWith();
        run.ambushCleared.add("cinder-maw");
        var tree = (com.fasterxml.jackson.databind.node.ObjectNode) json.valueToTree(run);
        for (String field : List.of("ambushPointsBeaten", "wells", "sights", "pendingAmbushPoint", "pendingWell")) {
            assertTrue(tree.has(field), field + " is saved");
            tree.remove(field);
        }
        CampaignRun old = json.treeToValue(tree, CampaignRun.class);
        assertEquals(Set.of("cinder-maw"), old.ambushCleared);
        assertTrue(old.ambushPointsBeaten.isEmpty() && old.wells.isEmpty() && old.sights.isEmpty());
        assertEquals(List.of(), campaign.runView(old).get("wells"));
    }

    @Test
    void raiderSiegeStartsWithoutACatchInTheWildlands() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertThrows(IllegalArgumentException.class, () -> campaign.startRaider(run.token));
        campaign.setArea(run.token, "wildlands");
        when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(new com.sieglings.model.TrainerCard()));
        campaign.startRaider(run.token);
        org.mockito.Mockito.verify(wildSupport).startRaider(org.mockito.ArgumentMatchers.eq(run.token),
                org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
        assertEquals(CampaignRun.Phase.WILD_BATTLE, run.phase);
        assertTrue(run.pendingRaider);
        assertNull(run.pendingCaptureCardId);
    }

    @Test
    void aCaveRaiderBeatenDuringTrainingSaysHowFarTrainingHasGot() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.squireSworn = true;
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "cinder-maw");
        when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(new com.sieglings.model.TrainerCard()));
        campaign.startRaider(run.token);
        when(wildSupport.isOver(run.token)).thenReturn(true);
        when(wildSupport.won(run.token)).thenReturn(true);
        campaign.finishWild(run.token);
        assertTrue(run.lastMessage.contains("Training: 1/2 caves cleared."), run.lastMessage);
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("Training: 1/2")));
    }

    @Test
    void shopValidatesStockAndFundsBeforeCharging() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertThrows(IllegalArgumentException.class, () -> campaign.buyRoomItem(run.token, "vital-seed"));
        campaign.visitRoom(run.token, "provisions");
        assertThrows(IllegalArgumentException.class, () -> campaign.buyRoomItem(run.token, "ironbark-plate"));
        campaign.buyRoomItem(run.token, "vital-seed");
        assertEquals(8, run.gold);
        assertTrue(run.items.contains("vital-seed"));
        assertThrows(IllegalArgumentException.class, () -> campaign.buyRoomItem(run.token, "swift-feather"));
        assertEquals(8, run.gold);
        assertEquals(List.of("oak-charm", "vital-seed"), run.items);
    }

    /** The area ids on the counter Bob is standing at, as the client is told. */
    @SuppressWarnings("unchecked")
    private List<String> mapsOffered(CampaignRun run) {
        return ((List<Map<String, Object>>) campaign.runView(run).get("mapStock")).stream().map(row -> (String) row.get("areaId")).toList();
    }

    private CampaignRun atProvisions() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        campaign.visitRoom(run.token, "provisions");
        return run;
    }

    @Test
    void buyingAMapTakesGoldAndIsJournaled() {
        CampaignRun run = atProvisions();
        campaign.buyMap(run.token, "sanctuary");
        assertEquals(10, run.gold);
        assertEquals(Set.of("sanctuary"), run.maps);
        assertEquals("Bought the map of Sanctuary City for 10 gold.", run.lastMessage);
        assertEquals(run.lastMessage, run.journal.get(run.journal.size() - 1).get("text"));
        assertEquals(List.of("sanctuary"), campaign.runView(run).get("maps"));
        org.mockito.Mockito.verify(store, org.mockito.Mockito.times(3)).save(run);   // start, door, map
    }

    @Test
    void aMapIsNeverBoughtTwice() {
        CampaignRun run = atProvisions();
        run.gold = 100;
        campaign.buyMap(run.token, "sanctuary");
        assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "sanctuary"));
        assertEquals(90, run.gold);
    }

    @Test
    void aMapNeedsEnoughGold() {
        CampaignRun run = atProvisions();
        run.gold = 9;
        assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "sanctuary"));
        assertEquals(9, run.gold);
        assertTrue(run.maps.isEmpty());
        run.gold = 10;
        campaign.buyMap(run.token, "sanctuary");
        assertEquals(0, run.gold);
    }

    @Test
    void aMapIsSoldOnlyInItsOwnShop() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.gold = 100;
        assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "sanctuary"), "in the street");
        campaign.visitRoom(run.token, "forge");
        assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "sanctuary"), "at the forge");
        campaign.enterLand(run.token, "fire");
        campaign.visitRoom(run.token, "fire-shop");
        assertEquals(List.of("fire", "cinder-maw"), mapsOffered(run));
        assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "sanctuary"), "in another town");
        assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "wildlands"), "only Sunleaf sells it");
        campaign.buyMap(run.token, "fire");
        assertEquals(Set.of("fire"), run.maps);
        assertEquals(100 - 10, run.gold);
    }

    @Test
    void theWildlandsAndCaveMapsAreSoldBeforeTheFirstVisit() {
        CampaignRun run = atProvisions();
        run.gold = 100;
        assertFalse(run.visitedAreas.contains("wildlands"));
        assertFalse(run.visitedAreas.contains("hollow-gaze"));
        assertEquals(List.of("sanctuary", "wildlands", "hollow-gaze"), mapsOffered(run));
        campaign.buyMap(run.token, "wildlands");
        campaign.buyMap(run.token, "hollow-gaze");
        assertEquals(Set.of("wildlands", "hollow-gaze"), run.maps);
        assertEquals(100 - 25 - 15, run.gold);
        assertFalse(run.visitedAreas.contains("hollow-gaze"), "owning a map is not having been there");
        assertEquals(Map.of("hollow-gaze", List.of(Map.of("id", "hollow-gaze-a", "opened", false),
                Map.of("id", "hollow-gaze-b", "opened", false), Map.of("id", "hollow-gaze-c", "opened", false))), campaign.runView(run).get("mapChests"));
    }

    @Test
    void sealedRealmMapsAreNeverOffered() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.gold = 100;
        // The area call takes any known id. Standing in a sealed realm still does not make its map for sale.
        assertFalse(run.unlockedLandIds.contains("undead"));
        campaign.setArea(run.token, "undead");
        campaign.visitRoom(run.token, "undead-shop");
        assertEquals(List.of(), mapsOffered(run));
        assertFalse(run.visitedAreas.contains("undead"));
        String refused = assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "undead")).getMessage();
        assertEquals(refused, assertThrows(IllegalArgumentException.class, () -> campaign.buyMap(run.token, "no-such-place")).getMessage());
        assertEquals(100, run.gold);
    }

    @Test
    void aMapIsNotAnItem() {
        CampaignRun run = atProvisions();
        List<String> bag = List.copyOf(run.items);
        campaign.buyMap(run.token, "sanctuary");
        assertEquals(bag, run.items);
        assertTrue(run.equipped.isEmpty());
        assertNull(CampaignItems.byId("sanctuary"));
        assertThrows(IllegalArgumentException.class, () -> campaign.buyRoomItem(run.token, "sanctuary"));
        assertThrows(IllegalArgumentException.class, () -> campaign.equip(run.token, "sundile", "sanctuary"));
    }

    @Test
    void mapsSurviveSaveAndLoad() throws Exception {
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        CampaignRun run = atProvisions();
        campaign.buyMap(run.token, "sanctuary");
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "mossroot");
        CampaignRun back = mapper.readValue(mapper.writeValueAsString(run), CampaignRun.class);
        assertEquals(Set.of("sanctuary"), back.maps);
        assertEquals(Set.of("sanctuary", "wildlands", "mossroot"), back.visitedAreas);
    }

    @Test
    void oldSavesLoadWithNoMaps() throws Exception {
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper().configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        String old = """
                {"token":"camp_old","phase":"WORLD","starterId":"sundile","starterElement":"FIRE","currentLandId":"ice","area":"sanctuary",
                 "unlockedLandIds":["fire","ice","earth","wind","water","metal"],"ralliedLandIds":["fire"],"sparDone":true,
                 "clearedRivalLandIds":["fire","earth","water"],"lootedChests":["cinder-maw-a"],"roster":["sundile"],"gold":30}""";
        when(store.load("camp_old")).thenReturn(Optional.of(mapper.readValue(old, CampaignRun.class)));
        CampaignRun run = campaign.view("camp_old");
        assertTrue(run.maps.isEmpty());
        // Earth's rival can be the foil, beaten at the city gate; Ice is only the next goal; Metal is only open.
        assertEquals(Set.of("sanctuary", "wildlands", "fire", "water", "cinder-maw"), run.visitedAreas);
        assertEquals(List.of(), campaign.runView(run).get("maps"));
        campaign.visitRoom("camp_old", "provisions");
        campaign.buyMap("camp_old", "wildlands");
        assertEquals(5, run.gold);
    }

    @Test
    void chestSpotsAreSentOnlyForOwnedMaps() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.gold = 100;
        campaign.setArea(run.token, "wildlands");
        campaign.visitRoom(run.token, "cinder-maw");
        campaign.lootChest(run.token, "cinder-maw-b");
        assertEquals(Map.of(), campaign.runView(run).get("mapChests"));
        campaign.enterLand(run.token, "fire");
        campaign.visitRoom(run.token, "fire-shop");
        campaign.buyMap(run.token, "cinder-maw");
        campaign.buyMap(run.token, "fire");
        assertEquals(Map.of("cinder-maw", List.of(Map.of("id", "cinder-maw-a", "opened", false),
                Map.of("id", "cinder-maw-b", "opened", true), Map.of("id", "cinder-maw-c", "opened", false))),
                campaign.runView(run).get("mapChests"), "which chests, and never what is in them");
    }

    @Test
    void sideQuestRequiresAnOutdoorObjectiveAndPaysOnlyOnce() {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        String questId = "missing-supplies";
        campaign.visitRoom(run.token, "lodge");
        campaign.advancePlaceQuest(run.token, questId, "accept");
        assertThrows(IllegalArgumentException.class, () -> campaign.advancePlaceQuest(run.token, questId, "claim"));
        assertThrows(IllegalArgumentException.class, () -> campaign.advancePlaceQuest(run.token, questId, "inspect"));
        campaign.visitRoom(run.token, null);
        campaign.setArea(run.token, "wildlands");
        campaign.advancePlaceQuest(run.token, questId, "inspect");
        campaign.setArea(run.token, "sanctuary");
        campaign.visitRoom(run.token, "lodge");
        campaign.advancePlaceQuest(run.token, questId, "claim");
        assertEquals(CampaignPlaces.QuestStage.COMPLETE, run.placeQuests.get(questId));
        assertEquals(44, run.gold);
        assertThrows(IllegalArgumentException.class, () -> campaign.advancePlaceQuest(run.token, questId, "claim"));
        assertEquals(44, run.gold);
    }

    @Test
    void startRejectsUnknownStarter() {
        assertThrows(IllegalArgumentException.class, () -> campaign.start(null, "mossling", "X"));
    }

    @Test
    void optionsListsFourStarters() {
        Map<String, Object> options = campaign.options(null);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> starters = (List<Map<String, Object>>) options.get("starters");
        assertEquals(4, starters.size());
        assertEquals("squire-bob", options.get("squireId"));
    }

    @Test
    void namedSiegeKnightsGuardFireWindIceAndEarthRealms() {
        assertEquals("pyla", CampaignContent.REALM_KNIGHT_BY_LAND.get("fire"));
        assertEquals("ser-airek", CampaignContent.REALM_KNIGHT_BY_LAND.get("wind"));
        assertEquals("glacia", CampaignContent.REALM_KNIGHT_BY_LAND.get("ice"));
        assertEquals("tweeg", CampaignContent.REALM_KNIGHT_BY_LAND.get("earth"));
        assertEquals("earth", CampaignContent.SANCTUARY_NPC_KNIGHTS.get("tweeg"));
        assertEquals("fire", CampaignContent.SANCTUARY_NPC_KNIGHTS.get("pyla"));
        assertEquals("wind", CampaignContent.SANCTUARY_NPC_KNIGHTS.get("ser-airek"));
        assertEquals("ice", CampaignContent.SANCTUARY_NPC_KNIGHTS.get("glacia"));
    }

    private CampaignRun runWith(String... roster) {
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        for (String id : roster) if (!run.roster.contains(id)) run.roster.add(id);
        return run;
    }

    @Test
    void arenaTeamCapsAtFiveAndKeepsChosenCells() {
        CampaignRun run = runWith("cacty", "fawny", "breezee", "pylord");
        run.roster.add("extra");
        CampaignRun saved = campaign.setPreset(run.token, List.of("sundile", "cacty", "fawny", "breezee", "pylord", "extra"),
                Map.of("sundile", 4, "cacty", 0, "fawny", 2, "breezee", 6, "pylord", 8));
        assertEquals(List.of("sundile", "cacty", "fawny", "breezee", "pylord"), saved.arenaPreset);
        assertEquals(4, saved.presetCells.get("sundile"));
        assertEquals(0, saved.presetCells.get("cacty"));
        assertEquals(8, saved.presetCells.get("pylord"));
        assertEquals(5, CampaignRun.ARENA_PARTY_MAX);
    }

    @Test
    void siegeSquadHoldsLeftCenterRightAndFollowerIsChosen() {
        CampaignRun run = runWith("cacty", "fawny");
        assertEquals(java.util.Arrays.asList(null, "sundile", null), run.siegeSquad);
        assertEquals("sundile", run.followerId);
        CampaignRun set = campaign.setSquad(run.token, java.util.Arrays.asList("fawny", null, "cacty"));
        assertEquals(java.util.Arrays.asList("fawny", null, "cacty"), set.siegeSquad);
        assertEquals(List.of("fawny", "cacty"), set.squadInOrder());
        assertThrows(IllegalArgumentException.class, () -> campaign.setSquad(run.token, List.of("cacty", "cacty")));
        assertThrows(IllegalArgumentException.class, () -> campaign.setSquad(run.token, java.util.Arrays.asList(null, null, null)));
        assertEquals("cacty", campaign.setFollower(run.token, "cacty").followerId);
        assertThrows(IllegalArgumentException.class, () -> campaign.setFollower(run.token, "pylord"));
    }

    @Test
    void wildSiegeBattlesUseTheSquadAndReturnToTheArea() {
        CampaignRun run = runWith("cacty");
        campaign.setSquad(run.token, java.util.Arrays.asList("cacty", "sundile", null));
        com.sieglings.model.TrainerCard squire = new com.sieglings.model.TrainerCard();
        when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(squire));
        when(wildSupport.start(org.mockito.ArgumentMatchers.eq(run.token), org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.argThat(party -> List.copyOf(party.keySet()).equals(List.of("cacty", "sundile"))), org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.isNull()))
                .thenReturn(new CampaignWildSupport.StartResult("fawny", "Shade of fawny"));
        run.area = "fire";
        CampaignRun started = campaign.startWild(run.token, null, "fire");
        assertEquals(CampaignRun.Phase.WILD_BATTLE, started.phase);
        Map<String, Object> opening = Map.of("battle", Map.of("phase", "PLAYER_INPUT"));
        Map<String, Object> victory = Map.of("battle", Map.of("phase", "WON",
                "events", List.of(Map.of("type", "faint"))));
        when(wildSupport.isOver(run.token)).thenReturn(false, false, true);
        when(wildSupport.battleView(run.token)).thenReturn(opening, victory);
        when(wildSupport.won(run.token)).thenReturn(true);

        Map<String, Object> openingView = campaign.wildBattle(run.token);
        assertEquals(opening.get("battle"), openingView.get("battle"));
        assertEquals(true, openingView.get("canFlee"));   // a plain wild encounter can be run from
        int initialGold = run.gold;
        Map<String, Object> finalView = campaign.wildPlay(run.token, "card-1", "enemy-2");
        assertEquals(victory.get("battle"), finalView.get("battle"));
        Map<?, ?> results = assertInstanceOf(Map.class, finalView.get("campaignResults"));
        assertEquals("Shade of fawny", results.get("encounter"));
        // The foe was a shade; the Siegeling that joins is named as the card itself.
        assertTrue(run.lastMessage.startsWith("You rallied fawny to your cause!"), run.lastMessage);
        assertEquals(8, results.get("goldEarned"));
        assertEquals("fawny", assertInstanceOf(GameState.AdventureCompanion.class, results.get("companion")).id());
        verify(wildSupport).play(eq(run.token), eq("card-1"), eq("enemy-2"), any());
        assertTrue(run.roster.contains("fawny"));
        assertTrue(run.siegeSquad.contains("fawny"));
        assertEquals(CampaignRun.Phase.LAND, run.phase);
        assertEquals("fire", run.area);

        assertTrue(campaign.wildBattle(run.token).isEmpty());
        assertTrue(campaign.wildEndTurn(run.token).isEmpty());
        assertEquals(initialGold + 8, run.gold);
        assertEquals(Map.of("cacty", 25, "sundile", 25), run.siegelingXp, "the two that fought, not the new catch");

        // The new recruit is the one to bond with. One answer counts; asking again repeats the same outcome.
        Map<String, Object> offer = campaign.bondOffer(run.token);
        assertEquals("fawny", ((Map<?, ?>) offer.get("companion")).get("id"));
        assertNull(offer.get("nature"));
        List<?> options = (List<?>) offer.get("options");
        assertEquals(3, options.size());
        assertThrows(IllegalArgumentException.class, () -> campaign.answerBond(run.token, "BRIBE"));
        CampaignBonds.Nature nature = CampaignBonds.natureOf("fawny", null);
        String best = options.stream().map(o -> String.valueOf(((Map<?, ?>) o).get("id")))
                .max(java.util.Comparator.comparing(id -> nature.to(CampaignBonds.Approach.valueOf(id)).points)).orElseThrow();
        Map<String, Object> result = campaign.answerBond(run.token, best);
        int earned = run.bonds.get("fawny");
        assertTrue(earned > 0);
        assertEquals(earned, result.get("change"));
        assertSame(result, campaign.answerBond(run.token, "TALK"));
        assertEquals(earned, run.bonds.get("fawny"));
        assertEquals(result, campaign.bondOffer(run.token).get("result"));
    }

    @Test
    void anArenaDuelOffersOneBondingMomentOnceItIsOver() {
        CampaignRun run = runWith();
        GameState match = new GameState();
        match.setPlayer(new com.sieglings.model.Player("Bob", true));
        match.setAdventureArenaResults(new GameState.AdventureArenaResults(Element.FIRE, null,
                new GameState.AdventureCompanion(run.starterId, run.starterId, null)));
        run.phase = CampaignRun.Phase.ARENA_BATTLE;
        run.battleToken = "duel-1";
        when(gameService.getSoloGame("duel-1")).thenReturn(match);
        assertTrue(campaign.bondOffer(run.token).isEmpty());
        assertThrows(IllegalStateException.class, () -> campaign.answerBond(run.token, "TALK"));

        match.setGameOver(true);
        match.setWinner("Someone else");
        Map<String, Object> offer = campaign.bondOffer(run.token);
        assertEquals(offer, campaign.bondOffer(run.token));
        assertTrue(CampaignBonds.prompt(run.bondOffer.promptId).when().contains(CampaignBonds.When.LOSS));
        assertEquals(CampaignRun.Phase.ARENA_BATTLE, run.phase);   // the map still settles the duel itself

        assertEquals(false, offer.get("recruit"));

        // Beating a wild one makes it the recruit to bond with, before the map adds it to the roster.
        run.battleToken = "duel-wild";
        run.pendingArenaKind = CampaignRun.ArenaKind.WILD;
        run.pendingWildCardId = "fawny";
        match.setWinner("Bob");
        when(gameService.getSoloGame("duel-wild")).thenReturn(match);
        Map<String, Object> caught = campaign.bondOffer(run.token);
        assertEquals(true, caught.get("recruit"));
        assertEquals("fawny", ((Map<?, ?>) caught.get("companion")).get("id"));

        // The next duel must not show this one's moment before it ends.
        run.battleToken = "duel-2";
        assertTrue(campaign.bondOffer(run.token).isEmpty());
    }

    @Test
    void onlyTheTeamThatWonADuelEarnsXpAndOnlyOnce() {
        CampaignRun run = runWith("cacty", "fawny");
        campaign.setPreset(run.token, List.of("sundile", "cacty"), Map.of());
        GameState match = new GameState();
        match.setPlayer(new com.sieglings.model.Player("Bob", true));
        match.setAdventureArenaResults(new GameState.AdventureArenaResults(Element.FIRE, null,
                new GameState.AdventureCompanion("sundile", "sundile", null)));
        match.setGameOver(true);
        match.setWinner("Bob");
        run.siegelingXp.put("cacty", 35);
        run.phase = CampaignRun.Phase.ARENA_BATTLE;
        run.battleToken = "duel-xp";
        run.pendingArenaKind = CampaignRun.ArenaKind.WILD;
        when(gameService.getSoloGame("duel-xp")).thenReturn(match);

        Map<String, Object> offer = campaign.bondOffer(run.token);
        campaign.bondOffer(run.token);
        assertEquals("cacty", ((Map<?, ?>) offer.get("companion")).get("id"), "the one that leveled up comes to Bob");
        Map<?, ?> xp = (Map<?, ?>) offer.get("teamXp");
        assertEquals(25, xp.get("amount"));
        Map<?, ?> up = (Map<?, ?>) ((List<?>) xp.get("levelUps")).get(0);
        assertEquals(2, up.get("level"));
        assertEquals(List.of("+1 Health"), up.get("gains"));
        campaign.settle(run.token);
        assertEquals(Map.of("sundile", 25, "cacty", 60), run.siegelingXp);

        // A loss teaches nothing.
        run.phase = CampaignRun.Phase.ARENA_BATTLE;
        run.battleToken = "duel-lost";
        run.pendingArenaKind = CampaignRun.ArenaKind.WILD;
        match.setWinner("Someone else");
        when(gameService.getSoloGame("duel-lost")).thenReturn(match);
        assertNull(campaign.bondOffer(run.token).get("teamXp"));
        campaign.settle(run.token);
        assertEquals(25, run.siegelingXp.get("sundile"));
    }

    @Test
    void evolvingTradesTheLevelsForTheNextFormAndKeepsEverythingElse() {
        com.sieglings.model.SieglingCard raydile = new com.sieglings.model.SieglingCard();
        raydile.setId("raydile");
        raydile.setName("Raydile");
        raydile.setEvolvesFromId("sundile");
        when(cardDefs.getDeckBuilderCatalog()).thenReturn(List.of(raydile));
        lenient().when(cardDefs.findCardCopy("raydile")).thenReturn(Optional.of(raydile));
        CampaignRun run = runWith("cacty");
        campaign.setPreset(run.token, List.of("sundile", "cacty"), Map.of("sundile", 4, "cacty", 1));
        run.bonds.put("sundile", 9);
        run.equipped.put("sundile", "charm");
        Object nature = rosterRow(run, "sundile").get("nature");

        run.siegelingXp.put("sundile", 719);
        assertThrows(IllegalStateException.class, () -> campaign.evolve(run.token, "sundile", false), "level 9 is not enough");
        run.siegelingXp.put("sundile", 720);
        assertThrows(IllegalStateException.class, () -> {
            run.phase = CampaignRun.Phase.WILD_BATTLE;
            try { campaign.evolve(run.token, "sundile", false); } finally { run.phase = CampaignRun.Phase.WORLD; }
        }, "not in the middle of a battle");
        run.siegelingXp.put("cacty", 720);
        assertThrows(IllegalStateException.class, () -> campaign.evolve(run.token, "cacty", false), "no next form");

        campaign.evolve(run.token, "sundile", false);
        assertEquals(List.of("raydile", "cacty"), run.roster);
        assertEquals(List.of("raydile", "cacty"), run.arenaPreset);
        assertEquals(java.util.Arrays.asList(null, "raydile", null), run.siegeSquad);
        assertEquals(4, run.presetCells.get("raydile"));
        assertEquals("raydile", run.followerId);
        assertEquals("sundile", run.starterId, "the story still goes by the starter");
        assertEquals(Map.of("raydile", 9), run.bonds);
        assertEquals(Map.of("raydile", "charm"), run.equipped);
        assertEquals(1, ((Map<?, ?>) rosterRow(run, "raydile").get("leveling")).get("level"));
        assertEquals(nature, rosterRow(run, "raydile").get("nature"));

        // Caught again and raised again: the roster holds one of each, so the other one has to be let go.
        run.roster.add("sundile");
        run.siegelingXp.put("sundile", 720);
        run.siegelingXp.put("raydile", 100);
        assertThrows(IllegalStateException.class, () -> campaign.evolve(run.token, "sundile", false));
        assertEquals(720, run.siegelingXp.get("sundile"));
        campaign.evolve(run.token, "sundile", true);
        assertEquals(List.of("cacty", "raydile"), run.roster);
        assertEquals(List.of("cacty"), run.arenaPreset);
        assertTrue(run.items.contains("charm"));
        assertFalse(run.siegelingXp.containsKey("raydile") || run.bonds.containsKey("raydile"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> rosterRow(CampaignRun run, String id) {
        return ((List<Map<String, Object>>) campaign.runView(run).get("rosterCards")).stream()
                .filter(row -> id.equals(row.get("id"))).findFirst().orElseThrow();
    }

    @Test
    void aLostOuterSiegeTrialGivesThatTrialsAdvice() {
        CampaignRun run = runWith();
        com.sieglings.model.TrainerCard outer = new com.sieglings.model.TrainerCard();
        outer.setName("Frost Sage");
        lenient().when(cardDefs.getActiveTrainerById(anyString())).thenReturn(Optional.of(outer));
        run.outerKnightId = "trainer04";
        run.squireSworn = true;
        run.ambushCleared.addAll(List.of("cinder-maw", "frost-hollow"));
        run.outerTrials = 2;   // trial 3: the electric Siege
        assertEquals("SIEGE", story(run).get("outerNext"));
        campaign.startOuterSiege(run.token);
        when(wildSupport.isOver(run.token)).thenReturn(true);
        when(wildSupport.won(run.token)).thenReturn(false);
        campaign.finishWild(run.token);
        assertTrue(run.lastMessage.contains("sparks"), run.lastMessage);
        assertFalse(run.lastMessage.contains("tide"), run.lastMessage);
        assertEquals(2, run.outerTrials);
    }

    @Test
    void arenaStartingHealthCountsOnlyTheSiegelingsThatStand() {
        var sundile = (com.sieglings.model.SieglingCard) cardDefs.findCardCopy("sundile").orElseThrow();
        sundile.setHealth(20);
        var cacty = (com.sieglings.model.SieglingCard) cardDefs.findCardCopy("cacty").orElseThrow();
        cacty.setHealth(30);
        List<GameService.GauntletPlacement> board = List.of(
                new GameService.GauntletPlacement(sundile, 0, 1), new GameService.GauntletPlacement(cacty, 0, 2));
        // Cacty's notches can't link, so the battle sends it to the deck: only Sundile's health counts.
        when(gameService.previewCampaignBoard(board)).thenReturn(List.of(Map.entry("sundile", new int[]{0, 1})));
        @SuppressWarnings("unchecked")
        List<GameService.GauntletPlacement> fielded = (List<GameService.GauntletPlacement>)
                org.springframework.test.util.ReflectionTestUtils.invokeMethod(campaign, "fieldedBoard", board);
        assertEquals(20, CampaignService.sideHealth(fielded, 50));
        // Nothing placeable keeps the whole board rather than dropping to the flat fallback.
        when(gameService.previewCampaignBoard(board)).thenReturn(List.of());
        @SuppressWarnings("unchecked")
        List<GameService.GauntletPlacement> all = (List<GameService.GauntletPlacement>)
                org.springframework.test.util.ReflectionTestUtils.invokeMethod(campaign, "fieldedBoard", board);
        assertEquals(50, CampaignService.sideHealth(all, 99));
    }

    @Test
    void presetResolvesCellsThroughBattlePlacement() {
        CampaignRun run = runWith("cacty");
        // The battle's own placement moves cacty off an unlinked square: the saved cell follows it.
        when(gameService.previewCampaignBoard(org.mockito.ArgumentMatchers.anyList())).thenReturn(List.of(
                Map.entry("sundile", new int[]{0, 1}), Map.entry("cacty", new int[]{0, 2})));
        CampaignRun saved = campaign.setPreset(run.token, List.of("sundile", "cacty"), Map.of("sundile", 1, "cacty", 8));
        assertEquals(1, saved.presetCells.get("sundile"));
        assertEquals(2, saved.presetCells.get("cacty"));
    }

    @Test
    void equipMovesItemsBetweenBagAndSiegeling() {
        CampaignRun run = runWith();
        assertTrue(run.items.contains("oak-charm"));
        CampaignRun held = campaign.equip(run.token, "sundile", "oak-charm");
        assertEquals("oak-charm", held.equipped.get("sundile"));
        assertTrue(held.items.isEmpty());
        CampaignRun back = campaign.equip(run.token, "sundile", null);
        assertTrue(back.equipped.isEmpty());
        assertEquals(List.of("oak-charm"), back.items);
        assertThrows(IllegalArgumentException.class, () -> campaign.equip(run.token, "sundile", "heart-ember"));
    }

    private void finishBattle(CampaignRun run, boolean won) {
        com.sieglings.model.GameState state = new com.sieglings.model.GameState();
        state.setPlayer(new com.sieglings.model.Player(run.playerName, true));
        state.setGameOver(true);
        state.setWinner(won ? run.playerName : "Foe");
        when(gameService.getSoloGame("battle-1")).thenReturn(state);
        run.phase = CampaignRun.Phase.ARENA_BATTLE;
        run.battleToken = "battle-1";
    }

    @Test
    void winningAWildArenaBattleCapturesAndLevelsTheSquire() {
        CampaignRun run = runWith();
        run.pendingArenaKind = CampaignRun.ArenaKind.WILD;
        run.pendingWildCardId = "cacty";
        run.pendingArenaArea = "wildlands";
        run.xp = 90;
        finishBattle(run, true);
        CampaignRun after = campaign.view(run.token);
        assertTrue(after.roster.contains("cacty"));
        assertTrue(after.arenaPreset.contains("cacty"));
        assertTrue(after.presetCells.containsKey("cacty"));
        assertTrue(after.siegeSquad.contains("cacty"));
        assertEquals("wildlands", after.area);
        assertEquals(CampaignRun.Phase.WORLD, after.phase);
        assertEquals(2, after.level);
        assertEquals(15, after.xp);
        assertTrue(after.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("Caught")));
    }

    @Test
    void roadRivalIsTheKnightsSquireAndReturnsToTheWildlandsAfterVictory() {
        CampaignRun run = runWith();
        assertThrows(IllegalArgumentException.class, () ->
                campaign.startArena(run.token, "rival", null, null, "ice"));
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () ->
                campaign.startArena(run.token, "rival", null, null, "water"));
        GameState match = new GameState();
        when(gameService.newCampaignGame(any(), any(), eq("Milo"), eq(false), eq(true), eq(0)))
                .thenReturn(new GameService.SoloHandle("battle-1", match));

        assertEquals("battle-1", campaign.startArena(run.token, "rival", null, null, "ice"));
        assertEquals(Element.ICE, match.getAdventureArenaResults().element());
        assertEquals("Frostveil", match.getAdventureArenaResults().landName());
        assertEquals("sundile", match.getAdventureArenaResults().companion().id());
        assertEquals("ice", run.pendingArenaLandId);
        assertEquals("wildlands", run.pendingArenaArea);
        finishBattle(run, true);
        CampaignRun after = campaign.view(run.token);
        assertEquals("wildlands", after.area);
        assertEquals(CampaignRun.Phase.WORLD, after.phase);
        assertTrue(after.clearedRivalLandIds.contains("ice"));
    }

    @Test
    void optionalDuoSharesOneArenaAndPaysOnlyOnce() {
        CampaignRun run = runWith();
        assertThrows(IllegalArgumentException.class, () ->
                campaign.startArena(run.token, "challenger", null, null, null, "ferrykeepers"));
        campaign.setArea(run.token, "wildlands");
        assertTrue(CampaignChallengers.view(run).isEmpty(), "the foil keeps the first battle");
        run.sparDone = true;
        assertThrows(IllegalArgumentException.class, () ->
                campaign.startArena(run.token, "challenger", null, null, null, "forge-squire"));
        assertThrows(IllegalArgumentException.class, () ->
                campaign.startArena(run.token, "challenger", null, null, null, "retired-ferryman"));

        var cacty = (com.sieglings.model.SieglingCard) cardDefs.findCardCopy("cacty").orElseThrow();
        var sundile = (com.sieglings.model.SieglingCard) cardDefs.findCardCopy("sundile").orElseThrow();
        cacty.setElement(com.sieglings.model.enums.Element.EARTH);
        sundile.setElement(com.sieglings.model.enums.Element.WATER);
        when(cardDefs.getDeckBuilderCatalog()).thenReturn(List.of(sundile, cacty));
        when(gameService.newCampaignGame(any(), any(), eq("The Ferrykeepers"), eq(false), eq(true), eq(0)))
                .thenReturn(new GameService.SoloHandle("battle-1", null));
        int gold = run.gold, xp = run.xp;
        assertEquals("battle-1", campaign.startArena(run.token, "challenger", null, null, null, "ferrykeepers"));
        assertEquals("ferrykeepers", run.pendingChallengerId);
        var foe = org.mockito.ArgumentCaptor.forClass(GameService.GauntletSide.class);
        verify(gameService).newCampaignGame(any(), foe.capture(), eq("The Ferrykeepers"), eq(false), eq(true), eq(0));
        assertEquals("The Ferrykeepers", foe.getValue().name());
        assertEquals(List.of("sundile", "cacty"), foe.getValue().board().stream().map(p -> p.card().getId()).toList());
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals("wildlands", run.area);
        assertEquals(gold + 18, run.gold);
        assertEquals(xp + 40, run.xp);
        assertEquals(java.util.Set.of("ferrykeepers"), run.clearedChallengers);
        assertTrue(run.clearedRivalLandIds.isEmpty(), "no main-story unlocks");
        assertNull(run.pendingChallengerId);

        // A leveled team meets foes of its own level.
        run.siegelingXp.put("sundile", 720);
        campaign.startArena(run.token, "challenger", null, null, null, "ferrykeepers");
        verify(gameService, org.mockito.Mockito.times(2)).newCampaignGame(any(), foe.capture(), eq("The Ferrykeepers"), eq(false), eq(true), eq(0));
        for (var placed : foe.getValue().board()) assertEquals(7, placed.card().getHealth(), placed.card().getId());
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(gold + 18, run.gold);
        assertEquals(xp + 40, run.xp);
        assertTrue(run.lastMessage.contains("rematch"));
    }

    @Test
    void challengerCatalogHasTenActorsAndTwoSharedMatchIds() {
        CampaignRun run = runWith();
        run.sparDone = true;
        int actorCount = 0, pairCount = 0;
        for (String area : List.of("wildlands", "fire", "wind")) {
            run.area = area;
            for (Map<String, Object> match : CampaignChallengers.view(run)) {
                var members = (List<?>) match.get("members");
                actorCount += members.size();
                pairCount += members.size() == 2 ? 1 : 0;
            }
        }
        assertEquals(10, actorCount);
        assertEquals(2, pairCount);
        run.area = "wildlands";
        run.interior = "cinder-maw";
        assertTrue(CampaignChallengers.view(run).isEmpty());
    }

    @Test
    void beatingALandsLegendaryEarnsItsSigil() {
        CampaignRun run = runWith();
        run.pendingArenaKind = CampaignRun.ArenaKind.LEGENDARY;
        run.pendingArenaLandId = "fire";
        run.pendingArenaArea = "fire";
        finishBattle(run, true);
        CampaignRun after = campaign.view(run.token);
        assertTrue(after.sigils.contains("fire"));
        assertEquals(CampaignRun.Phase.LAND, after.phase);
        assertTrue(after.lastMessage.contains("Sigil"));
    }

    @Test
    void everyElementalLandHasALegendaryForItsSigil() {
        assertEquals(12, CampaignContent.LEGENDARY_BY_ELEMENT.size());
        for (var land : CampaignContent.elementalLands()) {
            String el = land.elements().get(0).name().toLowerCase();
            assertTrue(CampaignContent.LEGENDARY_BY_ELEMENT.containsKey(el), el);
        }
    }

    private CampaignRun inLand(String landId) {
        CampaignRun run = runWith();
        run.area = landId;
        run.currentLandId = landId;
        run.phase = CampaignRun.Phase.LAND;
        return run;
    }

    @Test
    void templeStaysLockedUntilTheKnightFalls() {
        CampaignRun run = inLand("fire");
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> campaign.startTempleSiege(run.token));
        assertTrue(e.getMessage().contains("SiegeKnight"), e.getMessage());
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "legendary", null, null, null));
        assertEquals("LOCKED", CampaignService.templeNext(run, com.sieglings.adventure.SiegeLand.byId("fire")));
    }

    @Test
    void outerAndElderTemplesUseTheirOwnNamesAndReadRightInSentences() {
        Map<String, String> names = Map.of("water", "Conch Vault", "metal", "Iron Foundry Depths",
                "electric", "Thunder Relay Tower", "poison", "Glassroot Conservatory",
                "light", "Temple of the First Lantern", "shadow", "The Unlit Archive",
                "psychic", "The Folded Observatory", "undead", "Crypt of the Last Watch");
        names.forEach((id, name) -> {
            assertEquals(name, CampaignContent.templeName(id, "Somewhere"));
            CampaignRun run = inLand(id);
            String locked = assertThrows(IllegalArgumentException.class, () -> campaign.startTempleSiege(run.token)).getMessage();
            assertFalse(locked.contains("the The"), locked);
            run.pendingArenaKind = CampaignRun.ArenaKind.KNIGHT;
            run.pendingArenaLandId = id;
            run.pendingArenaArea = id;
            finishBattle(run, true);
            String opened = campaign.view(run.token).lastMessage;
            assertTrue(opened.contains(name + " is open."), opened);
            assertFalse(opened.contains("The The"), opened);
        });
    }

    @Test
    void beatingAKnightOpensTheirTempleWithLore() {
        CampaignRun run = inLand("fire");
        run.pendingArenaKind = CampaignRun.ArenaKind.KNIGHT;
        run.pendingArenaLandId = "fire";
        run.pendingArenaArea = "fire";
        finishBattle(run, true);
        CampaignRun after = campaign.view(run.token);
        assertTrue(after.lastMessage.contains("Cinder Temple"), after.lastMessage);
        assertTrue(after.journal.stream().anyMatch(j -> String.valueOf(j.get("text")).contains("Pyla")));
        assertEquals("SIEGE", CampaignService.templeNext(after, com.sieglings.adventure.SiegeLand.byId("fire")));
    }

    @Test
    void templeTrialsRunInOrderBeforeTheLegendary() {
        CampaignRun run = inLand("fire");
        run.ralliedLandIds.add("fire");
        var fire = com.sieglings.adventure.SiegeLand.byId("fire");
        // Arena trial and Legendary are refused while the Siege trial is next.
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "temple", null, null, null));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "legendary", null, null, null));
        // Clear trial 1 (Siege) and 2 (Arena) by settling as the server would.
        run.templeTrials.put("fire", 1);
        assertEquals("ARENA", CampaignService.templeNext(run, fire));
        run.pendingArenaKind = CampaignRun.ArenaKind.TEMPLE;
        run.pendingArenaLandId = "fire";
        run.pendingArenaArea = "fire";
        finishBattle(run, true);
        CampaignRun after = campaign.view(run.token);
        assertEquals(2, after.templeTrials.get("fire"));
        assertEquals("SIEGE", CampaignService.templeNext(after, fire));
        after.templeTrials.put("fire", CampaignContent.TEMPLE_TRIALS.size());
        assertEquals("LEGENDARY", CampaignService.templeNext(after, fire));
    }

    @Test
    void akharStaysSealedInQuestOneAndTheFourthSigilPointsBackToYourKnight() {
        CampaignRun run = runWith();
        run.ralliedLandIds.addAll(List.of("fire", "ice", "wind", "earth"));
        run.sigils.addAll(List.of("fire", "ice", "wind"));
        run.templeTrials.put("earth", CampaignContent.TEMPLE_TRIALS.size());
        run.area = "earth";
        run.currentLandId = "earth";
        run.pendingArenaKind = CampaignRun.ArenaKind.LEGENDARY;
        run.pendingArenaLandId = "earth";
        run.pendingArenaArea = "earth";
        finishBattle(run, true);
        CampaignRun after = campaign.view(run.token);
        assertEquals(4, after.sigils.size());
        assertFalse(CampaignService.akharOpen(after));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "akhar", null, null, null));
        assertTrue(after.lastMessage.contains("Show it to Tweeg"), after.lastMessage);
        assertTrue(after.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("knighting ceremony")));
        assertEquals(Boolean.TRUE, story(after).get("ceremonyReady"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> story(CampaignRun run) {
        return (Map<String, Object>) campaign.runView(run).get("story");
    }

    @Test
    void theFoilWaitsAtTheGateForAFriendlySiegeThatClearsTheirRoad() {
        // Sundile (Fire): the foil is Kellan, Tweeg's squire, who guards the Rootwild (earth) road.
        CampaignRun run = runWith();
        campaign.setArea(run.token, "wildlands");
        assertEquals("Kellan is waiting just outside the gate.", run.lastMessage);
        Map<String, Object> story = story(run);
        assertEquals("Kellan", story.get("foil"));
        assertEquals("earth", story.get("foilRoad"));
        assertEquals(Boolean.TRUE, story.get("sparOpen"));

        when(cardDefs.getActiveTrainerById("squire-bob")).thenReturn(Optional.of(new com.sieglings.model.TrainerCard()));
        CampaignRun started = campaign.startSpar(run.token);
        assertEquals(CampaignRun.Phase.WILD_BATTLE, started.phase);
        assertTrue(started.pendingSpar);
        verify(wildSupport).startSpar(eq(run.token), any(), org.mockito.ArgumentMatchers.argThat(party -> party.keySet().equals(Set.of("sundile"))),
                eq(com.sieglings.adventure.SiegeLand.byId("earth")), any());

        // A loss is friendly: the foil stays at the gate.
        when(wildSupport.isOver(run.token)).thenReturn(true);
        when(wildSupport.won(run.token)).thenReturn(false);
        campaign.finishWild(run.token);
        assertFalse(run.sparDone);
        assertEquals("wildlands", run.area);
        assertEquals(Boolean.TRUE, story(run).get("sparOpen"));

        campaign.startSpar(run.token);
        when(wildSupport.won(run.token)).thenReturn(true);
        int gold = run.gold;
        campaign.finishWild(run.token);
        assertTrue(run.sparDone);
        // The foil points Bob home first, the same way the gate pointer did, and leaves their road for later.
        assertTrue(run.lastMessage.startsWith("Kellan grins."));
        assertTrue(run.lastMessage.contains("Pyla is waiting for you in Emberfall"), run.lastMessage);
        assertTrue(run.lastMessage.contains("Rootwild later"), run.lastMessage);
        assertFalse(run.pendingSpar);
        assertTrue(run.clearedRivalLandIds.contains("earth"));
        assertEquals(gold + 10, run.gold);
        assertTrue(run.roster.equals(List.of("sundile")), "a friendly Siege catches nothing");
        assertEquals(Boolean.FALSE, story(run).get("sparOpen"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startSpar(run.token));
    }

    @Test
    void theSparOnlyHappensInTheWildlands() {
        CampaignRun run = runWith();
        assertThrows(IllegalArgumentException.class, () -> campaign.startSpar(run.token));
    }

    @Test
    void eachKnightRevealsWhoTheyKnightedAndYourOwnKnightEndsQuestOne() {
        CampaignRun run = runWith();
        com.sieglings.model.TrainerCard outer = new com.sieglings.model.TrainerCard();
        outer.setId("trainer04");
        outer.setName("Ser Tidewell");
        lenient().when(cardDefs.getActiveTrainerById("trainer04")).thenReturn(Optional.of(outer));
        // Glacia (ice): no Sigil yet, nothing to show.
        enter(run, "ice");
        assertThrows(IllegalArgumentException.class, () -> campaign.showSigil(run.token));
        // With Frostveil's Sigil, Glacia has already knighted Milo (Sundile's table).
        run.sigils.add("ice");
        campaign.showSigil(run.token);
        assertTrue(run.knightingsSeen.contains("ice"));
        assertEquals("Glacia already knighted Milo.", run.lastMessage);
        // Pyla, Bob's own Knight, says nothing of a knighting until all four Sigils are in.
        run.sigils.add("fire");
        enter(run, "fire");
        campaign.showSigil(run.token);
        assertFalse(run.knightingsSeen.contains("fire"));
        assertNull(run.outerKnightId);
        run.sigils.addAll(List.of("wind", "earth"));
        campaign.showSigil(run.token);
        assertEquals("trainer04", run.outerKnightId);
        Map<String, Object> story = story(run);
        assertEquals(Boolean.TRUE, story.get("questOneComplete"));
        assertEquals(Boolean.FALSE, story.get("ceremonyReady"));
        assertEquals("Kellan", ((Map<?, ?>) story.get("knighted")).get("fire"));
        assertEquals("Ser Tidewell", ((Map<?, ?>) story.get("outerKnight")).get("name"));
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("Quest 1 complete")));
        // Free roam goes on: the world is still open.
        campaign.setArea(run.token, "wildlands");
        assertEquals(CampaignRun.Phase.WORLD, run.phase);
    }

    @Test
    void questTwoRunsTheOathTrainingFourOuterTrialsAndTheKnightingThenStops() {
        CampaignRun run = runWith();
        com.sieglings.model.TrainerCard outer = new com.sieglings.model.TrainerCard();
        outer.setId("trainer04");
        outer.setName("Frost Sage");
        lenient().when(cardDefs.getActiveTrainerById("trainer04")).thenReturn(Optional.of(outer));
        // Before Quest 1 ends there is nobody to swear to.
        assertEquals("LOCKED", story(run).get("outerNext"));
        assertThrows(IllegalArgumentException.class, () -> campaign.swearSquire(run.token));
        run.outerKnightId = "trainer04";
        // 1.6: the oath is taken in Sanctuary City, not out in the Wildlands.
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.swearSquire(run.token));
        campaign.setArea(run.token, "sanctuary");
        assertEquals("MEET", story(run).get("outerNext"));
        // Caves cleared during Quest 1 do not count toward the training: the oath sends the raiders back in.
        run.ambushCleared.addAll(List.of("cinder-maw", "hollow-gaze"));
        campaign.swearSquire(run.token);
        assertTrue(run.squireSworn);
        assertTrue(run.ambushCleared.isEmpty());
        assertEquals(0, story(run).get("trainingCaves"));
        assertTrue(run.lastMessage.contains("(0/2)"));
        assertEquals("TRAINING", story(run).get("outerNext"));
        assertThrows(IllegalArgumentException.class, () -> campaign.swearSquire(run.token));
        // Training: two cave raiders beaten before any trial.
        assertThrows(IllegalArgumentException.class, () -> campaign.startOuterSiege(run.token));
        run.ambushCleared.addAll(List.of("cinder-maw", "frost-hollow"));
        assertEquals("SIEGE", story(run).get("outerNext"));
        // Trial 1 is a Siege, so an Arena start is refused until it is passed.
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "outer"));
        run.outerTrials = 1;
        assertEquals("ARENA", story(run).get("outerNext"));
        // Trial 2 in the Arena: a win counts it and pays.
        int gold = run.gold;
        run.pendingArenaKind = CampaignRun.ArenaKind.OUTER;
        run.pendingArenaArea = "sanctuary";
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(2, run.outerTrials);
        assertEquals(gold + 40, run.gold);
        assertEquals("SIEGE", story(run).get("outerNext"));
        List<?> trials = (List<?>) story(run).get("outerTrialList");
        assertEquals(4, trials.size());
        assertEquals(List.of(true, true, false, false), trials.stream().map(t -> ((Map<?, ?>) t).get("passed")).toList());
        assertEquals(List.of("water", "metal", "electric", "poison"), trials.stream().map(t -> ((Map<?, ?>) t).get("landId")).toList());
        // 1.8: all four passed, the knighting is held in Sanctuary City, and Cosmosis ends Act 1.
        run.outerTrials = 4;
        Map<String, Object> ready = story(run);
        assertEquals("CEREMONY", ready.get("outerNext"));
        assertEquals("cosmicoracle", ((Map<?, ?>) ready.get("cosmosis")).get("id"));
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.knightingCeremony(run.token));
        campaign.setArea(run.token, "sanctuary");
        campaign.knightingCeremony(run.token);
        assertTrue(run.actOneComplete);
        assertEquals("DONE", story(run).get("outerNext"));
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("Act 1 complete")));
        assertThrows(IllegalArgumentException.class, () -> campaign.knightingCeremony(run.token));
        // The world stays open after the end of Act 1.
        campaign.setArea(run.token, "wildlands");
        assertEquals(CampaignRun.Phase.WORLD, run.phase);
    }

    @Test
    @SuppressWarnings("unchecked")
    void actTwoRunsTheNoticeTheFailedBondingTheFriendsAndTheElderTrialsInOrder() {
        CampaignRun run = runWith();
        com.sieglings.model.TrainerCard light = new com.sieglings.model.TrainerCard();
        light.setId("trainer35");
        light.setName("Radiant Warden");
        lenient().when(cardDefs.getActiveTrainerById("trainer35")).thenReturn(Optional.of(light));
        java.util.function.Supplier<Map<String, Object>> act2 = () -> (Map<String, Object>) story(run).get("act2");
        // Locked until Act 1 is over.
        assertEquals("LOCKED", act2.get().get("next"));
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "NOTICE"));
        run.outerKnightId = "trainer04";
        run.squireSworn = true;
        run.outerTrials = 4;
        run.actOneComplete = true;
        campaign.setArea(run.token, "sanctuary");
        assertEquals("NOTICE", act2.get().get("next"));
        // Beats play in order, and only in Sanctuary City.
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "WATCH"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "elder"));
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "NOTICE"));
        campaign.setArea(run.token, "sanctuary");
        campaign.advanceAct2(run.token, "notice");
        assertTrue(run.act2Notice);
        assertEquals("WATCH", act2.get().get("next"));
        campaign.advanceAct2(run.token, "WATCH");
        assertEquals("FRIENDS", act2.get().get("next"));
        campaign.advanceAct2(run.token, "FRIENDS");
        assertTrue(run.lastMessage.contains("Radiant Warden"));
        // 2.4: each Elder realm is the Knight's duel, then the Legendary, Light first.
        assertEquals("KNIGHT", act2.get().get("next"));
        List<Map<String, Object>> elders = (List<Map<String, Object>>) act2.get().get("elderList");
        assertEquals(List.of("light", "shadow", "psychic", "undead"), elders.stream().map(e -> e.get("landId")).toList());
        int gold = run.gold;
        run.pendingArenaKind = CampaignRun.ArenaKind.ELDER;
        run.pendingArenaArea = "sanctuary";
        run.pendingArenaLandId = "light";
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(1, run.elderTrials);
        assertEquals(gold + 50, run.gold);
        assertEquals("LEGENDARY", act2.get().get("next"));
        assertFalse(run.sigils.contains("light"));
        // The Legendary's win earns that element's Sigil and moves on to Shadow.
        run.pendingArenaKind = CampaignRun.ArenaKind.ELDER;
        run.pendingArenaArea = "sanctuary";
        run.pendingArenaLandId = "light";
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(2, run.elderTrials);
        assertTrue(run.sigils.contains("light"));
        elders = (List<Map<String, Object>>) act2.get().get("elderList");
        assertEquals(List.of(true, false, false, false), elders.stream().map(e -> e.get("passed")).toList());
        assertEquals("KNIGHT", act2.get().get("next"));
        // A loss changes nothing.
        run.pendingArenaKind = CampaignRun.ArenaKind.ELDER;
        run.pendingArenaArea = "sanctuary";
        finishBattle(run, false);
        campaign.view(run.token);
        assertEquals(2, run.elderTrials);
        // The last Legendary ends the Elder Trials: the Trial of Lords is next and no more Elder fights start.
        run.elderTrials = 7;
        run.pendingArenaKind = CampaignRun.ArenaKind.ELDER;
        run.pendingArenaArea = "sanctuary";
        finishBattle(run, true);
        campaign.view(run.token);
        assertEquals(8, run.elderTrials);
        assertTrue(run.sigils.contains("undead"));
        assertEquals("LORD", act2.get().get("next"));
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("Trial of Lords")));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "elder"));
    }

    private void finishLordDuel(CampaignRun run, boolean won) {
        run.pendingArenaKind = CampaignRun.ArenaKind.LORD;
        run.pendingArenaArea = "sanctuary";
        finishBattle(run, won);
        campaign.view(run.token);
    }

    @Test
    @SuppressWarnings("unchecked")
    void theTrialOfLordsRunsTwelveSiegelordsInRoundsOfFourThenIternity() {
        CampaignRun run = runWith();
        // Not before the Elder Trials.
        campaign.setArea(run.token, "sanctuary");
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "lord"));
        campaign.debugGrant(run.token, "elders");
        assertEquals(CampaignContent.ELDER_TRIAL_STEPS, run.elderTrials);
        java.util.function.Supplier<Map<String, Object>> act2 = () -> (Map<String, Object>) story(run).get("act2");
        assertEquals("LORD", act2.get().get("next"));
        List<Map<String, Object>> lords = (List<Map<String, Object>>) act2.get().get("lordList");
        assertEquals(CampaignContent.LORD_TRIAL_LANDS, lords.stream().map(l -> l.get("landId")).toList());
        assertEquals(12, lords.size());
        assertEquals(List.of(0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2), lords.stream().map(l -> l.get("round")).toList());
        assertEquals("trainer10", lords.get(0).get("lordId"));
        // No trainer card in the mocked catalog: the fallback name.
        assertEquals("The Siegelord of Fire", lords.get(0).get("lord"));
        // Only at the Sanctuary Arena.
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "lord"));
        campaign.setArea(run.token, "sanctuary");

        int gold = run.gold;
        finishLordDuel(run, true);
        assertEquals(1, run.lordTrials);
        assertEquals(gold + 60, run.gold);
        assertTrue(run.lastMessage.contains("The Siegelord of Earth is next"), run.lastMessage);
        finishLordDuel(run, true);
        assertEquals(2, run.lordTrials);
        // A loss mid-round starts the round over.
        finishLordDuel(run, false);
        assertEquals(0, run.lordTrials);
        assertTrue(run.lastMessage.contains("starts over"), run.lastMessage);
        // A loss on a round's first Lord changes nothing.
        finishLordDuel(run, false);
        assertEquals(0, run.lordTrials);
        // The fourth Lord passes the round, and a later loss only goes back to that round's start.
        run.lordTrials = 3;
        finishLordDuel(run, true);
        assertEquals(4, run.lordTrials);
        assertTrue(run.lastMessage.startsWith(CampaignContent.LORD_ROUND_NAMES.get(0) + " yield"), run.lastMessage);
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("4/12 Lords")));
        finishLordDuel(run, true);
        finishLordDuel(run, false);
        assertEquals(4, run.lordTrials);
        // The twelfth Lord brings Iternity.
        run.lordTrials = 11;
        finishLordDuel(run, true);
        assertEquals(12, run.lordTrials);
        assertEquals("ITERNITY", act2.get().get("next"));
        assertTrue(run.lastMessage.contains("All twelve Siegelords"), run.lastMessage);
        // Losing to Iternity keeps the twelve Lords beaten.
        finishLordDuel(run, false);
        assertEquals(12, run.lordTrials);
        assertFalse(run.iternityBonded);
        gold = run.gold;
        finishLordDuel(run, true);
        assertTrue(run.iternityBonded);
        assertEquals(gold + 120, run.gold);
        assertEquals("HUNT", act2.get().get("next"));
        assertTrue(run.lastMessage.contains(CampaignContent.ITERNAL_LORD), run.lastMessage);
        assertEquals(Boolean.TRUE, act2.get().get("iternityBonded"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "lord"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "elder"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void debugLordsSkipsToTheIternityFight() {
        CampaignRun run = runWith();
        campaign.debugGrant(run.token, "lords");
        assertTrue(run.actOneComplete);
        assertEquals(CampaignContent.ELDER_TRIAL_STEPS, run.elderTrials);
        assertEquals(CampaignContent.LORD_TRIAL_STEPS, run.lordTrials);
        assertEquals("ITERNITY", ((Map<String, Object>) story(run).get("act2")).get("next"));
    }

    private void finishCosmosisDuel(CampaignRun run, boolean won) {
        run.pendingArenaKind = CampaignRun.ArenaKind.COSMOSIS;
        run.pendingArenaArea = "sanctuary";
        finishBattle(run, won);
        campaign.view(run.token);
    }

    @Test
    @SuppressWarnings("unchecked")
    void actTwoEndsWithTheHuntTheFoilAndCosmosis() {
        CampaignRun run = runWith();
        campaign.setArea(run.token, "sanctuary");
        // Not before Iternity has bonded with Bob.
        campaign.debugGrant(run.token, "lords");
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "cosmosis"));
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "HUNT"));
        campaign.debugGrant(run.token, "iternity");
        assertTrue(run.iternityBonded);
        java.util.function.Supplier<Map<String, Object>> act2 = () -> (Map<String, Object>) story(run).get("act2");
        assertEquals("HUNT", act2.get().get("next"));
        assertEquals(Boolean.FALSE, act2.get().get("hunted"));
        // The fight waits for the hunt with the Outer Knight, and the hunt starts in Sanctuary City.
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "cosmosis"));
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "COSMOSIS"));
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "HUNT"));
        campaign.setArea(run.token, "sanctuary");
        campaign.advanceAct2(run.token, "HUNT");
        assertTrue(run.act2Hunted);
        assertEquals("COSMOSIS", act2.get().get("next"));
        assertThrows(IllegalArgumentException.class, () -> campaign.advanceAct2(run.token, "HUNT"));
        // The Trials are behind Bob.
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "lord"));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "elder"));
        // Only at the Sanctuary Arena.
        campaign.setArea(run.token, "wildlands");
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "cosmosis"));
        campaign.setArea(run.token, "sanctuary");

        // A loss changes nothing but the banner.
        finishCosmosisDuel(run, false);
        assertFalse(run.cosmosisDefeated);
        assertEquals("COSMOSIS", act2.get().get("next"));
        assertTrue(run.lastMessage.contains(CampaignContent.COSMOSIS_NAME), run.lastMessage);
        int gold = run.gold;
        finishCosmosisDuel(run, true);
        assertTrue(run.cosmosisDefeated);
        assertEquals(gold + 150, run.gold);
        assertEquals("DONE", act2.get().get("next"));
        assertEquals(Boolean.TRUE, act2.get().get("cosmosisDefeated"));
        assertTrue(run.lastMessage.contains("Act 2 is complete"), run.lastMessage);
        assertTrue(run.journal.stream().anyMatch(e -> String.valueOf(e.get("text")).contains("both disappeared")));
        assertThrows(IllegalArgumentException.class, () -> campaign.startArena(run.token, "cosmosis"));
    }

    @Test
    void cosmosisFightBenchesIternityOnlyWhenTheFormationLeavesItOut() {
        CampaignRun run = runWith("cacty", "fawny", "breezee");
        campaign.debugGrant(run.token, "cosmosis");
        var F = com.sieglings.model.enums.Element.FIRE;
        com.sieglings.model.SieglingCard big = new com.sieglings.model.SieglingCard();
        big.setId("big-legend"); big.setName("Big"); big.setElement(F); big.setHealth(20);
        big.setRarity(com.sieglings.model.enums.Rarity.LEGENDARY);
        lenient().when(cardDefs.getDeckBuilderCatalog()).thenReturn(List.of(big));
        lenient().when(cardDefs.findCardCopy("big-legend")).thenReturn(Optional.of(big));
        assertEquals("COSMOSIS", ((Map<?, ?>) story(run).get("act2")).get("next"));
        campaign.setPreset(run.token, List.of("sundile", "cacty", "big-legend"), Map.of(), true);
        assertFalse(run.cosmosisIternityBenched);
        campaign.setPreset(run.token, List.of("sundile", "cacty"), Map.of(), true);
        assertTrue(run.cosmosisIternityBenched);
        // An ordinary ArenaTeam save does not bench Iternity for the final fight.
        campaign.setPreset(run.token, List.of("sundile", "cacty", "big-legend"), Map.of(), true);
        campaign.setPreset(run.token, List.of("sundile"), Map.of());
        assertFalse(run.cosmosisIternityBenched);
    }

    @Test
    void iternityStandsInWithTheStrongestLegendaryUntilTheCatalogHasIt() {
        var F = com.sieglings.model.enums.Element.FIRE;
        com.sieglings.model.SieglingCard big = new com.sieglings.model.SieglingCard();
        big.setId("big-legend"); big.setName("Big"); big.setElement(F); big.setHealth(20);
        big.setRarity(com.sieglings.model.enums.Rarity.LEGENDARY);
        com.sieglings.model.SieglingCard cosmo = new com.sieglings.model.SieglingCard();
        cosmo.setId(CampaignContent.COSMOSIS_ID); cosmo.setName("Cosmosis"); cosmo.setElement(F); cosmo.setHealth(40);
        cosmo.setRarity(com.sieglings.model.enums.Rarity.LEGENDARY);
        lenient().when(cardDefs.getDeckBuilderCatalog()).thenReturn(List.of(big, cosmo));
        com.sieglings.model.SieglingCard copy = new com.sieglings.model.SieglingCard();
        copy.setId("big-legend"); copy.setName("Big"); copy.setElement(F); copy.setHealth(20);
        lenient().when(cardDefs.findCardCopy("big-legend")).thenReturn(Optional.of(copy));
        com.sieglings.model.SieglingCard stand = campaign.iternityCard().orElseThrow();
        assertEquals(CampaignContent.ITERNITY_NAME, stand.getName());
        assertEquals(CampaignContent.ITERNITY_ART, stand.getCardArtUrl());
        assertEquals(com.sieglings.model.enums.Element.NEUTRAL, stand.getElement());
        assertEquals(CampaignContent.iternityNotches(), stand.getNotches());
        // The real card wins once the catalog has one.
        com.sieglings.model.SieglingCard real = new com.sieglings.model.SieglingCard();
        real.setId(CampaignContent.ITERNITY_ID); real.setName("Iternity");
        lenient().when(cardDefs.findCardCopy(CampaignContent.ITERNITY_ID)).thenReturn(Optional.of(real));
        assertSame(real, campaign.iternityCard().orElseThrow());
    }

    @Test
    void debugActOneSkipsToTheStartOfActTwo() {
        CampaignRun run = runWith();
        campaign.debugGrant(run.token, "act1");
        assertTrue(run.actOneComplete);
        assertEquals(4, run.sigils.size());
        assertEquals(4, run.outerTrials);
        assertEquals("trainer04", run.outerKnightId);
        assertEquals("DONE", story(run).get("outerNext"));
    }

    private void enter(CampaignRun run, String landId) {
        run.area = landId;
        run.currentLandId = landId;
        run.phase = CampaignRun.Phase.LAND;
    }

    private static com.sieglings.model.SpellCard spell(String id, com.sieglings.model.enums.Element el, int cost) {
        com.sieglings.model.SpellCard c = new com.sieglings.model.SpellCard();
        c.setId(id); c.setName(id); c.setElement(el); c.setCostElement(el); c.setCostAmount(cost);
        return c;
    }

    private static com.sieglings.model.TrapCard trap(String id, com.sieglings.model.enums.Element el, int cost) {
        com.sieglings.model.TrapCard c = new com.sieglings.model.TrapCard();
        c.setId(id); c.setName(id); c.setElement(el); c.setCostElement(el); c.setCostAmount(cost);
        return c;
    }

    private void supportCatalog() {
        var F = com.sieglings.model.enums.Element.FIRE;
        var W = com.sieglings.model.enums.Element.WATER;
        var N = com.sieglings.model.enums.Element.NEUTRAL;
        com.sieglings.model.SpellCard combo = spell("fire-combo", F, 1);
        combo.setRequiredComboSize(3);
        List<com.sieglings.model.Card> catalog = List.of(
                spell("gym-day", F, 10), combo, spell("water-1", W, 1), spell("neutral-1", N, 1),
                spell("fire-2", F, 2), spell("fire-1", F, 1), spell("fire-3", F, 3),
                trap("fire-trap", F, 1), trap("water-trap", W, 1), trap("fire-trap-3", F, 3));
        lenient().when(cardDefs.getDeckBuilderCatalog()).thenReturn(catalog);
        lenient().when(cardDefs.findCardCopy(anyString())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            for (var c : catalog) if (c.getId().equals(id)) return Optional.of(c);
            if (List.of("sundile", "cacty", "fawny", "breezee", "pylord").contains(id)) {
                com.sieglings.model.SieglingCard card = new com.sieglings.model.SieglingCard();
                card.setId(id); card.setName(id); card.setElement(F);
                return Optional.of(card);
            }
            return Optional.empty();
        });
    }

    @Test
    void starterStrategiesAreCheapPlayableAndMatchTheStarterElement() {
        supportCatalog();
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        assertEquals(java.util.Set.of("fire-1", "fire-2", "neutral-1", "fire-trap"), new java.util.HashSet<>(run.strategyCards));
    }

    @Test
    void scoutLodgeTeachesMoreStrategiesForGold() {
        supportCatalog();
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.gold = 100;
        assertThrows(IllegalArgumentException.class, () -> campaign.learnStrategy(run.token, "fire-3"));
        campaign.visitRoom(run.token, "lodge");
        assertThrows(IllegalArgumentException.class, () -> campaign.learnStrategy(run.token, "gym-day"));
        assertThrows(IllegalArgumentException.class, () -> campaign.learnStrategy(run.token, "water-1"));
        campaign.learnStrategy(run.token, "fire-3");
        assertTrue(run.strategyCards.contains("fire-3"));
        assertEquals(100 - CampaignService.lodgePrice(spell("x", null, 3)), run.gold);
        assertThrows(IllegalArgumentException.class, () -> campaign.learnStrategy(run.token, "fire-3"));
    }

    @Test
    void olderSavesWithoutStrategiesGetTheStarterSet() {
        supportCatalog();
        CampaignRun run = campaign.start(null, "sundile", "Test Squire");
        run.strategyCards.clear();
        Map<String, Object> view = campaign.runView(run);
        assertEquals(4, ((List<?>) view.get("strategies")).size());
    }

    @Test
    void arenaHealthIsTheFieldedSiegelingsTotalHealth() {
        com.sieglings.model.SieglingCard a = new com.sieglings.model.SieglingCard(); a.setHealth(12);
        com.sieglings.model.SieglingCard b = new com.sieglings.model.SieglingCard(); b.setHealth(9);
        com.sieglings.model.SieglingCard c = new com.sieglings.model.SieglingCard(); c.setHealth(15);
        var board = List.of(new GameService.GauntletPlacement(a, 0, 0), new GameService.GauntletPlacement(b, 0, 1),
                new GameService.GauntletPlacement(c, 1, 1));
        assertEquals(36, CampaignService.sideHealth(board, 50));
        assertEquals(50, CampaignService.sideHealth(List.of(), 50));
    }

    @Test
    @SuppressWarnings("unchecked")
    void runViewIncludesLiveActiveBattleSummaryForOpenArenaDuel() {
        CampaignRun run = runWith("fawny");
        run.phase = CampaignRun.Phase.ARENA_BATTLE;
        run.battleToken = "solo-resume-1";
        run.pendingArenaKind = CampaignRun.ArenaKind.TEMPLE;
        run.pendingArenaLandId = "ice";
        run.pendingArenaArea = "ice";
        run.currentLandId = "ice";
        run.lastBattleEncounter = "Temple Warden of the Glacier Temple";

        com.sieglings.model.GameState gs = new com.sieglings.model.GameState();
        com.sieglings.model.Player p = new com.sieglings.model.Player("Squire", true);
        p.setMaxHealthAndRefill(42);
        p.setHealth(36);
        p.setIceEnergy(7);
        com.sieglings.model.Player e = new com.sieglings.model.Player("Temple Warden", false);
        e.setMaxHealthAndRefill(42);
        e.setHealth(30);
        e.setIceEnergy(6);
        gs.setPlayer(p);
        gs.setEnemy(e);
        gs.setTurnNumber(2);
        gs.setCurrentPhase(com.sieglings.model.enums.Phase.SETUP);
        var fawny = (com.sieglings.model.SieglingCard) cardDefs.findCardCopy("fawny").orElseThrow();
        fawny.setHealth(7);
        gs.setAt(true, 1, 0, new com.sieglings.model.CardInstance(fawny, 1, 0, true));
        gs.setAt(false, 1, 0, new com.sieglings.model.CardInstance(fawny, 1, 0, false));
        when(gameService.getSoloGame("solo-resume-1")).thenReturn(gs);

        Map<String, Object> view = campaign.runView(run);
        Map<String, Object> ab = (Map<String, Object>) view.get("activeBattle");
        assertNotNull(ab);
        assertEquals("ARENA", ab.get("mode"));
        assertEquals("TEMPLE", ab.get("kind"));
        assertEquals("ice", ab.get("landId"));
        assertEquals("ice", ab.get("element"));
        assertEquals(2, ab.get("turn"));
        assertEquals("SETUP", ab.get("battlePhase"));
        assertEquals(36, ab.get("playerHp"));
        assertEquals(42, ab.get("playerMaxHp"));
        assertEquals(7, ab.get("playerEnergy"));
        assertEquals(30, ab.get("enemyHp"));
        assertEquals(1, ((List<?>) ab.get("playerUnits")).size());
        assertEquals(1, ((List<?>) ab.get("enemyUnits")).size());
    }

    @Test
    @SuppressWarnings("unchecked")
    void runViewIncludesActiveBattleFallbackForWildBattle() {
        CampaignRun run = runWith();
        run.phase = CampaignRun.Phase.WILD_BATTLE;
        run.pendingTempleLandId = "ice";
        run.pendingArenaArea = "ice";
        run.pendingCaptureName = "Shade of Frostfly";

        Map<String, Object> view = campaign.runView(run);
        Map<String, Object> ab = (Map<String, Object>) view.get("activeBattle");
        assertNotNull(ab);
        assertEquals("SIEGE", ab.get("mode"));
        assertEquals("TEMPLE_SIEGE", ab.get("kind"));
        assertEquals("ice", ab.get("landId"));
        assertEquals("ice", ab.get("element"));
        assertEquals("Shade of Frostfly", ab.get("encounter"));
    }

    @Test
    void everyHomeHidesOneSmallFindOncePerRun() {
        CampaignRun run = campaign.start(null, "sundile", "Bob");
        campaign.visitRoom(run.token, "sanctuary-house-1");
        // not from outside the house, and not a house that does not exist
        assertThrows(IllegalArgumentException.class, () -> campaign.lootChest(run.token, "sanctuary-house-2-find"));
        assertNull(CampaignPlaces.chest("fire-house-0-find"));
        assertNull(CampaignPlaces.chest("nowhere-house-1-find"));
        int gold = run.gold, items = run.items.size();
        campaign.lootChest(run.token, "sanctuary-house-1-find");
        assertTrue(run.gold > gold || run.items.size() > items);
        assertTrue(run.gold - gold <= 6, "a home pays less than a cave chest");
        assertTrue(run.lastMessage.startsWith("You looked around the house"), run.lastMessage);
        assertThrows(IllegalArgumentException.class, () -> campaign.lootChest(run.token, "sanctuary-house-1-find"));
        // across a town the finds are mostly coins, with a few common items
        int coins = 0, gifts = 0;
        for (int n = 1; n <= 12; n++) {
            CampaignPlaces.Chest find = CampaignPlaces.chest("fire-house-" + n + "-find");
            assertNotNull(find);
            if (find.itemId() != null) { gifts++; assertEquals(0, find.gold()); } else { coins++; assertTrue(find.gold() >= 2 && find.gold() <= 6); }
        }
        assertTrue(coins > gifts, coins + " coin finds, " + gifts + " gifts");
    }
}
