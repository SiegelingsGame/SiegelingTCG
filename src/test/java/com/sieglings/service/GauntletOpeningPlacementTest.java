package com.sieglings.service;

import com.sieglings.model.*;
import com.sieglings.model.enums.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class GauntletOpeningPlacementTest {
    private final PlacementService placement = new PlacementService();

    private GameState seed(List<GameService.GauntletPlacement> pack) {
        GameService service = new GameService();
        ReflectionTestUtils.setField(service, "placementService", placement);
        GameState state = new GameState();
        state.setPlayer(new Player("Player", true));
        state.setEnemy(new Player("Pack", false));
        state.getEnemy().setDeck(new ArrayList<>());
        service.placeGauntletOpeningBoard(state, pack);
        return state;
    }

    private SieglingCard card(String id, NotchDirection... directions) {
        return new SieglingCard(id, id, Element.FIRE, Rarity.COMMON, 10, 3,
                java.util.Arrays.stream(directions).map(d -> new Notch(d, Element.FIRE)).toList(), Row.FRONT);
    }

    @Test
    void relocatesAnUnconnectedPreferredSquareToAReciprocalNotch() {
        SieglingCard first = card("first", NotchDirection.RIGHT);
        SieglingCard second = card("second", NotchDirection.LEFT);
        GameState state = seed(List.of(new GameService.GauntletPlacement(first, 1, 1),
                new GameService.GauntletPlacement(second, 2, 1)));
        assertNull(state.getAt(false, 2, 1), "A square without a notch connection must remain empty");
        assertEquals(2, state.countBoardSieglings(false));
        CardInstance placed = state.getBoardSieglings(false).stream()
                .filter(c -> c.getCard().getId().equals("second")).findFirst().orElseThrow();
        assertTrue(placement.hasExternalSocketAnchor(placed, false)
                || !placement.getDirectlyConnectedAllies(state, placed).isEmpty());
    }

    @Test
    void keepsCardsWithNoLegalConnectionInTheDeck() {
        SieglingCard stranded = card("stranded");
        GameState state = seed(List.of(new GameService.GauntletPlacement(card("first"), 1, 1),
                new GameService.GauntletPlacement(stranded, 2, 1)));
        assertEquals(1, state.countBoardSieglings(false));
        assertEquals(List.of(stranded), state.getEnemy().getDeck());
    }

    @Test
    void openingEvolvedFightersStillRespectConnectionsAndFiveCardLimit() {
        List<GameService.GauntletPlacement> pack = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            SieglingCard evolved = card("evolved-" + i, NotchDirection.TOP, NotchDirection.BOTTOM,
                    NotchDirection.LEFT, NotchDirection.RIGHT);
            evolved.setEvolvesFromId("base");
            pack.add(new GameService.GauntletPlacement(evolved, 1, 1));
        }
        GameState state = seed(pack);
        assertEquals(5, state.countBoardSieglings(false));
        assertEquals(1, state.getEnemy().getDeck().size());
        assertTrue(placement.getLegalPlacements(new GameState(), false, pack.get(0).card()).isEmpty(),
                "Normal play must still require a base card for evolution");
    }

    @Test
    void campaignPlayerBoardPlacesDiagonalCardListedBeforeItsPartner() {
        GameService service = new GameService();
        ReflectionTestUtils.setField(service, "placementService", placement);
        EnergyService energy = new EnergyService(placement);

        SieglingCard cozycub = new SieglingCard("cozycub", "Cozycub", Element.ICE, Rarity.COMMON, 12, 6,
                List.of(new Notch(NotchDirection.LEFT, Element.ICE),
                        new Notch(NotchDirection.TOP, Element.ICE),
                        new Notch(NotchDirection.RIGHT, Element.ICE),
                        new Notch(NotchDirection.BOTTOM, Element.ICE)), Row.BACK);
        SieglingCard falcool = new SieglingCard("falcool", "Falcool", Element.ICE, Rarity.COMMON, 8, 6,
                List.of(new Notch(NotchDirection.LEFT, Element.ICE)), Row.BACK);
        SieglingCard frostfly = new SieglingCard("frostfly", "Frostfly", Element.ICE, Rarity.COMMON, 6, 8,
                List.of(new Notch(NotchDirection.TOP_LEFT, Element.ICE)), Row.BACK);
        SieglingCard fawny = new SieglingCard("fawny", "Fawny", Element.ICE, Rarity.COMMON, 7, 4,
                List.of(new Notch(NotchDirection.LEFT, Element.ICE),
                        new Notch(NotchDirection.RIGHT, Element.ICE),
                        new Notch(NotchDirection.BOTTOM, Element.ICE)), Row.MIDDLE);
        SieglingCard icewee = new SieglingCard("icewee", "Ice-Wee", Element.ICE, Rarity.COMMON, 9, 7,
                List.of(new Notch(NotchDirection.LEFT, Element.ICE),
                        new Notch(NotchDirection.BOTTOM_RIGHT, Element.ICE)), Row.MIDDLE);

        // Cell order (0, 1, 2, 3, 4) puts Frostfly (0,2) ahead of Ice-Wee (1,1).
        List<GameService.GauntletPlacement> formation = List.of(
                new GameService.GauntletPlacement(cozycub, 0, 0),
                new GameService.GauntletPlacement(falcool, 0, 1),
                new GameService.GauntletPlacement(frostfly, 0, 2),
                new GameService.GauntletPlacement(fawny, 1, 0),
                new GameService.GauntletPlacement(icewee, 1, 1));

        GameState state = new GameState();
        state.setPlayer(new Player("Squire", true));
        state.setEnemy(new Player("Temple Warden", false));
        state.getPlayer().setDeck(new ArrayList<>());

        service.placeCampaignPlayerBoard(state, formation);
        energy.recalculateEnergy(state);

        assertEquals(5, state.countBoardSieglings(true), "All 5 cards including Frostfly must spawn");
        assertTrue(state.getPlayer().getDeck().isEmpty(), "Frostfly must not be sent to the deck");
        assertNotNull(state.getAt(true, 0, 2), "Frostfly must stand on its requested (0,2) cell");
        assertEquals("frostfly", state.getAt(true, 0, 2).getCard().getId());
        assertEquals(7, state.getPlayer().getIceEnergy(), "4 links (including diagonal) + 3 edge sockets = 7 Ice energy");

        List<java.util.Map.Entry<String, int[]>> preview = service.previewCampaignBoard(formation);
        assertEquals(5, preview.size(), "Preview must agree with battle placement");
    }

    @Test
    void multiHopChainListedInReverseOrderStillKeepsExactSquares() {
        GameService service = new GameService();
        ReflectionTestUtils.setField(service, "placementService", placement);

        SieglingCard anchor = card("anchor", NotchDirection.LEFT, NotchDirection.RIGHT);
        SieglingCard mid = card("mid", NotchDirection.LEFT, NotchDirection.TOP_RIGHT);
        SieglingCard tip = card("tip", NotchDirection.BOTTOM_LEFT);

        // Anchor at (0,0) -> mid at (0,1) -> tip at (1,2), listed with tip before mid.
        GameState state = new GameState();
        state.setPlayer(new Player("Squire", true));
        state.setEnemy(new Player("Foe", false));
        state.getPlayer().setDeck(new ArrayList<>());

        service.placeCampaignPlayerBoard(state, List.of(
                new GameService.GauntletPlacement(anchor, 0, 0),
                new GameService.GauntletPlacement(tip, 1, 2),
                new GameService.GauntletPlacement(mid, 0, 1)));

        assertEquals(3, state.countBoardSieglings(true));
        assertEquals("anchor", state.getAt(true, 0, 0).getCard().getId());
        assertEquals("mid", state.getAt(true, 0, 1).getCard().getId());
        assertEquals("tip", state.getAt(true, 1, 2).getCard().getId());
        assertTrue(state.getPlayer().getDeck().isEmpty());
    }
}
