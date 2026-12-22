package com.sieglings.adventure;

import com.sieglings.adventure.SiegeRoads.Lean;
import com.sieglings.adventure.SiegeRoads.Spot;
import org.junit.jupiter.api.Test;

import java.awt.geom.Line2D;
import java.awt.geom.Rectangle2D;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The shape of a Land's roads, checked as numbers and as lines on the screens it has to fit. */
class SiegeRoadsTest {
    private static final int EACH = Integer.getInteger("roads.each", 300);

    @Test
    void everyLandHasAShortRoadALongRoadAndNoChoiceThatRejoinsAtOnce() {
        for (SiegeRoads roads : sample()) {
            Map<Spot, Integer> fewest = roads.stops(false), most = roads.stops(true);
            List<Spot> openers = roads.spots().stream().filter(s -> s.row() == 0).toList();
            assertEquals(6, openers.stream().mapToInt(fewest::get).min().orElseThrow());
            int longest = openers.stream().mapToInt(most::get).max().orElseThrow();
            assertTrue(longest >= 8 && longest <= 10, "longest road " + longest);
            for (int w : roads.widths) assertTrue(w <= SiegeRoads.MAX_ACROSS);
            for (Spot s : roads.exits.keySet()) {
                List<Spot> on = roads.exits.get(s);
                assertEquals(on.size(), new HashSet<>(on).size(), "no road twice");
                if (s.row() <= 3) assertTrue(fewest.get(s) < SiegeRoads.ROWS - s.row(), "a shorter road is still open from row " + s.row());
                for (Spot a : on) for (Spot b : on) {
                    if (a.equals(b) || a.row() > 4 || b.row() > 4) continue;
                    assertFalse(new HashSet<>(roads.exits.get(a)).equals(new HashSet<>(roads.exits.get(b))), "a fork that is no choice at " + s);
                }
            }
        }
    }

    /** The board's own upright layout (siege-board.js), at the two narrowest phones. */
    @Test
    void roadsNeverCrossEachOtherOrRunUnderACard() {
        for (int[] screen : new int[][] { { 320, 372 }, { 390, 620 } }) {
            for (SiegeRoads roads : sample()) {
                int lanes = java.util.Arrays.stream(roads.widths).max().orElseThrow();
                double size = Math.max(.78, Math.min(1.7, Math.min(screen[1] / 642.0, screen[0] / 330.0)));
                double depth = Math.max(60, Math.min(150, (screen[1] - 124 * size) / 7));
                double lane = Math.min(170, (screen[0] - 80 * Math.max(1, size * .9)) / Math.max(1, lanes - 1));
                List<Spot[]> links = new ArrayList<>();
                roads.exits.forEach((from, on) -> on.forEach(to -> links.add(new Spot[] { from, to })));
                for (Spot[] l : links) {
                    boolean pass = l[1].row() == l[0].row() + 2, side = l[1].row() == l[0].row();
                    Line2D line = line(roads, l, lane, depth);
                    for (Spot card : roads.spots()) {
                        if (card.equals(l[0]) || card.equals(l[1]) || !(pass || side)) continue;
                        double k = size;
                        double cx = SiegeRoads.x(card.col(), roads.widths[card.row()]) * lane, cy = card.row() * depth;
                        assertFalse(line.intersects(new Rectangle2D.Double(cx - 25 * k, cy - 31 * k, 50 * k, 62 * k)),
                                "a road runs under a card at " + screen[0] + "px");
                    }
                    for (Spot[] m : links) {
                        if (m == l || m[0].equals(l[0]) || m[0].equals(l[1]) || m[1].equals(l[0]) || m[1].equals(l[1])) continue;
                        assertFalse(line.intersectsLine(line(roads, m, lane, depth)), "roads cross in " + roads.shape());
                    }
                }
            }
        }
    }

    private static Line2D line(SiegeRoads roads, Spot[] l, double lane, double depth) {
        return new Line2D.Double(SiegeRoads.x(l[0].col(), roads.widths[l[0].row()]) * lane, l[0].row() * depth,
                SiegeRoads.x(l[1].col(), roads.widths[l[1].row()]) * lane, l[1].row() * depth);
    }

    @Test
    void theFallbackShapePassesTheSameChecks() {
        assertTrue(SiegeRoads.fallback().sound());
        assertEquals(Lean.CROSSROADS.passes, passes(SiegeRoads.fallback()));
    }

    @Test
    void landsRarelyRepeatAShapeAndTheSameSeedDrawsTheSameOne() {
        Set<String> shapes = new HashSet<>();
        for (Lean lean : Lean.values()) {
            Set<String> own = new HashSet<>();
            Random rng = new Random(23);
            for (int i = 0; i < EACH; i++) own.add(SiegeRoads.draw(lean, rng).shape());
            System.out.println("ROADS " + lean + " " + own.size() + " different shapes in " + EACH);
            shapes.addAll(own);
            assertEquals(SiegeRoads.draw(lean, new Random(7)).shape(), SiegeRoads.draw(lean, new Random(7)).shape());
        }
        System.out.println("ROADS " + shapes.size() + " different shapes in " + 3 * EACH + " Lands");
        assertTrue(shapes.size() > 2 * EACH, "only " + shapes.size() + " shapes");
    }

