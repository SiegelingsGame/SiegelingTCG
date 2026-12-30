package com.sieglings.service;

import com.sieglings.model.Ability;
import com.sieglings.model.CardInstance;
import com.sieglings.model.GameState;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.SpellCard;
import com.sieglings.model.TrapCard;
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
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Going second, the opening summon must not lock every Strategy and Deception in hand. */
@SpringBootTest
class SecondPlayerFreeCardsTest {

    @Autowired
    private GameService gameService;

    @Autowired
    private AIService aiService;

    /** side true = host or solo player, false = an online guest. */
    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void secondPlayerPlaysCardsAfterTheirSummon(boolean side) {
        GameState state = opening(side, 1);
        fillHand(state, side, 0);

        gameService.placeSiegling(state, side, "free-siegling", 2, 0);
        assertEquals(1, state.countBoardSieglings(side));
        assertTrue(state.isSieglingSetupBudgetExhausted(side), "Precondition: the summon took the only action.");

        gameService.castSpell(state, side, "free-spell", -1, -1);
        gameService.castSpell(state, side, "free-trap", -1, -1);
        assertEquals(50 - 3 - 4, other(state, side), "Both cards resolve.");
        assertEquals(1, state.getSieglingSetupActionsUsed(side), "Neither card takes an action.");
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void cardsPlayedFirstLeaveTheSummon(boolean side) {
        GameState state = opening(side, 1);
        fillHand(state, side, 0);
        gameService.castSpell(state, side, "free-spell", -1, -1);
        gameService.placeSiegling(state, side, "free-siegling", 2, 0);
        assertEquals(1, state.countBoardSieglings(side));
    }

    @Test
    void costsAndTriggersStillApply() {
        GameState state = opening(true, 1);
        fillHand(state, true, 9);
        gameService.castSpell(state, true, "free-spell", -1, -1);
        gameService.castSpell(state, true, "free-trap", -1, -1);
        assertEquals(50, other(state, true));
    }

    @Test
    void laterRoundsAndTheFirstPlayerAreUnchanged() {
        GameState first = opening(true, 0);
        first.setPlayerGoesFirst(true);
        fillHand(first, true, 0);
        gameService.castSpell(first, true, "free-spell", -1, -1);
        assertEquals(50, other(first, true), "The first player still only summons in round 1.");

        GameState later = opening(true, 1);
        later.setFirstTurn(false);
        fillHand(later, true, 0);
        assertFalse(later.areActionCardsFree(true));
        gameService.placeSiegling(later, true, "free-siegling", 2, 0);
        gameService.castSpell(later, true, "free-spell", -1, -1);
        assertEquals(50, other(later, true), "From round 2 cards cost an action again.");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void theComputerPlaysByTheSameRuleExceptInTheTutorial(boolean tutorial) {
        GameState state = opening(false, 1);
        state.setTutorialMatch(tutorial);
        fillHand(state, false, 0);
        // The computer saves its Strategies while the board across from it is empty.
        SieglingCard standing = new SieglingCard("standing", "Standing", Element.FIRE, Rarity.COMMON, 10, 0, List.of(), Row.FRONT);
        state.setAt(true, 2, 1, new CardInstance(standing, 2, 1, true));
        aiService.executeAITurn(state);
        assertEquals(1, state.countBoardSieglings(false));
        assertEquals(tutorial ? 50 : 43, state.getPlayer().getHealth());
    }

    private GameState opening(boolean side, int setupTurnsTaken) {
        GameState state = gameService.newSoloGame(new GameService.StartOptions(null, null, null, null)).state();
        state.setMulliganPending(true, false);
        state.setMulliganPending(false, false);
        for (int r = 0; r < 3; r++) for (int c = 0; c < 3; c++) { state.setAt(true, r, c, null); state.setAt(false, r, c, null); }
        state.getPlayer().setHealth(50);
        state.getEnemy().setHealth(50);
        state.setFirstTurn(true);
        state.resetRoundOrder(!side);
        state.setPlayerTurn(side);
        state.setSetupTurnsTakenThisRound(setupTurnsTaken);
        state.setCurrentPhase(Phase.SETUP);
        return state;
    }

    private void fillHand(GameState state, boolean side, int cost) {
        var player = side ? state.getPlayer() : state.getEnemy();
        player.getHand().clear();
        player.getDeck().clear();
        player.getHand().add(new SieglingCard("free-siegling", "Free Siegeling", Element.FIRE, Rarity.COMMON, 10, 0, List.of(), Row.FRONT));
        player.getHand().add(new SpellCard("free-spell", "Free Spell", Element.FIRE, Rarity.COMMON, cost,
                Ability.damage("Free Spell", "Deal 3 damage to the enemy player", TargetType.ENEMY_PLAYER, null, 0, 3)));
        player.getHand().add(new TrapCard("free-trap", "Free Trap", Element.FIRE, Rarity.COMMON, Element.FIRE, cost,
                Ability.damage("Free Trap", "Deal 4 damage to the enemy player", TargetType.ENEMY_PLAYER, null, 0, 4)));
    }

    private int other(GameState state, boolean side) {
        return (side ? state.getEnemy() : state.getPlayer()).getHealth();
    }
}
