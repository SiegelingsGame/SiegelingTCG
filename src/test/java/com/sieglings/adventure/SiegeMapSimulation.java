package com.sieglings.adventure;

import com.sieglings.model.SieglingCard;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.*;

/**
 * Balance harness, not a test: plays whole expeditions through the real
 * {@link SiegeService} with a simple bot. Surefire does not pick the name up, so run
 * it on purpose: {@code ./mvnw -q -Dtest=SiegeMapSimulation -Dsim.runs=300 test}.
 */
@SpringBootTest
class SiegeMapSimulation {
    @Autowired SiegeService service;
    @Autowired SiegeContentService content;

    /** Saves go nowhere. Not a Mockito mock: that keeps every snapshot it is handed and runs out of memory. */
    @org.springframework.boot.test.context.TestConfiguration
    static class NoSaves {
        @org.springframework.context.annotation.Bean
        @org.springframework.context.annotation.Primary
        SiegeCheckpointStore noSaves() {
            return new SiegeCheckpointStore() {
                @Override boolean save(String token, Map<String, Object> snapshot) { return true; }
                @Override Optional<Map<String, Object>> load(String token) { return Optional.empty(); }
                @Override void delete(String token) { }
            };
        }
    }

    static final int RUNS = Integer.getInteger("sim.runs", 200);

    static class Tally {
        int runs, won, battles, elites, steps, oneExit, mixed, forks;
        int[] landReached = new int[4];
        int[] bossTries = new int[4], bossWins = new int[4];
        double[] hpAtRest = new double[4], hpAtBoss = new double[4];
        int[] restN = new int[4];
        long gold; long items;
        int[] fightsByLand = new int[4];
        int[][] offered = new int[3][5]; int[] deckAt = new int[3];
        int levels, members, floors, dark, lit, free, sealsAtBoss, broken, trims, sameSign, unspent, bought, scouted, tables, tableWon, tableLost, tableSpent, sideSteps, lowInFirst;

        void add(Tally o) {
            for (var f : Tally.class.getDeclaredFields()) {
                try {
                    Object a = f.get(this), b = f.get(o);
                    if (a instanceof int[] x) { int[] y = (int[]) b; for (int i = 0; i < x.length; i++) x[i] += y[i]; }
                    else if (a instanceof int[][] x) { int[][] y = (int[][]) b; for (int i = 0; i < x.length; i++) for (int j = 0; j < x[i].length; j++) x[i][j] += y[i][j]; }
                    else if (a instanceof double[] x) { double[] y = (double[]) b; for (int i = 0; i < x.length; i++) x[i] += y[i]; }
                    else if (a instanceof Integer x) f.setInt(this, x + (Integer) b);
                    else if (a instanceof Long x) f.setLong(this, x + (Long) b);
                } catch (IllegalAccessException e) { throw new IllegalStateException(e); }
            }
        }
    }

    /** How a player uses the lantern. Everything else about the bot is the same. */
    enum Policy { ALWAYS_LIGHT, NEVER_LIGHT, LIGHT_WHEN_HURT, GREEDY_DARK, MIXED }
    /** Which roads a player takes: whatever is worth most, the shortest, the longest, or the shortest once hurt or strong. */
    enum Road { ANY, SHORT, LONG, SHORT_WHEN_HURT, SHORT_WHEN_STRONG }
    static final Road ROAD = Road.valueOf(System.getProperty("sim.road", "ANY"));

    /** What a player does at the boss's table: never goes, goes and walks away, stakes for nothing, or pays for what it can. */
    enum Table { AVOID, WALK, FREE, SAFER, PAY }
    static final Table TABLE = Table.valueOf(System.getProperty("sim.table", "PAY"));

    @Test void policies() throws Exception {
        String only = System.getProperty("sim.policy", "");
        for (Policy policy : Policy.values()) {
            if (!only.isBlank() && !only.contains(policy.name())) continue;
            Tally t = new Tally();
            var pool = java.util.concurrent.Executors.newFixedThreadPool(Runtime.getRuntime().availableProcessors());
            List<java.util.concurrent.Future<?>> jobs = new ArrayList<>();
            for (int i = 0; i < RUNS; i++) {
                int seed = i;
                jobs.add(pool.submit(() -> {
                    Tally one = new Tally();
                    play(one, new Random(seed), policy);
                    synchronized (t) { t.add(one); }
                }));
            }
            for (var j : jobs) j.get();
            pool.shutdown();
            report(policy.name(), t);
        }
    }

