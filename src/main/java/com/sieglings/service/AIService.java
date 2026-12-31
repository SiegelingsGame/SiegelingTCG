package com.sieglings.service;

import com.sieglings.model.*;
import com.sieglings.model.enums.Phase;
import com.sieglings.model.enums.TargetType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Random;

/**
 * Simple AI that can draw, place Siegelings, and cast spells.
 * Not smart, but functional.
 */
@Service
public class AIService {

    @Autowired
    private PlacementService placementService;

    @Autowired
    private EnergyService energyService;

    @Autowired
    private EffectService effectService;

    @Autowired(required = false)
    private ElementalAfflictionService elementalAfflictionService;

    private final Random random = new Random();

    /**
     * Execute the AI's full turn (draw + setup phases).
     */
    public void executeAITurn(GameState state) {
        state.resetPlacementsForTurn(false);
        if (state.getEnemy().getActiveTrainer() != null) {
            state.getEnemy().getActiveTrainer().resetTurn();
        }

        state.log("AI Draw phase.");
        // Draw phase: draw 1 card
        Card drawn = state.getEnemy().drawCard();
        if (drawn != null) {
            state.log("AI draws a card. (Hand: " + state.getEnemy().getHand().size() + ")");
        }
        discardToHandLimit(state);

        if (state.getEnemy().isOvercharged()) {
            state.log("AI is overcharged through this Setup phase.");
        }

        state.setCurrentPhase(Phase.SETUP);
        // Same ordering as GameService.draw: Setup-tick afflictions (Burn, Wither, Chill thaw)
        // resolve before energy is recalculated, so a card that burns to death stops feeding links.
        if (elementalAfflictionService != null) {
            elementalAfflictionService.tickOwnerSetup(state, false);
        }

        energyService.recalculateEnergy(state);
        state.captureSieglingSetupPlacementBonusFromEnergy(false);
        if (isTutorialBoardFill(state)) {
            state.ensureEnemySetupActions(PlacementService.MAX_BOARD_SIEGLINGS - state.countBoardSieglings(false));
        }

        state.log("AI Setup phase.");
        // Setup phase: try to place Siegelings and cast spells
        aiPlaceSieglings(state);
        if (hasActionForCards(state)) {
            aiCastSpells(state);
        }
        if (hasActionForCards(state)) {
            aiUseTraps(state);
        }
        // A Strategy that draws can overfill the hand again.
        discardToHandLimit(state);
    }

    /** The AI keeps the same hand limit as the player, and gives up what it can use least. */
    private void discardToHandLimit(GameState state) {
        Player ai = state.getEnemy();
        while (state.handOverflow(false) > 0) {
            List<Card> hand = ai.getHand();
            int worst = 0;
            for (int i = 1; i < hand.size(); i++) {
                if (discardScore(state, hand.get(i)) > discardScore(state, hand.get(worst))) worst = i;
            }
            for (Card dropped : ai.discardFromHand(List.of(worst))) {
                state.log("AI discards " + dropped.getName() + ".");
            }
        }
    }

    /** Higher means easier to give up: evolutions with no base in play or in hand, then spare copies, then cost. */
    private static int discardScore(GameState state, Card card) {
        List<Card> hand = state.getEnemy().getHand();
        int score = 0;
        if (card instanceof SieglingCard siegling) {
            score += siegling.getCostAmount();
            if (siegling.isEvolutionCard()) {
                String base = siegling.getEvolvesFromId();
                boolean hasBase = hand.stream().anyMatch(c -> c.getId().equals(base))
                        || state.getBoardSieglings(false).stream().anyMatch(ci -> ci.getCard().getId().equals(base));
                if (!hasBase) score += 100;
            }
        } else if (card instanceof SpellCard spell) {
            score += spell.getCostAmount();
        } else if (card instanceof TrapCard trap) {
            score += trap.getCostAmount();
        }
        return score + 20 * (int) hand.stream().filter(c -> c.getId().equals(card.getId())).skip(1).count();
    }

    /** The tutorial Dummy keeps to its script, so it never takes the second player's free cards. */
    private static boolean cardsAreFree(GameState state) {
        return !state.isTutorialMatch() && state.areActionCardsFree(false);
    }

