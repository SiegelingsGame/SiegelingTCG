package com.sieglings.service;

import com.sieglings.model.Ability;
import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.BattleAbilityOption;
import com.sieglings.model.CardInstance;
import com.sieglings.model.GameState;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.Rarity;
import com.sieglings.model.enums.Row;
import com.sieglings.model.enums.StatusEffect;
import com.sieglings.model.enums.TargetType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/**
 * Resolves the battle phase as a speed-ordered action queue.
 * AI turns resolve automatically, while human-controlled turns pause for UI input.
 */
@Service
public class BattleService {

    private static final Set<String> ZERO_COST_WEAK_ATTACKERS = Set.of(
            "emberfox",
            "splashfin",
            "applehead",
            "ragguette"
    );

    private static final Set<String> ZERO_COST_MOVERS = Set.of(
            "pylook",
            "spoutyl",
            "squirebud",
            "breezee"
    );

    @Autowired
    private EffectService effectService;

    @Autowired
    private EnergyService energyService;

    @Autowired
    private MovesPoolService movesPoolService;

    @Autowired
    private MatchHistoryService matchHistoryService;

    @Autowired
    private ElementalAfflictionService elementalAfflictionService;

    public void initializeBattle(GameState state) {
        state.log("=== BATTLE PHASE ===");

        List<CardInstance> allSieglings = new ArrayList<>();
        allSieglings.addAll(state.getBoardSieglings(true));
        allSieglings.addAll(state.getBoardSieglings(false));
        List<String> queue = orderBattleQueue(allSieglings).stream()
                .map(CardInstance::getInstanceId)
                .toList();
        state.setBattleQueue(new ArrayList<>(queue));
        state.setBattleCursor(0);
        state.setPendingBattleInstanceId(null);
    }

    public void advanceBattle(GameState state) {
        if (state.getPendingBattleInstanceId() != null) {
            return;
        }
        if (state.isBattleActionPausePending()) {
            state.setBattleActionPausePending(false);
        }

        while (state.getBattleCursor() < state.getBattleQueue().size()) {
            reorderRemainingBattleQueue(state);
            String instanceId = state.getBattleQueue().get(state.getBattleCursor());
            state.setBattleCursor(state.getBattleCursor() + 1);

            CardInstance attacker = state.findByInstanceId(instanceId);
            if (attacker == null || !attacker.isAlive()) {
                continue;
            }

            if (attacker.isFrozen() || isChillFrozen(attacker)) {
                logStatusLostTurn(state, attacker, StatusEffect.FREEZE);
                // Chill-freeze lasts until the owner's Setup thaw; ability FREEZE is one-action.
                if (!isChillFrozen(attacker)) {
                    attacker.getStatusEffects().remove(StatusEffect.FREEZE);
                }
                pauseAfterAction(state);
                return;
            }

            List<BattleAbilityOption> abilities = getAvailableAbilities(state, attacker);
            boolean hasAffordableAbility = abilities.stream().anyMatch(BattleAbilityOption::isAffordable);
            if (!hasAffordableAbility) {
                StatusEffect lostTurnStatus = lostTurnStatus(attacker);
                if (lostTurnStatus != null) {
                    logStatusLostTurn(state, attacker, lostTurnStatus);
                } else {
                    state.log(attacker.getName() + " cannot find an ability it can afford.");
                }
                pauseAfterAction(state);
                return;
            }

            if (isHumanControlled(state, attacker.isOwner())) {
                state.setPendingBattleInstanceId(attacker.getInstanceId());
                return;
            }

            BattleAbilityOption choice = pickAiAbility(attacker, withTargets(state, attacker, abilities));
            resolveBattleAction(state, attacker, choice.getIndex(), -1, -1);
            pauseAfterAction(state);
            return;
        }

        finishBattle(state);
    }

