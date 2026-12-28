package com.sieglings.service;

import com.sieglings.model.Ability;
import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.CardInstance;
import com.sieglings.model.GameState;
import com.sieglings.model.Notch;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.Reaction;
import com.sieglings.model.enums.Row;
import com.sieglings.model.enums.StatusEffect;
import com.sieglings.model.enums.TargetType;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Resolves card abilities and spell effects using universal targeting/effect rules.
 */
@Service
public class EffectService {
    static final String NO_VALID_NOTCHES_MESSAGE = "No Valid Notches";

    private final PlacementService placementService = new PlacementService();

    @org.springframework.beans.factory.annotation.Autowired
    private MovesPoolService movesPoolService;

    @org.springframework.beans.factory.annotation.Autowired
    private ElementalAfflictionService elementalAfflictionService;

    /**
     * Spells/traps with {@code move_link} on a single enemy require an explicit empty destination cell
     * on that unit's board (no notch link required).
     */
    public static boolean isForcedBoardMoveSpell(Ability ability) {
        return ability != null
                && AbilityEffectKeys.MOVE_LINK.equals(ability.getEffectType())
                && ability.getTargetType() == TargetType.SINGLE_ENEMY;
    }

    /**
     * Resolve an ability, applying effects to appropriate targets.
     * @param ability the ability to resolve
     * @param source the card using the ability (null for spells/trainers)
     * @param isPlayerSource true if the source belongs to the player
     * @param targetRow specific target row (for targeted abilities), -1 if auto
     * @param targetCol specific target col, -1 if auto
     * @param destRow destination row for forced enemy reposition spells, -1 if unused
     * @param destCol destination col for forced enemy reposition spells, -1 if unused
     */
    public void resolveAbility(GameState state, Ability ability, CardInstance source,
                                boolean isPlayerSource, int targetRow, int targetCol) {
        resolveAbility(state, ability, source, isPlayerSource, targetRow, targetCol, -1, -1);
    }

    public void resolveAbility(GameState state, Ability ability, CardInstance source,
                                boolean isPlayerSource, int targetRow, int targetCol,
                                int destRow, int destCol) {
        if (ability == null) return;
        if (ability.isPassive()) return; // Passives are applied differently
        resolvePrimaryAbility(state, ability, source, isPlayerSource, targetRow, targetCol, destRow, destCol);
        if (ability.hasRiders()) {
            for (Ability rider : ability.getRiders()) {
                if (rider == null || rider.isPassive() || state.isGameOver()) {
                    continue;
                }
                // A rider needs a source that is still standing when it names SELF, but an
                // offensive rider still lands if the primary hit killed the attacker's target:
                // resolveTargets drops the dead cell and auto-picks the next enemy.
                resolvePrimaryAbility(state, rider, source, isPlayerSource, targetRow, targetCol, destRow, destCol);
            }
        }
    }

    private void resolvePrimaryAbility(GameState state, Ability ability, CardInstance source,
                                       boolean isPlayerSource, int targetRow, int targetCol,
                                       int destRow, int destCol) {

        // Check reaction requirement
        if (ability.getRequiredReaction() == Reaction.MIST) {
            var player = isPlayerSource ? state.getPlayer() : state.getEnemy();
            if (!player.isMistActive()) {
                state.log("Cannot use " + ability.getName() + " — Mist reaction not active!");
                return;
            }
        }

        if (AbilityEffectKeys.DRAW.equals(ability.getEffectType())) {
            applyDrawEffect(state, ability, isPlayerSource, Math.max(0, resolveEffectValue(ability)));
            return;
        }

        if (AbilityEffectKeys.ENERGY_BOOST.equals(ability.getEffectType())) {
            // Targets are resolved unfiltered on purpose: on this key `targetElement` names the
            // energy type, not a target filter, so filterExplicitTargetElement must not run.
            applyEnergyBoostEffect(state, ability, source, isPlayerSource,
                    resolveTargets(state, ability, source, isPlayerSource, targetRow, targetCol));
            return;
        }

        if (ability.getTargetType() == TargetType.ENEMY_PLAYER) {
            applyPlayerEffect(state, ability, isPlayerSource);
            return;
        }

        List<CardInstance> targets = resolveTargets(state, ability, source, isPlayerSource, targetRow, targetCol);
        targets = filterExplicitTargetElement(ability, targets);
        targets = filterSameElementTeamBuffs(ability, source, targets);

        if (targets.isEmpty()) {
            state.log(ability.getName() + " found no valid targets.");
            return;
        }

        applyEffect(state, ability, source, isPlayerSource, targets, destRow, destCol);
    }