    private static boolean hasActionForCards(GameState state) {
        return cardsAreFree(state) || !state.isSieglingSetupBudgetExhausted(false);
    }

    private void aiPlaceSieglings(GameState state) {
        List<Card> hand = new ArrayList<>(state.getEnemy().getHand());

        while (true) {
            energyService.recalculateEnergy(state);
            if (state.isSieglingSetupBudgetExhausted(false)) {
                break;
            }

            boolean placedOne = false;
            for (Card card : placementOrder(state)) {
                if (!(card instanceof SieglingCard siegling)) continue;

                if (!energyService.canAfford(state, false, siegling.getCostElement(), siegling.getCostAmount())) {
                    continue;
                }

                List<int[]> placements = placementService.getLegalPlacements(state, false, siegling);
                if (placements.isEmpty()) continue;

                int[] chosen = needsTutorialSocket(state)
                        ? bestSocketPlacement(state, placements, siegling)
                        : pickPlacement(placements, siegling);

                CardInstance existing = state.getAt(false, chosen[0], chosen[1]);
                boolean evolutionPlacement = placementService.isEvolutionPlacement(state, false, chosen[0], chosen[1], siegling);
                CardInstance instance = placementService.createPlacedInstance(existing, siegling, false, chosen[0], chosen[1]);
                if (!evolutionPlacement) {
                    instance.setPlacementOrder(state.consumePlacementOrder());
                }
                state.setAt(false, chosen[0], chosen[1], instance);
                state.recordSieglingSetupActionConsumed(false);
                state.getEnemy().removeFromHand(card);
                if (evolutionPlacement && existing != null) {
                    state.log(existing.getName() + " evolved to " + siegling.getName() + "!");
                } else {
                    state.log("AI places " + siegling.getName() + " at row " + rowName(chosen[0]) + " col " + chosen[1]);
                }

                energyService.recalculateEnergy(state);
                placedOne = true;
                break;
            }

            if (!placedOne) {
                break;
            }
        }
    }

    private void aiCastSpells(GameState state) {
        List<Card> hand = new ArrayList<>(state.getEnemy().getHand());

        for (Card card : hand) {
            if (!(card instanceof SpellCard spell)) continue;

            // Check cost
            if (!energyService.canCastSpell(state, false, spell)) {
                continue;
            }

            // Must have targets
            if (state.getBoardSieglings(true).isEmpty() &&
                spell.getAbility().getTargetType().name().contains("ENEM")) {
                continue;
            }

            int tr = -1;
            int tc = -1;
            int dr = -1;
            int dc = -1;
            if (EffectService.isForcedBoardMoveSpell(spell.getAbility())) {
                List<CardInstance> enemies = state.getBoardSieglings(true);
                List<int[]> empties = new ArrayList<>();
                for (int r = 0; r < 3; r++) {
                    for (int c = 0; c < 3; c++) {
                        if (state.getAt(true, r, c) == null) {
                            empties.add(new int[] { r, c });
                        }
                    }
                }
                if (enemies.isEmpty() || empties.isEmpty()) {
                    continue;
                }
                CardInstance victim = enemies.get(random.nextInt(enemies.size()));
                int[] dest = empties.get(random.nextInt(empties.size()));
                tr = victim.getBoardRow();
                tc = victim.getBoardCol();
                dr = dest[0];
                dc = dest[1];
            }

            // Cast the spell
            effectService.resolveAbility(state, spell.getAbility(), null, false, tr, tc, dr, dc);
            state.getEnemy().removeFromHand(card);
            state.getEnemy().getDiscard().add(card);
            state.log("AI casts " + spell.getName() + "!");

            // Spend energy from pool (restores at next phase)
            energyService.spendEnergy(state, false, spell.getCostElement(), spell.getCostAmount());
            if (!cardsAreFree(state)) state.recordSieglingSetupActionConsumed(false);
            state.removeDeadSieglings();
            break; // Cast 1 spell per turn max
        }
    }

