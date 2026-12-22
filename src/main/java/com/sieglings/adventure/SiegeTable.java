package com.sieglings.adventure;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * The boss's table: one face-up stop in each Land where the boss plays the party for one
 * of its best moves. Win and the cards are stronger for good; lose and the boss holds them
 * until it is beaten. Pure rules over a {@link SiegeRun}; the service owns gold, saving
 * and the replies.
 */
final class SiegeTable {

    private SiegeTable() { }

    /** Set on a move's name when it wins, so it shows on the card, is saved with it and stops a second win. */
    static final String MARK = " \u25C6";
    static final String LABEL = "Boss's table";
    /** Fewest cards a stake may leave in the deck. */
    static final int MIN_DECK = 6;
    private static final int OFFERS = 3;

    /** A move on offer. {@link #stake} says how many of its copies are played for. */
    record Offer(String ownerId, String specId) {
        boolean covers(SiegeCard card) {
            return card.getOwnerId().equals(ownerId) && card.getSpec().id().equals(specId);
        }
    }

    /**
     * One visit. What is on offer and what the bag will answer are both settled on sitting
     * down and saved with the run, so a reload changes neither.
     */
    static final class Sitting {
        final List<Offer> offers;
        /** Which of the five tokens comes out, gold ones first. Never leaves the server. */
        final int draw;
        /** What happened, for the player to read; null until the stake is made. */
        Map<String, Object> result;

        Sitting(List<Offer> offers, int draw) {
            this.offers = offers;
            this.draw = draw;
        }
    }

    // ---- where it stands -------------------------------------------------

    /**
     * Puts this Land's table on the board: where a side road leads, on the second to fourth
     * row, and never in place of its row's only fight. On its own seed, like the Land and
     * the boss, so a Weekly run's shared rolls stay where they were.
     */
    static void place(SiegeRun run, Random rng) {
        int land = run.getBossKills();
        List<SiegeNode> here = run.getMap().stream().filter(n -> SiegeWatch.landOf(n) == land).toList();
        if (here.isEmpty() || here.stream().anyMatch(n -> n.getType() == NodeType.TABLE)) return;
        Set<SiegeNode> ends = new LinkedHashSet<>();
        for (SiegeNode from : here) {
            for (int id : from.getNext()) {
                SiegeNode to = run.nodeById(id);
                if (to != null && to.getRow() == from.getRow()) ends.add(to);
            }
        }
        List<SiegeNode> spots = here.stream().filter(n -> {
            int row = SiegeWatch.rowInLand(n);
            return row >= 2 && row <= 4 && !n.isCleared() && !n.isSealed() && !onlyFight(here, n);
        }).toList();
        List<SiegeNode> best = spots.stream().filter(ends::contains).toList();
        if (best.isEmpty()) best = handOver(run, here, ends, rng);
        if (best.isEmpty()) best = spots.stream().filter(n -> SiegeWatch.rowInLand(n) == 3).toList();
        if (best.isEmpty()) best = spots;
        if (best.isEmpty()) return;
        SiegeNode table = best.get(rng.nextInt(best.size())).retyped(NodeType.TABLE, LABEL);
        table.setRevealed(true);
        run.replaceNode(table);
    }

    /**
     * Where every side road ends on its row's only fight, the fight changes places with a card
     * beside it, so the table still stands at the end of one. The Land gives up the same stop
     * as if the table had been put on that other card.
     */
    private static List<SiegeNode> handOver(SiegeRun run, List<SiegeNode> land, Set<SiegeNode> ends, Random rng) {
        List<SiegeNode[]> pairs = new ArrayList<>();
        for (SiegeNode end : ends) {
            int row = SiegeWatch.rowInLand(end);
            if (row < 2 || row > 4 || end.isCleared() || end.isSealed()) continue;
            for (SiegeNode n : land) {
                // A face-up card is what a shortcut leads to, and that is never an Elite.
                if (n != end && n.getRow() == end.getRow() && !n.isCleared() && !n.isSealed() && !n.isRevealed()) pairs.add(new SiegeNode[] { end, n });
            }
        }
        if (pairs.isEmpty()) return List.of();
        SiegeNode[] pair = pairs.get(rng.nextInt(pairs.size()));
        run.replaceNode(pair[1].retyped(pair[0].getType(), pair[0].getLabel()));
        return List.of(pair[0]);
    }

    private static boolean onlyFight(List<SiegeNode> land, SiegeNode node) {
        return node.isBattle() && land.stream().noneMatch(n -> n != node && n.getRow() == node.getRow() && n.isBattle());
    }

    // ---- what the boss wants ---------------------------------------------

    /** The party's three strongest moves the boss would play for, from different Siegelings where it can. */
    static List<Offer> offers(SiegeRun run) {
        Map<Offer, Double> strength = new LinkedHashMap<>();
        for (SiegeCard card : run.getDeckTemplates()) {
            Offer offer = new Offer(card.getOwnerId(), card.getSpec().id());
            if (qualifies(run, offer)) strength.merge(offer, strength(card.getSpec()), Math::max);
        }
        List<Offer> ranked = new ArrayList<>(strength.keySet());
        ranked.sort(Comparator.comparingDouble((Offer o) -> -strength.get(o)));
        List<Offer> out = new ArrayList<>();
        Set<String> owners = new LinkedHashSet<>();
        for (Offer o : ranked) if (out.size() < OFFERS && owners.add(o.ownerId())) out.add(o);
        for (Offer o : ranked) if (out.size() < OFFERS && !out.contains(o)) out.add(o);
        out.sort(Comparator.comparingDouble((Offer o) -> -strength.get(o)));
        return out;
    }