    private void reorderRemainingBattleQueue(GameState state) {
        int cursor = state.getBattleCursor();
        List<String> queue = state.getBattleQueue();
        if (queue == null || cursor < 0 || cursor >= queue.size() - 1) {
            return;
        }

        List<CardInstance> remaining = new ArrayList<>();
        for (String id : queue.subList(cursor, queue.size())) {
            CardInstance ci = state.findByInstanceId(id);
            if (ci != null) {
                remaining.add(ci);
            }
        }
        List<String> ordered = orderBattleQueue(remaining).stream()
                .map(CardInstance::getInstanceId)
                .toList();

        // Replace the whole tail: Siegelings that left the board drop out, so the sorted list can be
        // shorter than the slots it replaces. Overwriting slot by slot left the old last id behind,
        // which gave the slowest Siegeling a second turn whenever an earlier one was destroyed.
        queue.subList(cursor, queue.size()).clear();
        queue.addAll(ordered);
    }

    /** Battle order is descending effective Speed. */
    private List<CardInstance> orderBattleQueue(List<CardInstance> sieglings) {
        List<CardInstance> sorted = new ArrayList<>(sieglings);
        sorted.sort(Comparator.comparingInt(CardInstance::getEffectiveSpeed).reversed());
        return sorted;
    }

    private boolean isChillFrozen(CardInstance attacker) {
        return elementalAfflictionService != null && elementalAfflictionService.isChillFrozen(attacker);
    }

    public CardInstance getPendingAttacker(GameState state) {
        return state.getPendingBattleInstanceId() == null ? null : state.findByInstanceId(state.getPendingBattleInstanceId());
    }

    public List<BattleAbilityOption> getAvailableAbilities(GameState state, CardInstance attacker) {
        List<Ability> battleAbilities = buildBattleAbilities(attacker);
        List<BattleAbilityOption> options = new ArrayList<>();
        int shockTax = elementalAfflictionService == null
                ? 0
                : elementalAfflictionService.shockSpendTax(attacker);

        for (int i = 0; i < battleAbilities.size(); i++) {
            Ability ability = battleAbilities.get(i);
            int cost = elementalAfflictionService == null
                    ? ability.getRequiredEnergy()
                    : elementalAfflictionService.modifiedAbilityCost(attacker, battleAbilities, i);
            // Each Shock stack is paid with the next move, in addition to its printed cost.
            int gatedCost = cost + Math.max(0, shockTax);
            boolean affordable = energyService.canAfford(
                    state,
                    attacker.isOwner(),
                    ability.getRequiredElement(),
                    gatedCost
            );
            if (affordable && isSelfMoveLink(ability)) {
                affordable = effectService.hasValidMoveLinkDestination(state, attacker);
            }
            options.add(new BattleAbilityOption(i, ability, ability.getRequiredElement(), gatedCost, affordable));
        }

        return options;
    }

    public void resolvePlayerAction(GameState state, int abilityIndex, int targetRow, int targetCol) {
        CardInstance attacker = getPendingAttacker(state);
        if (attacker == null) {
            return;
        }

        resolveBattleAction(state, attacker, abilityIndex, targetRow, targetCol);
        state.setPendingBattleInstanceId(null);
        pauseAfterAction(state);
    }

    private void pauseAfterAction(GameState state) {
        state.setBattleActionPausePending(true);
        // Re-sort now, not when the next card is about to act: a Speed change or a freeze from this action shows
        // in the turn-order queue the moment the player sees the result. Same order advanceBattle would use.
        reorderRemainingBattleQueue(state);
    }

    /** True when this Siegeling will lose its next battle action to a freeze (ability Freeze or Chill-freeze). */
    public boolean willSkipForFreeze(CardInstance ci) {
        return ci != null && (ci.isFrozen() || isChillFrozen(ci));
    }

    private StatusEffect lostTurnStatus(CardInstance attacker) {
        if (attacker == null) {
            return null;
        }
        if (attacker.isFrozen() || isChillFrozen(attacker)) {
            return StatusEffect.FREEZE;
        }
        if (attacker.isSpeedZero()) {
            return StatusEffect.SPEED_ZERO;
        }
        return null;
    }