    void report(String name, Tally t) {
        System.out.printf("SIM %-14s runs=%d win=%.1f%% boss1=%.0f%% boss2=%.0f%% boss3=%.0f%% fights/L1=%.2f L2=%.2f L3=%.2f elites/run=%.2f gold/run=%.0f hpAtRest=%.2f/%.2f/%.2f hpAtBoss=%.2f/%.2f/%.2f oneExit=%.0f%% fightOrSafe/Land=%.2f | perLand dark=%.2f lit=%.2f(free %.2f) sealsAtBoss=%.2f broken=%.2f trims=%.2f level=%.2f floor=%.1f stops/Land=%.2f unspent=%.0f bought/run=%.2f scouted/Land=%.2f%n",
                name, t.runs, 100.0 * t.won / t.runs, pct(t.bossWins[0], t.bossTries[0]), pct(t.bossWins[1], t.bossTries[1]), pct(t.bossWins[2], t.bossTries[2]),
                t.fightsByLand[0] / (double) t.runs, t.fightsByLand[1] / (double) Math.max(1, t.landReached[1]), t.fightsByLand[2] / (double) Math.max(1, t.landReached[2]),
                t.elites / (double) t.runs, t.gold / (double) t.runs,
                t.hpAtRest[0] / Math.max(1, t.restN[0]), t.hpAtRest[1] / Math.max(1, t.restN[1]), t.hpAtRest[2] / Math.max(1, t.restN[2]),
                t.hpAtBoss[0] / Math.max(1, t.bossTries[0]), t.hpAtBoss[1] / Math.max(1, t.bossTries[1]), t.hpAtBoss[2] / Math.max(1, t.bossTries[2]),
                100.0 * t.oneExit / t.steps, t.mixed / lands(t), t.dark / lands(t), t.lit / lands(t), t.free / lands(t),
                t.sealsAtBoss / (double) Math.max(1, t.bossTries[0] + t.bossTries[1] + t.bossTries[2]), t.broken / lands(t), t.trims / lands(t),
                t.levels / (double) Math.max(1, t.members), t.floors / (double) t.runs, t.steps / lands(t), t.unspent / (double) t.runs, t.bought / (double) t.runs, t.scouted / lands(t));
        System.out.println("SIMO tables,0,1,2,3 offers by Land " + java.util.Arrays.deepToString(t.offered) + " deck " + java.util.Arrays.toString(t.deckAt));
        System.out.printf("SIMT %s table=%s played/run=%.2f won=%.2f lost=%.2f goldAtTable=%.0f sideSteps/Land=%.2f under60healthInFirstLand=%.0f%%%n",
                name, TABLE, t.tables / (double) t.runs, t.tableWon / (double) t.runs, t.tableLost / (double) t.runs, t.tableSpent / (double) t.runs,
                t.sideSteps / lands(t), 100.0 * t.lowInFirst / t.runs);
    }
    static double lands(Tally t) { return Math.max(1, t.landReached[0] + t.landReached[1] + t.landReached[2]); }
    static double pct(int a, int b) { return 100.0 * a / Math.max(1, b); }

    double hp(SiegeRun run) {
        double cur = 0, max = 0;
        for (Combatant c : run.getParty()) { cur += Math.max(0, c.getHp()); max += c.getMaxHp(); }
        return max == 0 ? 0 : cur / max;
    }

