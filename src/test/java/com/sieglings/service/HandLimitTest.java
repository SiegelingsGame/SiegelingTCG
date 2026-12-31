package com.sieglings.service;

import com.sieglings.model.Ability;
import com.sieglings.model.Card;
import com.sieglings.model.GameState;
import com.sieglings.model.Player;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.SpellCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.Phase;
import com.sieglings.model.enums.Rarity;
import com.sieglings.model.enums.Row;
import com.sieglings.model.enums.TargetType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A hand holds 7. Drawing past that makes its owner choose a discard before acting. */
@SpringBootTest
class HandLimitTest {

    @Autowired
    private GameService gameService;

    @Autowired
    private AIService aiService;

    /** side true = host or solo player, false = an online guest. */
    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void drawingAnEighthCardBlocksEverythingUntilTheChosenCardIsDiscarded(boolean side) {
        GameState state = drawPhase(side, 7);
        gameService.draw(state, side);
        Player actor = player(state, side);
        assertEquals(8, actor.getHand().size(), "The draw itself still happens.");
        assertEquals(1, state.getPendingDiscards(side));
        assertEquals(0, state.getPendingDiscards(!side));

        assertTrue(gameService.getLegalPlacements(state, side).isEmpty());
        gameService.placeSiegling(state, side, "c1", 2, 0);
        gameService.castSpell(state, side, "draw3", -1, -1);
        gameService.endTurn(state, side);
        assertEquals(0, state.countBoardSieglings(side));
        assertEquals(8, actor.getHand().size());
        assertEquals(side, state.isPlayerTurn(), "The turn cannot be passed either.");

        Card chosen = actor.getHand().get(3);
        gameService.discardToHandLimit(state, side, List.of(3));
        assertEquals(7, actor.getHand().size());
        assertFalse(actor.getHand().contains(chosen));
        assertTrue(actor.getDiscard().contains(chosen));
        assertEquals(0, state.getPendingDiscards(side));
        gameService.placeSiegling(state, side, "c1", 2, 0);
        assertEquals(1, state.countBoardSieglings(side));
    }

    @Test
    void sevenCardsOweNothing() {
        GameState state = drawPhase(true, 6);
        gameService.draw(state, true);
        assertEquals(7, state.getPlayer().getHand().size());
        assertEquals(0, state.getPendingDiscards(true));
        assertThrows(IllegalArgumentException.class, () -> gameService.discardToHandLimit(state, true, List.of(0)));
    }

    @Test
    void theChoiceMustBeExactlyWhatIsOwed() {
        GameState state = drawPhase(true, 8);
        gameService.draw(state, true);
        assertEquals(2, state.getPendingDiscards(true));
        for (List<Integer> bad : List.of(List.<Integer>of(), List.of(1), List.of(1, 1), List.of(0, 1, 2), List.of(0, 9), List.of(-1, 0))) {
            assertThrows(IllegalArgumentException.class, () -> gameService.discardToHandLimit(state, true, bad));
        }
        assertEquals(9, state.getPlayer().getHand().size());
        List<Card> before = List.copyOf(state.getPlayer().getHand());
        gameService.discardToHandLimit(state, true, List.of(0, 8));
        assertEquals(before.subList(1, 8), state.getPlayer().getHand());
    }

    @Test
    void aStrategyThatDrawsOwesTheDiscardAtOnce() {
        GameState state = drawPhase(true, 6);
        state.getPlayer().getHand().add(0, drawSpell());
        state.setCurrentPhase(Phase.SETUP);
        gameService.castSpell(state, true, "draw3", -1, -1);
        assertEquals(9, state.getPlayer().getHand().size());
        assertEquals(2, state.getPendingDiscards(true));
    }

    @Test
    void cardsDrawnInBattleWaitForTheNextSetup() {
        GameState state = drawPhase(true, 9);
        state.setCurrentPhase(Phase.BATTLE);
        assertEquals(0, state.getPendingDiscards(true));
        state.setCurrentPhase(Phase.DRAW);
        assertEquals(0, state.getPendingDiscards(true));
        gameService.draw(state, true);
        assertEquals(3, state.getPendingDiscards(true));
    }

    @Test
    void theTutorialKeepsItsScriptedHand() {
        GameState state = drawPhase(true, 9);
        state.setCurrentPhase(Phase.SETUP);
        state.setTutorialMatch(true);
        assertEquals(0, state.getPendingDiscards(true));
    }

    @Test
    void theComputerKeepsTheSameLimitAndDropsAnEvolutionItCannotUse() {
        GameState state = drawPhase(false, 7);
        Player ai = state.getEnemy();
        SieglingCard stranded = siegling("stranded", 9);
        stranded.setEvolvesFromId("not-in-this-deck");
        ai.getHand().set(2, stranded);
        aiService.executeAITurn(state);
        assertTrue(ai.getDiscard().contains(stranded));
        assertTrue(ai.getHand().size() <= GameState.MAX_HAND_SIZE);
    }

    private GameState drawPhase(boolean side, int handSize) {
        GameState state = gameService.newSoloGame(new GameService.StartOptions(null, null, null, null)).state();
        state.setMulliganPending(true, false);
        state.setMulliganPending(false, false);
        for (int r = 0; r < 3; r++) for (int c = 0; c < 3; c++) { state.setAt(true, r, c, null); state.setAt(false, r, c, null); }
        state.setFirstTurn(false);
        state.resetRoundOrder(side);
        state.setPlayerTurn(side);
        state.setCurrentPhase(Phase.DRAW);
        Player actor = player(state, side);
        actor.getHand().clear();
        actor.getDeck().clear();
        for (int i = 0; i < handSize; i++) actor.getHand().add(siegling("c" + i, 0));
        for (int i = 0; i < 6; i++) actor.getDeck().add(siegling("d" + i, 0));
        return state;
    }

    private static SieglingCard siegling(String id, int cost) {
        return new SieglingCard(id, id, Element.FIRE, Rarity.COMMON, 10, cost, List.of(), Row.FRONT);
    }

    private static SpellCard drawSpell() {
        Ability draw = Ability.damage("Draw Three", "Draw 3 cards", TargetType.SELF, null, 0, 3);
        draw.setEffectType("draw");
        return new SpellCard("draw3", "Draw Three", Element.FIRE, Rarity.COMMON, 0, draw);
    }

    private static Player player(GameState state, boolean side) {
        return side ? state.getPlayer() : state.getEnemy();
    }
}