    private void logStatusLostTurn(GameState state, CardInstance attacker, StatusEffect status) {
        state.log(attacker.getName() + " is " + lostTurnStatusLabel(status) + " and cannot act!");
    }

    private String lostTurnStatusLabel(StatusEffect status) {
        return switch (status) {
            case FREEZE -> "Frozen";
            case SPEED_ZERO -> "Stunned";
            default -> status.name();
        };
    }

    private void resolveBattleAction(GameState state, CardInstance attacker, int abilityIndex, int targetRow, int targetCol) {
        List<BattleAbilityOption> options = getAvailableAbilities(state, attacker);
        if (abilityIndex < 0 || abilityIndex >= options.size()) {
            state.log(attacker.getName() + " hesitates and loses its action.");
            return;
        }

        BattleAbilityOption choice = options.get(abilityIndex);
        if (!choice.isAffordable()) {
            Ability unavailableAbility = choice.getAbility();
            int shockTax = elementalAfflictionService == null
                    ? 0
                    : elementalAfflictionService.shockSpendTax(attacker);
            boolean canPay = energyService.canAfford(
                    state,
                    attacker.isOwner(),
                    unavailableAbility.getRequiredElement(),
                    choice.getRequiredEnergy()
            );
            if (canPay && isSelfMoveLink(unavailableAbility)
                    && !effectService.hasValidMoveLinkDestination(state, attacker)) {
                state.log(EffectService.NO_VALID_NOTCHES_MESSAGE);
            } else {
                state.log(attacker.getName() + " cannot afford " + unavailableAbility.getName() + ".");
            }
            return;
        }

        Ability ability = choice.getAbility();
        // A move's cost is a threshold, not a spend: energy comes from the board's links, and every
        // Siegeling on that board may use any move the current level covers. Spells and traps
        // (GameService / AIService) still spend.
        if (elementalAfflictionService != null && elementalAfflictionService.shockSpendTax(attacker) > 0) {
            attacker.clearAffliction(com.sieglings.model.enums.ElementalAffliction.SHOCK);
        }
        boolean targetEnemy = ability.getTargetType().name().contains("ENEM");
        boolean enemyBoardEmpty = targetEnemy && state.getBoardSieglings(!attacker.isOwner()).isEmpty();

        state.log(attacker.getName() + " uses " + ability.getName() + ".");

        if (enemyBoardEmpty && isDirectDamageEffect(ability.getEffectType())) {
            int directDamage = EffectService.resolveEffectValue(ability);
            if (elementalAfflictionService != null) {
                directDamage = elementalAfflictionService.applyBlindToValue(attacker, directDamage);
            }
            directDamage = Math.max(1, directDamage);
            var opposingPlayer = attacker.isOwner() ? state.getEnemy() : state.getPlayer();
            opposingPlayer.takeDirectDamage(directDamage);
            state.log(opposingPlayer.getName() + " takes " + directDamage + " direct damage!");
        } else {
            effectService.resolveAbility(state, ability, attacker, attacker.isOwner(), targetRow, targetCol);
        }

        state.removeDeadSieglings();
        energyService.recalculateEnergy(state);
        updateWinnerFromHealth(state);
    }

    /**
     * In a Sigil (Legendary) fight, drops affordable moves that would hit nobody (a row attack aimed at an empty
     * row) when another affordable move would land. Without this a solo player could stand out of Glaciemperor's
     * front-row reach and win while it wasted every turn. Other modes keep their AI unchanged.
     */
    private List<BattleAbilityOption> withTargets(GameState state, CardInstance attacker, List<BattleAbilityOption> options) {
        if (!state.isCampaignSigilFight()) return options;
        List<BattleAbilityOption> landing = options.stream()
                .filter(o -> !o.isAffordable() || !missesEmptyRow(state, attacker, o.getAbility()))
                .toList();
        return landing.stream().anyMatch(BattleAbilityOption::isAffordable) ? landing : options;
    }