    void play(Tally t, Random rnd, Policy policy) {
        var knight = SiegeStarterTestSupport.starterKnight(content);
        List<SieglingCard> pool = new ArrayList<>(SiegeStarterTestSupport.freeSelectable(content));
        Collections.shuffle(pool, rnd);
        List<String> ids = pool.stream().limit(content.startingPartySize(knight)).map(SieglingCard::getId).toList();
        SiegeRun run = service.lookup(String.valueOf(service.newRun(null, knight.getId(), ids, System.getProperty("sim.mode", "STANDARD")).get("token"))).orElseThrow();
        t.runs++;
        t.landReached[0]++;
        int guard = 0;
        double low = 1;
        while (run.getStatus() == RunStatus.ACTIVE && guard++ < 400) {
            settle(run, rnd, policy, t);
            if (run.getStatus() != RunStatus.ACTIVE) break;
            List<Integer> open = run.reachableNodeIds();
            if (open.isEmpty()) throw new IllegalStateException("stuck " + service.state(run.getToken()));
            int seg = Math.min(3, run.getBossKills());
            if (seg == 0) low = Math.min(low, hp(run));
            t.steps++;
            if (open.size() == 1 && run.nodeById(open.get(0)).getType() != NodeType.BOSS) t.oneExit++;
            if (open.size() == 1 && !run.nodeById(open.get(0)).isRevealed()) throw new IllegalStateException("the only road is face-down " + service.state(run.getToken()));
            if (open.stream().anyMatch(i -> run.nodeById(i).isBattle()) && open.stream().anyMatch(i -> !run.nodeById(i).isBattle())) t.mixed++;
            // Looking costs nothing, so everyone who uses a light at all sends a scout when somebody can go.
            if (policy != Policy.NEVER_LIGHT && policy != Policy.GREEDY_DARK) {
                var scouts = SiegeWatch.scouts(run);
                if (!scouts.isEmpty()) { service.scoutCard(run.getToken(), scouts.keySet().iterator().next().getId()); t.scouted++; }
            }
            if (wantsLight(run, open, policy)) {
                if (!run.isPathfinderUsed() && SiegeWatch.pathfinder(run) != null) t.free++;
                service.lightLantern(run.getToken());
                t.lit++;
            }
            int pick = route(run, open, rnd, policy);
            boolean dark = !run.nodeById(pick).isRevealed();
            if (dark) t.dark++;
            if (run.currentNode() != null && run.currentNode().getRow() == run.nodeById(pick).getRow()) t.sideSteps++;
            SiegeNode node = run.nodeById(pick);
            if (node.getRow() % 8 == 6) { t.hpAtRest[seg] += hp(run); t.restN[seg]++; }
            if (node.getType() == NodeType.BOSS) { t.sealsAtBoss += run.getWatcherSeals(); t.bossTries[seg]++; t.hpAtBoss[seg] += hp(run); }
            if (node.isBattle()) t.fightsByLand[seg]++;
            if (node.getType() == NodeType.ELITE) t.elites++;
            if (node.isSealed()) t.broken++;
            int kills = run.getBossKills();
            service.enterNode(run.getToken(), pick);
            settle(run, rnd, policy, t);
            if (run.getBossKills() > kills) { t.bossWins[Math.min(3, kills)]++; if (run.getBossKills() < 3) t.landReached[run.getBossKills()]++; }
        }
        if (run.getStatus() == RunStatus.WON) t.won++;
        if (low < .6) t.lowInFirst++;
        t.gold += run.getGoldEarnedTotal();
        t.floors += run.floorReached();
        t.unspent += run.getGold();
        for (Combatant c : run.getParty()) { t.levels += c.getLevel(); t.members++; }
        service.abandonRun(run.getToken());
    }

    boolean wantsLight(SiegeRun run, List<Integer> open, Policy policy) {
        if (policy == Policy.NEVER_LIGHT || policy == Policy.GREEDY_DARK) return false;
        boolean hidden = open.stream().anyMatch(i -> !run.nodeById(i).isRevealed());
        boolean free = !run.isPathfinderUsed() && SiegeWatch.pathfinder(run) != null;
        if (!hidden || !(free || run.getOil() > 0) || SiegeWatch.lanternReach(run).isEmpty()) return false;
        return switch (policy) {
            case ALWAYS_LIGHT -> true;
            case LIGHT_WHEN_HURT -> hp(run) < .65;
            // Take the free light, light when hurt, and stop feeding the boss after two seals.
            default -> free || hp(run) < .65 || run.getWatcherSeals() >= 2;
        };
    }

