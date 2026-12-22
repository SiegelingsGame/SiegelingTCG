package com.sieglings.adventure;

import com.sieglings.model.enums.Element;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * The road between fights: which cards lie face-down, what the lantern reaches, and
 * where the Land's boss puts its seals. Pure rules over a {@link SiegeRun}; the
 * service owns gold, saving and the battle.
 */
final class SiegeWatch {

    private SiegeWatch() { }

    private static final int ROWS = SiegeContentService.SEGMENT_ROWS;
    /** Rest row and boss row: always face-up, never sealed. */
    static final int LAST_DARK_ROW = ROWS - 3;

    /** What a card back shows. It names the kind of trouble, never the stop. */
    enum Sign {
        BLADES("Blades"), HEARTH("Hearth"), STRANGE("Strange"),
        /** A Land the party has not reached: it is re-themed on arrival, so even a sign could lie. */
        UNKNOWN("Unknown road");

        final String label;
        Sign(String label) { this.label = label; }

        static Sign of(NodeType type) {
            return switch (type) {
                case BATTLE, ELITE, BOSS -> BLADES;
                case REST, BROKER, SMITH, CARAVAN -> HEARTH;
                case EVENT, TREASURE, RIFT, TABLE -> STRANGE;
            };
        }
    }

    /**
     * What a boss reaches for first when it seals a stop. Fixed per name and told to
     * the player, so a seal is something to plan around rather than bad luck.
     */
    enum Habit {
        HEARTHS("seals the warm stops first"),
        TREASURES("seals the strange stops first"),
        PATH("seals the stop most roads lead to");

        final String text;
        Habit(String text) { this.text = text; }

        static Habit of(String bossName) {
            return switch (bossName == null ? "" : bossName) {
                case "Squire Odo", "Dame Cressida", "The Hollow Warden" -> HEARTHS;
                case "Squire Vex", "The Fallen Knight", "Umbral Titan" -> TREASURES;
                default -> PATH;
            };
        }
    }

    static int rowInLand(SiegeNode node) { return node.getRow() % ROWS; }
    static int landOf(SiegeNode node) { return node.getRow() / ROWS; }
    static int landStart(SiegeNode node) { return landOf(node) * ROWS; }

    /** Rows 1 to 5 of a Land are dealt face-down. */
    static boolean dealtFaceDown(int rowInLand) { return rowInLand >= 1 && rowInLand <= LAST_DARK_ROW; }

    /** Every later stop the party can still walk to from where it stands, in this Land. */
    private static Set<SiegeNode> ahead(SiegeRun run, SiegeNode from) {
        Set<SiegeNode> out = new LinkedHashSet<>();
        List<SiegeNode> frontier = new ArrayList<>(List.of(from));
        while (!frontier.isEmpty()) {
            List<SiegeNode> next = new ArrayList<>();
            for (SiegeNode node : frontier) {
                for (int id : node.getNext()) {
                    SiegeNode to = run.nodeById(id);
                    if (to != null && landOf(to) == landOf(from) && out.add(to)) next.add(to);
                }
            }
            frontier = next;
        }
        return out;
    }

    /**
     * The face-down cards one lantern would turn: everything within the party's next
     * {@link SiegeTuning#LANTERN_REACH} <em>steps</em>, so the light runs along a side road
     * and over a pass the way the party would. The openers are always face-up, so lighting
     * before the first step (or on a felled boss) looks past them instead of wasting a
     * step of light on cards already showing.
     */
    static List<SiegeNode> lanternReach(SiegeRun run) {
        Set<SiegeNode> frontier = nodes(run, run.reachableNodeIds());
        List<SiegeNode> out = new ArrayList<>();
        if (frontier.isEmpty()) return out;
        int land = landOf(frontier.iterator().next());
        if (frontier.stream().allMatch(n -> rowInLand(n) == 0)) frontier = onward(run, frontier);
        Set<SiegeNode> seen = new HashSet<>();
        for (int step = 0; step < SiegeTuning.LANTERN_REACH; step++) {
            for (SiegeNode node : frontier) {
                if (seen.add(node) && landOf(node) == land && !node.isRevealed()) out.add(node);
            }
            frontier = onward(run, frontier);
        }
        return out;
    }

    /**
     * Turns over a card that is the only way on. Walking into it would be no act of nerve,
     * so it costs no seal and pays nothing. Done as a stop closes, with the same save, so
     * closing the app cannot turn a glimpse into a second choice.
     */
    static void showOnlyRoad(SiegeRun run) {
        List<Integer> open = run.reachableNodeIds();
        SiegeNode only = open.size() == 1 ? run.nodeById(open.get(0)) : null;
        if (only != null) only.setRevealed(true);
    }

    private static Set<SiegeNode> onward(SiegeRun run, Set<SiegeNode> from) {
        Set<SiegeNode> out = new LinkedHashSet<>();
        for (SiegeNode node : from) out.addAll(nodes(run, node.getNext()));
        return out;
    }

    private static Set<SiegeNode> nodes(SiegeRun run, List<Integer> ids) {
        Set<SiegeNode> out = new LinkedHashSet<>();
        for (int id : ids) {
            SiegeNode node = run.nodeById(id);
            if (node != null) out.add(node);
        }
        return out;
    }

    /**
     * True while this Land still has a card to turn; an old save's map never does. The
     * party's own row counts, since a side road runs along it.
     */
    static boolean landIsDark(SiegeRun run) {
        int land = run.getBossKills();
        SiegeNode here = run.currentNode();
        int row = here == null || landOf(here) != land ? -1 : here.getRow();
        return run.getMap().stream().anyMatch(n -> landOf(n) == land && n.getRow() >= row && !n.isRevealed());
    }

