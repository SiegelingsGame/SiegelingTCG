package com.sieglings.campaign;

import com.sieglings.adventure.SieglingGrowth;
import com.sieglings.gauntlet.GauntletUpgrades;
import com.sieglings.model.Ability;
import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Levels for the player's own Siegelings in the campaign. The save holds one number per Siegeling, its total XP;
 * everything else is worked out from it. Every level adds one Health or one Speed, and the element decides how many of
 * each. Abilities hit harder at {@link #POWER_LEVELS} and get cheaper at the two levels after. At {@link #MAX_LEVEL} the
 * Siegeling can trade all of it for its next form (CampaignService.evolve).
 */
final class CampaignLevels {

    static final int MAX_LEVEL = 10;
    static final List<Integer> POWER_LEVELS = List.of(4, 8);
    static final int COSTLIEST_CHEAPER_LEVEL = 7;
    static final int ALL_CHEAPER_LEVEL = MAX_LEVEL;

    /** How many of the nine level-ups give Health; the rest give Speed. */
    enum Build {
        TOUGH(8, "Tough: nearly every level adds Health."),
        STURDY(7, "Sturdy: mostly Health, some Speed."),
        QUICK(5, "Quick: Health and Speed in equal measure."),
        SWIFT(4, "Swift: more Speed than Health.");

        final int healthLevels;
        final String summary;

        Build(int healthLevels, String summary) {
            this.healthLevels = healthLevels;
            this.summary = summary;
        }
    }

    private static final Set<String> POWERED = Set.of(
            AbilityEffectKeys.DAMAGE, AbilityEffectKeys.CHAIN_DAMAGE, AbilityEffectKeys.PLAYER_DAMAGE,
            AbilityEffectKeys.DRAIN, AbilityEffectKeys.HEAL, AbilityEffectKeys.OVERHEAL, AbilityEffectKeys.SHIELD,
            AbilityEffectKeys.CONNECTED_ALLIES_HEAL, AbilityEffectKeys.CONNECTED_ALLIES_SHIELD);

    private CampaignLevels() {}

    static Build buildOf(Element element) {
        return switch (element == null ? Element.NEUTRAL : element) {
            case EARTH, METAL, UNDEAD -> Build.TOUGH;
            case WATER, ICE, POISON, NEUTRAL -> Build.STURDY;
            case FIRE, LIGHT, PSYCHIC, SHADOW -> Build.QUICK;
            case WIND, ELECTRIC -> Build.SWIFT;
        };
    }

    static int xpToNext(int level) { return level >= MAX_LEVEL ? 0 : 30 + 10 * level; }

    /** Total XP at which a level begins. */
    static int xpAt(int level) {
        int total = 0;
        for (int l = 1; l < level; l++) total += xpToNext(l);
        return total;
    }

    static int levelFor(int totalXp) {
        int level = 1;
        while (level < MAX_LEVEL && totalXp >= xpAt(level + 1)) level++;
        return level;
    }

    static SieglingGrowth growth(int level, Element element) {
        int gained = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
        int health = Math.ceilDiv(buildOf(element).healthLevels * gained, MAX_LEVEL - 1);
        return new SieglingGrowth(health, gained - health, (int) POWER_LEVELS.stream().filter(l -> level >= l).count(),
                level >= ALL_CHEAPER_LEVEL ? SieglingGrowth.Cheaper.ALL
                        : level >= COSTLIEST_CHEAPER_LEVEL ? SieglingGrowth.Cheaper.COSTLIEST : SieglingGrowth.Cheaper.NONE);
    }

    /** Puts a level's growth on a fresh copy of the card. {@code printed} is the card's abilities, also as fresh copies. */
    static void grow(SieglingCard card, SieglingGrowth growth, List<Ability> printed) {
        card.setHealth(card.getHealth() + growth.health());
        card.setSpeed(card.getSpeed() + growth.speed());
        if (printed == null || printed.isEmpty()
                || growth.power() == 0 && growth.cheaper() == SieglingGrowth.Cheaper.NONE) return;
        List<Integer> costs = printed.stream().map(Ability::getRequiredEnergy).toList();
        for (int i = 0; i < printed.size(); i++) {
            Ability move = printed.get(i);
            move.setRequiredEnergy(costs.get(i) - growth.cutFor(i, costs));
            // Passive auras stay as printed: they would add their extra to every ally's every hit.
            if (growth.power() > 0 && !move.isPassive() && POWERED.contains(move.getEffectType())) {
                GauntletUpgrades.raiseValue(move, growth.power(), "Level bonus");
            }
        }
        card.setCustomMoves(new ArrayList<>(printed));
    }

    /** What going from one level to another gave, in the player's words. */
    static List<String> gains(int from, int to, Element element) {
        SieglingGrowth a = growth(from, element), b = growth(to, element);
        List<String> out = new ArrayList<>();
        if (b.health() > a.health()) out.add("+" + (b.health() - a.health()) + " Health");
        if (b.speed() > a.speed()) out.add("+" + (b.speed() - a.speed()) + " Speed");
        if (b.power() > a.power()) out.add("+" + (b.power() - a.power()) + " ability power");
        if (b.cheaper() != a.cheaper()) {
            out.add(b.cheaper() == SieglingGrowth.Cheaper.ALL ? "−1 cost on every ability" : "−1 cost on its costliest ability");
        }
        return out;
    }

    static Map<String, Object> view(int totalXp, Element element) {
        int level = levelFor(totalXp);
        SieglingGrowth growth = growth(level, element);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("level", level);
        m.put("max", MAX_LEVEL);
        m.put("xp", level >= MAX_LEVEL ? 0 : totalXp - xpAt(level));
        m.put("toNext", xpToNext(level));
        m.put("health", growth.health());
        m.put("speed", growth.speed());
        m.put("bonuses", gains(1, level, element));
        m.put("next", level >= MAX_LEVEL ? List.of() : gains(level, level + 1, element));
        m.put("build", buildOf(element).summary);
        return m;
    }
}