    /** Hurt warbands look for a fire, healthy ones for loot and fights. The bot sees only what a player sees. */
    int route(SiegeRun run, List<Integer> open, Random rnd, Policy policy) {
        double hp = hp(run);
        int best = open.get(0); double top = -99;
        for (int id : open) {
            SiegeNode n = run.nodeById(id);
            double s;
            if (n.isSealed()) s = hp > .7 ? 2.8 : hp > .5 ? .5 : -2;
            // The tray promises a shield in a fight the lantern showed, and a player leans on that.
            else if (n.isRevealed()) s = (n.getType() == NodeType.TABLE ? TABLE == Table.AVOID ? 0 : 6 : worth(n.getType(), hp, run.getGold()))
                    + (n.isLit() && n.isBattle() && SiegeTuning.LANTERN_FIGHT_SHIELD > 0 ? 1 : 0);
            else {
                s = switch (SiegeWatch.Sign.of(n.getType())) {
                    case BLADES -> hp > .75 ? 2.5 : hp > .55 ? .8 : -2;
                    case HEARTH -> hp < .6 ? 3 : 2;
                    default -> 2.1;
                } + (policy == Policy.GREEDY_DARK ? 1.5 : 0)
                        // Paid, and the boss does not see it: the tray says both.
                        + (run.currentNode() != null && run.currentNode().getRow() == n.getRow() ? .8 : 0);
            }
            s += rnd.nextDouble() * 0.5 + lengthPull(run, id, open);
            if (s > top) { top = s; best = id; }
        }
        return best;
    }
    static int stops(SiegeRun run, int id, boolean most) {
        SiegeNode n = run.nodeById(id);
        if (n.getType() == NodeType.BOSS) return 1;
        var all = n.getNext().stream().mapToInt(k -> stops(run, k, most));
        return 1 + (most ? all.max() : all.min()).orElse(0);
    }
    static double lengthPull(SiegeRun run, int id, List<Integer> open) {
        double level = run.getParty().stream().mapToInt(Combatant::getLevel).average().orElse(1);
        boolean quick = switch (ROAD) {
            case ANY -> false;
            case SHORT -> true;
            case LONG -> false;
            case SHORT_WHEN_HURT -> hp0(run) < .6;
            case SHORT_WHEN_STRONG -> level >= new double[] { 2, 3, 5, 5 }[Math.min(3, run.getBossKills())];
        };
        if (ROAD == Road.ANY) return 0;
        return quick ? -20 * stops(run, id, false) : 20 * stops(run, id, true);
    }
    static double hp0(SiegeRun run) {
        double cur = 0, max = 0;
        for (Combatant c : run.getParty()) { cur += Math.max(0, c.getHp()); max += c.getMaxHp(); }
        return max == 0 ? 0 : cur / max;
    }
    static double worth(NodeType type, double hp, int gold) {
        return switch (type) {
            case REST -> hp < .6 ? 5 : hp < .85 ? 2.5 : 1;
            case ELITE -> hp > .8 ? 3 : hp > .6 ? 1 : -3;
            case BATTLE -> hp > .6 ? 2.5 : hp > .4 ? 1 : -1;
            case SMITH, BROKER -> gold >= 40 ? 3 : 1;
            case CARAVAN -> gold >= 45 ? 3 : 1;
            case TREASURE -> 2.6;
            case EVENT -> 2.2;
            default -> 1.5;
        };
    }

    // ---- everything between two steps ----------------------------------------

    void settle(SiegeRun run, Random rnd, Policy policy, Tally t) {
        String tk = run.getToken();
        for (int g = 0; g < 60 && run.getStatus() == RunStatus.ACTIVE; g++) {
            if (run.getBattle() != null) { fight(run, rnd); continue; }
            if (run.getPendingRecruit() != null) { service.recruitAck(tk); continue; }
            if (!run.getPendingAmps().isEmpty()) {
                var opts = (List<?>) run.getPendingAmps().get(0).get("options");
                service.chooseAmp(tk, opts == null || opts.isEmpty() ? "skip" : String.valueOf(((Map<?, ?>) opts.get(rnd.nextInt(opts.size()))).get("id")));
                continue;
            }
            if (!run.getPendingRewards().isEmpty()) { reward(run, rnd); continue; }
            if (!run.getLandBoonOffer().isEmpty()) { service.pickBoon(tk, run.getLandBoonOffer().get(0)); continue; }
            equip(run);
            if (run.isInBroker()) { broker(run); continue; }
            if (run.isInCamp()) { camp(run, policy, t); continue; }
            if (run.isInSmith()) {
                for (CampOption o : new ArrayList<>(run.getSmithOptions())) if (!o.used && run.getGold() >= o.cost + 20) { service.smithChoose(tk, o.id, null); break; }
                service.smithLeave(tk); continue;
            }
            if (run.isInCaravan()) {
                for (CampOption o : new ArrayList<>(run.getCaravanOptions()))
                    if (!o.used && "SHOP_ITEM".equals(o.kind) && run.getGold() >= o.cost) { service.caravanBuy(tk, o.id); break; }
                for (CampOption o : new ArrayList<>(run.getCaravanOptions()))
                    if (!o.used && "SHOP_HEAL".equals(o.kind) && hp(run) < .7 && run.getGold() >= o.cost) service.caravanBuy(tk, o.id);
                if (wantsOil(run, policy)) for (CampOption o : new ArrayList<>(run.getCaravanOptions()))
                    if (!o.used && "SHOP_OIL".equals(o.kind) && run.getGold() >= o.cost) service.caravanBuy(tk, o.id);
                equip(run); service.caravanLeave(tk); continue;
            }
            if (run.isInEvent()) {
                var opts = run.getEventOptions().stream().filter(o -> !String.valueOf(o.kind).contains("AMBUSH")).toList();
                service.eventChoose(tk, (opts.isEmpty() ? run.getEventOptions() : opts).get(rnd.nextInt(Math.max(1, (opts.isEmpty() ? run.getEventOptions() : opts).size()))).id); continue;
            }
            if (run.getTable() != null) { table(run, t); continue; }
            if (run.isInRift()) { service.riftPass(tk); continue; }
            if (run.isInMinigame()) { service.minigameGiveUp(tk); continue; }
            if (run.isInCache()) {
                if (!run.getCacheOptions().isEmpty()) { service.cacheChoose(tk, run.getCacheOptions().get(run.getCacheOptions().size() - 1).id); continue; }
                if (run.getCacheDigs() < 2) service.cacheDig(tk); else service.cacheTake(tk);
                continue;
            }
            return;
        }
    }

