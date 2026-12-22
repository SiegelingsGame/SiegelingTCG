package com.sieglings.adventure;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;

/**
 * The shape of one Land's roads. Eight rows, the last three being the run-up, the camps
 * and the boss. Ordinary links go up one row to neighbouring cards. Two other kinds make
 * roads differ in length:
 *
 * <ul>
 *   <li>a <b>pass</b> goes straight up through the gap between two cards and skips their
 *       row, so the road is one stop shorter and gives up that stop's drops;</li>
 *   <li>a <b>side road</b> goes one way to the next card in the same row, so the road is
 *       one stop longer.</li>
 * </ul>
 *
 * <p>Shapes are drawn at random and thrown away until one passes {@link #sound}: links that
 * never cross, no choice that rejoins at once, a 6-stop road and one of 8 to 10 stops, and a
 * shorter road still open from every card up to the fourth row. Positions are in card
 * widths from the middle of a row, which is how the board lays them out.
 */
final class SiegeRoads {
    static final int ROWS = SiegeContentService.SEGMENT_ROWS;
    /** Five cards across leave no gap between them on a 320px phone. */
    static final int MAX_ACROSS = 4;
    static final int SHORTEST = ROWS - 2;
    /** Cards a pass turns face-up. More would leave too little of the Land in the dark. */
    private static final int MAX_LANDMARKS = 2;
    /** The last row where a fork is a choice; past it there are only two alike camps. */
    private static final int LAST_FORK_ROW = ROWS - 4;

    /** What a Land's roads lean toward. A run deals all three before it repeats one. */
    enum Lean {
        SHORTCUTS("Land of shortcuts", 4, 2, "2323232", "3233232", "3323232", "2223232", "2322232"),
        WINDING("Winding roads", 3, 4, "3434343", "4343343", "3434432", "3443432", "4344432", "4434432"),
        CROSSROADS("Crossroads", 3, 3, "3323432", "2323432", "3432343", "4432343", "2432343",
                "2343232", "3343232", "2443232", "3443232", "2243232");

        final String text;
        final int passes, sideRoads;
        /**
         * Cards in each row up to the boss, the thing that tells one kind of Land from another
         * at a glance: shortcuts run up a narrow board, winding roads fill a wide one, and
         * crossroads squeeze through a waist of two cards, low, in the middle or high. These are
         * the outlines that can meet {@link #sound}; most cannot, because a pass needs an odd
         * row between even ones or the other way round.
         */
        private final String[] outlines;

        Lean(String text, int passes, int sideRoads, String... outlines) {
            this.text = text;
            this.passes = passes;
            this.sideRoads = sideRoads;
            this.outlines = outlines;
        }

        int[] widths(Random rng) {
            return (outlines[rng.nextInt(outlines.length)] + "1").chars().map(c -> c - '0').toArray();
        }

        /** Stops on the longest road: always 9 past shortcuts and 10 where roads wind. */
        boolean longEnough(int longest) {
            return this == SHORTCUTS ? longest == ROWS + 1 : this == WINDING ? longest == ROWS + 2 : longest >= ROWS && longest <= ROWS + 2;
        }
    }

    /** A card's place on the board. */
    record Spot(int row, int col) implements Comparable<Spot> {
        @Override public int compareTo(Spot o) { return row != o.row ? row - o.row : col - o.col; }
    }

    final int[] widths;
    /** Every card's ways on, ordinary links first. */
    final Map<Spot, List<Spot>> exits = new TreeMap<>();

    private SiegeRoads(int[] widths) { this.widths = widths; }

    static SiegeRoads draw(Lean lean, Random rng) {
        // The outline comes first and is kept while roads are tried on it, or the ones that are
        // easy to link would be the only ones ever seen. One try in 10 to 300 is sound, each a
        // few microseconds. The caps only guard against a change here that makes the checks
        // impossible to meet.
        for (int outline = 0; outline < 40; outline++) {
            int[] widths = lean.widths(rng);
            for (int i = 0; i < 5_000; i++) {
                SiegeRoads roads = attempt(widths, lean, rng);
                if (roads != null && roads.sound() && lean.longEnough(roads.longest())) return roads;
            }
        }
        return fallback();
    }

