package com.sieglings.campaign;

import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.BattleAbilityOption;
import com.sieglings.model.Card;
import com.sieglings.model.CardInstance;
import com.sieglings.model.GameState;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.Phase;
import com.sieglings.model.enums.Rarity;
import com.sieglings.model.enums.TargetType;
import com.sieglings.service.CardDefinitionService;
import com.sieglings.service.GameService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Balance harness for the four Act 1 Legendary (Sigil) fights, not a regression test: it plays each Legendary many
 * times with parties of 1..5 and prints win rates and turns. Off by default because it takes minutes. Run with
 * {@code ./mvnw -q test -Dtest=SigilBalanceSimTest -Dsigil.sim=true [-Dsigil.trials=40] [-Dsigil.level=4] [-Dsigil.monLevel=1]}.
 *
 * The player is a simple bot: it keeps its opening hand, places any Siegeling it can, tries each Strategy once a
 * turn, and in battle uses the move the enemy AI would pick, aimed at the weakest foe. A human who plans links,
 * Deceptions and items does better, so read the numbers as a floor for an ordinary player.
 */
@SpringBootTest
@EnabledIfSystemProperty(named = "sigil.sim", matches = "true")
class SigilBalanceSimTest {

    private static final List<String> CORE_LANDS = List.of("fire", "earth", "ice", "wind");
    private static final Set<Element> CORE_ELEMENTS = Set.of(Element.FIRE, Element.EARTH, Element.ICE, Element.WIND);

    @Autowired CampaignService campaign;
    @Autowired GameService gameService;
    @Autowired CardDefinitionService cardDefs;
    @MockBean CampaignRunStore store;

    @Test
    void sigilFightsByPartySize() throws Exception {
        int trials = Integer.getInteger("sigil.trials", 40);
        int level = Integer.getInteger("sigil.level", 4);
        int maxParty = Integer.getInteger("sigil.maxParty", CampaignRun.ARENA_PARTY_MAX);
        long seed = Long.getLong("sigil.seed", 20261211L);
        Random rng = new Random(seed);
        // Tuning knobs: comma lists for parties 1..5 override the shipped tables for this run only.
        override("sigil.escorts", CampaignContent.LEGENDARY_ESCORTS_BY_PARTY);
        override("sigil.ward", CampaignContent.LEGENDARY_WARD_BY_PARTY);
        override("sigil.escortWard", CampaignContent.LEGENDARY_ESCORT_WARD_BY_PARTY);

        List<String> pool = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (!(card instanceof SieglingCard s) || !CORE_ELEMENTS.contains(s.getElement())) continue;
            if (s.getEvolvesFromId() != null && !s.getEvolvesFromId().isBlank()) continue;
            if (s.getRarity() != Rarity.COMMON && s.getRarity() != Rarity.UNCOMMON) continue;
            pool.add(s.getId());
        }