    /** Always plays the strongest move on offer. */
    void table(SiegeRun run, Tally t) {
        t.offered[Math.min(2, run.getBossKills())][0]++; t.offered[Math.min(2, run.getBossKills())][1 + run.getTable().offers.size()]++; t.deckAt[Math.min(2, run.getBossKills())] += run.getDeckTemplates().size();
        if (TABLE.ordinal() >= Table.FREE.ordinal() && !run.getTable().offers.isEmpty()) {
            int had = run.getGold();
            boolean safer = TABLE != Table.FREE && SiegeTable.canBuySafer(run) && had >= SiegeTuning.TABLE_SAFER_COST;
            boolean richer = TABLE == Table.PAY && had >= SiegeTable.cost(safer, true);
            service.tableStake(run.getToken(), "t0", safer, richer);
            t.tables++;
            t.tableSpent += had - run.getGold();
            if (run.getHeldCards().isEmpty()) t.tableWon++; else t.tableLost++;
        }
        service.tableLeave(run.getToken());
    }

    void reward(SiegeRun run, Random rnd) {
        List<RewardOption> r = run.getPendingRewards();
        RewardOption pick = r.stream().filter(o -> "RECRUIT".equals(o.kind()) && run.getParty().size() < content.partyMax()).findFirst()
                .orElse(r.stream().filter(o -> "ITEM".equals(o.kind()) && run.getParty().stream().anyMatch(m -> m.getItemId() == null)).findFirst()
                        .orElse(r.stream().filter(o -> "UPGRADE".equals(o.kind())).findFirst().orElse(r.get(0))));
        service.chooseReward(run.getToken(), pick.id());
    }
    void equip(SiegeRun run) {
        for (String item : new ArrayList<>(run.getInventory())) {
            for (Combatant m : run.getParty()) {
                if (m.getItemId() != null) continue;
                try { service.equipItem(run.getToken(), item, m.getId()); break; } catch (IllegalArgumentException ignored) { }
            }
        }
    }
    void broker(SiegeRun run) {
        for (CampOption o : new ArrayList<>(run.getBrokerOptions()))
            if ("BROKER".equals(o.kind) && !o.used && run.getGold() >= o.cost && run.getParty().size() < content.partyMax()) {
                service.brokerHire(run.getToken(), o.id, null);
                if (run.getPendingRecruit() != null) service.recruitAck(run.getToken());
            }
        service.brokerLeave(run.getToken());
    }
    boolean wantsOil(SiegeRun run, Policy policy) {
        return switch (policy) {
            case ALWAYS_LIGHT -> run.getOil() < SiegeTuning.LANTERN_MAX_OIL;
            case MIXED, LIGHT_WHEN_HURT -> run.getOil() < 2;
            default -> false;
        };
    }
    void camp(SiegeRun run, Policy policy, Tally t) {
        String tk = run.getToken();
        for (CampOption o : new ArrayList<>(run.getCampOptions())) if ("REVIVE50".equals(o.kind) && !o.used && run.getGold() >= o.cost) service.campChoose(tk, o.id);
        // A lamp-lover sits up when the warband is nearly whole; a mixed player only when also low on oil.
        boolean trim = policy == Policy.ALWAYS_LIGHT ? hp(run) > .75 : policy == Policy.MIXED && hp(run) > .85 && run.getOil() < 2;
        if (trim) for (CampOption o : new ArrayList<>(run.getCampOptions())) if ("TRIM_LAMP".equals(o.kind) && !o.used) { service.campChoose(tk, o.id); t.trims++; }
        for (CampOption o : new ArrayList<>(run.getCampOptions())) if ("REST".equals(o.kind) && !o.used) service.campChoose(tk, o.id);
        if (wantsOil(run, policy)) for (CampOption o : new ArrayList<>(run.getCampOptions())) if ("SHOP_OIL".equals(o.kind) && !o.used && run.getGold() >= o.cost) { service.campChoose(tk, o.id); t.bought++; }
        for (CampOption o : new ArrayList<>(run.getCampOptions())) if ("SHOP_HEAL".equals(o.kind) && !o.used && hp(run) < .75 && run.getGold() >= o.cost) service.campChoose(tk, o.id);
        for (CampOption o : new ArrayList<>(run.getCampOptions())) if ("SHOP_UPGRADE".equals(o.kind) && !o.used && run.getGold() >= o.cost + 20) service.campChoose(tk, o.id);
        service.campLeave(tk);
    }