    /** Numbers for the write-up, printed with -Droads.each=20000 (not asserted). */
    @Test
    void census() {
        for (Lean lean : Lean.values()) {
            Random rng = new Random(11);
            int[] walk = new int[12];
            long steps = 0, single = 0, long10 = 0, landmarks = 0, row4 = 0, row4Short = 0;
            for (int i = 0; i < EACH; i++) {
                SiegeRoads roads = SiegeRoads.draw(lean, rng);
                Map<Spot, Integer> fewest = roads.stops(false), most = roads.stops(true);
                if (roads.spots().stream().anyMatch(s -> s.row() == 0 && most.get(s) == 10)) long10++;
                landmarks += roads.exits.entrySet().stream().flatMap(e -> e.getValue().stream()
                        .filter(t -> t.row() == e.getKey().row() + 2 && t.row() < 6)).distinct().count();
                for (Spot s : roads.exits.keySet()) if (s.row() == 4) { row4++; if (fewest.get(s) < 4) row4Short++; }
                Spot at = new Spot(0, rng.nextInt(roads.widths[0]));
                int n = 1;
                for (; at.row() < 7; n++) {
                    List<Spot> on = roads.exits.get(at);
                    if (at.row() <= 4) { steps++; if (on.size() == 1) single++; }
                    at = on.get(rng.nextInt(on.size()));
                }
                walk[n]++;
            }
            System.out.printf("ROADS %-10s walks 6..10 = %d/%d/%d/%d/%d%%  one way on %.1f%%  a 10-stop road %d%%  landmarks %.2f  short way from row 4 %d%%%n",
                    lean, pct(walk[6]), pct(walk[7]), pct(walk[8]), pct(walk[9]), pct(walk[10]), 100.0 * single / steps, pct(long10), landmarks / (double) EACH, 100 * row4Short / row4);
        }
    }

    @Test
    void noTwoLandsOfOneRunHaveTheSameOutline() {
        int alike = 0, sameOutline = 0;
        for (int i = 0; i < EACH; i++) {
            Random rng = new Random(i), plain = new Random(i);
            List<int[]> seen = new ArrayList<>();
            Set<String> shapes = new HashSet<>(), outlines = new HashSet<>();
            for (Lean lean : Lean.values()) {
                SiegeRoads roads = SiegeRoads.drawUnlike(lean, seen, rng);
                assertTrue(seen.stream().noneMatch(w -> java.util.Arrays.equals(w, roads.widths)));
                seen.add(roads.widths);
                shapes.add(roads.shape());
                outlines.add(java.util.Arrays.toString(SiegeRoads.draw(lean, plain).widths));
            }
            if (shapes.size() < 3) alike++;
            if (outlines.size() < 3) sameOutline++;
        }
        System.out.println("ROADS runs with two Lands of one shape: " + alike + " of " + EACH
                + "; two of one outline before the check: " + sameOutline);
        assertEquals(0, alike);
    }

    /** One kind of Land has to be told from another at a glance, and two of a kind should not be twins. */
    @Test
    void eachKindOfLandHasItsOwnOutlines() {
        for (Lean lean : Lean.values()) {
            Map<String, Integer> outlines = new java.util.TreeMap<>();
            Set<Integer> waists = new HashSet<>();
            Random rng = new Random(41);
            for (int i = 0; i < EACH; i++) {
                int[] w = SiegeRoads.draw(lean, rng).widths;
                outlines.merge(java.util.Arrays.toString(w), 1, Integer::sum);
                int cards = w[1] + w[2] + w[3] + w[4] + w[5];
                if (lean == Lean.SHORTCUTS) assertTrue(cards <= 14, "shortcuts run up a narrow board");
                if (lean == Lean.WINDING) assertTrue(cards >= 16, "winding roads fill a wide one");
                if (lean == Lean.CROSSROADS) for (int r = 2; r <= 4; r++) if (w[r] == 2 && w[r - 1] == 3 && w[r + 1] == 3) waists.add(r);
            }
            System.out.println("ROADS " + lean + " outlines " + outlines);
            assertTrue(outlines.size() >= 4, lean + " has only " + outlines.size() + " outlines");
            if (lean == Lean.CROSSROADS) assertEquals(Set.of(2, 3, 4), waists, "the waist sits high, low or in the middle");
        }
    }

    private static long pct(long n) { return Math.round(100.0 * n / EACH); }

    private static long passes(SiegeRoads roads) {
        return roads.exits.entrySet().stream().flatMap(e -> e.getValue().stream().filter(t -> t.row() == e.getKey().row() + 2)).count();
    }

    private static List<SiegeRoads> sample() {
        List<SiegeRoads> out = new ArrayList<>();
        for (Lean lean : Lean.values()) for (int i = 0; i < EACH; i++) out.add(SiegeRoads.draw(lean, new Random(i * 31L + 5)));
        return out;
    }
}