    /**
     * As {@link #draw(Lean, Random)}, but not on the same row widths as any of {@code seen}:
     * the outline is what the eye remembers, so this is what keeps two Lands of one run apart.
     */
    static SiegeRoads drawUnlike(Lean lean, List<int[]> seen, Random rng) {
        SiegeRoads roads = draw(lean, rng);
        for (int i = 0; i < 60; i++) {
            int[] w = roads.widths;
            if (seen.stream().noneMatch(old -> Arrays.equals(old, w))) break;
            roads = draw(lean, rng);
        }
        return roads;
    }

    /** Cards in each row of a Land already on the map. */
    static int[] widthsOf(List<SiegeNode> land) {
        int[] out = new int[ROWS];
        for (SiegeNode n : land) out[SiegeWatch.rowInLand(n)]++;
        return out;
    }

    /** A hand-made shape that passes every check: 3 and 4 cards by turns, three passes, two side roads. */
    static SiegeRoads fallback() {
        int[] w = { 3, 4, 3, 4, 3, 4, 3, 1 };
        SiegeRoads roads = new SiegeRoads(w);
        for (int r = 0; r < ROWS - 1; r++) {
            for (int c = 0; c < w[r]; c++) {
                List<Spot> on = new ArrayList<>();
                if (r == ROWS - 2) on.add(new Spot(r + 1, 0));
                else if (r == ROWS - 3) on.add(new Spot(r + 1, Math.round(c * 2 / 3f)));
                else for (int to = w[r + 1] > w[r] ? c : c - 1; to <= (w[r + 1] > w[r] ? c + 1 : c); to++) {
                    if (to >= 0 && to < w[r + 1]) on.add(new Spot(r + 1, to));
                }
                roads.exits.put(new Spot(r, c), on);
            }
        }
        int[][] extra = { { 4, 0, 6, 0 }, { 4, 2, 6, 2 }, { 2, 0, 4, 0 }, { 1, 0, 1, 1 }, { 3, 3, 3, 2 } };
        for (int[] e : extra) roads.exits.get(new Spot(e[0], e[1])).add(new Spot(e[2], e[3]));
        return roads;
    }

    /** Which kind of Land a finished map is, read back from its links; null for maps from before roads had one. */
    static Lean leanOf(List<SiegeNode> land) {
        Map<Integer, Integer> rowOf = new HashMap<>();
        for (SiegeNode n : land) rowOf.put(n.getId(), n.getRow());
        int passes = 0, sides = 0;
        for (SiegeNode n : land) {
            for (int id : n.getNext()) {
                Integer row = rowOf.get(id);
                if (row == null) continue;
                if (row == n.getRow()) sides++;
                else if (row == n.getRow() + 2) passes++;
            }
        }
        for (Lean c : Lean.values()) if (c.passes == passes && c.sideRoads == sides) return c;
        return null;
    }

    /** Every card, row by row, the boss last. */
    List<Spot> spots() {
        List<Spot> out = new ArrayList<>(exits.keySet());
        out.add(new Spot(ROWS - 1, 0));
        return out;
    }

    static double x(int col, int width) { return col - (width - 1) / 2.0; }

    private static SiegeRoads attempt(int[] w, Lean lean, Random rng) {
        SiegeRoads roads = new SiegeRoads(w);
        for (int r = 0; r < ROWS - 2; r++) {
            int[][] links = links(w[r], w[r + 1], r > LAST_FORK_ROW, rng);
            if (links == null) return null;
            for (int c = 0; c < w[r]; c++) {
                List<Spot> on = new ArrayList<>();
                for (int to = links[c][0]; to <= links[c][1]; to++) on.add(new Spot(r + 1, to));
                roads.exits.put(new Spot(r, c), on);
            }
        }
        for (int c = 0; c < w[ROWS - 2]; c++) roads.exits.put(new Spot(ROWS - 2, c), new ArrayList<>(List.of(new Spot(ROWS - 1, 0))));

        Set<Spot> usedGaps = roads.addPasses(lean.passes, rng);
        return usedGaps != null && roads.addSideRoads(lean.sideRoads, usedGaps, rng) ? roads : null;
    }

    /**
     * Every way to link a row to the next without crossing, as a first and last column per
     * card: no card starts before the one beside it left off, none reaches further than one
     * card aside, and every card above is led to. Indexed by the two widths.
     */
    private static final List<int[][]>[][] LINKS = allLinks();

    @SuppressWarnings("unchecked")
    private static List<int[][]>[][] allLinks() {
        List<int[][]>[][] out = new List[MAX_ACROSS + 1][MAX_ACROSS + 1];
        for (int from = 2; from <= MAX_ACROSS; from++) {
            for (int to = 2; to <= MAX_ACROSS; to++) extend(new int[from][2], 0, to, out[from][to] = new ArrayList<>());
        }
        return out;
    }