    private void aiUseTraps(GameState state) {
        List<Card> hand = new ArrayList<>(state.getEnemy().getHand());

        for (Card card : hand) {
            if (!(card instanceof TrapCard trap)) continue;

            if (!energyService.canTriggerTrap(state, false, trap)) {
                continue;
            }

            TargetType targetType = trap.getAbility().getTargetType();
            if (targetType != TargetType.ENEMY_PLAYER
                    && state.getBoardSieglings(true).isEmpty()
                    && targetType.name().contains("ENEM")) {
                continue;
            }

            int ttr = -1;
            int ttc = -1;
            int tdr = -1;
            int tdc = -1;
            if (EffectService.isForcedBoardMoveSpell(trap.getAbility())) {
                List<CardInstance> enemies = state.getBoardSieglings(true);
                List<int[]> empties = new ArrayList<>();
                for (int r = 0; r < 3; r++) {
                    for (int c = 0; c < 3; c++) {
                        if (state.getAt(true, r, c) == null) {
                            empties.add(new int[] { r, c });
                        }
                    }
                }
                if (enemies.isEmpty() || empties.isEmpty()) {
                    continue;
                }
                CardInstance victim = enemies.get(random.nextInt(enemies.size()));
                int[] dest = empties.get(random.nextInt(empties.size()));
                ttr = victim.getBoardRow();
                ttc = victim.getBoardCol();
                tdr = dest[0];
                tdc = dest[1];
            }

            effectService.resolveAbility(state, trap.getAbility(), null, false, ttr, ttc, tdr, tdc);
            state.getEnemy().removeFromHand(card);
            state.getEnemy().getDiscard().add(card);
            state.log("AI springs Deception " + trap.getName() + "!");

            // The number is a trigger read off the player, not a price: nothing is spent.
            if (!cardsAreFree(state)) state.recordSieglingSetupActionConsumed(false);
            state.removeDeadSieglings();
            break; // Spring 1 trap per turn max
        }
    }

    /** Sockets the Dummy lights before round three, whose Deception lesson reads its energy. */
    static final int TUTORIAL_SOCKETS = 3;

    /**
     * Round two of the tutorial: the Dummy fills its board, so that round three's
     * Deception has real energy to read. Sockets rather than links, because a lit
     * socket outlives the Siegeling that lit it and the student fights in between.
     */
    private boolean isTutorialBoardFill(GameState state) {
        return state.isTutorialMatch() && state.getTurnNumber() == 2;
    }

    private boolean needsTutorialSocket(GameState state) {
        return isTutorialBoardFill(state)
                && state.getExternalSocketActivations(false).size() < TUTORIAL_SOCKETS;
    }

    /** Hand order, except that a Dummy short of sockets leads with the card that lights the most. */
    private List<Card> placementOrder(GameState state) {
        List<Card> order = new ArrayList<>(state.getEnemy().getHand());
        if (needsTutorialSocket(state)) {
            order.sort(Comparator.comparingInt((Card card) -> -mostNewSockets(state, card)));
        }
        return order;
    }

    private int mostNewSockets(GameState state, Card card) {
        if (!(card instanceof SieglingCard siegling)) return 0;
        return placementService.getLegalPlacements(state, false, siegling).stream()
                .mapToInt(pos -> placementService.countNewSockets(state, false, pos[0], pos[1], siegling))
                .max().orElse(0);
    }

    private int[] bestSocketPlacement(GameState state, List<int[]> placements, SieglingCard card) {
        return Collections.max(placements, Comparator.comparingInt(
                (int[] pos) -> placementService.countNewSockets(state, false, pos[0], pos[1], card)));
    }

    private int[] pickPlacement(List<int[]> placements, SieglingCard card) {
        if (card.getPreferredRow() != null) {
            int prefRow = card.getPreferredRow().getIndex();
            for (int[] pos : placements) {
                if (pos[0] == prefRow) return pos;
            }
        }
        return placements.get(random.nextInt(placements.size()));
    }

    private String rowName(int row) {
        return switch (row) {
            case 0 -> "Back";
            case 1 -> "Middle";
            case 2 -> "Front";
            default -> "?";
        };
    }
}
