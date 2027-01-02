package com.sieglings.adventure;

/**
 * What a campaign Siegeling's level adds to its card, in both kinds of battle. Health and speed are in card units
 * (one Health is worth 4 HP in a Siege, see SiegeContentService.toPartyCombatant).
 *
 * @param power    added to every ability that deals damage, heals or shields
 * @param cheaper  which abilities cost 1 less, down to free
 */
public record SieglingGrowth(int health, int speed, int power, Cheaper cheaper) {
    public enum Cheaper { NONE, COSTLIEST, ALL }

    public static final SieglingGrowth NONE = new SieglingGrowth(0, 0, 0, Cheaper.NONE);

    /** The cost cut for the ability at {@code index}, given the costs of all of them. */
    public int cutFor(int index, java.util.List<Integer> costs) {
        if (cheaper == Cheaper.NONE || costs.get(index) <= 0) return 0;
        if (cheaper == Cheaper.ALL) return 1;
        return costs.indexOf(java.util.Collections.max(costs)) == index ? 1 : 0;
    }
}