    // ---- battle bot: best value per AP, focus the weakest foe --------------------

    @SuppressWarnings("unchecked")
    void fight(SiegeRun run, Random rnd) {
        String tk = run.getToken();
        for (int g = 0; g < 900; g++) {
            SiegeBattle b = run.getBattle();
            if (b == null) return;
            if (b.isOver()) { service.continueRun(tk, null); return; }
            if (b.getPhase() != BattlePhase.PLAYER_INPUT || b.getRoundNumber() > 60) { service.endTurn(tk); if (b.getRoundNumber() > 90) { run.setStatus(RunStatus.LOST); return; } continue; }
            Map<String, Object> battle = (Map<String, Object>) service.state(tk).get("battle");
            Map<String, Object> kn = (Map<String, Object>) battle.get("knight");
            if (Boolean.TRUE.equals(kn.get("ultReady"))) { service.knightUltimate(tk); continue; }
            var foes = b.living(Side.ENEMY); var allies = b.living(Side.PLAYER).stream().filter(c -> !c.isKnight()).toList();
            Combatant foe = foes.stream().min(Comparator.comparingInt(c -> c.getHp() + c.getShield())).orElse(null);
            Combatant hurt = allies.stream().min(Comparator.comparingDouble(c -> c.getHp() / (double) c.getMaxHp())).orElse(null);
            String best = null, target = null; double top = 0.01;
            for (Map<String, Object> h : (List<Map<String, Object>>) battle.get("hand")) {
                if (!Boolean.TRUE.equals(h.get("playable"))) continue;
                int v = ((Number) h.get("value")).intValue(); double cost = Math.max(.6, ((Number) h.get("actionCost")).doubleValue());
                String tgt = String.valueOf(h.get("target"));
                int n = tgt.equals("ALL_ENEMIES") ? foes.size() : tgt.equals("ALLY_ALL") ? allies.size() : 1;
                double s = switch (String.valueOf(h.get("effect"))) {
                    case "DAMAGE" -> v * n / cost;
                    case "EXECUTE" -> 25 / cost;
                    case "EVOLVE" -> 20;
                    case "HEAL", "MAX_HP_BOOST" -> hurt != null && hurt.getHp() < hurt.getMaxHp() * .7 ? 1.1 * v * n / cost : .02;
                    case "SHIELD" -> .75 * v * n / cost;
                    case "STUN" -> 7 / cost;
                    case "BUFF_ATK" -> 2.0 * v * n / cost;
                    case "DRAW", "GAIN_AP" -> 9;
                    case "SWAP" -> .0;
                    default -> 1.0;
                };
                if (s > top) { top = s; best = String.valueOf(h.get("instanceId")); target = tgt.startsWith("ENEMY") ? (foe == null ? null : foe.getId()) : tgt.startsWith("ALLY") ? (hurt == null ? null : hurt.getId()) : null; }
            }
            if (best == null) { service.endTurn(tk); continue; }
            Map<String, Object> res = service.playCard(tk, best, target);
            if (res.get("error") != null) service.endTurn(tk);
        }
        run.setStatus(RunStatus.LOST);
    }
}