    /** True when any stop still ahead is face-down, in this Land or a later one. */
    static boolean oilMatters(SiegeRun run) {
        SiegeNode here = run.currentNode();
        int row = here == null ? -1 : here.getRow();
        return run.getMode() == RunMode.ENDLESS
                || run.getMap().stream().anyMatch(n -> n.getRow() >= row && !n.isRevealed());
    }

    /**
     * True on a map that was dealt with face-down cards. The oil stays on show to the last
     * boss there, dark road left or not; a map from before the lantern never has one.
     */
    static boolean hasLantern(SiegeRun run) {
        return run.getMap().stream().anyMatch(n -> !n.isRevealed() || n.isLit());
    }

    /** The living warband member at home in this Land: it lights the first lantern for free. */
    static Combatant pathfinder(SiegeRun run) {
        SiegeLand land = run.getLand();
        if (land == null) return null;
        return run.getParty().stream()
                .filter(c -> c.isAlive() && c.getElement() != null && land.favors(c.getElement()))
                .findFirst().orElse(null);
    }

    /** The one kind of trouble each element can smell through a card back; null for an element that knows none. */
    static Sign knows(Element element) {
        return switch (element == null ? Element.NEUTRAL : element) {
            case FIRE, METAL, ELECTRIC, UNDEAD -> Sign.BLADES;
            case WATER, EARTH, LIGHT, WIND -> Sign.HEARTH;
            case ICE, POISON, PSYCHIC, SHADOW -> Sign.STRANGE;
            default -> null;
        };
    }

    /**
     * Who could go and look at one of the cards beside the party, by card. Once per Land and
     * shared with the Pathfinder's free light: a warband with somebody at home here has that instead.
     */
    static Map<SiegeNode, Combatant> scouts(SiegeRun run) {
        Map<SiegeNode, Combatant> out = new LinkedHashMap<>();
        if (run.isPathfinderUsed() || pathfinder(run) != null) return out;
        for (SiegeNode node : nodes(run, run.reachableNodeIds())) {
            if (node.isRevealed()) continue;
            run.getParty().stream().filter(c -> c.isAlive() && knows(c.getElement()) == Sign.of(node.getType()))
                    .findFirst().ifPresent(c -> out.put(node, c));
        }
        return out;
    }

    static int sealsOnBoard(SiegeRun run, int land) {
        return (int) run.getMap().stream()
                .filter(n -> landOf(n) == land && n.isSealed() && !n.isCleared()).count();
    }

    /**
     * Where the boss puts the seal for a step onto {@code from}, or null when no stop
     * qualifies and it keeps the seal for the fight.
     *
     * <p>A stop qualifies only if every stop that leads to it, on roads still open to the
     * party, also leads somewhere unsealed. So whichever way the party goes from here, it
     * can always walk around.
     */
    static SiegeNode chooseSeal(SiegeRun run, SiegeNode from, Random rng) {
        if (sealsOnBoard(run, landOf(from)) >= SiegeTuning.SEALS_ON_BOARD) return null;
        Set<SiegeNode> ahead = ahead(run, from);
        List<SiegeNode> sources = new ArrayList<>(ahead);
        sources.add(from);
        List<SiegeNode> candidates = new ArrayList<>();
        for (SiegeNode node : ahead) {
            int row = rowInLand(node);
            if (row > LAST_DARK_ROW || row > rowInLand(from) + SiegeTuning.SEAL_REACH) continue;
            // The table is the boss's own: it never closes it.
            if (node.isSealed() || node.isCleared() || node.getType() == NodeType.TABLE) continue;
            boolean avoidable = sources.stream().filter(s -> s.getNext().contains(node.getId()))
                    .allMatch(s -> s.getNext().stream().anyMatch(id -> {
                        SiegeNode other = run.nodeById(id);
                        return id != node.getId() && other != null && !other.isSealed();
                    }));
            if (avoidable) candidates.add(node);
        }
        if (candidates.isEmpty()) return null;
        Habit habit = Habit.of(run.getWatcherName());
        Map<SiegeNode, Integer> weight = new LinkedHashMap<>();
        for (SiegeNode node : candidates) {
            int roads = (int) sources.stream().filter(s -> s.getNext().contains(node.getId())).count();
            Sign sign = Sign.of(node.getType());
            weight.put(node, switch (habit) {
                case HEARTHS -> sign == Sign.HEARTH ? 10 : 1;
                case TREASURES -> sign == Sign.STRANGE ? 10 : 1;
                case PATH -> 1 + roads * 3;
            });
        }
        int top = weight.values().stream().max(Comparator.naturalOrder()).orElse(0);
        List<SiegeNode> best = candidates.stream().filter(n -> weight.get(n) == top).toList();
        return best.get(rng.nextInt(best.size()));
    }

    /** Ids of the cards the party could reach unsealed all the way to the rest row; empty means it is walled in. */
    static Set<Integer> unsealedRoad(SiegeRun run, SiegeNode from) {
        Set<Integer> out = new HashSet<>();
        List<SiegeNode> frontier = new ArrayList<>(List.of(from));
        while (!frontier.isEmpty()) {
            List<SiegeNode> next = new ArrayList<>();
            for (SiegeNode node : frontier) {
                for (int id : node.getNext()) {
                    SiegeNode to = run.nodeById(id);
                    if (to == null || to.isSealed() || landOf(to) != landOf(from) || !out.add(id)) continue;
                    next.add(to);
                }
            }
            frontier = next;
        }
        return out;
    }
}