    private static void extend(int[][] links, int col, int to, List<int[][]> out) {
        int from = links.length, last = col == 0 ? -1 : links[col - 1][1];
        if (col == from) {
            if (last == to - 1) out.add(Arrays.stream(links).map(int[]::clone).toArray(int[][]::new));
            return;
        }
        for (int lo = Math.max(0, last); lo <= last + 1; lo++) {
            for (int hi = lo; hi <= Math.min(lo + 1, to - 1); hi++) {
                if (Math.abs(x(col, from) - x(lo, to)) > 1.01 || Math.abs(x(col, from) - x(hi, to)) > 1.01) continue;
                links[col] = new int[] { lo, hi };
                extend(links, col + 1, to, out);
            }
        }
    }

    private static int oneWay(int[][] links) {
        return (int) Arrays.stream(links).filter(l -> l[0] == l[1]).count();
    }

    /** One of the ways to link two rows; each extra card with a single way on makes it 20 times rarer. */
    private static int[][] links(int from, int to, boolean single, Random rng) {
        List<int[][]> all = LINKS[from][to];
        double total = 0;
        int[][] pick = null;
        for (int[][] links : all) {
            int ones = oneWay(links);
            if (single && ones < from) continue;
            double weight = Math.pow(20, -ones);
            total += weight;
            if (rng.nextDouble() * total < weight) pick = links;
        }
        return pick;
    }

    /** Adds this many passes and returns the gaps they run through (by the card left of each), or null. */
    private Set<Spot> addPasses(int count, Random rng) {
        List<Spot[]> open = new ArrayList<>();
        for (int r = 0; r <= LAST_FORK_ROW; r++) {
            for (int gap = 0; gap < widths[r + 1] - 1; gap++) {
                double middle = x(gap, widths[r + 1]) + .5;
                double c = middle + (widths[r] - 1) / 2.0, top = middle + (widths[r + 2] - 1) / 2.0;
                if (c != Math.rint(c) || top != Math.rint(top) || c < 0 || top < 0 || c >= widths[r] || top >= widths[r + 2]) continue;
                if (staysAside(r, (int) c, gap) && opensAround(r + 1, gap, (int) top)) {
                    open.add(new Spot[] { new Spot(r, (int) c), new Spot(r + 2, (int) top), new Spot(r + 1, gap) });
                }
            }
        }
        Collections.shuffle(open, rng);
        Set<Spot> gaps = new HashSet<>(), tops = new HashSet<>();
        Map<Integer, Integer> perRow = new HashMap<>();
        List<Spot[]> chosen = new ArrayList<>();
        int landmarks = 0;
        for (Spot[] pass : open) {
            if (chosen.size() == count) break;
            boolean landmark = pass[1].row() < ROWS - 2;
            if (landmark && landmarks == MAX_LANDMARKS) continue;
            if (perRow.getOrDefault(pass[0].row(), 0) >= 2 || !tops.add(pass[1])) continue;
            if (landmark) landmarks++;
            perRow.merge(pass[0].row(), 1, Integer::sum);
            gaps.add(pass[2]);
            chosen.add(pass);
        }
        if (chosen.size() < count) return null;
        for (Spot[] pass : chosen) exits.get(pass[0]).add(pass[1]);
        return gaps;
    }

    /** No other card of the row sends a road across the line going up from {@code col} to the gap. */
    private boolean staysAside(int row, int col, int gap) {
        for (int c = 0; c < widths[row]; c++) {
            for (Spot to : exits.get(new Spot(row, c))) if (c < col && to.col() > gap || c > col && to.col() <= gap) return false;
        }
        return true;
    }

    /** No card of the row sends a road across the line going up from the gap to {@code top}. */
    private boolean opensAround(int row, int gap, int top) {
        for (int c = 0; c < widths[row]; c++) {
            for (Spot to : exits.get(new Spot(row, c))) if (c <= gap ? to.col() > top : to.col() < top) return false;
        }
        return true;
    }