    private boolean missesEmptyRow(GameState state, CardInstance attacker, Ability ability) {
        if (ability == null || ability.getTargetRow() == null) return false;
        TargetType type = ability.getTargetType();
        if (type != TargetType.ROW_ENEMIES && type != TargetType.SPREAD_ROW) return false;
        int row = ability.getTargetRow().getIndex();
        return state.getBoardSieglings(!attacker.isOwner()).stream()
                .noneMatch(u -> u != null && u.isAlive() && u.getBoardRow() == row);
    }

    private BattleAbilityOption pickAiAbility(CardInstance attacker, List<BattleAbilityOption> options) {
        List<BattleAbilityOption> affordable = options.stream()
                .filter(BattleAbilityOption::isAffordable)
                .toList();
        if (affordable.isEmpty()) {
            return options.get(0);
        }
        // A Siegeling at full health gains nothing from healing — if it can deal
        // damage this turn, prefer an attack over a heal/self-sustain ability.
        if (isAtFullHealth(attacker)) {
            List<BattleAbilityOption> damaging = affordable.stream()
                    .filter(o -> dealsDamage(o.getAbility()))
                    .toList();
            if (!damaging.isEmpty()) {
                return bestScoringAbility(damaging);
            }
        }
        return bestScoringAbility(affordable);
    }

    private BattleAbilityOption bestScoringAbility(List<BattleAbilityOption> options) {
        return options.stream()
                .max(Comparator.comparingInt(o -> o.getRequiredEnergy() * 10 + o.getAbility().getEffectValue()))
                .orElse(options.get(0));
    }

    private boolean dealsDamage(Ability ability) {
        String effectType = ability.getEffectType();
        return isDirectDamageEffect(effectType)
                || AbilityEffectKeys.PLAYER_DAMAGE.equals(effectType);
    }

    /** Board-damage effects that fall back to face damage when the opposing board is empty. */
    private static boolean isDirectDamageEffect(String effectType) {
        return AbilityEffectKeys.DAMAGE.equals(effectType)
                || AbilityEffectKeys.CHAIN_DAMAGE.equals(effectType)
                || AbilityEffectKeys.DRAIN.equals(effectType);
    }

    private boolean isAtFullHealth(CardInstance unit) {
        return unit != null && unit.isAlive() && unit.getCurrentHealth() >= unit.getEffectiveMaxHealth();
    }

    private boolean isSelfMoveLink(Ability ability) {
        return ability != null
                && AbilityEffectKeys.MOVE_LINK.equals(ability.getEffectType())
                && ability.getTargetType() == TargetType.SELF;
    }