    private List<CardInstance> resolveTargets(GameState state, Ability ability, CardInstance source,
                                              boolean isPlayerSource, int targetRow, int targetCol) {
        List<CardInstance> targets = new ArrayList<>();

        switch (ability.getTargetType()) {
            case SINGLE_ENEMY -> {
                // If specific target given
                if (targetRow >= 0 && targetCol >= 0) {
                    CardInstance t = state.getAt(!isPlayerSource, targetRow, targetCol);
                    if (t != null && t.isAlive()) targets.add(t);
                } else if (isChainDamage(ability)) {
                    // Auto-target: chain damage wants the busiest link hub, not the weakest unit
                    CardInstance t = findBestChainTarget(state, !isPlayerSource, ability.getTargetRow());
                    if (t != null) targets.add(t);
                } else {
                    // Auto-target: front row first, then middle, then back
                    CardInstance t = findFirstEnemy(state, !isPlayerSource, ability.getTargetRow());
                    if (t != null) targets.add(t);
                }
            }
            case RANDOM_ENEMY -> {
                List<CardInstance> enemies = state.getBoardSieglings(!isPlayerSource);
                if (!enemies.isEmpty()) targets.add(enemies.get(ThreadLocalRandom.current().nextInt(enemies.size())));
            }
            case ALL_ENEMIES -> {
                targets.addAll(state.getBoardSieglings(!isPlayerSource));
            }
            case ROW_ENEMIES -> {
                Row row = ability.getTargetRow();
                if (row != null) {
                    targets.addAll(getSieglingsInRow(state, !isPlayerSource, row.getIndex()));
                }
            }
            case SPREAD_ROW -> {
                Row row = ability.getTargetRow();
                if (row != null) targets.addAll(getSieglingsInRow(state, !isPlayerSource, row.getIndex()));
            }
            case SPREAD_ALL -> targets.addAll(state.getBoardSieglings(!isPlayerSource));
            case SINGLE_ALLY -> {
                if (targetRow >= 0 && targetCol >= 0) {
                    CardInstance t = state.getAt(isPlayerSource, targetRow, targetCol);
                    if (t != null && t.isAlive()) targets.add(t);
                } else {
                    // Auto: pick first ally
                    var allies = state.getBoardSieglings(isPlayerSource);
                    if (!allies.isEmpty()) targets.add(allies.get(0));
                }
            }
            case ALL_ALLIES -> {
                targets.addAll(state.getBoardSieglings(isPlayerSource));
            }
            case ROW_ALLIES -> {
                Row row = ability.getTargetRow();
                if (row != null) {
                    targets.addAll(getSieglingsInRow(state, isPlayerSource, row.getIndex()));
                }
            }
            case ROW_SELECT_ENEMIES -> {
                if (targetRow >= 0) {
                    targets.addAll(getSieglingsInRow(state, !isPlayerSource, targetRow));
                }
            }
            case ROW_SELECT_ALLIES -> {
                if (targetRow >= 0) {
                    targets.addAll(getSieglingsInRow(state, isPlayerSource, targetRow));
                }
            }
            case SELF -> {
                if (source != null && source.isAlive()) {
                    targets.add(source);
                }
            }
            case PASSIVE -> {
                // No targets
            }
        }

        return targets;
    }

    /**
     * Siegeling "all allies" damage/health/speed buffs are elemental auras (e.g. all Fire allies).
     * Without filtering, {@link TargetType#ALL_ALLIES} would hit every ally on board.
     */
    private List<CardInstance> filterSameElementTeamBuffs(Ability ability, CardInstance source, List<CardInstance> targets) {
        if (source == null || targets.isEmpty()) {
            return targets;
        }
        if (ability.getTargetType() != TargetType.ALL_ALLIES) {
            return targets;
        }
        String effectType = ability.getEffectType();
        boolean teamStatBuff = AbilityEffectKeys.DAMAGE_BOOST.equals(effectType)
                || AbilityEffectKeys.HEALTH_BOOST.equals(effectType)
                || AbilityEffectKeys.SHIELD.equals(effectType)
                || AbilityEffectKeys.SPEED_BOOST.equals(effectType);
        if (!teamStatBuff) {
            return targets;
        }
        Element el = ability.getTargetElement() != null ? ability.getTargetElement() : source.getElement();
        if (el == null || el == Element.NEUTRAL) {
            return targets;
        }
        return targets.stream().filter(t -> t.getElement() == el).toList();
    }

    private List<CardInstance> filterExplicitTargetElement(Ability ability, List<CardInstance> targets) {
        if (ability == null || targets == null || targets.isEmpty()) {
            return targets == null ? List.of() : targets;
        }
        Element el = ability.getTargetElement();
        if (el == null || el == Element.NEUTRAL) {
            return targets;
        }
        return targets.stream().filter(t -> t != null && t.isAlive() && t.getElement() == el).toList();
    }