    private static boolean qualifies(SiegeRun run, Offer offer) {
        if (!copies(run, offer).stream().allMatch(c -> canWin(c.getSpec()))) return false;
        if (run.getParty().stream().noneMatch(p -> p.isAlive() && p.getId().equals(offer.ownerId()))) return false;
        int stake = stake(run, offer).size();
        return stake > 0 && run.getDeckTemplates().size() - stake >= MIN_DECK;
    }

    private static boolean canWin(AbilitySpec spec) {
        return (spec.effect() == Effect.DAMAGE || spec.effect() == Effect.HEAL || spec.effect() == Effect.SHIELD)
                && spec.value() > 0 && !SiegeContentService.isSignature(spec) && !spec.name().contains(MARK);
    }

    /** What a move does for its AP. The boss asks for the ones a player would miss. */
    private static double strength(AbilitySpec spec) {
        boolean wide = spec.target() == TargetKind.ALL_ENEMIES || spec.target() == TargetKind.ALLY_ALL;
        return spec.value() * (wide ? 2 : 1) / (double) Math.max(1, spec.actionCost());
    }

    static List<SiegeCard> copies(SiegeRun run, Offer offer) {
        return run.getDeckTemplates().stream().filter(offer::covers).toList();
    }

    /**
     * The copies that go on the table, strongest first: all of them, or all but one when
     * this is the only move its Siegeling has, which must keep something to do in a fight.
     */
    static List<SiegeCard> stake(SiegeRun run, Offer offer) {
        List<SiegeCard> copies = new ArrayList<>(copies(run, offer));
        copies.sort(Comparator.comparingInt((SiegeCard c) -> -c.getSpec().value()));
        boolean another = run.getDeckTemplates().stream().anyMatch(c -> c.getOwnerId().equals(offer.ownerId())
                && !offer.covers(c) && c.getSpec().effect() != Effect.EVOLVE && !SiegeContentService.isSignature(c.getSpec()));
        return another ? copies : copies.subList(0, Math.max(0, copies.size() - 1));
    }

    // ---- the bag ---------------------------------------------------------

    /** Gold tokens before anything is paid. A run's first table is kinder: nobody has learned the game there yet. */
    static int goldTokens(SiegeRun run) {
        return run.getBossKills() == 0 ? SiegeTuning.TABLE_FIRST_GOLD_TOKENS : SiegeTuning.TABLE_GOLD_TOKENS;
    }

    /** False once the bag is as good as it gets: there is always one black token left. */
    static boolean canBuySafer(SiegeRun run) {
        return goldTokens(run) < SiegeTuning.TABLE_MAX_GOLD_TOKENS;
    }

    static int cost(boolean safer, boolean richer) {
        return (safer ? SiegeTuning.TABLE_SAFER_COST : 0) + (richer ? SiegeTuning.TABLE_RICHER_COST : 0);
    }

    static boolean wins(SiegeRun run, Sitting table, boolean safer) {
        return table.draw <= goldTokens(run) + (safer ? 1 : 0);
    }

    static AbilitySpec prize(AbilitySpec spec, boolean richer) {
        int pct = richer ? SiegeTuning.TABLE_RICHER_PCT : SiegeTuning.TABLE_PRIZE_PCT;
        return spec.with(spec.name() + MARK, (spec.value() * pct + 99) / 100, spec.actionCost());
    }

    /** Settles the stake on the deck: the copies played for come back stronger, or stay across the table. */
    static void settle(SiegeRun run, Offer offer, boolean won, boolean richer) {
        List<SiegeCard> deck = run.getDeckTemplates(), stake = stake(run, offer);
        if (!won) {
            run.getHeldCards().addAll(stake);
            deck.removeAll(stake);
            return;
        }
        for (int i = 0; i < deck.size(); i++) {
            SiegeCard card = deck.get(i);
            if (stake.contains(card)) deck.set(i, new SiegeCard(card.getInstanceId(), card.getOwnerId(), prize(card.getSpec(), richer)));
        }
    }

    /** "8 → 12 dmg", or both pairs when a chisel has made the copies differ. */
    static String gain(List<SiegeCard> copies, boolean richer) {
        Set<String> steps = new LinkedHashSet<>();
        for (SiegeCard c : copies) steps.add(c.getSpec().value() + " \u2192 " + prize(c.getSpec(), richer).value());
        return String.join(" and ", steps) + switch (copies.get(0).getSpec().effect()) {
            case HEAL -> " heal";
            case SHIELD -> " shield";
            default -> " dmg";
        };
    }

    // ---- what the boss holds ---------------------------------------------

    /** Hands back every move the boss holds and returns their names, or "" when it holds none. */
    static String giveBack(SiegeRun run) {
        String names = heldNames(run.getHeldCards());
        run.getDeckTemplates().addAll(run.getHeldCards());
        run.getHeldCards().clear();
        return names;
    }

    /** "Forgeclaw Ambush ×2". */
    static String heldNames(List<SiegeCard> held) {
        Map<String, Integer> count = new LinkedHashMap<>();
        for (SiegeCard c : held) count.merge(c.getSpec().name(), 1, Integer::sum);
        List<String> out = new ArrayList<>();
        count.forEach((name, n) -> out.add(n > 1 ? name + " \u00D7" + n : name));
        return String.join(", ", out);
    }
}