    private List<Ability> buildBattleAbilities(CardInstance attacker) {
        SieglingCard card = attacker.getCard();
        if (card.hasMoveLoadout()) {
            List<Ability> printed = movesPoolService.resolvePrintedAbilities(card);
            if (!printed.isEmpty()) {
                List<Ability> configured = buildConfiguredBattleAbilities(attacker, card, printed);
                // A loadout of nothing but auto-applied passives would leave the Siegeling with
                // no battle action at all; fall through to the generated options in that case.
                if (!configured.isEmpty()) {
                    return configured;
                }
            }
        }

        List<Ability> abilities = new ArrayList<>();
        Element element = attacker.getElement();
        int baseDmg = baseBattleDamage(attacker) + attacker.getDamageBoost();
        String cardId = card.getId();

        if (card.getRarity() == Rarity.COMMON
                && (ZERO_COST_WEAK_ATTACKERS.contains(cardId) || ZERO_COST_MOVERS.contains(cardId))) {
            Ability commonFallback = buildCommonFallbackAbility(attacker);
            abilities.add(commonFallback);
        } else {
            // Option 1: Light strike — 1 energy, scaled-down single-target damage
            int lightDmg = Math.max(1, baseDmg - 1);
            Ability basicStrike = Ability.damage(
                    attacker.getName() + " Strike",
                    "Deal " + lightDmg + " damage to 1 enemy",
                    TargetType.SINGLE_ENEMY,
                    null,
                    1,
                    lightDmg
            );
            basicStrike.setRequiredElement(element);
            basicStrike.setRequiredEnergy(1);
            abilities.add(basicStrike);
        }

        if (card.getRarity() != Rarity.COMMON) {
            // Option 2: Signature — 2-3 energy, medium damage
            // Same damage as Option 1 ONLY if targeting is different (AOE/row vs single)
            Ability signature = buildSignatureAbility(attacker);
            boolean signatureIsAoe = signature.getTargetType() == TargetType.ROW_ENEMIES
                    || signature.getTargetType() == TargetType.ROW_SELECT_ENEMIES
                    || signature.getTargetType() == TargetType.ALL_ENEMIES;
            int sigCost = signatureIsAoe ? 2 : 3;
            if (!signatureIsAoe && AbilityEffectKeys.DAMAGE.equals(signature.getEffectType())) {
                // Single-target signature should deal MORE than Option 1
                int boosted = Math.max(signature.getEffectValue(), baseDmg + 1);
                signature.setEffectValue(boosted);
                signature.setDescription("Deal " + boosted + " damage to 1 enemy");
            }
            signature.setRequiredElement(element);
            signature.setRequiredEnergy(sigCost);
            abilities.add(signature);
        }

        if (card.getRarity() == Rarity.RARE
                || card.getRarity() == Rarity.EPIC
                || card.getRarity() == Rarity.LEGENDARY) {
            // Option 3: Finisher — high energy, high damage AOE
            int finisherDamage = baseDmg + (card.getRarity() == Rarity.LEGENDARY ? 3 : 2);
            Ability finisher = Ability.damage(
                    attacker.getName() + " Burst",
                    "Deal " + finisherDamage + " damage to all enemies in Front Row",
                    TargetType.ROW_ENEMIES,
                    Row.FRONT,
                    0,
                    finisherDamage
            );
            finisher.setRequiredElement(element);
            int finisherCost = switch (attacker.getCard().getRarity()) {
                case LEGENDARY -> 5;
                case EPIC -> 4;
                default -> 3;
            };
            finisher.setRequiredEnergy(finisherCost);
            abilities.add(finisher);
        }

        return abilities;
    }

    private List<Ability> buildConfiguredBattleAbilities(CardInstance attacker, SieglingCard card, List<Ability> printedAbilities) {
        List<Ability> abilities = new ArrayList<>();
        for (Ability printed : printedAbilities) {
            if (printed == null) {
                continue;
            }
            if (isAutoAppliedPassive(printed)) {
                continue;
            }
            Ability battleAbility = buildBattleAbilityFromPrinted(attacker, printed);
            if (battleAbility.getRequiredEnergy() > 0 && battleAbility.getRequiredElement() == null) {
                battleAbility.setRequiredElement(attacker.getElement());
            }
            abilities.add(battleAbility);
        }
        return abilities;
    }

    private Ability buildCommonFallbackAbility(CardInstance attacker) {
        String cardId = attacker.getCard().getId();
        if (ZERO_COST_MOVERS.contains(cardId)) {
            Ability move = new Ability(
                    attacker.getName() + " Drift",
                    "Move this Siegeling to an open linked point",
                    TargetType.SELF,
                    null,
                    1,
                    "move_link",
                    0,
                    false
            );
            move.setRequiredEnergy(0);
            return move;
        }

        int weakDamage = 1 + attacker.getDamageBoost();
        Ability poke = Ability.damage(
                attacker.getName() + " Poke",
                "Deal " + weakDamage + " damage to 1 enemy",
                TargetType.SINGLE_ENEMY,
                null,
                1,
                weakDamage
        );
        poke.setRequiredEnergy(0);
        return poke;
    }