        StringBuilder out = new StringBuilder();
        out.append(String.format("Sigil fights, %d tries per cell, Squire level %d, seed %d%n", trials, level, seed));
        out.append(String.format("escorts %s, Legendary ward %s, escort ward %s%n",
                java.util.Arrays.toString(CampaignContent.LEGENDARY_ESCORTS_BY_PARTY),
                java.util.Arrays.toString(CampaignContent.LEGENDARY_WARD_BY_PARTY),
                java.util.Arrays.toString(CampaignContent.LEGENDARY_ESCORT_WARD_BY_PARTY)));
        out.append(String.format("%-14s %-6s %-8s %-10s %-10s%n", "Legendary", "Party", "Win %", "Avg turns", "Foe HP"));
        int[] winsBySize = new int[maxParty + 1];
        for (String landId : CORE_LANDS) {
            for (int n = 1; n <= maxParty; n++) {
                int wins = 0, winTurns = 0, foeHp = 0;
                for (int t = 0; t < trials; t++) {
                    Result r = playOnce(landId, n, level, pool, rng);
                    if (r.won) { wins++; winTurns += r.turns; }
                    foeHp = r.foeHp;
                }
                winsBySize[n] += wins;
                out.append(String.format("%-14s %-6d %-8s %-10s %-10d%n", landId, n,
                        Math.round(100.0 * wins / trials) + "%",
                        wins == 0 ? "-" : String.format("%.1f", (double) winTurns / wins), foeHp));
            }
        }
        out.append("All four:\n");
        for (int n = 1; n <= maxParty; n++) {
            out.append(String.format("  party %d: %d%%%n", n, Math.round(100.0 * winsBySize[n] / (trials * CORE_LANDS.size()))));
        }
        System.out.println(out);
        Files.createDirectories(Path.of("target"));
        Files.writeString(Path.of("target", "sigil-sim.txt"), out.toString());
    }

    private static void override(String property, int[] table) {
        String raw = System.getProperty(property);
        if (raw == null || raw.isBlank()) return;
        String[] parts = raw.split(",");
        for (int i = 0; i < parts.length && i + 1 < table.length; i++) table[i + 1] = Integer.parseInt(parts[i].trim());
    }

    private record Result(boolean won, int turns, int foeHp) {}

    private Result playOnce(String landId, int n, int level, List<String> pool, Random rng) {
        String starter = System.getProperty("sigil.starter",
                CampaignContent.STARTERS.get(rng.nextInt(CampaignContent.STARTERS.size())).cardId());
        CampaignRun run = campaign.start(null, starter, "Sim Squire");
        campaign.debugGrant(run.token, "legendaries");
        run.level = level;
        List<String> party = new ArrayList<>();
        party.add(starter);
        List<String> shuffled = new ArrayList<>(pool);
        Collections.shuffle(shuffled, rng);
        for (String id : shuffled) {
            if (party.size() >= n) break;
            if (!party.contains(id)) party.add(id);
        }
        for (String id : party) if (!run.roster.contains(id)) run.roster.add(id);
        int monLevel = Integer.getInteger("sigil.monLevel", 1);
        for (String id : party) run.siegelingXp.put(id, CampaignLevels.xpAt(monLevel));
        run.area = landId;
        run.currentLandId = landId;
        run.interior = null;
        run.phase = CampaignRun.Phase.LAND;
        arrange(run, party, rng);
        String token = campaign.startArena(run.token, "legendary", null, null, null);
        GameState state = gameService.getSoloGame(token);
        int foeHp = state.getEnemy().getHealth();
        if (Boolean.getBoolean("sigil.showFoes") && n == 1) {
            StringBuilder foes = new StringBuilder(landId + " foes:");
            for (CardInstance u : state.getBoardSieglings(false)) foes.append(' ').append(u.getName()).append('(')
                    .append(u.getCurrentHealth()).append("hp,spd ").append(u.getCurrentSpeed()).append(')');
            System.out.println(foes);
        }
        play(state);
        if (Boolean.getBoolean("sigil.dumpLog")) {
            System.out.println("=== LOG " + landId + " party " + party);
            for (Object line : state.getGameLog()) System.out.println("  " + line);
        }
        boolean won = state.isGameOver() && state.getPlayer().getName().equals(state.getWinner());
        return new Result(won, state.getTurnNumber(), foeHp);
    }

    /**
     * Lays the party out the way a player does on the ArenaTeam board, which draws the notch links: tries a few
     * arrangements and keeps the one that fields the most Siegelings with the most opening energy.
     */
    private void arrange(CampaignRun run, List<String> party, Random rng) {
        int tries = Integer.getInteger("sigil.arrangeTries", 24);
        Map<String, Integer> best = null;
        int bestScore = Integer.MIN_VALUE;
        for (int i = 0; i < tries; i++) {
            List<Integer> cells = new ArrayList<>(List.of(0, 1, 2, 3, 4, 5, 6, 7, 8));
            Collections.shuffle(cells, rng);
            Map<String, Integer> layout = new LinkedHashMap<>();
            for (int k = 0; k < party.size(); k++) layout.put(party.get(k), cells.get(k));
            if (i == 0) layout.clear(); // The default layout is always one of the candidates.
            campaign.setPreset(run.token, party, layout);
            String token = campaign.startArena(run.token, "legendary", null, null, null);
            GameState state = gameService.getSoloGame(token);
            int score = state.getBoardSieglings(true).size() * 100 + state.getPlayer().sumPooledEnergy();
            campaign.retreatArena(run.token);
            run.phase = CampaignRun.Phase.LAND;
            if (score > bestScore) { bestScore = score; best = new LinkedHashMap<>(run.presetCells); }
        }
        campaign.setPreset(run.token, party, best);
    }

    private void play(GameState state) {
        for (int step = 0; step < 4000 && !state.isGameOver(); step++) {
            Phase phase = state.getCurrentPhase();
            if (state.getTurnNumber() > 30) return; // A stalemate counts as a loss.
            if (phase == Phase.MULLIGAN) {
                if (state.isMulliganPending(true)) gameService.resolveOpeningMulligan(state, true, List.of());
                else return;
            } else if (phase == Phase.DRAW && state.isPlayerTurn()) {
                gameService.draw(state, true);
            } else if (phase == Phase.SETUP && state.isPlayerTurn()) {
                discardToLimit(state);
                setup(state);
                // A Strategy that draws can overfill the hand again.
                discardToLimit(state);
                gameService.endTurn(state, true);
            } else if (phase == Phase.BATTLE) {
                CardInstance pending = gameService.getPendingBattleAttacker(state);
                if (pending != null && pending.isOwner()) act(state, pending);
                else gameService.executeBattle(state);
            } else {
                return;
            }
        }
    }

    private void discardToLimit(GameState state) {
        int owed = state.getPendingDiscards(true);
        if (owed > 0) gameService.discardToHandLimit(state, true, java.util.stream.IntStream.range(0, owed).boxed().toList());
    }

    private void setup(GameState state) {
        for (Card card : new ArrayList<>(state.getPlayer().getHand())) {
            if (!(card instanceof SieglingCard)) continue;
            List<int[]> legal = gameService.getLegalPlacements(state, true);
            if (legal.isEmpty()) break;
            int[] cell = legal.get(0);
            try { gameService.placeSiegling(state, true, card.getId(), cell[0], cell[1]); } catch (RuntimeException ignored) { }
        }
        for (Card card : new ArrayList<>(state.getPlayer().getHand())) {
            if (card instanceof SieglingCard || state.isGameOver()) continue;
            CardInstance target = weakest(state.getBoardSieglings(false));
            try {
                gameService.castSpell(state, true, card.getId(),
                        target == null ? -1 : target.getBoardRow(), target == null ? -1 : target.getBoardCol());
            } catch (RuntimeException ignored) { }
        }
    }

    private void act(GameState state, CardInstance attacker) {
        List<BattleAbilityOption> affordable = gameService.getPendingBattleAbilities(state).stream()
                .filter(BattleAbilityOption::isAffordable).toList();
        // A player doesn't fire a row attack at an empty row (the enemy AI does; see the PR notes).
        List<BattleAbilityOption> options = affordable.stream().filter(o -> hasTargets(state, o)).toList();
        if (options.isEmpty()) options = affordable;
        if (options.isEmpty()) {
            gameService.submitBattleAction(state, true, 0, -1, -1);
            return;
        }
        List<BattleAbilityOption> pickFrom = options;
        if (attacker.getCurrentHealth() >= attacker.getEffectiveMaxHealth()) {
            List<BattleAbilityOption> damaging = options.stream().filter(o -> damages(o.getAbility().getEffectType())).toList();
            if (!damaging.isEmpty()) pickFrom = damaging;
        }
        BattleAbilityOption choice = pickFrom.stream()
                .max(Comparator.comparingInt(o -> o.getRequiredEnergy() * 10 + o.getAbility().getEffectValue()))
                .orElse(options.get(0));
        int row = -1, col = -1;
        if (choice.getTargetType() == TargetType.SINGLE_ENEMY) {
            CardInstance target = weakest(state.getBoardSieglings(false));
            if (target != null) { row = target.getBoardRow(); col = target.getBoardCol(); }
        }
        gameService.submitBattleAction(state, true, choice.getIndex(), row, col);
    }

    private static boolean hasTargets(GameState state, BattleAbilityOption option) {
        TargetType type = option.getTargetType();
        com.sieglings.model.enums.Row row = option.getAbility().getTargetRow();
        if ((type == TargetType.ROW_ENEMIES || type == TargetType.SPREAD_ROW) && row != null) {
            return state.getBoardSieglings(false).stream().anyMatch(u -> u.isAlive() && u.getBoardRow() == row.getIndex());
        }
        return true;
    }

    private static boolean damages(String effectType) {
        return AbilityEffectKeys.DAMAGE.equals(effectType) || AbilityEffectKeys.CHAIN_DAMAGE.equals(effectType)
                || AbilityEffectKeys.DRAIN.equals(effectType) || AbilityEffectKeys.PLAYER_DAMAGE.equals(effectType);
    }

    private static CardInstance weakest(List<CardInstance> units) {
        return units.stream().filter(u -> u != null && u.isAlive())
                .min(Comparator.comparingInt(CardInstance::getCurrentHealth)).orElse(null);
    }
}