    private void applyEffect(GameState state, Ability ability, CardInstance source, boolean isPlayerSource,
                             List<CardInstance> targets, int destRow, int destCol) {
        String effectType = ability.getEffectType();
        int value = resolveEffectValue(ability);

        if (AbilityEffectKeys.CONNECTED_ALLIES_DAMAGE_BOOST.equals(effectType)) {
            applyConnectedAlliesDamageBoost(state, ability, source, Math.max(1, value));
            return;
        }
        if (AbilityEffectKeys.CONNECTED_ALLIES_HEALTH_BOOST.equals(effectType)) {
            applyConnectedAlliesHealthBoost(state, ability, source, Math.max(1, value));
            return;
        }
        if (AbilityEffectKeys.CONNECTED_ALLIES_HEAL.equals(effectType)) {
            applyConnectedAlliesHeal(state, ability, source, Math.max(1, value));
            return;
        }
        if (AbilityEffectKeys.CONNECTED_ALLIES_SHIELD.equals(effectType)) {
            applyConnectedAlliesShield(state, ability, source, Math.max(1, value));
            return;
        }
        if (AbilityEffectKeys.CONNECTED_ALLIES_SLOW.equals(effectType)) {
            applyConnectedAlliesSlow(state, ability, source, Math.max(1, value));
            return;
        }
        if (AbilityEffectKeys.CONNECTED_ALLIES_SPEED_BOOST.equals(effectType)) {
            applyConnectedAlliesSpeedBoost(state, ability, source, Math.max(1, value));
            return;
        }
        if (AbilityEffectKeys.CHAIN_DAMAGE.equals(effectType)) {
            applyChainDamage(state, ability, source, targets, Math.max(1, value), isPlayerSource);
            return;
        }
        if (AbilityEffectKeys.DRAIN.equals(effectType)) {
            applyDrain(state, ability, source, targets, value, isPlayerSource);
            return;
        }

        if (AbilityEffectKeys.DAMAGE.equals(effectType)
                && (ability.getTargetType() == TargetType.SPREAD_ROW
                || ability.getTargetType() == TargetType.SPREAD_ALL)) {
            applySpreadDamage(state, ability, source, isPlayerSource, targets, value);
            return;
        }

        for (CardInstance target : targets) {
            switch (effectType) {
                case AbilityEffectKeys.DAMAGE ->
                        dealAbilityDamage(state, ability, source, target, value, isPlayerSource);
                case AbilityEffectKeys.HEAL ->
                        restoreHealth(state, ability, target, blinded(source, value));
                case AbilityEffectKeys.OVERHEAL ->
                        applyOverheal(state, ability, target, blinded(source, value));
                case AbilityEffectKeys.SHIELD -> {
                    target.addShield(Math.max(1, value));
                    state.log(ability.getName() + " grants " + target.getName() + " " + Math.max(1, value) + " Shield"
                            + " (HP: " + target.getCurrentHealth() + "/" + target.getEffectiveMaxHealth() + ")");
                }
                case AbilityEffectKeys.FREEZE -> {
                    target.getStatusEffects().add(StatusEffect.FREEZE);
                    state.log(ability.getName() + " freezes " + target.getName() + "!");
                }
                case AbilityEffectKeys.SPEED_ZERO -> {
                    target.setCurrentSpeed(0);
                    target.getStatusEffects().add(StatusEffect.SPEED_ZERO);
                    state.log(ability.getName() + " reduces " + target.getName() + "'s Speed to 0!");
                }
                case AbilityEffectKeys.SLOW -> {
                    int reduction = Math.max(1, value);
                    target.setCurrentSpeed(target.getCurrentSpeed() - reduction);
                    if (target.getCurrentSpeed() == 0) {
                        target.getStatusEffects().add(StatusEffect.SPEED_ZERO);
                    }
                    state.log(ability.getName() + " reduces " + target.getName() + "'s Speed by " + reduction
                            + " (SPD: " + target.getEffectiveSpeed() + ")");
                }
                case AbilityEffectKeys.DAMAGE_BOOST -> {
                    target.addDamageBuff(Math.max(1, value));
                    state.log(ability.getName() + " boosts " + target.getName() + "'s attack damage by " + Math.max(1, value) + "!");
                }
                case AbilityEffectKeys.HEALTH_BOOST -> {
                    target.addMaxHealthBoost(Math.max(1, value));
                    state.log(ability.getName() + " raises " + target.getName() + "'s max Health by " + Math.max(1, value)
                            + " (HP: " + target.getCurrentHealth() + "/" + target.getEffectiveMaxHealth() + ")");
                }
                case AbilityEffectKeys.SPEED_BOOST -> {
                    target.setCurrentSpeed(target.getCurrentSpeed() + value);
                    if (target.getCurrentSpeed() > 0) {
                        target.getStatusEffects().remove(StatusEffect.SPEED_ZERO);
                    }
                    state.log(ability.getName() + " increases " + target.getName() + "'s Speed by " + value + "!");
                }
                case AbilityEffectKeys.DESTROY -> {
                    target.takeRawDamage(target.getCurrentHealth());
                    state.log(ability.getName() + " destroys " + target.getName() + "!");
                }
                case AbilityEffectKeys.MOVE_LINK -> {
                    if (source == null && isForcedBoardMoveSpell(ability)) {
                        if (!moveUnitToAbsoluteCell(state, target, destRow, destCol)) {
                            state.log(ability.getName() + " could not move the target to that cell.");
                        }
                    } else if (!moveToLinkedPoint(state, target)) {
                        state.log(NO_VALID_NOTCHES_MESSAGE);
                    }
                }
                default -> state.log("Unknown effect: " + effectType);
            }
        }
    }

    static int resolveEffectValue(Ability ability) {
        if ("SCALE".equalsIgnoreCase(ability.getEffectValueMode())) {
            int min = Math.max(0, ability.getEffectValue());
            int max = Math.max(min, ability.getEffectValueMax());
            return (int) ThreadLocalRandom.current().nextLong(min, (long) max + 1L);
        }
        return ability.getEffectValue();
    }