    private Ability buildSignatureAbility(CardInstance attacker) {
        List<Ability> fromPool = movesPoolService.resolvePrintedAbilities(attacker.getCard());
        Ability printed = fromPool.stream()
                .filter(a -> a != null && AbilityEffectKeys.DAMAGE.equals(a.getEffectType()) && !a.isPassive())
                .findFirst()
                .orElseGet(() -> fromPool.stream().filter(a -> a != null && !a.isPassive()).findFirst().orElse(null));
        if (printed == null) {
            int slashDamage = baseBattleDamage(attacker) + attacker.getDamageBoost() + 1;
            Ability fallback = Ability.damage(
                    attacker.getName() + " Slash",
                    "Deal " + slashDamage + " damage to 1 enemy",
                    TargetType.SINGLE_ENEMY,
                    null,
                    1,
                    slashDamage
            );
            return fallback;
        }

        return buildBattleAbilityFromPrinted(attacker, printed);
    }

    /**
     * Passives the engine keeps applied on its own: team damage auras (ALL_ALLIES / ROW_ALLIES)
     * via {@link EffectService#recalculateBoardAuraDamageBoosts}, and {@code energy_boost} via
     * {@link EnergyService}. They must not also show up as battle actions to spend a turn on.
     */
    private static boolean isAutoAppliedPassive(Ability printed) {
        if (printed == null || !printed.isPassive()) {
            return false;
        }
        if (AbilityEffectKeys.ENERGY_BOOST.equals(printed.getEffectType())) {
            return true;
        }
        if (!AbilityEffectKeys.DAMAGE_BOOST.equals(printed.getEffectType())) {
            return false;
        }
        TargetType tt = printed.getTargetType();
        return tt == TargetType.ALL_ALLIES || tt == TargetType.ROW_ALLIES;
    }

    private Ability buildBattleAbilityFromPrinted(CardInstance attacker, Ability printed) {
        if (!printed.isPassive()) {
            Ability active = applyAttackerDamageBonus(attacker, printed.copy());
            active.setBattleOptionFromPrintedPassive(false);
            return active;
        }

        TargetType battleTarget = resolvePassiveBattleTarget(printed);

        Ability converted = new Ability(
                printed.getName(),
                printed.getDescription(),
                battleTarget,
                printed.getTargetRow(),
                printed.getTargetCount(),
                printed.getEffectType(),
                printed.getEffectValue(),
                false
        );
        converted.setBattleOptionFromPrintedPassive(true);
        converted.setRequiredReaction(printed.getRequiredReaction());
        converted.setRequiredElement(printed.getRequiredElement());
        converted.setRequiredEnergy(printed.getRequiredEnergy());
        return converted;
    }

    /**
     * Passives are stored {@code passive=true} on the card, but the battle queue needs a concrete
     * {@link TargetType} for resolution and UI. Team auras ({@code ALL_ALLIES}, etc.) must stay
     * non-single-target so players are not asked to click an ally for "all Fire allies" buffs.
     */
    private TargetType resolvePassiveBattleTarget(Ability printed) {
        if (isConnectedNetworkBuff(printed)) {
            return TargetType.SELF;
        }
        TargetType printedType = printed.getTargetType();
        if (printedType == TargetType.ALL_ALLIES
                || printedType == TargetType.ALL_ENEMIES
                || printedType == TargetType.ROW_ALLIES
                || printedType == TargetType.ROW_ENEMIES
                || printedType == TargetType.SELF
                || printedType == TargetType.ENEMY_PLAYER) {
            return printedType;
        }
        if (printedType == TargetType.PASSIVE) {
            return switch (printed.getEffectType()) {
                case AbilityEffectKeys.DAMAGE_BOOST, AbilityEffectKeys.HEALTH_BOOST, AbilityEffectKeys.SPEED_BOOST ->
                        TargetType.ALL_ALLIES;
                default -> TargetType.SINGLE_ALLY;
            };
        }
        return TargetType.SINGLE_ALLY;
    }

