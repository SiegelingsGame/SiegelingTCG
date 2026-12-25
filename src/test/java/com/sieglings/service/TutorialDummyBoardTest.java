package com.sieglings.service;

import com.sieglings.model.Card;
import com.sieglings.model.CardInstance;
import com.sieglings.model.GameState;
import com.sieglings.model.Notch;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.NotchDirection;
import com.sieglings.model.enums.Phase;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The tutorial's Deception lesson reads the Dummy's Ice. The Dummy earns it by
 * summoning a full board in round two; none of it is handed over.
 */
@SpringBootTest
class TutorialDummyBoardTest {

    /** The live dashboard's notches (December 2026), which differ from the built-in catalog's. */
    private static final Map<String, String> LIVE_NOTCHES = Map.of(
            "cozycub", "TOP,LEFT,RIGHT,BOTTOM_LEFT,BOTTOM,BOTTOM_RIGHT",
            "falcool", "TOP,LEFT,RIGHT",
            "fawny", "LEFT,RIGHT,BOTTOM",
            "frostfly", "TOP_LEFT,TOP_RIGHT,BOTTOM_LEFT,BOTTOM_RIGHT",
            "icewee", "LEFT,RIGHT,BOTTOM_LEFT,BOTTOM_RIGHT");

    @Autowired
    private GameService gameService;

    @Autowired
    private AIService aiService;

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void roundTwoSummonsPayForTheRoundThreeDeception(boolean liveNotches) {
        for (int run = 0; run < 60; run++) {
            GameState state = gameService.newTutorialGame("Student").state();
            if (liveNotches) useLiveNotches(state);
            state.setMulliganPending(true, false);
            state.setMulliganPending(false, false);

            startSetup(state, 1);
            gameService.draw(state, true);
            aiService.executeAITurn(state);
            assertEquals(1, state.countBoardSieglings(false), "Round one is a single summon.");
            // The first battle can cost the Dummy its only Siegeling.
            boolean lostOne = run % 3 == 0;
            if (lostOne) clearDummyBoard(state);

            startSetup(state, 2);
            gameService.draw(state, true);
            assertEquals(0, state.getEnemy().getTemporaryEnergyAdjustment(Element.ICE), "No free Ice in round two.");
            aiService.executeAITurn(state);
            // Its opening hand holds five Siegelings, so one lost early is not replaced.
            assertTrue(state.countBoardSieglings(false) >= (lostOne ? 4 : 5), "The Dummy fills its board in round two.");
            assertTrue(state.getExternalSocketActivations(false).size() >= 3, "Three sockets lit, run " + run);

            // Worst case: the student clears the whole board in the battle between.
            clearDummyBoard(state);
            startSetup(state, 3);
            gameService.draw(state, true);
            assertTrue(state.getEnemy().getIceEnergy() >= 3, "Shatter Seal needs 3 Ice, run " + run);
            assertEquals(0, state.getEnemy().getTemporaryEnergyAdjustment(Element.ICE), "And none of it is a gift.");
        }
    }

    private static void startSetup(GameState state, int round) {
        state.setTurnNumber(round);
        state.setPlayerTurn(true);
        state.setCurrentPhase(Phase.DRAW);
    }

    private static void clearDummyBoard(GameState state) {
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) state.setAt(false, r, c, (CardInstance) null);
        }
    }

    private static void useLiveNotches(GameState state) {
        Stream.concat(state.getEnemy().getHand().stream(), state.getEnemy().getDeck().stream())
                .filter(card -> LIVE_NOTCHES.containsKey(card.getId()))
                .forEach(card -> ((SieglingCard) card).setNotches(notches(card)));
    }

    private static List<Notch> notches(Card card) {
        return Arrays.stream(LIVE_NOTCHES.get(card.getId()).split(","))
                .map(d -> new Notch(NotchDirection.valueOf(d), Element.ICE)).toList();
    }
}