    /** Divides a rolled damage total into random whole-number shares whose sum is exact. */
    private void applySpreadDamage(GameState state, Ability ability, CardInstance source,
                                   boolean isPlayerSource, List<CardInstance> targets, int total) {
        List<CardInstance> living = targets.stream().filter(CardInstance::isAlive).toList();
        if (living.isEmpty()) return;
        int[] shares = new int[living.size()];
        int damage = Math.max(0, total);
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < living.size(); i++) order.add(i);
        Collections.shuffle(order);
        int baseShares = Math.min(damage, living.size());
        for (int i = 0; i < baseShares; i++) shares[order.get(i)] = 1;
        for (int point = baseShares; point < damage; point++) {
            shares[ThreadLocalRandom.current().nextInt(shares.length)]++;
        }
        for (int i = 0; i < living.size(); i++) {
            if (shares[i] > 0) dealAbilityDamage(state, ability, source, living.get(i), shares[i], isPlayerSource);
        }
    }

    /**
     * Shared board-damage path for {@code damage} and {@code chain_damage}. Keeps Blind, Soak,
     * Rust, weakness, log wording, and elemental affliction inflict in one place so chain hits
     * cannot drift from normal damage.
     */
    private int dealAbilityDamage(GameState state, Ability ability, CardInstance source,
                                  CardInstance target, int value, boolean isPlayerSource) {
        Element damageElement = ElementalAfflictionService.damageElementFor(
                source, ability.getRequiredElement());
        int damage = value;
        if (elementalAfflictionService != null && source != null) {
            damage = elementalAfflictionService.applyBlindToValue(source, damage);
        }
        // Damaging abilities keep at least 1 after Blind unless the printed value was 0.
        if (value > 0) {
            damage = Math.max(1, damage);
        }
        boolean weaknessBonus = false;
        boolean resisted = false;
        if (source != null && isWeakTo(source.getElement(), target.getElement())) {
            damage += 1;
            weaknessBonus = true;
        } else if (source != null && isWeakTo(target.getElement(), source.getElement())) {
            // The defender's element beats the attacker's: the hit is resisted for 1 less.
            // Elements with no relationship either way stay flat.
            damage -= 1;
            resisted = true;
        }
        // Resistance can take a 1-damage poke down to a whiff; it just cannot go negative.
        damage = Math.max(0, damage);
        int soak = 0;
        int rust = 0;
        if (elementalAfflictionService != null) {
            soak = elementalAfflictionService.soakBonus(target);
            rust = elementalAfflictionService.rustBonusAndClear(state, target, damageElement);
            damage += soak + rust;
        }

        int hpBefore = target.getCurrentHealth();
        target.takeRawDamage(damage);
        int hpDealt = Math.max(0, hpBefore - target.getCurrentHealth());
        String bonusBits = "";
        if (weaknessBonus) bonusBits += " (weakness +1)";
        if (resisted) bonusBits += " (resist -1)";
        if (soak > 0) bonusBits += " (soak +" + soak + ")";
        if (rust > 0) bonusBits += " (rust +" + rust + ")";
        state.log(ability.getName() + " deals " + damage + " damage to " + target.getName()
                + bonusBits
                + " (HP: " + target.getCurrentHealth() + ")");
        if (elementalAfflictionService != null) {
            elementalAfflictionService.tryInflictFromDamage(
                    state, source, target, damageElement, hpDealt, isPlayerSource);
        }
        return hpDealt;
    }

    private int blinded(CardInstance source, int value) {
        if (elementalAfflictionService == null || source == null) {
            return value;
        }
        return elementalAfflictionService.applyBlindToValue(source, value);
    }

    /**
     * Shared heal path: Toxin on the target eats the heal instead of restoring HP. The
     * "heals X for N" wording is what action-queue.js parses to play the heal animation.
     */
    private int restoreHealth(GameState state, Ability ability, CardInstance target, int amount) {
        int toxinBefore = target.getAfflictionStacks(
                com.sieglings.model.enums.ElementalAffliction.TOXIN);
        int restored;
        if (elementalAfflictionService != null) {
            restored = elementalAfflictionService.applyHealWithToxin(state, target, amount);
        } else {
            int before = target.getCurrentHealth();
            target.healDamage(amount);
            restored = Math.max(0, target.getCurrentHealth() - before);
        }
        if (restored > 0) {
            state.log(ability.getName() + " heals " + target.getName() + " for " + restored
                    + " (HP: " + target.getCurrentHealth() + ")");
        } else if (toxinBefore <= 0) {
            state.log(ability.getName() + " heals " + target.getName() + " for " + amount
                    + " (HP: " + target.getCurrentHealth() + ")");
        }
        return restored;
    }

    /**
     * Overheal: restore missing HP first, then keep whatever is left over as permanent max
     * Health. A Toxin-afflicted target gets no overflow — Toxin consumes the whole heal, so
     * there is nothing left to spill over.
     */
    private void applyOverheal(GameState state, Ability ability, CardInstance target, int amount) {
        if (amount <= 0) {
            return;
        }
        boolean toxined = target.getAfflictionStacks(
                com.sieglings.model.enums.ElementalAffliction.TOXIN) > 0;
        if (toxined) {
            restoreHealth(state, ability, target, amount);
            return;
        }
        int missing = Math.max(0, target.getEffectiveMaxHealth() - target.getCurrentHealth());
        int restored = missing > 0 ? restoreHealth(state, ability, target, Math.min(amount, missing)) : 0;
        int overflow = amount - restored;
        if (overflow > 0) {
            target.addMaxHealthBoost(overflow);
            state.log(ability.getName() + " raises " + target.getName() + "'s max Health by " + overflow
                    + " (HP: " + target.getCurrentHealth() + "/" + target.getEffectiveMaxHealth() + ")");
        }
    }

    /**
     * Drain: an ordinary hit (weakness, Blind, Soak, Rust, afflictions all apply), then the
     * attacker heals for the HP it actually removed — shields absorbed and overkill do not count.
     */
    private void applyDrain(GameState state, Ability ability, CardInstance source,
                            List<CardInstance> targets, int value, boolean isPlayerSource) {
        int drained = 0;
        for (CardInstance target : targets) {
            if (target != null && target.isAlive()) {
                drained += dealAbilityDamage(state, ability, source, target, value, isPlayerSource);
            }
        }
        // A full-health attacker has nothing to restore; skip the "heals for 0" log line.
        if (source == null || !source.isAlive() || drained <= 0
                || source.getCurrentHealth() >= source.getEffectiveMaxHealth()) {
            return;
        }
        restoreHealth(state, ability, source, drained);
    }

    /**
     * Chain damage hits the picked target and everything wired to it: each Siegeling that shares an
     * active reciprocal notch link with that target, on the target's own board. Weakness and
     * afflictions are scored per victim.
     */
    private void applyChainDamage(GameState state, Ability ability, CardInstance source,
                                  List<CardInstance> primaryTargets, int value, boolean isPlayerSource) {
        // Resolve the whole chain before any damage lands — otherwise a lethal first hit would
        // sever links the rest of the arc is supposed to travel through.
        List<CardInstance> victims = new ArrayList<>();
        for (CardInstance primary : primaryTargets) {
            if (primary == null || !primary.isAlive()) {
                continue;
            }
            List<CardInstance> linked = getChainedTargets(state, primary);
            addUnique(victims, primary);
            if (linked.isEmpty()) {
                state.log(ability.getName() + " finds no links on " + primary.getName() + ".");
            } else {
                state.log(ability.getName() + " arcs through " + primary.getName() + "'s links to "
                        + linked.size() + " connected Siegeling" + (linked.size() == 1 ? "" : "s") + "!");
                linked.forEach(ally -> addUnique(victims, ally));
            }
        }

        for (CardInstance victim : victims) {
            dealAbilityDamage(state, ability, source, victim, value, isPlayerSource);
        }
    }

    /** Siegelings that a chain effect jumps to from {@code primary} (its directly linked neighbours). */
    public List<CardInstance> getChainedTargets(GameState state, CardInstance primary) {
        return placementService.getDirectlyConnectedAllies(state, primary);
    }

    static boolean isChainDamage(Ability ability) {
        return ability != null && AbilityEffectKeys.CHAIN_DAMAGE.equals(ability.getEffectType());
    }

    private void addUnique(List<CardInstance> list, CardInstance candidate) {
        if (candidate == null || !candidate.isAlive()) {
            return;
        }
        if (list.stream().noneMatch(existing -> existing == candidate)) {
            list.add(candidate);
        }
    }

    /**
     * Auto-target for chain damage (AI turns and untargeted resolution): the enemy whose links
     * carry the hit to the most Siegelings, breaking ties on the weakest primary target.
     */
    private CardInstance findBestChainTarget(GameState state, boolean side, Row preferredRow) {
        List<CardInstance> candidates = new ArrayList<>();
        if (preferredRow != null) {
            candidates.addAll(getSieglingsInRow(state, side, preferredRow.getIndex()));
        }
        if (candidates.isEmpty()) {
            for (int r = 2; r >= 0; r--) {
                candidates.addAll(getSieglingsInRow(state, side, r));
            }
        }
        if (candidates.isEmpty()) {
            return null;
        }

        CardInstance best = null;
        int bestChain = -1;
        for (CardInstance candidate : candidates) {
            int chain = getChainedTargets(state, candidate).size();
            if (chain > bestChain
                    || (chain == bestChain && best != null
                    && candidate.getCurrentHealth() < best.getCurrentHealth())) {
                best = candidate;
                bestChain = chain;
            }
        }
        return best;
    }

    private void applyPlayerEffect(GameState state, Ability ability, boolean isPlayerSource) {
        var targetPlayer = isPlayerSource ? state.getEnemy() : state.getPlayer();
        int value = resolveEffectValue(ability);

        switch (ability.getEffectType()) {
            case AbilityEffectKeys.DAMAGE, AbilityEffectKeys.PLAYER_DAMAGE -> {
                targetPlayer.takeDirectDamage(value);
                state.log(ability.getName() + " deals " + value + " direct damage to " + targetPlayer.getName() + "!");
            }
            case AbilityEffectKeys.HEAL -> {
                targetPlayer.healPlayer(value);
                state.log(ability.getName() + " heals " + targetPlayer.getName() + " for " + value + ".");
            }
            default -> state.log("Unknown player effect: " + ability.getEffectType());
        }
    }

    private void applyDrawEffect(GameState state, Ability ability, boolean isPlayerSource, int count) {
        var actor = isPlayerSource ? state.getPlayer() : state.getEnemy();
        int drawn = 0;
        for (int i = 0; i < count; i++) {
            if (actor.drawCard() != null) {
                drawn++;
            } else {
                break;
            }
        }
        if (drawn > 0) {
            state.log(ability.getName() + " draws " + actor.getName() + " " + drawn + " card" + (drawn == 1 ? "" : "s") + ".");
        } else if (count > 0) {
            state.log(ability.getName() + " could not draw because " + actor.getName() + "'s deck is empty.");
        } else {
            state.log(ability.getName() + " draws no cards.");
        }
    }

    /**
     * Active {@code energy_boost} (a battle move, spell, trap, or trainer active): the caster's
     * side is overcharged from this moment, through its next Setup phase, until the Battle phase
     * opens. The passive form is continuous instead and is recomputed by {@link EnergyService},
     * so it never comes through here.
     */
    private void applyEnergyBoostEffect(GameState state, Ability ability, CardInstance source,
                                        boolean isPlayerSource, List<CardInstance> targets) {
        var actor = isPlayerSource ? state.getPlayer() : state.getEnemy();
        int value = resolveEffectValue(ability);
        if (value <= 0) return;

        // Pointed at cards, the boost reads each card it names: with no energy type chosen it
        // generates that card's own element, once per card. A SELF ability resolves to the source
        // through this same path, so it keeps generating the source's element.
        if (targets != null && !targets.isEmpty()) {
            for (CardInstance target : targets) {
                Element element = EnergyService.resolveEnergyElement(ability, target.getElement());
                if (element == null) {
                    state.log(ability.getName() + " finds no energy type on " + target.getName() + ".");
                    continue;
                }
                EnergyService.grantOverchargeEnergy(actor, element, value);
                state.log(ability.getName() + " overcharges " + actor.getName() + " with " + value + " "
                        + element.name().toLowerCase() + " energy from " + target.getName()
                        + " until the battle phase begins.");
            }
            return;
        }

        // Only a source-based move can pay out without a named live card.
        if (ability.getTargetType() != TargetType.PASSIVE
                && !(ability.getTargetType() == TargetType.SELF && source == null)) {
            return;
        }

        Element sourceElement = source != null ? source.getElement()
                : (actor.getActiveTrainer() != null ? actor.getActiveTrainer().getElement() : null);
        Element element = EnergyService.resolveEnergyElement(ability, sourceElement);
        if (element == null) {
            state.log(ability.getName() + " has no energy type to generate.");
            return;
        }
        EnergyService.grantOverchargeEnergy(actor, element, value);
        state.log(ability.getName() + " overcharges " + actor.getName() + " with " + value + " "
                + element.name().toLowerCase() + " energy until the battle phase begins.");
    }

    private void applyConnectedAlliesHealthBoost(GameState state, Ability ability, CardInstance source, int value) {
        if (source == null) {
            state.log(ability.getName() + " has no source card to trace connected allies.");
            return;
        }

        List<CardInstance> connectedAllies = placementService.getDirectlyConnectedAllies(state, source);
        if (connectedAllies.isEmpty()) {
            state.log(ability.getName() + " found no directly linked allies.");
            return;
        }

        for (CardInstance ally : connectedAllies) {
            ally.addMaxHealthBoost(value);
            state.log(ability.getName() + " raises " + ally.getName() + "'s max Health by " + value
                    + " through a direct link"
                    + " (HP: " + ally.getCurrentHealth() + "/" + ally.getEffectiveMaxHealth() + ")");
        }
    }

    /**
     * Restores current HP on directly linked allies only — never raises max Health.
     * Log wording matches {@code heal} so action-queue heal playback can parse it.
     */
    private void applyConnectedAlliesHeal(GameState state, Ability ability, CardInstance source, int value) {
        if (source == null) {
            state.log(ability.getName() + " has no source card to trace connected allies.");
            return;
        }

        List<CardInstance> connectedAllies = placementService.getDirectlyConnectedAllies(state, source);
        if (connectedAllies.isEmpty()) {
            state.log(ability.getName() + " found no directly linked allies.");
            return;
        }

        for (CardInstance ally : connectedAllies) {
            int healValue = value;
            if (elementalAfflictionService != null) {
                healValue = elementalAfflictionService.applyBlindToValue(source, healValue);
            }
            int toxinBefore = ally.getAfflictionStacks(
                    com.sieglings.model.enums.ElementalAffliction.TOXIN);
            int restored;
            if (elementalAfflictionService != null) {
                restored = elementalAfflictionService.applyHealWithToxin(state, ally, healValue);
            } else {
                int before = ally.getCurrentHealth();
                ally.healDamage(healValue);
                restored = Math.max(0, ally.getCurrentHealth() - before);
            }
            if (restored > 0) {
                state.log(ability.getName() + " heals " + ally.getName() + " for " + restored
                        + " (HP: " + ally.getCurrentHealth() + ")");
            } else if (toxinBefore <= 0) {
                state.log(ability.getName() + " heals " + ally.getName() + " for " + healValue
                        + " (HP: " + ally.getCurrentHealth() + ")");
            }
        }
    }

    private void applyConnectedAlliesDamageBoost(GameState state, Ability ability, CardInstance source, int value) {
        if (source == null) {
            state.log(ability.getName() + " has no source card to trace connected allies.");
            return;
        }

        List<CardInstance> connectedAllies = placementService.getDirectlyConnectedAllies(state, source);
        if (connectedAllies.isEmpty()) {
            state.log(ability.getName() + " found no directly linked allies.");
            return;
        }

        for (CardInstance ally : connectedAllies) {
            ally.addDamageBuff(value);
            state.log(ability.getName() + " raises " + ally.getName() + "'s attack damage by " + value
                    + " through a direct link.");
        }
    }

    private void applyConnectedAlliesShield(GameState state, Ability ability, CardInstance source, int value) {
        if (source == null) {
            state.log(ability.getName() + " has no source card to trace connected allies.");
            return;
        }

        List<CardInstance> connectedAllies = placementService.getDirectlyConnectedAllies(state, source);
        if (connectedAllies.isEmpty()) {
            state.log(ability.getName() + " found no directly linked allies.");
            return;
        }

        for (CardInstance ally : connectedAllies) {
            ally.addShield(value);
            state.log(ability.getName() + " grants " + ally.getName() + " " + value + " Shield"
                    + " through a direct link"
                    + " (HP: " + ally.getCurrentHealth() + "/" + ally.getEffectiveMaxHealth() + ")");
        }
    }

    private void applyConnectedAlliesSpeedBoost(GameState state, Ability ability, CardInstance source, int value) {
        if (source == null) {
            state.log(ability.getName() + " has no source card to trace connected allies.");
            return;
        }

        List<CardInstance> connectedAllies = placementService.getDirectlyConnectedAllies(state, source);
        if (connectedAllies.isEmpty()) {
            state.log(ability.getName() + " found no directly linked allies.");
            return;
        }

        for (CardInstance ally : connectedAllies) {
            ally.setCurrentSpeed(ally.getCurrentSpeed() + value);
            if (ally.getCurrentSpeed() > 0) {
                ally.getStatusEffects().remove(StatusEffect.SPEED_ZERO);
            }
            state.log(ability.getName() + " raises " + ally.getName() + "'s Speed by " + value
                    + " through a direct link.");
        }
    }

    private void applyConnectedAlliesSlow(GameState state, Ability ability, CardInstance source, int value) {
        if (source == null) {
            state.log(ability.getName() + " has no source card to trace connected allies.");
            return;
        }

        List<CardInstance> connectedAllies = placementService.getDirectlyConnectedAllies(state, source);
        if (connectedAllies.isEmpty()) {
            state.log(ability.getName() + " found no directly linked allies.");
            return;
        }

        for (CardInstance ally : connectedAllies) {
            ally.setCurrentSpeed(ally.getCurrentSpeed() - value);
            if (ally.getCurrentSpeed() == 0) {
                ally.getStatusEffects().add(StatusEffect.SPEED_ZERO);
            }
            state.log(ability.getName() + " reduces " + ally.getName() + "'s Speed by " + value
                    + " through a direct link"
                    + " (SPD: " + ally.getEffectiveSpeed() + ")");
        }
    }

    private CardInstance findFirstEnemy(GameState state, boolean side, Row preferredRow) {
        List<CardInstance> candidates = new ArrayList<>();
        // Check preferred row first if specified
        if (preferredRow != null) {
            candidates.addAll(getSieglingsInRow(state, side, preferredRow.getIndex()));
        }
        // Otherwise (or as a fallback) front -> middle -> back
        if (candidates.isEmpty()) {
            for (int r = 2; r >= 0; r--) {
                candidates.addAll(getSieglingsInRow(state, side, r));
            }
        }
        if (candidates.isEmpty()) {
            return null;
        }
        // Prioritize the weakest enemy (lowest current health) to secure knockouts;
        // ties keep the front-first ordering.
        CardInstance weakest = candidates.get(0);
        for (CardInstance candidate : candidates) {
            if (candidate.getCurrentHealth() < weakest.getCurrentHealth()) {
                weakest = candidate;
            }
        }
        return weakest;
    }

    private List<CardInstance> getSieglingsInRow(GameState state, boolean isPlayer, int row) {
        List<CardInstance> list = new ArrayList<>();
        for (int c = 0; c < 3; c++) {
            CardInstance ci = state.getAt(isPlayer, row, c);
            if (ci != null && ci.isAlive()) list.add(ci);
        }
        return list;
    }

    /**
     * Elemental weakness chart (attacker deals +1 to these defenders):
     * Natural cycle: Fire > Ice, Metal | Ice > Wind, Poison |
     * Wind > Earth, Water | Earth > Fire, Electric.
     * Added element attackers: Water > Fire, Ice | Metal > Earth, Wind |
     * Electric > Wind, Fire | Poison > Ice, Earth.
     * Shadow cycle: Shadow > Psychic, Light | Psychic > Light, Undead |
     * Light > Undead, Shadow | Undead > Shadow, Psychic.
     */
    private boolean isWeakTo(com.sieglings.model.enums.Element attacker, com.sieglings.model.enums.Element defender) {
        return switch (attacker) {
            case FIRE -> defender == com.sieglings.model.enums.Element.ICE
                    || defender == com.sieglings.model.enums.Element.METAL;
            case ICE -> defender == com.sieglings.model.enums.Element.WIND
                    || defender == com.sieglings.model.enums.Element.POISON;
            case WIND -> defender == com.sieglings.model.enums.Element.EARTH
                    || defender == com.sieglings.model.enums.Element.WATER;
            case EARTH -> defender == com.sieglings.model.enums.Element.FIRE
                    || defender == com.sieglings.model.enums.Element.ELECTRIC;
            case WATER -> defender == com.sieglings.model.enums.Element.FIRE
                    || defender == com.sieglings.model.enums.Element.ICE;
            case METAL -> defender == com.sieglings.model.enums.Element.EARTH
                    || defender == com.sieglings.model.enums.Element.WIND;
            case ELECTRIC -> defender == com.sieglings.model.enums.Element.WIND
                    || defender == com.sieglings.model.enums.Element.FIRE;
            case POISON -> defender == com.sieglings.model.enums.Element.ICE
                    || defender == com.sieglings.model.enums.Element.EARTH;
            case SHADOW -> defender == com.sieglings.model.enums.Element.PSYCHIC
                    || defender == com.sieglings.model.enums.Element.LIGHT;
            case PSYCHIC -> defender == com.sieglings.model.enums.Element.LIGHT
                    || defender == com.sieglings.model.enums.Element.UNDEAD;
            case LIGHT -> defender == com.sieglings.model.enums.Element.UNDEAD
                    || defender == com.sieglings.model.enums.Element.SHADOW;
            case UNDEAD -> defender == com.sieglings.model.enums.Element.SHADOW
                    || defender == com.sieglings.model.enums.Element.PSYCHIC;
            default -> false;
        };
    }

    /**
     * Move a board unit to any empty cell on its owner's board (used by forced-move spells on enemies).
     */
    private boolean moveUnitToAbsoluteCell(GameState state, CardInstance unit, int destRow, int destCol) {
        if (unit == null || !unit.isAlive()) {
            return false;
        }
        if (destRow < 0 || destRow > 2 || destCol < 0 || destCol > 2) {
            return false;
        }
        boolean side = unit.isOwner();
        if (state.getAt(side, destRow, destCol) != null) {
            return false;
        }
        int fromRow = unit.getBoardRow();
        int fromCol = unit.getBoardCol();
        state.setAt(side, fromRow, fromCol, null);
        unit.setBoardRow(destRow);
        unit.setBoardCol(destCol);
        state.setAt(side, destRow, destCol, unit);
        state.log(unit.getName() + " is moved to " + rowName(destRow) + " row, col " + destCol + ".");
        return true;
    }

    boolean hasValidMoveLinkDestination(GameState state, CardInstance source) {
        return !getValidMoveLinkDestinations(state, source).isEmpty();
    }

    private boolean moveToLinkedPoint(GameState state, CardInstance source) {
        List<int[]> candidates = getValidMoveLinkDestinations(state, source);
        if (candidates.isEmpty()) {
            return false;
        }

        candidates.sort((left, right) -> {
            int rowCompare = Integer.compare(right[0], left[0]);
            if (rowCompare != 0) return rowCompare;
            return Integer.compare(Math.abs(left[1] - 1), Math.abs(right[1] - 1));
        });

        int[] chosen = candidates.get(0);
        state.setAt(source.isOwner(), source.getBoardRow(), source.getBoardCol(), null);
        source.setBoardRow(chosen[0]);
        source.setBoardCol(chosen[1]);
        state.setAt(source.isOwner(), chosen[0], chosen[1], source);
        state.log(source.getName() + " moves to " + rowName(chosen[0]) + " row, col " + chosen[1] + ".");
        return true;
    }

    private List<int[]> getValidMoveLinkDestinations(GameState state, CardInstance source) {
        if (state == null || source == null || !source.isAlive()) {
            return List.of();
        }

        List<int[]> candidates = new ArrayList<>();
        for (Notch notch : source.getNotches()) {
            int nextRow = source.getBoardRow() + getBoardRowDelta(notch, source.isOwner());
            int nextCol = source.getBoardCol() + notch.direction().getDx();
            if (nextRow < 0 || nextRow > 2 || nextCol < 0 || nextCol > 2) {
                continue;
            }
            if (state.getAt(source.isOwner(), nextRow, nextCol) != null) {
                continue;
            }
            if (!hasActiveNotchConnectionAt(state, source, nextRow, nextCol)) {
                continue;
            }

            boolean alreadyListed = candidates.stream().anyMatch(pos -> pos[0] == nextRow && pos[1] == nextCol);
            if (!alreadyListed) {
                candidates.add(new int[] { nextRow, nextCol });
            }
        }
        return candidates;
    }

    private boolean hasActiveNotchConnectionAt(GameState state, CardInstance source, int row, int col) {
        boolean side = source.isOwner();
        for (Notch notch : source.getNotches()) {
            int adjRow = row + getBoardRowDelta(notch, side);
            int adjCol = col + notch.direction().getDx();
            if (adjRow < 0 || adjRow > 2 || adjCol < 0 || adjCol > 2) {
                continue;
            }

            CardInstance adjacent = state.getAt(side, adjRow, adjCol);
            if (adjacent == null || adjacent == source) {
                continue;
            }
            boolean reciprocal = adjacent.getNotches().stream()
                    .anyMatch(adjacentNotch -> adjacentNotch.direction() == notch.direction().opposite());
            if (reciprocal) {
                return true;
            }
        }
        return false;
    }

    private int getBoardRowDelta(Notch notch, boolean isPlayer) {
        return -notch.direction().getDy();
    }

    private String rowName(int row) {
        return switch (row) {
            case 0 -> "Back";
            case 1 -> "Middle";
            case 2 -> "Front";
            default -> "?";
        };
    }

    /**
     * Recomputes attack-damage boosts from passive allied Siegeling auras (e.g. Pylook Aura on the board).
     * Trainer/actives use {@link CardInstance#addDamageBuff}; this only sets {@link CardInstance#setAuraDamageBoost}.
     */
    public void recalculateBoardAuraDamageBoosts(GameState state) {
        if (state == null) {
            return;
        }
        for (CardInstance ci : state.getBoardSieglings(true)) {
            ci.setAuraDamageBoost(0);
        }
        for (CardInstance ci : state.getBoardSieglings(false)) {
            ci.setAuraDamageBoost(0);
        }
        applySieglingAuraDamageForSide(state, true);
        applySieglingAuraDamageForSide(state, false);
    }

    private void applySieglingAuraDamageForSide(GameState state, boolean isPlayerSide) {
        List<CardInstance> allies = state.getBoardSieglings(isPlayerSide);
        for (CardInstance source : allies) {
            if (!source.isAlive()) {
                continue;
            }
            SieglingCard card = source.getCard();
            if (movesPoolService == null || card == null || !card.hasMoveLoadout()) {
                continue;
            }
            List<Ability> printed = movesPoolService.resolvePrintedAbilities(card);
            if (printed.isEmpty()) {
                continue;
            }
            for (Ability ab : printed) {
                if (ab == null || !ab.isPassive() || !AbilityEffectKeys.DAMAGE_BOOST.equals(ab.getEffectType())) {
                    continue;
                }
                if (!isAlwaysOnTeamAuraDamagePassive(ab)) {
                    continue;
                }
                List<CardInstance> targets = resolveAuraDamageTargets(state, source, isPlayerSide, ab);
                int value = Math.max(1, ab.getEffectValue());
                for (CardInstance t : targets) {
                    t.setAuraDamageBoost(t.getAuraDamageBoost() + value);
                }
            }
        }
    }

    private static boolean isAlwaysOnTeamAuraDamagePassive(Ability ab) {
        TargetType tt = ab.getTargetType();
        return tt == TargetType.ALL_ALLIES || tt == TargetType.ROW_ALLIES;
    }

    private List<CardInstance> resolveAuraDamageTargets(GameState state, CardInstance source,
                                                        boolean isPlayerSide, Ability ab) {
        List<CardInstance> targets = switch (ab.getTargetType()) {
            case ALL_ALLIES -> new ArrayList<>(state.getBoardSieglings(isPlayerSide));
            case ROW_ALLIES -> {
                Row row = ab.getTargetRow();
                if (row == null) {
                    yield new ArrayList<>();
                }
                yield new ArrayList<>(getSieglingsInRow(state, isPlayerSide, row.getIndex()));
            }
            default -> new ArrayList<>();
        };
        targets = filterExplicitTargetElement(ab, targets);
        return filterSameElementTeamBuffTargets(source, targets, ab);
    }

    private List<CardInstance> filterSameElementTeamBuffTargets(CardInstance source, List<CardInstance> targets, Ability ab) {
        if (targets == null || targets.isEmpty()) {
            return targets == null ? List.of() : targets;
        }
        Element el = (ab != null && ab.getTargetElement() != null) ? ab.getTargetElement() : source.getElement();
        if (el == null || el == Element.NEUTRAL) {
            return targets;
        }
        return targets.stream().filter(t -> t != null && t.isAlive() && t.getElement() == el).toList();
    }
}