    private boolean isConnectedNetworkBuff(Ability ability) {
        return AbilityEffectKeys.CONNECTED_ALLIES_HEALTH_BOOST.equals(ability.getEffectType())
                || AbilityEffectKeys.CONNECTED_ALLIES_DAMAGE_BOOST.equals(ability.getEffectType())
                || AbilityEffectKeys.CONNECTED_ALLIES_SPEED_BOOST.equals(ability.getEffectType());
    }

    private Ability applyAttackerDamageBonus(CardInstance attacker, Ability ability) {
        if (!isDirectDamageEffect(ability.getEffectType())) {
            return ability;
        }
        int boostedDamage = Math.max(1, ability.getEffectValue() + attacker.getDamageBoost());
        ability.setEffectValue(boostedDamage);
        String description = ability.getDescription();
        if (description != null && (description.startsWith("Deal ") || description.startsWith("Chain "))) {
            ability.setDescription(description.replaceFirst("^(Deal|Chain) \\d+", "$1 " + boostedDamage));
        }
        return ability;
    }

    private int baseBattleDamage(CardInstance attacker) {
        Ability printed = movesPoolService.resolvePrintedAbilities(attacker.getCard()).stream()
                .filter(a -> a != null && AbilityEffectKeys.DAMAGE.equals(a.getEffectType()) && !a.isPassive())
                .findFirst()
                .orElse(null);
        if (printed != null) {
            return switch (printed.getTargetType()) {
                case ALL_ENEMIES -> Math.max(2, printed.getEffectValue() - 2);
                case ROW_ENEMIES, ROW_SELECT_ENEMIES -> Math.max(2, printed.getEffectValue() - 1);
                default -> Math.max(2, printed.getEffectValue());
            };
        }

        int baseDamage = switch (attacker.getCard().getRarity()) {
            case COMMON -> 2;
            case UNCOMMON -> 3;
            case RARE -> 4;
            case EPIC -> 5;
            case LEGENDARY -> 5;
        };

        if (attacker.getCard().getPreferredRow() == Row.FRONT) {
            baseDamage += 1;
        } else if (attacker.getCard().getPreferredRow() == Row.BACK) {
            baseDamage = Math.max(1, baseDamage - 1);
        }

        if (attacker.getCard().getSpeed() >= 7) {
            baseDamage += 1;
        }

        return baseDamage;
    }

    private void finishBattle(GameState state) {
        state.clearBattleState();
        state.log("=== BATTLE PHASE END ===");
    }

    private boolean isHumanControlled(GameState state, boolean canonicalPlayerSide) {
        return canonicalPlayerSide || state.isEnemyHumanControlled();
    }

    private void updateWinnerFromHealth(GameState state) {
        if (state.getPlayer().getHealth() <= 0 && state.getEnemy().getHealth() <= 0) {
            state.setGameOver(true);
            state.setWinner("Draw");
        } else if (state.getPlayer().getHealth() <= 0) {
            state.setGameOver(true);
            state.setWinner(state.getEnemy().getName());
        } else if (state.getEnemy().getHealth() <= 0) {
            state.setGameOver(true);
            state.setWinner(state.getPlayer().getName());
        } else if (state.isCampaignWipeWin() && !state.isGameOver()) {
            boolean enemyEmpty = state.getBoardSieglings(false).isEmpty();
            boolean playerEmpty = state.getBoardSieglings(true).isEmpty();
            if (enemyEmpty && playerEmpty) {
                state.setGameOver(true);
                state.setWinner("Draw");
            } else if (enemyEmpty) {
                state.setGameOver(true);
                state.setWinner(state.getPlayer().getName());
            } else if (playerEmpty) {
                state.setGameOver(true);
                state.setWinner(state.getEnemy().getName());
            }
        }

        if (state.isGameOver() && matchHistoryService != null) {
            matchHistoryService.recordCompletedGame(state);
        }
    }
}