    private boolean addSideRoads(int count, Set<Spot> usedGaps, Random rng) {
        List<Spot[]> open = new ArrayList<>();
        for (int r = 1; r <= LAST_FORK_ROW; r++) {
            for (int c = 0; c < widths[r] - 1; c++) {
                Spot a = new Spot(r, c), b = new Spot(r, c + 1);
                if (!usedGaps.contains(a)) open.add(rng.nextBoolean() ? new Spot[] { a, b } : new Spot[] { b, a });
            }
        }
        Collections.shuffle(open, rng);
        // A card with one way on gains a choice first.
        open.sort(Comparator.comparingInt(s -> Math.min(2, exits.get(s[0]).size())));
        Map<Integer, Integer> perRow = new HashMap<>();
        Set<Spot> starts = new HashSet<>(), ends = new HashSet<>();
        int made = 0;
        for (Spot[] side : open) {
            if (made == count) break;
            if (perRow.getOrDefault(side[0].row(), 0) >= (count > 3 ? 2 : 1)) continue;
            // Two in a row would walk the whole row, and could close a circle.
            if (starts.contains(side[1]) || ends.contains(side[0])) continue;
            perRow.merge(side[0].row(), 1, Integer::sum);
            starts.add(side[0]);
            ends.add(side[1]);
            exits.get(side[0]).add(side[1]);
            made++;
        }
        return made == count;
    }

    /** Fewest or most stops from each card to the boss, both ends counted. */
    Map<Spot, Integer> stops(boolean most) {
        Map<Spot, Integer> out = new HashMap<>();
        for (Spot s : exits.keySet()) stops(s, most, out);
        return out;
    }

    private int stops(Spot from, boolean most, Map<Spot, Integer> known) {
        if (from.row() == ROWS - 1) return 1;
        Integer had = known.get(from);
        if (had != null) return had;
        int best = most ? 0 : 99;
        for (Spot to : exits.get(from)) {
            int n = 1 + stops(to, most, known);
            best = most ? Math.max(best, n) : Math.min(best, n);
        }
        known.put(from, best);
        return best;
    }

    /** Stops on the longest road, opener and boss counted. */
    int longest() {
        return stops(true).entrySet().stream().filter(e -> e.getKey().row() == 0).mapToInt(Map.Entry::getValue).max().orElse(0);
    }

    boolean sound() {
        Map<Spot, Integer> fewest = stops(false), most = stops(true);
        int shortest = 99, longest = 0, oneWay = 0;
        Set<Spot> led = new HashSet<>();
        for (Map.Entry<Spot, List<Spot>> e : exits.entrySet()) {
            Spot at = e.getKey();
            List<Spot> on = e.getValue();
            led.addAll(on);
            if (on.size() > 3) return false;
            if (at.row() == 0) {
                shortest = Math.min(shortest, fewest.get(at));
                longest = Math.max(longest, most.get(at));
            }
            if (at.row() > LAST_FORK_ROW) continue;
            if (on.size() == 1) oneWay++;
            // Bailing out has to stay possible once the party has seen how it is doing.
            if (at.row() <= 3 && fewest.get(at) >= ROWS - at.row()) return false;
            for (int i = 0; i < on.size(); i++) {
                for (int j = 0; j < i; j++) {
                    if (on.get(i).row() > LAST_FORK_ROW || on.get(j).row() > LAST_FORK_ROW) continue;
                    if (new HashSet<>(exits.get(on.get(i))).equals(new HashSet<>(exits.get(on.get(j))))) return false;
                }
            }
        }
        for (Spot s : exits.keySet()) if (s.row() > 0 && !led.contains(s)) return false;
        // Three cards with a single way on in a thin Land, where two would rule out most shapes.
        int cards = widths[1] + widths[2] + widths[3] + widths[4];
        return shortest == SHORTEST && longest >= ROWS && longest <= ROWS + 2 && oneWay <= (cards <= 12 ? 3 : 2);
    }

    /** The same text for two boards that look alike, a mirror image included. */
    String shape() {
        String plain = shape(false), flipped = shape(true);
        return plain.compareTo(flipped) <= 0 ? plain : flipped;
    }

    private String shape(boolean flip) {
        TreeMap<Spot, List<Spot>> out = new TreeMap<>();
        exits.forEach((from, on) -> out.put(flip ? mirror(from) : from,
                on.stream().map(s -> flip ? mirror(s) : s).sorted().toList()));
        StringBuilder sb = new StringBuilder();
        out.forEach((from, on) -> {
            sb.append(from.row()).append(from.col()).append('>');
            on.forEach(s -> sb.append(s.row()).append(s.col()).append(' '));
        });
        return sb.toString();
    }

    private Spot mirror(Spot s) { return new Spot(s.row(), widths[s.row()] - 1 - s.col()); }
}
