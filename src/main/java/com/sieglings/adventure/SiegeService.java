package com.sieglings.adventure;

import com.sieglings.model.Card;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.TrainerCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.SieglingSize;
import com.sieglings.persistence.entity.AccountUser;
import com.sieglings.persistence.entity.PlayerProgressionEntity;
import com.sieglings.persistence.firestore.PlayerProgressionStore;
import com.sieglings.service.AccountService;
import com.sieglings.service.CardEditorAuthService;
import com.sieglings.service.DailyMissionService;
import com.sieglings.service.PlayerProgressionService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Session + orchestration layer for the Siege roguelike: creates runs, resolves
 * map nodes, drives battles through {@link SiegeCombatEngine}, and serializes
 * run/battle state to plain maps for the JSON API. Runs are held in memory and
 * scoped to an opaque token (mirrors the base solo-game pattern).
 */
@Service
public class SiegeService {

    private static final Duration RUN_TTL = Duration.ofHours(6);

    /**
     * Suffix marking a move a level-up amplified. Distinct from the reward
     * upgrade's " +" so a card's history reads at a glance: stars are levels,
     * pluses are spoils.
     */
    private static final String AMP_MARK = " \u2605";

    @Autowired
    private SiegeContentService content;

    /** Live shared ability-effect settings from the dashboard; optional in tests. */
    @Autowired(required = false)
    private SiegeEffectTuningService effectTuning;

    @Autowired
    private SiegeCombatEngine engine;

    @Autowired
    private SiegeCheckpointStore checkpoints;

    @Autowired
    private SiegeVeteranStore veterans;

    @Autowired(required = false)
    private AccountService accountService;

    @Autowired(required = false)
    private PlayerProgressionService progressionService;

    @Autowired(required = false)
    private PlayerProgressionStore progressionStore;

    @Autowired(required = false)
    private DailyMissionService dailyMissionService;

    @Autowired(required = false)
    private CardEditorAuthService editorAuth;

    @Autowired(required = false)
    private com.sieglings.persistence.firestore.MatchReviewStore matchReviewStore;

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(SiegeService.class);

    private final Map<String, Session> runs = new ConcurrentHashMap<>();
    private final SecureRandom tokenRandom = new SecureRandom();
    private final Random sharedRng = new Random();

    /**
     * The random source for one roll in this run. Ordinary runs share one
     * generator; a seeded run gets a fresh generator per draw, keyed by its seed
     * and a checkpointed draw counter, so the stream survives a server restart
     * and two players on the same seed see the same rolls for the same choices.
     */
    /** What the Land rolls are keyed on: the seed for a seeded run, else its token. */
    private static String runKey(SiegeRun run) {
        return run.getSeed() != null ? "seed:" + run.getSeed() : run.getToken();
    }

    private Random rng(SiegeRun run) {
        if (run == null || run.getSeed() == null) return sharedRng;
        return new Random(run.getSeed() * 0x9E3779B97F4A7C15L + run.nextRngStep());
    }

    private static final class Session {
        final SiegeRun run;
        volatile Instant lastSeen;
        Session(SiegeRun run) { this.run = run; this.lastSeen = Instant.now(); }
    }

    // ---- Roster for team select ----------------------------------------

    Map<String, Object> roster(String authorizationHeader) {
        AccountUser user = resolveUser(authorizationHeader);
        PlayerProgressionEntity progression = null;
        if (user != null) {
            try {
                progression = loadProgression(user);
            } catch (Exception ignored) {
                // Still return Siegelings when progression lookup fails (e.g. local Firestore).
            }
        }
        Map<String, Object> resp = new LinkedHashMap<>();
        List<Map<String, Object>> siegelings = new ArrayList<>();
        boolean startersConfigured = content.expeditionStartersConfigured();
        java.util.Set<String> evolvesFrom = content.idsWithEvolutionAvailable();
        for (SieglingCard s : content.selectableSieglings()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.getId());
            m.put("name", s.getName());
            m.put("element", s.getElement().name());
            m.put("rarity", s.getRarity().name());
            m.put("hp", 18 + s.getHealth() * 4);
            m.put("speed", Math.max(4, s.getSpeed()));
            m.put("moveCount", content.moveCount(s));
            m.put("artUrl", s.getCardArtUrl());
            m.put("evolves", evolvesFrom.contains(s.getId()));
            // Catalog starters plus anything this account found on an expedition.
            boolean selectable = isSieglingSelectable(s, startersConfigured, progression);
            m.put("expeditionStarter", selectable);
            // Water/Electric are bought, not found: the card has to be in the
            // collection before the Siegecoin unlock is even offered, and a guest
            // has no collection to buy against.
            boolean purchase = content.isSiegePurchaseSiegling(s);
            boolean ownsCard = progressionService != null
                    && progressionService.ownsCard(progression, s.getId());
            m.put("purchaseOnly", purchase);
            m.put("owned", ownsCard);
            m.put("unlockCost", content.siegeUnlockCost(s));
            m.put("canUnlock", purchase && !selectable && user != null && progression != null && ownsCard);
            m.put("lockReason", selectable ? null : sieglingLockReason(purchase, user, ownsCard));
            m.put("moves", serializeSpecs(content.moveSpecs(s)));
            siegelings.add(m);
        }
        List<Map<String, Object>> knights = new ArrayList<>();
        for (TrainerCard k : content.selectableKnights()) {
            AbilitySpec active = content.knightActiveSpec(k);
            boolean starter = isFreeKnight(k, user);
            boolean owned = progression != null && progression.getTrainerLevels().containsKey(normalizeKnightId(k.getId()));
            boolean unlocked = starter || (progression != null && progressionService != null
                    && progressionService.isSiegeKnightUnlocked(progression, k.getId()));
            int unlockCost = content.siegeUnlockCost(k);
            boolean canUnlock = user != null && progression != null && progressionService != null
                    && !starter && !unlocked && owned;
            boolean knightSelectable = starter || unlocked;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", k.getId());
            m.put("name", k.getName());
            m.put("element", k.getElement().name());
            m.put("activeName", k.getActiveAbility() == null ? "Rally" : k.getActiveAbility().getName());
            m.put("activeDesc", active.description());
            m.put("active", serializeSpec(active));
            KnightPassive passive = content.knightPassiveKind(k);
            // Collection level crosses over: the selection card shows the same
            // level/XP the binder does, and the passive/Ultimate text quoted here
            // is the scaled value the run will actually lead with.
            int accountLevel = knightAccountLevel(progression, k.getId());
            m.put("passive", content.knightPassiveDescription(k, accountLevel));
            m.put("passiveKind", passive.name());
            m.put("passiveName", content.knightPassiveName(passive));
            m.put("passiveValue", content.knightPassiveValue(passive, accountLevel, k.getRarity()));
            m.put("level", accountLevel);
            m.put("maxLevel", PlayerProgressionService.TRAINER_MAX_LEVEL);
            m.put("xp", knightAccountPoints(progression, k.getId()));
            m.put("xpForNext", progressionService == null ? 0
                    : progressionService.pointsForNextLevel(accountLevel));
            m.put("rarity", k.getRarity() == null ? null : k.getRarity().name());
            m.put("ultimateName", content.knightUltimateName(passive));
            m.put("ultimateDesc", content.knightUltimateDescription(passive, accountLevel, k.getRarity(), 1));
            // Marshal knights assemble a bigger warband, so the size is per-knight.
            m.put("startingParty", content.startingPartySize(k));
            m.put("expeditionStarter", starter);
            m.put("owned", owned);
            m.put("siegeUnlocked", unlocked);
            m.put("selectable", knightSelectable);
            m.put("unlockCost", unlockCost);
            m.put("canUnlock", canUnlock);
            putKnightCardArt(m, k);
            // Card description doubles as the spine's flavor line on team select.
            if (k.getDescription() != null && !k.getDescription().isBlank()) m.put("flavor", k.getDescription().trim());
            knights.add(m);
        }
        resp.put("siegelings", List.copyOf(siegelings));
        resp.put("knights", knights);
        resp.put("partySize", content.partySize());
        resp.put("partyMax", content.partyMax());
        resp.put("loggedIn", user != null);
        resp.put("accountReady", user == null || progression != null);
        resp.put("accountName", user == null ? null : user.getDisplayName());
        resp.put("gold", progression == null ? 0 : progression.getGold());
        // Battlegrounds gate: `veterans` is a FLAT list of banked veteran Siegelings
        // (the ">=3 veteran Siegelings" gate the client counts), `veteranTeams` the
        // full team snapshots Phase 3 rebuilds a playable squad from.
        List<Map<String, Object>> veteranTeams = listVeteranTeams(user);
        resp.put("veterans", SiegeVeteranStore.flattenVeterans(veteranTeams));
        resp.put("veteranTeams", veteranTeams);
        // Battlegrounds economy + progression for the lobby.
        int clearedTier = progression == null ? 0 : progression.getBattlegroundsTier();
        resp.put("warmarks", progression == null ? 0 : progression.getWarmarks());
        resp.put("battlegroundsTier", clearedTier);
        resp.put("battlegroundsMaxTier", SiegeTuning.BG_MAX_TIER);
        resp.put("battlegroundsUnlockedTier", Math.min(SiegeTuning.BG_MAX_TIER, clearedTier + 1));
        resp.put("battlegroundsUnlocks", progression == null ? new ArrayList<>() : progression.getBattlegroundsUnlocks());
        // Endless records for the mode card.
        resp.put("endlessBestScore", progression == null ? 0 : progression.getEndlessBestScore());
        resp.put("endlessBestFloor", progression == null ? 0 : progression.getEndlessBestFloor());
        return resp;
    }

    /**
     * The knight's dashboard card art, so team select can print the Siege
     * abilities on the knight's own card instead of a text-only tile. Mode and
     * crop travel with it because OVERLAY art is a bare illustration that sits
     * behind the shared template, while FULL_CARD art already is the frame.
     */
    private static void putKnightCardArt(Map<String, Object> m, TrainerCard k) {
        String url = k.getCardArtUrl();
        if (url == null || url.isBlank()) return;
        m.put("artUrl", url.trim());
        String mode = k.getCardArtMode();
        // REPLACE/blank means "no knight-shaped art": the client keeps the template.
        m.put("artMode", mode == null ? "" : mode.trim().toUpperCase(java.util.Locale.ROOT));
        if (k.getCardArtScale() != null) m.put("artScale", k.getCardArtScale());
        if (k.getCardArtOffsetXPct() != null) m.put("artOffsetXPct", k.getCardArtOffsetXPct());
        if (k.getCardArtOffsetYPct() != null) m.put("artOffsetYPct", k.getCardArtOffsetYPct());
        if (k.getCardArtOffsetX() != null) m.put("artOffsetX", k.getCardArtOffsetX());
        if (k.getCardArtOffsetY() != null) m.put("artOffsetY", k.getCardArtOffsetY());
        if (k.getCardArtRotation() != null) m.put("artRotation", k.getCardArtRotation());
        if (k.getCardTemplate() != null) m.put("cardTemplate", k.getCardTemplate());
    }

    /** The authenticated user's banked veteran teams (newest first); empty for guests. */
    private List<Map<String, Object>> listVeteranTeams(AccountUser user) {
        if (user == null || user.getId() == null) return new ArrayList<>();
        try {
            return veterans.listTeams(user.getId());
        } catch (Exception ignored) {
            return new ArrayList<>();
        }
    }

    /** Roster of banked veteran teams for the authenticated user (empty for guests). */
    Map<String, Object> veterans(String authorizationHeader) {
        List<Map<String, Object>> teams = listVeteranTeams(resolveUser(authorizationHeader));
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("veterans", SiegeVeteranStore.flattenVeterans(teams));
        resp.put("veteranTeams", teams);
        return resp;
    }

    // ---- Warmarks shop (Battlegrounds-only currency store) ----------------

    /** One purchasable Warmarks-shop entry (a cosmetic/utility unlock recorded as an owned flag). */
    record ShopItem(String id, String name, String icon, String desc, int cost) {}

    /** The Battlegrounds Warmarks shop catalog (owned as flags on the player's progression). */
    static final List<ShopItem> BG_SHOP = List.of(
            new ShopItem("frame_warlord", "Warlord Card Frame", "🖼️", "A battle-scarred frame for your cards.", 120),
            new ShopItem("frame_ember", "Ember Card Frame", "🔥", "A molten frame won only in the Battlegrounds.", 120),
            new ShopItem("loading_siegefront", "Siegefront Loading Art", "🌄", "An exclusive loading screen backdrop.", 150),
            new ShopItem("sigil_veteran", "Veteran's Sigil", "🎖️", "A unique carry sigil: +HP to its bearer next run.", 200),
            new ShopItem("title_warbringer", "Title: Warbringer", "🏷️", "A profile title earned in the Battlegrounds.", 90));

    private static ShopItem shopItem(String id) {
        for (ShopItem it : BG_SHOP) if (it.id().equals(id)) return it;
        return null;
    }

    /** The Warmarks shop catalog with the signed-in player's balance and owned unlocks. */
    Map<String, Object> battlegroundsShop(String authorizationHeader) {
        AccountUser user = resolveUser(authorizationHeader);
        int warmarks = 0;
        List<String> owned = new ArrayList<>();
        if (user != null && progressionService != null) {
            try {
                PlayerProgressionEntity p = progressionService.getOrCreate(user);
                warmarks = p.getWarmarks();
                owned = p.getBattlegroundsUnlocks();
            } catch (Exception ignored) { /* guest view */ }
        }
        List<Map<String, Object>> items = new ArrayList<>();
        for (ShopItem it : BG_SHOP) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", it.id());
            m.put("name", it.name());
            m.put("icon", it.icon());
            m.put("desc", it.desc());
            m.put("cost", it.cost());
            m.put("owned", owned.contains(it.id()));
            items.add(m);
        }
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("warmarks", warmarks);
        resp.put("items", items);
        resp.put("loggedIn", user != null);
        return resp;
    }

    /** Spends Warmarks on a shop item after server-side balance + ownership checks. */
    Map<String, Object> buyBattlegroundsItem(String authorizationHeader, String itemId) {
        AccountUser user = resolveUser(authorizationHeader);
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("Sign in to spend Warmarks.");
        }
        ShopItem item = shopItem(itemId);
        if (item == null) throw new IllegalArgumentException("That item is not in the Warmarks shop.");
        if (progressionService == null || progressionStore == null) {
            throw new IllegalArgumentException("The shop is unavailable right now.");
        }
        PlayerProgressionEntity p = progressionService.getOrCreate(user);
        if (p.getBattlegroundsUnlocks().contains(item.id())) {
            throw new IllegalArgumentException("You already own " + item.name() + ".");
        }
        if (p.getWarmarks() < item.cost()) {
            throw new IllegalArgumentException("Not enough Warmarks — " + item.name() + " costs " + item.cost() + ".");
        }
        p.setWarmarks(p.getWarmarks() - item.cost());
        List<String> owned = new ArrayList<>(p.getBattlegroundsUnlocks());
        owned.add(item.id());
        p.setBattlegroundsUnlocks(owned);
        p.setUpdatedAt(Instant.now());
        progressionStore.save(p);
        return battlegroundsShop(authorizationHeader);
    }

    /**
     * Battlegrounds standings. A global cross-user ranking needs a dedicated
     * aggregate store (seam left for later); for now this returns the signed-in
     * player's own best tier + Warmarks and the tier ladder so the UI can show
     * personal progress against the five tiers.
     */
    Map<String, Object> battlegroundsLeaderboard(String authorizationHeader) {
        AccountUser user = resolveUser(authorizationHeader);
        Map<String, Object> resp = new LinkedHashMap<>();
        int clearedTier = 0;
        int warmarks = 0;
        if (user != null && progressionService != null) {
            try {
                PlayerProgressionEntity p = progressionService.getOrCreate(user);
                clearedTier = p.getBattlegroundsTier();
                warmarks = p.getWarmarks();
            } catch (Exception ignored) { /* guest */ }
        }
        Map<String, Object> you = new LinkedHashMap<>();
        you.put("clearedTier", clearedTier);
        you.put("warmarks", warmarks);
        resp.put("you", you);
        resp.put("maxTier", SiegeTuning.BG_MAX_TIER);
        resp.put("loggedIn", user != null);
        return resp;
    }

    Map<String, Object> unlockKnight(String authorizationHeader, String knightId) {
        AccountUser user = requireUser(authorizationHeader);
        if (progressionService == null || progressionStore == null) {
            throw new IllegalStateException("SiegeKnight unlocks are unavailable right now.");
        }
        TrainerCard knight = content.findKnight(knightId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown SiegeKnight."));
        if (isFreeKnight(knight, user)) {
            throw new IllegalArgumentException(knight.getName() + " is already available for expeditions.");
        }
        PlayerProgressionEntity progression = loadProgression(user);
        if (progressionService.isSiegeKnightUnlocked(progression, knight.getId())) {
            throw new IllegalArgumentException(knight.getName() + " is already unlocked for expeditions.");
        }
        int cost = content.siegeUnlockCost(knight);
        if (progression.getGold() < cost) {
            throw new IllegalArgumentException("Need " + cost + " Siegecoins to unlock " + knight.getName() + ".");
        }
        progressionService.unlockSiegeKnight(progression, knight.getId());
        progression.setGold(progression.getGold() - cost);
        progression.setUpdatedAt(Instant.now());
        progressionStore.save(progression);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("knightId", knight.getId());
        out.put("gold", progression.getGold());
        out.putAll(roster(authorizationHeader));
        return out;
    }

    /**
     * Buys a Water/Electric Siegeling as a permanent expedition starter. Same shape
     * as {@link #unlockKnight}: sign-in required, the card must already be in the
     * collection, and the Siegecoins come out here.
     */
    Map<String, Object> unlockSiegling(String authorizationHeader, String sieglingId) {
        AccountUser user = requireUser(authorizationHeader);
        if (progressionService == null || progressionStore == null) {
            throw new IllegalStateException("Siegeling unlocks are unavailable right now.");
        }
        SieglingCard siegling = content.findSiegling(sieglingId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown Siegeling."));
        if (!content.isSiegePurchaseSiegling(siegling)) {
            throw new IllegalArgumentException(siegling.getName() + " is not sold for expeditions.");
        }
        PlayerProgressionEntity progression = loadProgression(user);
        if (progressionService.isSiegeSieglingUnlocked(progression, siegling.getId())) {
            throw new IllegalArgumentException(siegling.getName() + " is already unlocked for expeditions.");
        }
        int cost = content.siegeUnlockCost(siegling);
        if (progression.getGold() < cost) {
            throw new IllegalArgumentException("Need " + cost + " Siegecoins to unlock " + siegling.getName() + ".");
        }
        // Throws when the card is not in the collection, before any coins move.
        progressionService.unlockSiegeSiegling(progression, siegling.getId());
        progression.setGold(progression.getGold() - cost);
        progression.setUpdatedAt(Instant.now());
        progressionStore.save(progression);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("sieglingId", siegling.getId());
        out.put("gold", progression.getGold());
        out.putAll(roster(authorizationHeader));
        return out;
    }

    private AccountUser resolveUser(String authorizationHeader) {
        if (accountService == null) {
            return null;
        }
        try {
            return accountService.findUser(authorizationHeader);
        } catch (Exception ignored) {
            return null;
        }
    }

    private AccountUser requireUser(String authorizationHeader) {
        AccountUser user = resolveUser(authorizationHeader);
        if (user == null) {
            throw new IllegalArgumentException("Sign in to unlock SiegeKnights for expeditions.");
        }
        return user;
    }

    /**
     * Records a Siegeling this run has met. Banked as a permanent starter unlock
     * when the run ends (see {@link #bankSieglingDiscoveries}); nothing is
     * granted mid-run, so a run that is abandoned or lost keeps its finds unbanked.
     */
    private void noteDiscovery(SiegeRun run, String cardId) {
        if (run != null && cardId != null && !cardId.isBlank()) {
            run.getDiscoveredSieglingIds().add(cardId);
        }
    }

    /**
     * Turns this run's discoveries into permanent starter unlocks. Finding any
     * form earns its whole line, so each id is resolved to its stage-1 base —
     * that is the card warband select can actually offer — and the found form is
     * banked alongside it so the collection reflects what was actually met.
     *
     * @return display names of the Siegelings newly unlocked, for the run summary
     */
    private boolean isPurchaseSieglingId(String cardId) {
        return content.findAnySiegling(cardId).map(content::isSiegePurchaseSiegling).orElse(false);
    }

    private List<String> bankSieglingDiscoveries(PlayerProgressionEntity progression, SiegeRun run) {
        if (progression == null || progressionService == null || run.getDiscoveredSieglingIds().isEmpty()) {
            return List.of();
        }
        java.util.LinkedHashSet<String> ids = new java.util.LinkedHashSet<>();
        for (String found : run.getDiscoveredSieglingIds()) {
            String base = content.baseFormId(found);
            // Purchase elements are sold, so meeting one on the path must not bank
            // it as a free starter — it still fights for the rest of this run.
            if (base != null && !base.isBlank() && !isPurchaseSieglingId(base)) ids.add(base);
            if (!isPurchaseSieglingId(found)) ids.add(found);
        }
        // Unlocks are stored normalized (lower-case), so resolve display names
        // from the ids we passed in rather than from what comes back.
        Map<String, String> pickableNames = new LinkedHashMap<>();
        for (String id : ids) {
            content.findSiegling(id).ifPresent(s ->
                    pickableNames.put(id.toLowerCase(java.util.Locale.ROOT), s.getName()));
        }
        List<String> names = new ArrayList<>();
        for (String id : progressionService.unlockSiegeSieglings(progression, ids)) {
            // Only stage-1 bases become pickable, so they are the only unlock
            // worth announcing; an evolution is banked quietly.
            String name = pickableNames.get(id);
            if (name != null) names.add(name);
        }
        return names;
    }

    private PlayerProgressionEntity loadProgression(AccountUser user) {
        if (progressionService == null || user == null) {
            return null;
        }
        return progressionService.getOrCreate(user);
    }

    /**
     * Warband-select and {@link #newRun} must share this gate. Roster already
     * treated an account unlock as a starter; starting the run used to consult
     * only the catalog flag, so a Siegeling found on a prior expedition showed
     * as pickable and then 400'd.
     */
    private boolean isSieglingSelectable(SieglingCard s, boolean startersConfigured,
                                         PlayerProgressionEntity progression) {
        boolean unlocked = progression != null && progressionService != null
                && progressionService.isSiegeSieglingUnlocked(progression, s.getId());
        // A purchase element ignores the catalog starter flag entirely: it is only
        // ever pickable once this account has bought it for expeditions.
        if (content.isSiegePurchaseSiegling(s)) {
            return unlocked;
        }
        return content.isExpeditionStarter(s, startersConfigured) || unlocked;
    }

    /** Why warband select cannot take this Siegeling, phrased for the card's lock note. */
    private String sieglingLockReason(boolean purchase, AccountUser user, boolean ownsCard) {
        if (!purchase) {
            return "FIND";
        }
        if (user == null) {
            return "SIGN_IN";
        }
        return ownsCard ? "BUY" : "OWN_CARD";
    }

    private boolean isFreeKnight(TrainerCard knight, AccountUser user) {
        String id = normalizeKnightId(knight.getId());
        if (AccountService.GUEST_KNIGHT_ID.equals(id)) return true;
        if (user == null) return false;
        return user.getStarterKnightId() != null ? id.equals(user.getStarterKnightId())
                : content.isExpeditionKnightStarter(knight);
    }

    private boolean isKnightSelectable(TrainerCard knight, AccountUser user, PlayerProgressionEntity progression) {
        if (isFreeKnight(knight, user)) {
            return true;
        }
        if (user == null || progression == null || progressionService == null) {
            return false;
        }
        return progressionService.isSiegeKnightUnlocked(progression, knight.getId());
    }

    private static String normalizeKnightId(String trainerId) {
        return trainerId == null ? null : trainerId.trim().toLowerCase(java.util.Locale.ROOT);
    }

    /**
     * The level the account has raised this SiegeKnight card to in the collection.
     * Unowned knights (and guests) lead at level 1, so an expedition never depends
     * on being signed in.
     */
    private int knightAccountLevel(PlayerProgressionEntity progression, String knightId) {
        if (progression == null) return 1;
        Integer level = progression.getTrainerLevels().get(normalizeKnightId(knightId));
        return SiegeTuning.clampAccountLevel(level == null ? 1 : level);
    }

    /** Duplicate points banked toward this knight's next collection level. */
    private int knightAccountPoints(PlayerProgressionEntity progression, String knightId) {
        if (progression == null) return 0;
        Integer points = progression.getTrainerPoints().get(normalizeKnightId(knightId));
        return points == null ? 0 : Math.max(0, points);
    }

    // ---- Run lifecycle --------------------------------------------------

    Map<String, Object> newRun(String authorizationHeader, String knightId, List<String> sieglingIds, String modeName) {
        return newRun(authorizationHeader, knightId, sieglingIds, modeName, null);
    }

    /**
     * Starts a STANDARD or ENDLESS run. Endless takes 1..{@code partyMax} Siegelings
     * in any mix of fresh roster picks ({@code sieglingIds}, level 1) and banked
     * veterans ({@code veteransRaw}: {@code [{teamId, sourceCardId}]}), which march
     * at their extracted level, stats, item and upgraded deck. Veterans are read
     * from the stored snapshot, never the request, and are copied rather than
     * spent — an Endless run neither consumes nor fatigues the banked team.
     */
    Map<String, Object> newRun(String authorizationHeader, String knightId, List<String> sieglingIds,
                               String modeName, Object veteransRaw) {
        RunMode mode = "ENDLESS".equalsIgnoreCase(modeName) ? RunMode.ENDLESS : RunMode.STANDARD;
        TrainerCard knight = content.findKnight(knightId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown SiegeKnight."));
        if (sieglingIds == null) sieglingIds = List.of();
        List<String[]> vetPicks = mode == RunMode.ENDLESS ? parseVeteranPicks(veteransRaw) : List.of();
        int teamSize = sieglingIds.size() + vetPicks.size();
        // The starting warband is knight-dependent: a Marshal musters an extra Siegeling.
        int startingParty = content.startingPartySize(knight);
        if (mode == RunMode.STANDARD
                ? sieglingIds.size() != startingParty
                : (teamSize < 1 || teamSize > content.partyMax())) {
            throw new IllegalArgumentException(mode == RunMode.STANDARD
                    ? "Choose exactly " + startingParty + " Siegeling" + (startingParty == 1 ? "" : "s")
                        + " — more will join along the way."
                    : "An endless team needs 1-" + content.partyMax() + " Siegelings.");
        }
        java.util.Set<String> picked = new java.util.HashSet<>(sieglingIds);
        if (picked.size() != sieglingIds.size()) {
            throw new IllegalArgumentException("Each Siegeling can only join the warband once.");
        }
        for (String[] pick : vetPicks) {
            if (!picked.add(pick[1])) {
                throw new IllegalArgumentException("Each Siegeling can only join the warband once.");
            }
        }
        AccountUser user = resolveUser(authorizationHeader);
        if (!vetPicks.isEmpty() && (user == null || user.getId() == null)) {
            throw new IllegalArgumentException("Sign in to bring banked veterans into an Endless run.");
        }
        PlayerProgressionEntity progression = loadProgression(user);
        if (!isKnightSelectable(knight, user, progression)) {
            throw new IllegalArgumentException(user == null
                    ? "Guests play as Squire Bob. Sign in to use other SiegeKnights."
                    : knight.getName() + " is locked — unlock them with Siegecoins first.");
        }
        boolean startersConfigured = content.expeditionStartersConfigured();

        purgeStale();
        String token = generateToken();
        SiegeRun run = new SiegeRun(token);
        run.setOwnerId(user == null ? "" : user.getId());

        applyKnight(run, knight, knightAccountLevel(progression, knight.getId()));

        run.setMode(mode);
        int slot = 0;
        for (String id : sieglingIds) {
            SieglingCard s = (mode == RunMode.ENDLESS ? content.findAnySiegling(id) : content.findSiegling(id))
                    .orElseThrow(() -> new IllegalArgumentException("Unknown Siegeling: " + id));
            if (!isSieglingSelectable(s, startersConfigured, progression)) {
                throw new IllegalArgumentException(s.getName() + " is locked — find them on the expedition path first.");
            }
            Combatant member = content.toPartyCombatant(s, slot);
            applyJoinBonus(run, member);
            run.getParty().add(member);
            run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
            noteDiscovery(run, s.getId());
            slot++;
        }
        if (!vetPicks.isEmpty()) {
            List<Map<String, Object>> teams = listVeteranTeams(user);
            long now = System.currentTimeMillis();
            for (String[] pick : vetPicks) {
                addEndlessVeteran(run, teams, pick[0], pick[1], slot++, now);
            }
        }
        // The SiegeKnight contributes one card to the shared deck.
        if (run.getKnightActive() != null) {
            run.getDeckTemplates().add(new SiegeCard("knightcard", "knight-" + knight.getId(), run.getKnightActive()));
        }

        seedStartingKnightBag(run);

        run.getMap().addAll(content.generateMap(rng(run)));
        enterNextLand(run);
        // Drop the previous expedition in this account slot so a leftover phone
        // session cannot keep checkpointing the abandoned token over the new save.
        evictSupersededAccountRun(run.getOwnerId(), RunSlot.of(run));
        runs.put(token, new Session(run));
        run.setCheckpointSaved(saveCheckpoint(run, true));
        return serialize(run);
    }

    private void applyKnight(SiegeRun run, TrainerCard knight, int accountLevel) {
        run.setKnightId(knight.getId());
        run.setKnightName(knight.getName());
        run.setKnightElement(knight.getElement());
        run.setKnightActive(content.knightActiveSpec(knight));
        run.setKnightAccountLevel(accountLevel);
        run.setKnightRarity(knight.getRarity());
        run.setKnightPassiveDesc(content.knightPassiveDescription(knight, accountLevel));
        KnightPassive passive = content.knightPassiveKind(knight);
        run.setKnightPassive(passive);
        run.setKnightPassiveValue(content.knightPassiveValue(passive, accountLevel, knight.getRarity()));
        run.setKnightUnit(content.toKnightCombatant(knight));
    }

    // ---- Weekly Challenge -------------------------------------------------
    // One seeded Endless run a week that everybody plays with the same pre-built
    // team: same SiegeKnight (at level 1, so account progress buys no edge), the
    // same three Siegelings, the same seed and so the same map and Lands. The
    // best score each player banks that week ranks them on its leaderboard.

    static final int WEEKLY_TEAM_SIZE = 3;
    private static final long WEEKLY_BOARD_TTL_MS = 60_000L;
    private volatile Map<String, Object> weeklyBoardCache;
    private volatile long weeklyBoardAt;

    /** ISO week in UTC, e.g. "2026-W44"; the challenge rolls over Monday 00:00 UTC. */
    static String weekId(java.time.Instant now) {
        java.time.LocalDate day = now.atZone(java.time.ZoneOffset.UTC).toLocalDate();
        int week = day.get(java.time.temporal.IsoFields.WEEK_OF_WEEK_BASED_YEAR);
        int year = day.get(java.time.temporal.IsoFields.WEEK_BASED_YEAR);
        return year + "-W" + (week < 10 ? "0" : "") + week;
    }

    static java.time.Instant weekEndsAt(java.time.Instant now) {
        java.time.LocalDate day = now.atZone(java.time.ZoneOffset.UTC).toLocalDate();
        return day.with(java.time.temporal.TemporalAdjusters.next(java.time.DayOfWeek.MONDAY))
                .atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
    }

    static long weeklySeed(String week) {
        long h = 1125899906842597L;
        for (char c : ("weekly-v1:" + week).toCharArray()) h = 31 * h + c;
        return h;
    }

    record WeeklyTeam(String week, TrainerCard knight, List<SieglingCard> sieglings) {}

    /** The week's team, drawn from the selectable roster in a fixed order so every server agrees. */
    WeeklyTeam weeklyTeam(String week) {
        Random pick = new Random(weeklySeed(week));
        List<TrainerCard> knights = new ArrayList<>(content.selectableKnights());
        knights.sort(java.util.Comparator.comparing(TrainerCard::getId));
        List<SieglingCard> pool = new ArrayList<>(content.selectableSieglings());
        pool.sort(java.util.Comparator.comparing(SieglingCard::getId));
        if (knights.isEmpty() || pool.isEmpty()) {
            throw new IllegalStateException("The Weekly Challenge roster is not available.");
        }
        TrainerCard knight = knights.get(pick.nextInt(knights.size()));
        Collections.shuffle(pool, pick);
        return new WeeklyTeam(week, knight, List.copyOf(pool.subList(0, Math.min(WEEKLY_TEAM_SIZE, pool.size()))));
    }

    /** This week's challenge: its team, when it closes, the leaderboard and the caller's place. */
    Map<String, Object> weeklyChallenge(String authorizationHeader) {
        java.time.Instant now = java.time.Instant.now();
        String week = weekId(now);
        WeeklyTeam team = weeklyTeam(week);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("week", week);
        out.put("endsAt", weekEndsAt(now).toString());
        out.put("seed", Long.toHexString(weeklySeed(week)).toUpperCase());
        Map<String, Object> knight = new LinkedHashMap<>();
        knight.put("id", team.knight().getId());
        knight.put("name", team.knight().getName());
        knight.put("element", team.knight().getElement() == null ? null : team.knight().getElement().name());
        knight.put("artUrl", knightArtUrl(team.knight().getId()));
        out.put("knight", knight);
        List<Map<String, Object>> members = new ArrayList<>();
        for (SieglingCard s : team.sieglings()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.getId());
            m.put("name", s.getName());
            m.put("element", s.getElement() == null ? null : s.getElement().name());
            m.put("artUrl", s.getCardArtUrl());
            members.add(m);
        }
        out.put("team", members);
        AccountUser user = resolveUser(authorizationHeader);
        Map<String, Object> board = weeklyBoard(week);
        out.put("leaderboard", board.get("rows"));
        out.put("entrants", board.get("entrants"));
        out.put("leaderboardAvailable", board.get("available"));
        if (user != null && user.getId() != null) {
            @SuppressWarnings("unchecked")
            Map<String, Long> bests = (Map<String, Long>) board.get("bests");
            Long mine = bests == null ? null : bests.get(user.getId());
            if (mine != null) {
                long ahead = bests.values().stream().filter(v -> v > mine).count();
                out.put("me", Map.of("best", mine, "place", ahead + 1));
            }
        }
        out.put("signedIn", user != null);
        return out;
    }

    /** Ranked best scores for one week, cached briefly: the history scan is a full collection read. */
    private Map<String, Object> weeklyBoard(String week) {
        Map<String, Object> cached = weeklyBoardCache;
        if (cached != null && week.equals(cached.get("week")) && System.currentTimeMillis() - weeklyBoardAt < WEEKLY_BOARD_TTL_MS) {
            return cached;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("week", week);
        List<Map<String, Object>> runsThisWeek = new ArrayList<>();
        boolean available = true;
        if (matchReviewStore != null) {
            try {
                for (Map<String, Object> r : matchReviewStore.listSiegeRunScores()) {
                    if (week.equals(r.get("challengeWeek"))) runsThisWeek.add(r);
                }
            } catch (RuntimeException ex) {
                log.warn("Weekly Challenge leaderboard unavailable for this refresh.", ex);
                available = false;
            }
        }
        Map<String, Long> bests = new java.util.HashMap<>();
        for (Map<String, Object> r : runsThisWeek) {
            if (r.get("userId") == null || !(r.get("score") instanceof Number n)) continue;
            bests.merge(String.valueOf(r.get("userId")), n.longValue(), Math::max);
        }
        out.put("rows", com.sieglings.service.LeaderboardService.buildSiegeScoreBoard(runsThisWeek, this::ownerDisplayName));
        out.put("bests", bests);
        out.put("entrants", bests.size());
        out.put("available", available);
        if (available) {
            weeklyBoardCache = out;
            weeklyBoardAt = System.currentTimeMillis();
        }
        return out;
    }

    /** Starts (replacing any earlier attempt this week) the caller's Weekly Challenge run. */
    Map<String, Object> newWeeklyRun(String authorizationHeader) {
        AccountUser user = resolveUser(authorizationHeader);
        if (user == null) {
            throw new IllegalArgumentException("Sign in to play the Weekly Challenge with its featured SiegeKnight.");
        }
        String week = weekId(java.time.Instant.now());
        WeeklyTeam team = weeklyTeam(week);
        purgeStale();
        String token = generateToken();
        SiegeRun run = new SiegeRun(token);
        run.setOwnerId(user.getId());
        run.setSeed(weeklySeed(week));
        run.setChallengeWeek(week);
        // Level 1 for everyone: the board measures the run, not the account.
        applyKnight(run, team.knight(), 1);
        run.setMode(RunMode.ENDLESS);
        int slot = 0;
        for (SieglingCard s : team.sieglings()) {
            Combatant member = content.toPartyCombatant(s, slot++);
            applyJoinBonus(run, member);
            run.getParty().add(member);
            run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
            noteDiscovery(run, s.getId());
        }
        if (run.getKnightActive() != null) {
            run.getDeckTemplates().add(new SiegeCard("knightcard", "knight-" + team.knight().getId(), run.getKnightActive()));
        }
        seedStartingKnightBag(run);
        run.getMap().addAll(content.generateMap(rng(run)));
        enterNextLand(run);
        evictSupersededAccountRun(run.getOwnerId(), RunSlot.CHALLENGE);
        runs.put(token, new Session(run));
        run.setCheckpointSaved(saveCheckpoint(run, true));
        return serialize(run);
    }

    /** {@code [{teamId, sourceCardId}]} veteran picks for an Endless team; empty when absent. */
    private static List<String[]> parseVeteranPicks(Object raw) {
        List<String[]> picks = new ArrayList<>();
        if (!(raw instanceof List<?> list)) return picks;
        for (Object o : list) {
            if (!(o instanceof Map<?, ?> m)) continue;
            String teamId = str(m.get("teamId"));
            String sourceCardId = str(m.get("sourceCardId"));
            if (teamId == null || sourceCardId == null) {
                throw new IllegalArgumentException("A chosen veteran is not in your banked teams.");
            }
            picks.add(new String[] { teamId, sourceCardId });
        }
        return picks;
    }

    /**
     * Adds one banked veteran to an Endless warband at its extracted level, stats,
     * item and upgraded cards. The same reconstruction Battlegrounds uses, but the
     * knight is the one chosen for this run, so no veteran knight is needed.
     */
    private void addEndlessVeteran(SiegeRun run, List<Map<String, Object>> teams,
                                   String teamId, String sourceCardId, int slot, long now) {
        Map<String, Object> team = findTeam(teams, teamId);
        List<Map<String, Object>> members = membersOfTeam(team);
        int idx = indexOfMember(members, sourceCardId);
        if (team == null || idx < 0) {
            throw new IllegalArgumentException("A chosen veteran is not in your banked teams.");
        }
        // Fatigue is a Battlegrounds penalty, but it is the team's state: a squad
        // resting after a rout rests everywhere.
        if (SiegeVeteranStore.isLocked(team, now)) {
            throw new IllegalArgumentException("A chosen veteran is fatigued from a recent defeat — pick a rested one.");
        }
        Combatant member = rebuildMemberCombatant(members.get(idx), slot);
        run.getParty().add(member);
        List<SiegeCard> cards = rebuildDeck(deckOfTeam(team), "ally-" + idx + "-" + sourceCardId, member.getId());
        // A snapshot from before decks were banked has none: deal the card's own moves.
        if (cards.isEmpty()) {
            content.findAnySiegling(sourceCardId)
                    .ifPresent(card -> cards.addAll(content.deckCardsFor(card, member.getId())));
        }
        run.getDeckTemplates().addAll(cards);
    }

    /** Called only at creation or once after a won boss, after awarding that land's spoils. */
    private void enterNextLand(SiegeRun run) {
        // Replaying an older battle checkpoint must not let a player reroll the next land.
        Random landRng = new Random(java.util.Objects.hash(runKey(run), run.getBossKills(), "lands-v1"));
        SiegeLand land = SiegeLand.roll(run.getLand(), run.getBossKills(), content.defaultPalette(), roadsHere(run), landRng);
        applyLandChange(run, land, landRng);
        run.setWatcherName(rollWatcher(run));
        run.setWatcherSeals(0);
        run.setDarkStreak(0);
        run.getDealt().clear();
        SiegeTable.place(run, new Random(java.util.Objects.hash(runKey(run), run.getBossKills(), "table-v1")));
        if (run.getBossKills() > 0) run.setOil(run.getOil() + SiegeTuning.LANTERN_LAND_OIL);
    }

    /**
     * Names the boss of the Land the run is in. On its own derived seed, like the Land
     * roll: never {@link #rng}, whose stream every later Weekly roll depends on, and so
     * that a run saved before bosses were named gets the same one on every load.
     */
    private String rollWatcher(SiegeRun run) {
        return content.bossName(run.getBossKills(),
                new Random(java.util.Objects.hash(runKey(run), run.getBossKills(), "watcher-v1")));
    }

    /** The kind of roads on the map where the run is now; null on a map from before roads had one. */
    private static SiegeRoads.Lean roadsHere(SiegeRun run) {
        return SiegeRoads.leanOf(run.getMap().stream().filter(n -> SiegeWatch.landOf(n) == run.getBossKills()).toList());
    }

    private String watcherName(SiegeRun run) {
        if (run.getWatcherName() == null) run.setWatcherName(rollWatcher(run));
        return run.getWatcherName();
    }

    /**
     * Swaps the active Land and rethemes uncleared nodes in the current segment.
     * Used by boss transitions and by rare Rift stops mid-run.
     */
    private void applyLandChange(SiegeRun run, SiegeLand land, Random landRng) {
        run.setLand(land);
        run.setPathfinderUsed(false); // a new Land may be home to somebody else in the warband
        run.getLandHistory().add(land.id());
        land.themeMap(run, run.getBossKills(), landRng);
        if (land.badlands()) {
            run.getLandBoonOffer().clear();
            for (SiegeLandBoon boon : SiegeLandBoon.values()) {
                if (!run.hasLandBoon(boon)) run.getLandBoonOffer().add(boon.id);
            }
        }
    }

    /** Applies the knight's HEALTH passive to a member as it joins the warband. */
    private void applyJoinBonus(SiegeRun run, Combatant member) {
        if (run.getKnightPassive() == KnightPassive.HEALTH) {
            int v = run.getKnightPassiveValue();
            member.addBaseMaxHp(v);
        }
    }

    /** Grants flat XP to every living party member and the SiegeKnight (non-combat sources). */
    private void awardPartyXp(SiegeRun run, int amount) {
        if (amount <= 0) return;
        for (Combatant ally : run.getParty()) {
            if (ally.isAlive()) ally.addXp(amount);
        }
        Combatant knight = run.getKnightUnit();
        if (knight != null && knight.isAlive()) knight.addXp(amount);
    }

    private static int battleXpFor(boolean boss, boolean elite) {
        return boss ? SiegeTuning.XP_BOSS_WON : elite ? SiegeTuning.XP_ELITE_WON : SiegeTuning.XP_BATTLE_WON;
    }

    /**
     * What Claim Rewards is about to award, worked out the same way
     * {@link #awardBattleXpWithRecap} does but without touching anyone's XP, so
     * the victory screen can say it before the player taps. Null until the
     * battle is won.
     */
    private Map<String, Object> battleXpPreview(SiegeRun run, SiegeBattle battle) {
        if (battle.getPhase() != BattlePhase.WON) return null;
        int baseXp = battleXpFor(battle.getNodeType() == NodeType.BOSS, battle.getNodeType() == NodeType.ELITE);
        Map<String, Integer> kills = battle.getKillCredit();
        List<Map<String, Object>> units = new ArrayList<>();
        List<Combatant> earners = new ArrayList<>();
        for (Combatant ally : run.getParty()) if (ally.isAlive()) earners.add(ally);
        Combatant knight = run.getKnightUnit();
        if (knight != null && knight.isAlive()) earners.add(knight);
        int total = 0;
        for (Combatant unit : earners) {
            int killCount = kills.getOrDefault(unit.getId(), 0);
            int gained = baseXp + killCount * SiegeTuning.XP_KILLING_BLOW;
            int levelAfter = SiegeTuning.levelForXp(Math.max(0, unit.getXp() + gained));
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", unit.getId());
            entry.put("kind", unit == knight ? "KNIGHT" : "SIEGLING");
            entry.put("name", unit.getName());
            entry.put("xpGained", gained);
            entry.put("killCount", killCount);
            entry.put("levelBefore", unit.getLevel());
            entry.put("levelAfter", levelAfter);
            entry.put("leveledUp", levelAfter > unit.getLevel());
            units.add(entry);
            total += gained;
        }
        Map<String, Object> preview = new LinkedHashMap<>();
        preview.put("baseXp", baseXp);
        preview.put("totalAwarded", total);
        preview.put("units", units);
        return preview;
    }

    /** Grants battle XP and stores a client-friendly recap for the reward screen. */
    private void awardBattleXpWithRecap(SiegeRun run, SiegeBattle battle, int baseXp) {
        if (run == null || battle == null || baseXp <= 0) return;
        Map<String, Integer> kills = battle.getKillCredit();
        List<Map<String, Object>> units = new ArrayList<>();
        List<Map<String, Object>> levelUps = new ArrayList<>();
        int totalAwarded = 0;

        for (Combatant ally : run.getParty()) {
            if (!ally.isAlive()) continue;
            Map<String, Object> entry = awardBattleXpEntry(ally, "SIEGLING", baseXp, kills);
            totalAwarded += intOf(entry.get("xpGained"), 0);
            units.add(entry);
            if (Boolean.TRUE.equals(entry.get("leveledUp"))) levelUps.add(entry);
        }
        Combatant knight = run.getKnightUnit();
        if (knight != null && knight.isAlive()) {
            Map<String, Object> entry = awardBattleXpEntry(knight, "KNIGHT", baseXp, kills);
            totalAwarded += intOf(entry.get("xpGained"), 0);
            units.add(entry);
            if (Boolean.TRUE.equals(entry.get("leveledUp"))) levelUps.add(entry);
        }

        Map<String, Object> recap = new LinkedHashMap<>();
        recap.put("baseXp", baseXp);
        recap.put("killBonusPerDefeat", SiegeTuning.XP_KILLING_BLOW);
        recap.put("totalAwarded", totalAwarded);
        recap.put("units", units);
        recap.put("levelUps", levelUps);
        run.setLastXpRecap(recap);
        queueLevelUpAmps(run, levelUps);
    }

    /**
     * A Siegeling that levelled up picks one of three of its own cards to
     * amplify. Only Siegelings: the SiegeKnight's card is its class Ultimate and
     * its own passive already scales with level, so a knight level pays the HP
     * and the full heal and nothing else.
     */
    private void queueLevelUpAmps(SiegeRun run, List<Map<String, Object>> levelUps) {
        for (Map<String, Object> entry : levelUps) {
            if (!"SIEGLING".equals(entry.get("kind"))) continue;
            String unitId = String.valueOf(entry.get("id"));
            Combatant unit = run.getParty().stream()
                    .filter(c -> c.getId().equals(unitId)).findFirst().orElse(null);
            if (unit == null) continue;
            List<Map<String, Object>> options = ampOptionsFor(run, unit);
            if (options.isEmpty()) continue; // nothing in the deck to amplify

            Map<String, Object> offer = new LinkedHashMap<>();
            int levelBefore = intOf(entry.get("levelBefore"), 1);
            offer.put("unitId", unitId);
            offer.put("unitName", unit.getName());
            offer.put("element", unit.getElement() == null ? null : unit.getElement().name());
            offer.put("artUrl", unit.getArtUrl());
            offer.put("levelBefore", levelBefore);
            offer.put("level", unit.getLevel());
            offer.put("hpGained", Math.max(0, unit.getMaxHp()
                    - SiegeTuning.scaledMaxHp(unit.getBaseMaxHp(), levelBefore)));
            offer.put("maxHp", unit.getMaxHp());
            offer.put("options", options);
            run.getPendingAmps().add(offer);
        }
    }

    /** Up to three (card, amplification) pairs for one Siegeling, no pair repeated. */
    private List<Map<String, Object>> ampOptionsFor(SiegeRun run, Combatant unit) {
        // One entry per distinct move the unit owns — the deck holds copies.
        Map<String, AbilitySpec> moves = new LinkedHashMap<>();
        for (SiegeCard card : run.getDeckTemplates()) {
            if (card.getOwnerId().equals(unit.getId())) {
                moves.putIfAbsent(card.getSpec().id(), card.getSpec());
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        List<AbilitySpec> pool = new ArrayList<>(moves.values());
        Random rng = rng(run);
        Collections.shuffle(pool, rng);
        // Each card is offered a named upgrade (a CardMod) first some of the time,
        // rolled once per card so the three choices stay stable for this offer.
        Map<String, List<String>> kindsBySpec = new LinkedHashMap<>();
        for (AbilitySpec spec : pool) kindsBySpec.put(spec.id(), ampKindsFor(spec, rng));
        // First pass gives three different cards; a unit with fewer moves fills
        // the rest with a different amplification of a card already offered, so
        // the player always gets a real choice rather than a single button.
        for (int pass = 0; pass < 3 && out.size() < 3; pass++) {
            for (AbilitySpec spec : pool) {
                if (out.size() >= 3) break;
                List<String> kinds = kindsBySpec.get(spec.id());
                if (pass >= kinds.size()) continue;
                String kind = kinds.get(pass);
                String optionId = "amp-" + unit.getId() + "-" + spec.id() + "-" + kind;
                boolean already = out.stream().anyMatch(o -> optionId.equals(o.get("id")));
                if (already) continue;
                out.add(ampOption(optionId, spec, kind));
            }
        }
        guaranteeModOption(out, unit, pool, rng);
        return out;
    }

    /**
     * Every level-up offers at least one named upgrade when any card can take one: the last
     * plain option gives way to a mod on one of the unit's cards.
     */
    private void guaranteeModOption(List<Map<String, Object>> out, Combatant unit, List<AbilitySpec> pool, Random rng) {
        if (out.isEmpty() || out.stream().anyMatch(o -> CardMod.isModKind(String.valueOf(o.get("kind"))))) return;
        for (AbilitySpec spec : pool) {
            CardMod mod = CardMod.weightedPick(CardMod.fitting(spec), rng);
            if (mod == null) continue;
            String kind = CardMod.kindFor(mod, spec, rng);
            out.set(out.size() - 1, ampOption("amp-" + unit.getId() + "-" + spec.id() + "-" + kind, spec, kind));
            return;
        }
    }

    /**
     * Which amplifications suit a move, best first. A notch swap has no
     * magnitude to raise, and an amped swap must never turn into a damage move,
     * so its only amps are a heal or a shield for both Siegelings that traded.
     */
    private List<String> ampKindsFor(AbilitySpec spec, Random rng) {
        List<String> kinds = new ArrayList<>();
        CardMod mod = rng.nextInt(100) < SiegeTuning.MOD_OFFER_CHANCE
                ? CardMod.weightedPick(CardMod.fitting(spec), rng) : null;
        if (mod != null) kinds.add(CardMod.kindFor(mod, spec, rng));
        if (spec.effect() == Effect.SWAP) {
            kinds.add("SWAP_HEAL");
            kinds.add("SWAP_SHIELD");
            return kinds;
        }
        kinds.add("VALUE");
        if (spec.actionCost() > 0) kinds.add("COST");
        return kinds;
    }

    private Map<String, Object> ampOption(String optionId, AbilitySpec spec, String kind) {
        AbilitySpec after = ampedSpec(spec, kind);
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("id", optionId);
        o.put("moveId", spec.id());
        o.put("moveName", spec.name());
        o.put("kind", kind);
        o.put("effect", spec.effect().name());
        o.put("element", spec.element() == null ? null : spec.element().name());
        o.put("label", ampLabel(kind));
        o.put("desc", ampDescription(spec, after, kind));
        o.put("beforeValue", spec.value());
        o.put("afterValue", after.value());
        o.put("beforeCost", spec.actionCost());
        o.put("afterCost", after.actionCost());
        o.put("rider", after.rider().name());
        o.put("riderValue", after.riderValue());
        putModPick(o, after, kind);
        return o;
    }

    /** The named-upgrade fields a pick (level-up amp or victory upgrade) carries for the client. */
    private static void putModPick(Map<String, Object> o, AbilitySpec after, String kind) {
        CardMod mod = CardMod.fromKind(kind);
        if (mod == null) return;
        Map<String, Object> face = CardMod.face(mod, after);
        o.put("mod", face.get("id"));
        o.put("modName", face.get("name"));
        o.put("modIcon", face.get("icon"));
        o.put("modShort", face.get("short"));
        o.put("modRarity", face.get("rarity"));
    }

    private String ampLabel(String kind) {
        CardMod mod = CardMod.fromKind(kind);
        if (mod != null) return mod.displayName();
        return switch (kind) {
            case "COST" -> "−" + ampCostReduction() + " AP";
            case "SWAP_HEAL" -> "Heals on arrival";
            case "SWAP_SHIELD" -> "Shields on arrival";
            default -> "+" + ampValueBonus() + " power";
        };
    }

    private String ampDescription(AbilitySpec before, AbilitySpec after, String kind) {
        if (CardMod.isModKind(kind)) return CardMod.describe(before, kind);
        return switch (kind) {
            case "COST" -> before.name() + " costs " + after.actionCost() + " AP instead of "
                    + before.actionCost() + ".";
            case "SWAP_HEAL" -> "Both Siegelings heal " + after.riderValue() + " after they trade notches.";
            case "SWAP_SHIELD" -> "Both Siegelings gain " + after.riderValue()
                    + " shield after they trade notches.";
            default -> before.name() + " hits for " + after.value() + " instead of " + before.value() + ".";
        };
    }

    /** The amplified shape of a move. Amps stack: a second one builds on the first. */
    private AbilitySpec ampedSpec(AbilitySpec spec, String kind) {
        String name = spec.name().endsWith(AMP_MARK) ? spec.name() : spec.name() + AMP_MARK;
        return switch (kind) {
            case "COST" -> spec.with(name, spec.value(), Math.max(0, spec.actionCost() - ampCostReduction()));
            case "SWAP_HEAL" -> riderSpec(spec, name, AmpRider.HEAL, SiegeTuning.AMP_SWAP_HEAL);
            case "SWAP_SHIELD" -> riderSpec(spec, name, AmpRider.SHIELD, SiegeTuning.AMP_SWAP_SHIELD);
            // An amp pays magnitude, not duration — see SiegeTuning.BUFF_ATK_ROUNDS.
            default -> CardMod.isModKind(kind)
                    ? CardMod.apply(spec, kind, name)
                    : spec.with(name, spec.value() + ampValueBonus(), spec.actionCost());
        };
    }

    /**
     * A rider replaces a different rider rather than stacking with it — one card
     * carries one extra effect — but re-picking the same rider adds to it.
     */
    private AbilitySpec riderSpec(AbilitySpec spec, String name, AmpRider rider, int amount) {
        int value = spec.rider() == rider ? spec.riderValue() + amount : amount;
        return spec.with(name, spec.value(), spec.target(), spec.actionCost(), rider, value,
                spec.mods(), spec.infuse());
    }

    /** Snapshots written before amplifications carry no rider; a retired ATTACK rider becomes SHIELD. */
    private static AmpRider riderFromSnapshot(Object raw) {
        if (raw == null) return AmpRider.NONE;
        String name = String.valueOf(raw);
        if ("ATTACK".equals(name)) return AmpRider.SHIELD;
        return AmpRider.valueOf(name);
    }

    /**
     * Applies a level-up amplification: every copy of the chosen move in the
     * run's deck templates is rewritten, so the amp lasts the whole run and
     * rides the checkpoint with the deck it lives in.
     */
    Map<String, Object> chooseAmp(String token, String optionId) {
        SiegeRun run = require(token);
        if (run.getPendingAmps().isEmpty()) return serialize(run);
        Map<String, Object> offer = run.getPendingAmps().get(0);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> options = (List<Map<String, Object>>) offer.getOrDefault("options", List.of());
        Map<String, Object> pick = options.stream()
                .filter(o -> String.valueOf(o.get("id")).equals(optionId)).findFirst().orElse(null);
        if (pick == null && !"skip".equalsIgnoreCase(String.valueOf(optionId))) {
            throw new IllegalArgumentException("Unknown amplification option.");
        }
        if (pick != null) {
            String unitId = String.valueOf(offer.get("unitId"));
            String moveId = String.valueOf(pick.get("moveId"));
            String kind = String.valueOf(pick.get("kind"));
            List<SiegeCard> deck = run.getDeckTemplates();
            for (int i = 0; i < deck.size(); i++) {
                SiegeCard card = deck.get(i);
                if (!card.getOwnerId().equals(unitId) || !card.getSpec().id().equals(moveId)) continue;
                deck.set(i, new SiegeCard(card.getInstanceId(), card.getOwnerId(),
                        ampedSpec(card.getSpec(), kind)));
            }
            run.setLastReward(offer.get("unitName") + " amplifies " + pick.get("moveName")
                    + " — " + pick.get("label") + ".");
        }
        run.getPendingAmps().remove(0);
        checkpoint(run);
        return serialize(run);
    }

    private Map<String, Object> awardBattleXpEntry(Combatant unit, String kind, int baseXp, Map<String, Integer> kills) {
        int beforeLevel = unit.getLevel();
        int beforeXp = unit.getXp();
        int killCount = kills.getOrDefault(unit.getId(), 0);
        int killBonus = killCount * SiegeTuning.XP_KILLING_BLOW;
        int gained = baseXp + killBonus;
        unit.addXp(gained);

        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("id", unit.getId());
        entry.put("kind", kind);
        entry.put("name", unit.getName());
        entry.put("element", unit.getElement() == null ? null : unit.getElement().name());
        entry.put("xpBefore", beforeXp);
        entry.put("xpAfter", unit.getXp());
        entry.put("xpGained", gained);
        entry.put("baseXp", baseXp);
        entry.put("killCount", killCount);
        entry.put("killBonus", killBonus);
        entry.put("levelBefore", beforeLevel);
        entry.put("levelAfter", unit.getLevel());
        entry.put("leveledUp", unit.getLevel() > beforeLevel);
        entry.put("xpInLevel", unit.getXp() - SiegeTuning.xpForLevel(unit.getLevel()));
        entry.put("xpSpan", unit.getLevel() >= SiegeTuning.MAX_LEVEL ? 0
                : SiegeTuning.xpForLevel(unit.getLevel() + 1) - SiegeTuning.xpForLevel(unit.getLevel()));
        entry.put("xpToNext", SiegeTuning.xpToNext(unit.getXp()));
        return entry;
    }

    /** Every SiegeKnight begins with a revive card and a healing potion in their bag. */
    private void seedStartingKnightBag(SiegeRun run) {
        run.getKnightBag().add("revive-card");
        run.getKnightBag().add("healing-potion");
    }

    /** Credits gold, applying the knight's LOOT passive and the Battlegrounds ×2.5 bonus; returns the amount added. */
    private int earnGold(SiegeRun run, int base) {
        int amount = goldFor(run, base);
        run.addGold(amount);
        run.setGoldEarnedTotal(run.getGoldEarnedTotal() + amount);
        return amount;
    }

    /** What {@link #earnGold} would pay, so a price shown before the fact is the price paid. */
    private int goldFor(SiegeRun run, int base) {
        int amount = base;
        if (run.getKnightPassive() == KnightPassive.LOOT) {
            amount = base + Math.round(base * run.getKnightPassiveValue() / 100f);
        }
        // Battlegrounds pays out far more gold than a standard expedition.
        if (run.isBattlegrounds()) {
            amount = SiegeTuning.bgGold(amount);
        }
        if (run.getLand() != null) amount = (int) Math.round(amount * run.getLand().goldMultiplier());
        return amount;
    }

    /** A random Siegeling (1% stage 3, 5% stage 2) joins the warband. */
    private void joinStagedRecruit(SiegeRun run, String flavorSuffix) {
        joinStagedRecruit(run, flavorSuffix, false);
    }

    /**
     * @param afterCombat when true (post-battle wins), always eligible; when false,
     *                    blocks joins until the warband has won at least one fight.
     */
    private void joinStagedRecruit(SiegeRun run, String flavorSuffix, boolean afterCombat) {
        // Battlegrounds: your extracted squad IS the team — free recruit drops are
        // disabled and replaced with a gold windfall of comparable value.
        if (recruitsSuppressed(run)) {
            int g = earnGold(run, SiegeTuning.BG_RECRUIT_GOLD);
            String prior = run.getLastReward();
            run.setLastReward((prior == null || prior.isBlank() ? "" : prior + " ")
                    + "A wandering Siegeling can't join a veteran squad — they leave +" + g + " gold instead.");
            return;
        }
        if (!afterCombat && run.getEnemiesDefeated() <= 0) {
            return;
        }
        List<String> names = run.getParty().stream().map(Combatant::getName).toList();
        content.randomStagedRecruit(names, rng(run), run.getLand()).ifPresent(s -> {
            Combatant member = content.toPartyCombatant(s, run.getParty().size());
            member.setPosition(run.getParty().size());
            applyJoinBonus(run, member);
            run.getParty().add(member);
            run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
            noteDiscovery(run, s.getId());
            int stage = content.stageOf(s);
            String stageNote = stage >= 3 ? " A STAGE 3 joins the cause!" : stage == 2 ? " A stage 2 — lucky!" : "";
            String prior = run.getLastReward();
            run.setLastReward((prior == null || prior.isBlank() ? "" : prior + " ")
                    + s.getName() + flavorSuffix + stageNote);
            queueRecruitReveal(run, s, member);
        });
    }

    /** Queues the gacha-style join reveal the client shows before anything else. */
    private void queueRecruitReveal(SiegeRun run, SieglingCard s, Combatant member) {
        Map<String, Object> reveal = new LinkedHashMap<>();
        reveal.put("name", s.getName());
        reveal.put("element", s.getElement().name());
        reveal.put("artUrl", s.getCardArtUrl());
        reveal.put("stage", content.stageOf(s));
        reveal.put("hp", member.getMaxHp());
        reveal.put("speed", member.getBaseSpeed());
        reveal.put("moveCount", content.moveCount(s));
        run.setPendingRecruit(reveal);
    }

    /** Player acknowledged the join reveal; the run flow resumes. */
    Map<String, Object> recruitAck(String token) {
        SiegeRun run = require(token);
        run.setPendingRecruit(null);
        if (run.isBrokerEncounter()) checkpoint(run);
        return serialize(run);
    }

    /** Player acknowledged an interaction outcome popup; clears the banner text. */
    Map<String, Object> resultAck(String token) {
        SiegeRun run = require(token);
        run.setLastReward("");
        return serialize(run);
    }

    Optional<SiegeRun> lookup(String token) {
        if (token == null) return Optional.empty();
        Session session = runs.get(token);
        if (session == null) {
            // Not in memory (e.g. the server restarted): try the checkpoint.
            Optional<SiegeRun> restored = checkpoints.load(token).flatMap(snap -> restoreRun(token, snap));
            if (restored.isEmpty()) return Optional.empty();
            session = new Session(restored.get());
            runs.put(token, session);
        }
        session.lastSeen = Instant.now();
        return Optional.of(session.run);
    }

    Map<String, Object> state(String token) {
        return state(token, null);
    }

    /**
     * Account-aware state lookup. This adopts an existing device-local checkpoint the
     * first time its signed-in owner opens it, and retries end rewards whose
     * progression save failed. Adoption runs first on purpose: the retry banks to the
     * run's owner, so a run adopted on this very call can still pay out.
     */
    Map<String, Object> state(String token, String authorizationHeader) {
        SiegeRun run = lookup(token)
                .orElseThrow(() -> new IllegalArgumentException("Run not found. Start a new expedition."));
        AccountUser user = resolveUser(authorizationHeader);
        if (user != null && user.getId() != null && !user.getId().isBlank() && run.getOwnerId().isBlank()) {
            run.setOwnerId(user.getId());
            run.setCheckpointSaved(saveCheckpoint(run));
        }
        // Finished runs drop their checkpoint, so a transient progression save
        // failure must be retried while the in-memory session still holds the
        // spoils — otherwise the player permanently loses Siegecoins/Remnants.
        maybeRetryEndRewards(run, authorizationHeader);
        return serialize(run);
    }

    /**
     * Every active account-owned run, letting a new device recover its token safely.
     * There is one save per {@link RunSlot}, so a player can hold an expedition and a
     * Battlegrounds march at once; {@code runs} carries them all and {@code run} keeps
     * the single-run shape older clients read (the expedition, or the only save there is).
     */
    Map<String, Object> activeRun(String authorizationHeader) {
        AccountUser user = resolveUser(authorizationHeader);
        if (user == null || user.getId() == null || user.getId().isBlank()) return Map.of();
        List<Map<String, Object>> found = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        checkpoints.loadAllForUser(user.getId()).forEach((pointer, snapshot) -> {
            String savedToken = str(snapshot.get("token"));
            if (savedToken == null || savedToken.isBlank() || !seen.add(savedToken)) return;
            Optional<SiegeRun> restored = lookup(savedToken);
            if (restored.isEmpty() || !user.getId().equals(restored.get().getOwnerId())) return;
            // Name the slot by the run's mode, not the pointer it was found under: an
            // Endless run saved before it had its own slot sits in the expedition one.
            RunSlot slot = RunSlot.of(restored.get());
            Map<String, Object> serialized = new LinkedHashMap<>(serialize(restored.get()));
            serialized.put("slot", slot.name());
            serialized.put("slotLabel", slot.label());
            found.add(serialized);
        });
        if (found.isEmpty()) return Map.of();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("runs", found);
        out.put("run", found.getFirst());
        return out;
    }

    /** Player chose "start over" on the resume prompt: drop the run and its checkpoint for good. */
    void abandonRun(String token) {
        if (token == null) return;
        SiegeRun run = lookup(token).orElse(null);
        runs.remove(token);
        checkpoints.delete(token);
        if (run != null) deleteAccountPointers(run);
    }

    /** Player explicitly requested a durable checkpoint from the run menu. */
    Map<String, Object> saveRun(String token) {
        SiegeRun run = lookup(token)
                .orElseThrow(() -> new IllegalArgumentException("Run not found. Start a new expedition."));
        if (run.getStatus() != RunStatus.ACTIVE) {
            throw new IllegalArgumentException("This expedition has already ended.");
        }
        // Same rule as auto-checkpoint: never persist a finished battle. A WON
        // snapshot lets continueRun re-apply gold/XP after a recycle because the
        // post-continue reward prompt is not itself checkpointed.
        if (run.getBattle() != null && run.getBattle().isOver()) {
            throw new IllegalArgumentException(
                    "Claim victory (or accept defeat) before saving — a finished battle cannot be checkpointed safely.");
        }
        if (!run.getPendingRewards().isEmpty()) {
            throw new IllegalArgumentException("Choose your spoils before saving.");
        }
        run.setCheckpointSaved(saveCheckpoint(run));
        return serialize(run);
    }

    // ---- Checkpoints (save mid-battle and at safe map states; resume later) --

    /**
     * Persists the run — including a live battle, if one is in progress — so
     * closing the app or losing connection mid-fight resumes exactly where it
     * left off. Camp/cache/broker/reward prompts and the cache/event puzzle
     * mini-games are short-lived UI states without their own persisted model, so
     * those are skipped (the last checkpoint before entering them still resumes
     * cleanly — landing on the map with the node uncleared). Finished battles
     * (WON/LOST) are also skipped: a WON snapshot would let {@link #continueRun}
     * re-apply gold/XP/end-rewards after a Cloud Run recycle, because the
     * post-continue reward prompt itself cannot be checkpointed. Deletes the
     * checkpoint once the run ends.
     */
    private void checkpoint(SiegeRun run) {
        if (run.getStatus() != RunStatus.ACTIVE) {
            checkpoints.delete(run.getToken());
            deleteAccountPointers(run);
            run.setCheckpointSaved(false);
            return;
        }
        SiegeWatch.showOnlyRoad(run);
        boolean battleOver = run.getBattle() != null && run.getBattle().isOver();
        boolean safe = !battleOver && !run.isInCamp() && !run.isInCache() && (!run.isInBroker() || run.isBrokerEncounter())
                && !run.isInMinigame() && run.getPendingRewards().isEmpty();
        if (!safe) return;
        run.setCheckpointSaved(saveCheckpoint(run, false));
    }

    /**
     * Drops this run's account resume pointer, plus the one an older build may have
     * saved it under (Endless used to share the expedition slot). Both deletes are
     * token-guarded, so a newer run holding either pointer is left alone.
     */
    private void deleteAccountPointers(SiegeRun run) {
        checkpoints.deleteForUser(run.getOwnerId(), RunSlot.of(run), run.getToken());
        RunSlot legacy = RunSlot.legacyOf(run.getMode());
        if (legacy != null) checkpoints.deleteForUser(run.getOwnerId(), legacy, run.getToken());
    }

    /**
     * Removes the previous account save for this slot from memory and Firestore
     * so {@link #newRun} can take the pointer. {@link #deleteForUser} already
     * refuses to erase a pointer that has moved on; this is the matching start
     * path: the old token must not stay live beside the new one.
     */
    private void evictSupersededAccountRun(String ownerId, RunSlot slot) {
        if (ownerId == null || ownerId.isBlank() || slot == null || checkpoints == null) {
            return;
        }
        checkpoints.loadForUser(ownerId, slot).ifPresent(previous -> {
            String oldToken = str(previous.get("token"));
            if (oldToken == null || oldToken.isBlank()) {
                return;
            }
            // A legacy Endless pointer in the expedition slot names a run that now
            // lives in its own slot: free the pointer, keep the run.
            if (slot == RunSlot.EXPEDITION && "ENDLESS".equals(str(previous.get("mode")))) {
                checkpoints.deleteForUser(ownerId, slot, oldToken);
                return;
            }
            runs.remove(oldToken);
            checkpoints.delete(oldToken);
            checkpoints.deleteForUser(ownerId, slot, oldToken);
        });
    }

    private boolean saveCheckpoint(SiegeRun run) {
        return saveCheckpoint(run, false);
    }

    /**
     * @param replaceAccountSlot when true, this run is allowed to take the
     *        account pointer (a fresh {@link #newRun}). Ordinary checkpoints
     *        must not steal a pointer that already names a different token —
     *        that is how a leftover device tab erased a newer expedition.
     */
    private boolean saveCheckpoint(SiegeRun run, boolean replaceAccountSlot) {
        Map<String, Object> snapshot = snapshotRun(run);
        boolean tokenSaved = checkpoints.save(run.getToken(), snapshot);
        if (run.getOwnerId() == null || run.getOwnerId().isBlank()) {
            return tokenSaved;
        }
        RunSlot slot = RunSlot.of(run);
        if (!replaceAccountSlot) {
            Optional<Map<String, Object>> existing = checkpoints.loadForUser(run.getOwnerId(), slot);
            if (existing.isPresent()) {
                String existingToken = str(existing.get().get("token"));
                if (existingToken != null && !existingToken.isBlank() && !existingToken.equals(run.getToken())) {
                    // Token snapshot may still update for the leftover client;
                    // the account resume pointer stays with the newer run.
                    return tokenSaved;
                }
            }
        }
        boolean accountSaved = checkpoints.saveForUser(run.getOwnerId(), slot, snapshot);
        // For signed-in players the account checkpoint is the authoritative
        // cross-device save. Guests continue to use the token checkpoint.
        return accountSaved;
    }

    private Map<String, Object> snapshotRun(SiegeRun run) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("version", 1);
        s.put("token", run.getToken());
        s.put("ownerId", run.getOwnerId());
        s.put("knightId", run.getKnightId());
        s.put("knightAccountLevel", run.getKnightAccountLevel());
        s.put("gold", run.getGold());
        s.put("mode", run.getMode().name());
        if (run.getSeed() != null) {
            s.put("seed", run.getSeed());
            s.put("rngStep", run.getRngStep());
        }
        if (run.getChallengeWeek() != null) s.put("challengeWeek", run.getChallengeWeek());
        s.put("landId", run.getLand() == null ? null : run.getLand().id());
        s.put("landHistory", new ArrayList<>(run.getLandHistory()));
        s.put("journal", new ArrayList<>(run.getJournal().stops()));
        s.put("historyRecorded", run.isHistoryRecorded());
        s.put("landBoons", new ArrayList<>(run.getLandBoons()));
        s.put("landBoonOffer", new ArrayList<>(run.getLandBoonOffer()));
        if (run.isBattlegrounds()) {
            s.put("bgTier", run.getBgTier());
            s.put("averageVeteranLevel", run.getAverageVeteranLevel());
            s.put("bgTierScalar", run.getBgTierScalar());
            s.put("boons", new ArrayList<>(run.getBoons()));
            s.put("boonOffer", new ArrayList<>(run.getBoonOffer()));
            s.put("awaitingBoonPick", run.isAwaitingBoonPick());
            s.put("sourceTeamIds", new ArrayList<>(run.getSourceTeamIds()));
        }
        s.put("score", run.getScore());
        s.put("scoreTally", run.getScoreTally().toMap());
        s.put("loop", run.getLoop());
        s.put("nodesCleared", run.getNodesCleared());
        s.put("bossKills", run.getBossKills());
        s.put("enemiesDefeated", run.getEnemiesDefeated());
        s.put("goldEarnedTotal", run.getGoldEarnedTotal());
        s.put("currentNodeId", run.getCurrentNodeId());
        s.put("oil", run.getOil());
        s.put("pathfinderUsed", run.isPathfinderUsed());
        s.put("dealt", new ArrayList<>(run.getDealt()));
        s.put("watcherName", run.getWatcherName());
        s.put("watcherSeals", run.getWatcherSeals());
        s.put("darkStreak", run.getDarkStreak());
        s.put("committedNodeId", run.getCommittedNodeId());
        if (!run.getHeldCards().isEmpty()) s.put("heldCards", snapshotCards(run.getHeldCards()));
        if (run.getMoveBack() != null) s.put("moveBack", run.getMoveBack());
        SiegeTable.Sitting table = run.getTable();
        if (table != null) {
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("offers", table.offers.stream().map(o -> Map.of("owner", o.ownerId(), "spec", o.specId())).toList());
            t.put("draw", table.draw);
            if (table.result != null) t.put("result", table.result);
            s.put("table", t);
        }
        // Unlike a random broker shop, an event's promised recruit must survive a restart.
        if (run.isInBroker() && run.isBrokerEncounter()) {
            run.getBrokerOptions().stream().filter(o -> "BROKER".equals(o.kind)).findFirst().ifPresent(o -> {
                s.put("wandererOffer", o.sieglingId);
                s.put("wandererTaken", o.used);
                s.put("wandererOutcome", run.getLastReward());
                s.put("wandererScene", wandererScene(run));
                if (run.getPendingRecruit() != null) s.put("wandererReveal", run.getPendingRecruit());
            });
        }
        if (run.getBattle() == null && run.getMercenary() != null) {
            s.put("mercenaryCard", run.getMercenary().getArtCardId());
        }
        if (run.getKnightUnit() != null) {
            s.put("knightHp", run.getKnightUnit().getHp());
            s.put("knightMaxHp", run.getKnightUnit().getMaxHp());
            s.put("knightBaseMaxHp", run.getKnightUnit().getBaseMaxHp());
            s.put("knightLevel", run.getKnightUnit().getLevel());
            s.put("knightXp", run.getKnightUnit().getXp());
        }
        List<Map<String, Object>> party = new ArrayList<>();
        for (Combatant c : run.getParty()) {
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("id", c.getId());
            p.put("sourceCardId", c.getSourceCardId());
            p.put("hp", c.getHp());
            p.put("maxHp", c.getMaxHp());
            p.put("baseMaxHp", c.getBaseMaxHp());
            p.put("level", c.getLevel());
            p.put("xp", c.getXp());
            p.put("position", c.getPosition());
            p.put("itemId", c.getItemId());
            p.put("baseSpeed", c.getBaseSpeed());
            party.add(p);
        }
        s.put("party", party);
        s.put("pendingAmps", new ArrayList<>(run.getPendingAmps()));
        s.put("discoveredSieglings", new ArrayList<>(run.getDiscoveredSieglingIds()));
        s.put("inventory", new ArrayList<>(run.getInventory()));
        s.put("knightBag", new ArrayList<>(run.getKnightBag()));
        List<Map<String, Object>> deck = new ArrayList<>();
        for (SiegeCard card : run.getDeckTemplates()) {
            Map<String, Object> d = new LinkedHashMap<>();
            d.put("iid", card.getInstanceId());
            d.put("owner", card.getOwnerId());
            d.put("spec", specToMap(card.getSpec()));
            deck.add(d);
        }
        s.put("deck", deck);
        List<Map<String, Object>> map = new ArrayList<>();
        for (SiegeNode node : run.getMap()) {
            Map<String, Object> n = new LinkedHashMap<>();
            n.put("id", node.getId());
            n.put("row", node.getRow());
            n.put("col", node.getCol());
            n.put("type", node.getType().name());
            n.put("label", node.getLabel());
            n.put("cleared", node.isCleared());
            n.put("next", new ArrayList<>(node.getNext()));
            n.put("revealed", node.isRevealed());
            // Rare flags are written only when set, to keep an Endless map's save small.
            if (node.isSealed()) n.put("sealed", true);
            if (node.getSealedOver() != null) n.put("sealedOver", node.getSealedOver());
            if (node.isDarkSpoils()) n.put("darkSpoils", true);
            if (node.isLit()) n.put("lit", true);
            map.add(n);
        }
        s.put("map", map);
        if (run.getBattle() != null) {
            s.put("battle", snapshotBattle(run.getBattle()));
        }
        return s;
    }

    private Map<String, Object> snapshotBattle(SiegeBattle battle) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("nodeType", battle.getNodeType().name());
        b.put("phase", battle.getPhase().name());
        b.put("actionPoints", battle.getActionPoints());
        b.put("roundNumber", battle.getRoundNumber());
        b.put("playerActsFirst", battle.isPlayerActsFirst());
        b.put("playerSpeed", battle.getPlayerSpeed());
        b.put("enemySpeed", battle.getEnemySpeed());
        b.put("knightCharge", battle.getKnightCharge());
        b.put("leadId", battle.getLeadId());
        b.put("advantageOrder", new ArrayList<>(battle.getAdvantageOrder()));
        b.put("advantageIndex", battle.getAdvantageIndex());
        b.put("advantageCycle", battle.getAdvantageCycle());
        b.put("log", new ArrayList<>(battle.getLog()));
        b.put("turnLog", new ArrayList<>(battle.getTurnLog()));
        b.put("killCredit", new LinkedHashMap<>(battle.getKillCredit()));
        b.put("cardsPlayedThisTurn", battle.getCardsPlayedThisTurn());
        b.put("playCounts", new LinkedHashMap<>(battle.getPlayCounts()));
        List<Map<String, Object>> combatants = new ArrayList<>();
        for (Combatant c : battle.getCombatants()) {
            combatants.add(snapshotCombatant(c));
        }
        b.put("combatants", combatants);
        b.put("deck", snapshotCards(battle.getDeck()));
        b.put("hand", snapshotCards(battle.getHand()));
        b.put("discard", snapshotCards(battle.getDiscard()));
        return b;
    }

    private List<Map<String, Object>> snapshotCards(List<SiegeCard> cards) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (SiegeCard card : cards) {
            Map<String, Object> d = new LinkedHashMap<>();
            d.put("iid", card.getInstanceId());
            d.put("owner", card.getOwnerId());
            d.put("spec", specToMap(card.getSpec()));
            out.add(d);
        }
        return out;
    }

    private Map<String, Object> snapshotCombatant(Combatant c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", c.getId());
        m.put("name", c.getName());
        m.put("element", c.getElement() == null ? null : c.getElement().name());
        m.put("side", c.getSide().name());
        m.put("knight", c.isKnight());
        m.put("artUrl", c.getArtUrl());
        m.put("shadeOf", c.getShadeOf());
        m.put("maxHp", c.getMaxHp());
        m.put("hp", c.getHp());
        m.put("shield", c.getShield());
        m.put("shieldExpiryRound", c.getShieldExpiryRound());
        m.put("battleMaxHpBonus", c.getBattleMaxHpBonus());
        if (c.getWitheredMaxHp() > 0) m.put("witheredMaxHp", c.getWitheredMaxHp());
        m.put("speed", c.getSpeed());
        m.put("baseSpeed", c.getBaseSpeed());
        m.put("baseMaxHp", c.getBaseMaxHp());
        m.put("level", c.getLevel());
        m.put("xp", c.getXp());
        // Only the battle-long part: timed buffs ride in their own list with the
        // absolute round they lapse on, so a run resumed mid-battle keeps each
        // buff's remaining window instead of freezing it at full duration.
        m.put("attackBuff", c.getBaseAttackBuff());
        List<Map<String, Object>> timedBuffs = new ArrayList<>();
        for (Combatant.TimedBuff buff : c.getTimedBuffs()) {
            Map<String, Object> bm = new LinkedHashMap<>();
            bm.put("stat", buff.stat().name());
            bm.put("amount", buff.amount());
            bm.put("expiryRound", buff.expiryRound());
            bm.put("sourceId", buff.sourceId());
            timedBuffs.add(bm);
        }
        m.put("timedBuffs", timedBuffs);
        m.put("position", c.getPosition());
        m.put("sourceCardId", c.getSourceCardId());
        m.put("artCardId", c.getArtCardId());
        m.put("leader", c.isLeader());
        m.put("itemId", c.getItemId());
        m.put("apSpent", c.getApSpent());
        if (c.isSignatureUsed()) m.put("signatureUsed", true);
        if (c.getMendsUsed() > 0) m.put("mendsUsed", c.getMendsUsed());
        // Battle evolutions are battle-scoped: without the pre-evolution form the
        // post-battle revert in SiegeCombatEngine#clearBattleBuffs has nothing to
        // walk back to, and a run resumed mid-battle would keep the evolved form
        // permanently. The chain is at most two links deep (stage 1 → 2 → 3).
        if (c.getEvolvedFrom() != null) {
            m.put("evolvedFrom", snapshotCombatant(c.getEvolvedFrom()));
        }
        Map<String, Integer> statuses = new LinkedHashMap<>();
        c.getStatuses().forEach((k, v) -> statuses.put(k.name(), v));
        m.put("statuses", statuses);
        List<Map<String, Object>> abilities = new ArrayList<>();
        for (AbilitySpec spec : c.getAbilities()) abilities.add(specToMap(spec));
        m.put("abilities", abilities);
        m.put("intent", c.getIntent() == null ? null : specToMap(c.getIntent()));
        m.put("intentPosition", c.getIntentPosition());
        return m;
    }

    @SuppressWarnings("unchecked")
    private SiegeBattle restoreBattle(Map<String, Object> b) {
        SiegeBattle battle = new SiegeBattle(NodeType.valueOf(String.valueOf(b.get("nodeType"))));
        battle.setPhase(BattlePhase.valueOf(String.valueOf(b.get("phase"))));
        battle.setActionPoints(intVal(b.get("actionPoints"), SiegeBattle.ACTIONS_PER_TURN));
        battle.setRoundNumber(intVal(b.get("roundNumber"), 0));
        battle.setPlayerActsFirst(!Boolean.FALSE.equals(b.get("playerActsFirst")));
        battle.setPlayerSpeed(intVal(b.get("playerSpeed"), 0));
        battle.setEnemySpeed(intVal(b.get("enemySpeed"), 0));
        battle.setKnightCharge(intVal(b.get("knightCharge"), 0));
        battle.setLeadId(b.get("leadId") == null ? null : String.valueOf(b.get("leadId")));
        for (Object id : (List<Object>) b.getOrDefault("advantageOrder", List.of())) {
            battle.getAdvantageOrder().add(String.valueOf(id));
        }
        int advantageIndex = intVal(b.get("advantageIndex"), battle.getAdvantageOrder().isEmpty() ? -1 : 0);
        if (!battle.getAdvantageOrder().isEmpty()
                && (advantageIndex < 0 || advantageIndex >= battle.getAdvantageOrder().size())) advantageIndex = 0;
        battle.setAdvantageIndex(advantageIndex);
        battle.setAdvantageCycle(intVal(b.get("advantageCycle"), 0));
        for (Object line : (List<Object>) b.getOrDefault("log", List.of())) {
            battle.log(String.valueOf(line));
        }
        for (Object entry : (List<Object>) b.getOrDefault("turnLog", List.of())) {
            battle.getTurnLog().add((Map<String, Object>) entry);
        }
        Object killCredit = b.get("killCredit");
        if (killCredit instanceof Map) {
            ((Map<String, Object>) killCredit).forEach((k, v) -> battle.getKillCredit().put(k, intVal(v, 0)));
        }
        battle.setCardsPlayedThisTurn(intVal(b.get("cardsPlayedThisTurn"), 0));
        if (b.get("playCounts") instanceof Map<?, ?> counts) {
            counts.forEach((k, v) -> battle.getPlayCounts().put(String.valueOf(k), intVal(v, 0)));
        }
        for (Object c : (List<Object>) b.getOrDefault("combatants", List.of())) {
            battle.getCombatants().add(restoreCombatant((Map<String, Object>) c));
        }
        for (Object d : (List<Object>) b.getOrDefault("deck", List.of())) battle.getDeck().add(restoreSiegeCard((Map<String, Object>) d));
        for (Object d : (List<Object>) b.getOrDefault("hand", List.of())) battle.getHand().add(restoreSiegeCard((Map<String, Object>) d));
        for (Object d : (List<Object>) b.getOrDefault("discard", List.of())) battle.getDiscard().add(restoreSiegeCard((Map<String, Object>) d));
        return battle;
    }

    private SiegeCard restoreSiegeCard(Map<String, Object> d) {
        return new SiegeCard(String.valueOf(d.get("iid")), String.valueOf(d.get("owner")),
                specFromMap((Map<String, Object>) d.get("spec")));
    }

    @SuppressWarnings("unchecked")
    private Combatant restoreCombatant(Map<String, Object> m) {
        Element element = m.get("element") == null ? null : Element.valueOf(String.valueOf(m.get("element")));
        Side side = Side.valueOf(String.valueOf(m.get("side")));
        boolean knight = Boolean.TRUE.equals(m.get("knight"));
        int baseSpeed = intVal(m.get("baseSpeed"), 1);
        int snapMaxHp = intVal(m.get("maxHp"), 1);
        int snapHp = intVal(m.get("hp"), snapMaxHp);
        Combatant c = new Combatant(String.valueOf(m.get("id")), String.valueOf(m.get("name")), element, side,
                snapMaxHp, baseSpeed,
                m.get("artUrl") == null ? null : String.valueOf(m.get("artUrl")), knight);
        // Leveling first: set the pre-level base, then load XP (re-derives level and
        // rescales max HP from base — never compounds). HP is applied afterwards.
        c.setBaseMaxHp(intVal(m.get("baseMaxHp"), snapMaxHp));
        c.loadLeveling(intVal(m.get("xp"), 0));
        // A health_boost widens max HP for the battle, so it has to be back in place
        // before HP is applied or the snapshotted HP clamps down to the unboosted max.
        c.setBattleMaxHpBonus(intVal(m.get("battleMaxHpBonus"), 0));
        c.setWitheredMaxHp(intVal(m.get("witheredMaxHp"), 0));
        c.setHp(snapHp);
        c.setShield(intVal(m.get("shield"), 0));
        c.setShieldExpiryRound(intVal(m.get("shieldExpiryRound"), 0));
        c.setSpeed(intVal(m.get("speed"), baseSpeed));
        c.addAttackBuff(intVal(m.get("attackBuff"), 0));
        if (m.get("timedBuffs") instanceof List<?> buffs) {
            for (Object raw : buffs) {
                if (!(raw instanceof Map<?, ?> bm)) continue;
                Object stat = bm.get("stat");
                if (stat == null) continue;
                c.loadTimedBuff(new Combatant.TimedBuff(
                        Combatant.BuffStat.valueOf(String.valueOf(stat)),
                        intVal(bm.get("amount"), 0),
                        intVal(bm.get("expiryRound"), 0),
                        bm.get("sourceId") == null ? null : String.valueOf(bm.get("sourceId"))));
            }
        }
        c.setPosition(intVal(m.get("position"), -1));
        c.setSourceCardId(m.get("sourceCardId") == null ? null : String.valueOf(m.get("sourceCardId")));
        // Without this a run resumed mid-battle keeps the shade's art and "Shade of X"
        // name but loses the badge, so the same foe renders differently after a reload.
        c.setShadeOf(m.get("shadeOf") == null ? null : String.valueOf(m.get("shadeOf")));
        // Same reason, for size: a resumed boss without this shrinks back to stage-1 art.
        c.setArtCardId(m.get("artCardId") == null ? null : String.valueOf(m.get("artCardId")));
        // And for the squad badge: a resumed boss would otherwise read as one of its
        // own minions.
        c.setLeader(Boolean.TRUE.equals(m.get("leader")));
        if (m.get("itemId") != null) c.setItemId(String.valueOf(m.get("itemId")));
        c.setApSpent(intVal(m.get("apSpent"), 0));
        c.setSignatureUsed(Boolean.TRUE.equals(m.get("signatureUsed")));
        c.setMendsUsed(intVal(m.get("mendsUsed"), 0));
        if (m.get("evolvedFrom") instanceof Map) {
            // Battle evolutions set max HP from the evolved form's formula and only
            // copy level/XP (no applyLevel). loadLeveling above would re-scale that
            // already-elevated pool — honour the snapshotted HP instead.
            c.setEvolvedFrom(restoreCombatant((Map<String, Object>) m.get("evolvedFrom")));
            c.setMaxHp(snapMaxHp);
            c.setHp(snapHp);
        }
        Object statuses = m.get("statuses");
        if (statuses instanceof Map) {
            ((Map<String, Object>) statuses).forEach((k, v) -> c.applyStatus(StatusKind.valueOf(k), intVal(v, 1)));
        }
        Object abilities = m.get("abilities");
        if (abilities instanceof List) {
            for (Object a : (List<Object>) abilities) c.getAbilities().add(specFromMap((Map<String, Object>) a));
        }
        Object intent = m.get("intent");
        if (intent instanceof Map) {
            c.setIntent(specFromMap((Map<String, Object>) intent));
        }
        c.setIntentPosition(intVal(m.get("intentPosition"), -1));
        return c;
    }

    private Map<String, Object> specToMap(AbilitySpec spec) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("id", spec.id());
        s.put("name", spec.name());
        s.put("element", spec.element() == null ? null : spec.element().name());
        s.put("effect", spec.effect().name());
        s.put("value", spec.value());
        s.put("target", spec.target().name());
        s.put("cost", spec.actionCost());
        s.put("desc", spec.description());
        s.put("status", spec.status() == null ? null : spec.status().name());
        s.put("statusChance", spec.statusChance());
        s.put("durationRounds", spec.durationRounds());
        if (spec.hasRider()) {
            s.put("rider", spec.rider().name());
            s.put("riderValue", spec.riderValue());
        }
        if (!spec.mods().isEmpty()) s.put("mods", CardMod.names(spec.mods()));
        if (spec.infuse() != null) s.put("infuse", spec.infuse().name());
        return s;
    }

    @SuppressWarnings("unchecked")
    private Optional<SiegeRun> restoreRun(String token, Map<String, Object> s) {
        try {
            TrainerCard knight = content.findKnight(String.valueOf(s.get("knightId"))).orElse(null);
            if (knight == null) return Optional.empty();
            SiegeRun run = new SiegeRun(token);
            run.setOwnerId(str(s.get("ownerId")));
            run.setKnightId(knight.getId());
            run.setKnightName(knight.getName());
            run.setKnightElement(knight.getElement());
            run.setKnightActive(content.knightActiveSpec(knight));
            // A checkpoint predating the level crossover has no stored standing —
            // it resumes at level 1, exactly as it was played.
            int accountLevel = SiegeTuning.clampAccountLevel(intVal(s.get("knightAccountLevel"), 1));
            run.setKnightAccountLevel(accountLevel);
            run.setKnightRarity(knight.getRarity());
            run.setKnightPassiveDesc(content.knightPassiveDescription(knight, accountLevel));
            KnightPassive passive = content.knightPassiveKind(knight);
            run.setKnightPassive(passive);
            run.setKnightPassiveValue(content.knightPassiveValue(passive, accountLevel, knight.getRarity()));
            Combatant knightUnit = content.toKnightCombatant(knight);
            // Restore the pre-level base then load XP (re-derives level + rescales HP).
            knightUnit.setBaseMaxHp(intVal(s.get("knightBaseMaxHp"), knightUnit.getBaseMaxHp()));
            knightUnit.loadLeveling(intVal(s.get("knightXp"), 0));
            knightUnit.setHp(intVal(s.get("knightHp"), knightUnit.getMaxHp()));
            run.setKnightUnit(knightUnit);
            run.setGold(intVal(s.get("gold"), 0));
            String modeName = String.valueOf(s.get("mode"));
            RunMode mode = "ENDLESS".equals(modeName) ? RunMode.ENDLESS
                    : "BATTLEGROUNDS".equals(modeName) ? RunMode.BATTLEGROUNDS : RunMode.STANDARD;
            run.setMode(mode);
            if (s.get("seed") instanceof Number seed) {
                run.setSeed(seed.longValue());
                run.setRngStep(s.get("rngStep") instanceof Number step ? step.longValue() : 0L);
            }
            if (s.get("challengeWeek") != null) run.setChallengeWeek(String.valueOf(s.get("challengeWeek")));
            if (mode == RunMode.BATTLEGROUNDS) {
                run.setBgTier(intVal(s.get("bgTier"), 1));
                run.setAverageVeteranLevel(intVal(s.get("averageVeteranLevel"), 0));
                run.setBgTierScalar(s.get("bgTierScalar") instanceof Number sc
                        ? sc.doubleValue() : SiegeTuning.bgTierScalar(run.getBgTier()));
                if (s.get("boons") instanceof List<?> bl) {
                    for (Object b : bl) run.getBoons().add(String.valueOf(b));
                }
                if (s.get("boonOffer") instanceof List<?> bo) {
                    for (Object b : bo) run.getBoonOffer().add(String.valueOf(b));
                }
                run.setAwaitingBoonPick(Boolean.TRUE.equals(s.get("awaitingBoonPick")));
                if (s.get("sourceTeamIds") instanceof List<?> tl) {
                    for (Object t : tl) run.getSourceTeamIds().add(String.valueOf(t));
                }
            }
            run.getScoreTally().restore(s.get("scoreTally"), intVal(s.get("score"), 0));
            run.setLoop(intVal(s.get("loop"), 0));
            run.setNodesCleared(intVal(s.get("nodesCleared"), 0));
            run.setBossKills(intVal(s.get("bossKills"), 0));
            run.setLand(SiegeLand.byId(str(s.get("landId"))));
            if (s.get("landHistory") instanceof List<?> history) {
                for (Object id : history) if (SiegeLand.byId(String.valueOf(id)) != null) run.getLandHistory().add(String.valueOf(id));
            }
            run.getJournal().restore(s.get("journal"));
            run.setHistoryRecorded(Boolean.TRUE.equals(s.get("historyRecorded")));
            if (s.get("landBoons") instanceof List<?> boons) {
                for (Object id : boons) if (SiegeLandBoon.byId(String.valueOf(id)) != null && !run.getLandBoons().contains(String.valueOf(id))) run.getLandBoons().add(String.valueOf(id));
            }
            if (s.get("landBoonOffer") instanceof List<?> offer) {
                for (Object id : offer) if (SiegeLandBoon.byId(String.valueOf(id)) != null && !run.getLandBoons().contains(String.valueOf(id))) run.getLandBoonOffer().add(String.valueOf(id));
            }
            // Old saves get a stable elemental land without rerolling their map or battle.
            if (run.getLand() == null) {
                run.setLand(SiegeLand.byId(knight.getElement() == null ? "fire" : knight.getElement().name().toLowerCase(java.util.Locale.ROOT)));
                if (run.getLand() == null) run.setLand(SiegeLand.byId("fire"));
                run.getLandHistory().add(run.getLand().id());
            }
            run.setEnemiesDefeated(intVal(s.get("enemiesDefeated"), 0));
            run.setGoldEarnedTotal(intVal(s.get("goldEarnedTotal"), 0));
            run.setCurrentNodeId(intVal(s.get("currentNodeId"), -1));
            run.setOil(intVal(s.get("oil"), SiegeTuning.LANTERN_START_OIL));
            run.setPathfinderUsed(Boolean.TRUE.equals(s.get("pathfinderUsed")));
            if (s.get("dealt") instanceof List<?> dealt) dealt.forEach(d -> run.getDealt().add(String.valueOf(d)));
            run.setWatcherName(str(s.get("watcherName")));
            run.setWatcherSeals(intVal(s.get("watcherSeals"), 0));
            run.setDarkStreak(intVal(s.get("darkStreak"), 0));
            run.setCommittedNodeId(intVal(s.get("committedNodeId"), -1));
            if (s.get("heldCards") instanceof List<?> held) {
                for (Object d : held) run.getHeldCards().add(cardFromMap((Map<String, Object>) d));
            }
            if (s.get("moveBack") instanceof Map<?, ?> back) run.setMoveBack(new LinkedHashMap<>((Map<String, Object>) back));
            if (s.get("table") instanceof Map<?, ?> t) {
                List<SiegeTable.Offer> offers = new ArrayList<>();
                for (Object o : (List<?>) t.get("offers")) {
                    Map<?, ?> offer = (Map<?, ?>) o;
                    offers.add(new SiegeTable.Offer(str(offer.get("owner")), str(offer.get("spec"))));
                }
                SiegeTable.Sitting table = new SiegeTable.Sitting(offers, intVal(t.get("draw"), SiegeTuning.TABLE_TOKENS));
                if (t.get("result") instanceof Map<?, ?> r) table.result = new LinkedHashMap<>((Map<String, Object>) r);
                run.setTable(table);
            }
            if (s.get("wandererOffer") instanceof String id) {
                findRecruitCard(id).ifPresent(card -> {
                    openWandererEncounter(run, card);
                    if (s.get("wandererScene") instanceof Map<?, ?> scene) {
                        run.setWandererScene(new SiegeRun.WandererScene(str(scene.get("source")),
                                str(scene.get("title")), str(scene.get("icon")),
                                str(scene.get("land")), str(scene.get("art"))));
                    }
                    if (Boolean.TRUE.equals(s.get("wandererTaken"))) {
                        run.getBrokerOptions().forEach(o -> o.used = true);
                    }
                    run.setLastReward(str(s.get("wandererOutcome")));
                    if (s.get("wandererReveal") instanceof Map<?, ?> reveal) {
                        run.setPendingRecruit(new LinkedHashMap<>((Map<String, Object>) reveal));
                    }
                });
            }
            if (s.get("mercenaryCard") instanceof String id) {
                content.findAnySiegling(id).ifPresent(card -> contractMercenary(run, card));
            }
            if (s.get("inventory") instanceof List) {
                for (Object it : (List<Object>) s.get("inventory")) run.getInventory().add(String.valueOf(it));
            }
            // Resuming must not forget what the run already found — those unlocks
            // are only banked when it ends.
            if (s.get("discoveredSieglings") instanceof List) {
                for (Object it : (List<Object>) s.get("discoveredSieglings")) {
                    run.getDiscoveredSieglingIds().add(String.valueOf(it));
                }
            }
            if (s.get("knightBag") instanceof List) {
                for (Object it : (List<Object>) s.get("knightBag")) run.getKnightBag().add(String.valueOf(it));
            }
            // An amplification pick the player closed the app on is still owed.
            if (s.get("pendingAmps") instanceof List) {
                for (Object it : (List<Object>) s.get("pendingAmps")) {
                    if (it instanceof Map<?, ?> offer) {
                        run.getPendingAmps().add(new LinkedHashMap<>((Map<String, Object>) offer));
                    }
                }
            }

            for (Map<String, Object> p : (List<Map<String, Object>>) s.get("party")) {
                String sourceId = String.valueOf(p.get("sourceCardId"));
                SieglingCard src = content.findAnySiegling(sourceId).orElse(null);
                if (src == null) return Optional.empty(); // catalog changed under us
                int innateHp = 18 + src.getHealth() * 4;
                // baseMaxHp is the pre-level base; legacy snapshots (pre-leveling) fall
                // back to the innate formula and restore as level 1.
                int baseMaxHp = intVal(p.get("baseMaxHp"), intVal(p.get("maxHp"), innateHp));
                Combatant m = new Combatant(String.valueOf(p.get("id")), src.getName(), src.getElement(),
                        Side.PLAYER, baseMaxHp, Math.max(4, src.getSpeed()), src.getCardArtUrl());
                m.setSourceCardId(sourceId);
                m.setBaseSpeed(intVal(p.get("baseSpeed"), Math.max(4, src.getSpeed())));
                m.setBaseMaxHp(baseMaxHp);
                m.loadLeveling(intVal(p.get("xp"), 0)); // re-derives level, rescales max HP from base
                m.setHp(intVal(p.get("hp"), m.getMaxHp()));
                m.setPosition(intVal(p.get("position"), run.getParty().size()));
                if (p.get("itemId") != null) m.setItemId(String.valueOf(p.get("itemId")));
                run.getParty().add(m);
            }
            for (Map<String, Object> d : (List<Map<String, Object>>) s.get("deck")) {
                run.getDeckTemplates().add(cardFromMap(d));
            }
            for (Map<String, Object> n : (List<Map<String, Object>>) s.get("map")) {
                SiegeNode node = new SiegeNode(intVal(n.get("id"), 0), intVal(n.get("row"), 0),
                        intVal(n.get("col"), 0), NodeType.valueOf(String.valueOf(n.get("type"))),
                        String.valueOf(n.get("label")));
                node.setCleared(Boolean.TRUE.equals(n.get("cleared")));
                // A map saved before cards could be face-down has no key: it was all on show, and stays so.
                node.setRevealed(!Boolean.FALSE.equals(n.get("revealed")));
                node.setSealed(Boolean.TRUE.equals(n.get("sealed")));
                node.setSealedOver(str(n.get("sealedOver")));
                node.setDarkSpoils(Boolean.TRUE.equals(n.get("darkSpoils")));
                node.setLit(Boolean.TRUE.equals(n.get("lit")));
                for (Object next : (List<Object>) n.get("next")) {
                    node.getNext().add(intVal(next, 0));
                }
                run.getMap().add(node);
            }

            // A live battle takes precedence over the idle party/knight HP above —
            // its combatants ARE the party/knight instances (same objects the
            // combat engine mutates), so restoring it keeps every stat (shield,
            // statuses, position, hand/deck/discard, enemy intents) exact.
            if (s.get("battle") instanceof Map) {
                SiegeBattle battle = restoreBattle((Map<String, Object>) s.get("battle"));
                run.setBattle(battle);
                List<Combatant> restoredParty = new ArrayList<>();
                Combatant restoredKnight = null;
                for (Combatant c : battle.getCombatants()) {
                    if (c.getSide() != Side.PLAYER) continue;
                    if (c.isKnight()) restoredKnight = c; else restoredParty.add(c);
                }
                restoredParty.sort((x, y) -> Integer.compare(x.getPosition(), y.getPosition()));
                run.getParty().clear();
                run.getParty().addAll(restoredParty);
                if (restoredKnight != null) run.setKnightUnit(restoredKnight);
            }

            run.setCheckpointSaved(true);
            run.setLastReward("Welcome back — the expedition resumes from your last checkpoint.");
            return Optional.of(run);
        } catch (Exception ex) {
            return Optional.empty();
        }
    }

    @SuppressWarnings("unchecked")
    private SiegeCard cardFromMap(Map<String, Object> d) {
        return new SiegeCard(String.valueOf(d.get("iid")), String.valueOf(d.get("owner")),
                specFromMap((Map<String, Object>) d.get("spec")));
    }

    private AbilitySpec specFromMap(Map<String, Object> s) {
        Object statusName = s.get("status");
        return new AbilitySpec(
                String.valueOf(s.get("id")),
                String.valueOf(s.get("name")),
                s.get("element") == null ? null : Element.valueOf(String.valueOf(s.get("element"))),
                Effect.valueOf(String.valueOf(s.get("effect"))),
                intVal(s.get("value"), 0),
                TargetKind.valueOf(String.valueOf(s.get("target"))),
                intVal(s.get("cost"), 1),
                s.get("desc") == null ? "" : String.valueOf(s.get("desc")),
                statusName == null ? null : StatusKind.valueOf(String.valueOf(statusName)),
                intVal(s.get("statusChance"), 0),
                // Snapshots written before level-up amplifications carry no rider.
                riderFromSnapshot(s.get("rider")),
                // A retired ATTACK rider restores as the standard shield amp, so a
                // saved swap never comes back carrying an attack buff.
                "ATTACK".equals(String.valueOf(s.get("rider")))
                        ? SiegeTuning.AMP_SWAP_SHIELD : intVal(s.get("riderValue"), 0),
                // Snapshots written before buff durations existed carry none: fall back to
                // the effect default rather than restoring the old battle-long buff.
                intVal(s.get("durationRounds"),
                        SiegeTuning.defaultBuffRounds(Effect.valueOf(String.valueOf(s.get("effect"))))),
                // Snapshots written before card upgrades carry neither; an unknown
                // name (a mod since retired) is dropped rather than failing the load.
                modsFromSnapshot(s.get("mods")),
                statusFromSnapshot(s.get("infuse")));
    }

    private static java.util.Set<CardMod> modsFromSnapshot(Object raw) {
        java.util.EnumSet<CardMod> out = java.util.EnumSet.noneOf(CardMod.class);
        if (raw instanceof List<?> list) {
            for (Object o : list) {
                try { out.add(CardMod.valueOf(String.valueOf(o))); } catch (IllegalArgumentException ignored) { }
            }
        }
        return out;
    }

    private static StatusKind statusFromSnapshot(Object raw) {
        if (raw == null) return null;
        try { return StatusKind.valueOf(String.valueOf(raw)); } catch (IllegalArgumentException ex) { return null; }
    }

    private int intVal(Object value, int fallback) {
        return value instanceof Number n ? n.intValue() : fallback;
    }

    /** Travels to a reachable map node: starts a battle or resolves a rest/treasure stop. */
    Map<String, Object> enterNode(String token, int nodeId) {
        // One step at a time per run: a double tap must not collect a dark bounty twice.
        Session session = requireSession(token);
        synchronized (session) {
            return enterNodeLocked(session.run, nodeId);
        }
    }

    private Map<String, Object> enterNodeLocked(SiegeRun run, int nodeId) {
        if (run.getStatus() != RunStatus.ACTIVE) return serialize(run);
        if (run.getBattle() != null && !run.getBattle().isOver()) return serialize(run); // battle already live
        if (!run.getPendingRewards().isEmpty()) {
            throw new IllegalArgumentException("Choose a reward before moving on.");
        }
        if (!run.reachableNodeIds().contains(nodeId)) {
            throw new IllegalArgumentException("That node is not on a path you can reach.");
        }
        SiegeNode node = run.nodeById(nodeId);
        run.setMapEvent(null);
        run.setMoveBack(null);
        String darkNote = node.isRevealed() ? null : stepInTheDark(run, node);
        run.setCurrentNodeId(nodeId);
        run.setCommittedNodeId(-1);
        run.getJournal().open(run, node);
        if (darkNote != null) {
            Map<String, Object> event = new LinkedHashMap<>();
            event.put("k", "dark");
            event.put("outcome", darkNote);
            run.getJournal().event(event);
        }
        run.getScoreTally().nodeEntered(node.getType());
        run.setLastReward("");
        run.setBossReveal(null); // the boss reveal is a one-shot; travelling dismisses it

        if (node.isBattle()) {
            startNodeBattle(run, node, node.getType(), node.isSealed());
        } else if (node.getType() == NodeType.REST) {
            openCamp(run);
        } else if (node.getType() == NodeType.TREASURE) {
            openCache(run);
        } else if (node.getType() == NodeType.BROKER) {
            openBroker(run);
        } else if (node.getType() == NodeType.SMITH) {
            openSmith(run);
        } else if (node.getType() == NodeType.CARAVAN) {
            openCaravan(run);
        } else if (node.getType() == NodeType.EVENT) {
            openEvent(run);
        } else if (node.getType() == NodeType.RIFT) {
            openRift(run);
        } else if (node.getType() == NodeType.TABLE) {
            openTable(run);
        } else {
            node.setCleared(true);
            checkpoint(run);
        }
        return serialize(run);
    }

    /**
     * Walking onto a face-down card: it turns over, pays for the nerve, and the boss of
     * this Land takes a seal for it. All of that is saved while the party still stands on
     * the stop before, together with a promise to walk on: most stops are not saved while
     * they are open, so without it a player could look at the card, close the app and
     * come back to choose again.
     */
    private String stepInTheDark(SiegeRun run, SiegeNode node) {
        node.setRevealed(true);
        if (node.isBattle()) node.setDarkSpoils(true);
        int gold = earnGold(run, SiegeTuning.darkStepGold(run.getDarkStreak()));
        run.setDarkStreak(run.getDarkStreak() + 1);

        Map<String, Object> event = new LinkedHashMap<>();
        event.put("kind", "DARK");
        event.put("nodeId", node.getId());
        event.put("gold", gold);
        String note = "Walked in the dark: +" + gold + " gold.";
        SiegeNode here = run.currentNode();
        if (here != null && here.getRow() == node.getRow()) {
            // The boss watches the road ahead, so a side road costs no seal.
            event.put("unseen", true);
            return walkOn(run, node, event, note + " " + watcherName(run) + " did not see it.");
        }

        String boss = watcherName(run);
        run.setWatcherSeals(run.getWatcherSeals() + 1);
        // Its own seed, not rng(run): a seal must not shift a Weekly run's shared rolls,
        // and the same step in the same Weekly map must always draw the same answer.
        Random sealRng = new Random(java.util.Objects.hash(runKey(run), node.getId(), "seal-v1"));
        SiegeNode target = SiegeWatch.chooseSeal(run, node, sealRng);
        event.put("seals", run.getWatcherSeals());
        if (target != null) {
            SiegeNode sealed = target.retyped(NodeType.BATTLE, "Sealed");
            sealed.setSealed(true);
            sealed.setRevealed(true);
            sealed.setSealedOver(target.getLabel());
            run.replaceNode(sealed);
            event.put("sealNodeId", sealed.getId());
            event.put("sealedOver", target.getLabel());
            note += " " + boss + " sealed the " + target.getLabel() + " ahead.";
        } else {
            note += " " + boss + " keeps the seal for the fight.";
        }
        return walkOn(run, node, event, note);
    }

    /** Saves a step in the dark with the promise to finish it. */
    private String walkOn(SiegeRun run, SiegeNode node, Map<String, Object> event, String note) {
        run.setMapEvent(event);
        run.setCommittedNodeId(node.getId());
        run.setCheckpointSaved(saveCheckpoint(run));
        return note;
    }

    private static void requireOnTheRoad(SiegeRun run) {
        if (run.getStatus() != RunStatus.ACTIVE) {
            throw new IllegalArgumentException("This expedition has already ended.");
        }
        if (run.getBattle() != null) {
            throw new IllegalArgumentException("The lantern is for the road. Finish the fight first.");
        }
        if (run.reachableNodeIds().isEmpty()) {
            throw new IllegalArgumentException("Finish this stop before lighting the lantern.");
        }
    }

    /**
     * A Siegeling whose element knows the sign goes ahead and turns that one card. It is a
     * look, not a light: no shield in the fight, and a run of dark steps is not broken by it.
     */
    Map<String, Object> scoutCard(String token, int nodeId) {
        Session session = requireSession(token);
        synchronized (session) {
            SiegeRun run = session.run;
            requireOnTheRoad(run);
            if (run.isPathfinderUsed()) {
                throw new IllegalArgumentException("Your warband has already scouted this Land.");
            }
            Map.Entry<SiegeNode, Combatant> scout = SiegeWatch.scouts(run).entrySet().stream()
                    .filter(e -> e.getKey().getId() == nodeId).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Nobody in the warband can read that card."));
            run.setPathfinderUsed(true);
            scout.getKey().setRevealed(true);
            run.setMapEvent(new LinkedHashMap<>(Map.of("kind", "SCOUT", "nodeId", nodeId, "scoutId", scout.getValue().getId())));
            run.setLastReward("");
            checkpoint(run);
            return serialize(run);
        }
    }

    /** Burns one oil to turn over the cards on the party's paths in the next two rows. */
    Map<String, Object> lightLantern(String token) {
        Session session = requireSession(token);
        synchronized (session) {
            SiegeRun run = session.run;
            requireOnTheRoad(run);
            List<SiegeNode> reach = SiegeWatch.lanternReach(run);
            if (reach.isEmpty()) {
                throw new IllegalArgumentException("Every card the light would reach is already face-up.");
            }
            Combatant scout = run.isPathfinderUsed() ? null : SiegeWatch.pathfinder(run);
            if (scout == null && run.getOil() <= 0) {
                throw new IllegalArgumentException("The lantern is dry. Elites, caravans and camps have oil.");
            }
            if (scout != null) run.setPathfinderUsed(true); else run.setOil(run.getOil() - 1);
            for (SiegeNode node : reach) {
                node.setRevealed(true);
                node.setLit(true);
            }
            run.setDarkStreak(0);
            Map<String, Object> event = new LinkedHashMap<>();
            event.put("kind", "LIGHT");
            event.put("nodeIds", reach.stream().map(SiegeNode::getId).toList());
            if (scout != null) event.put("scoutId", scout.getId());
            run.setMapEvent(event);
            run.setLastReward("");
            checkpoint(run);
            return serialize(run);
        }
    }

    /** Generates and starts a battle at the current node, optionally as an ambush. */
    private void startNodeBattle(SiegeRun run, SiegeNode node, NodeType battleType, boolean ambush) {
        List<Element> palette = elementPaletteFor(run);
        if (run.getLand() != null) palette = run.getLand().weightedPalette(palette);
        int segment = SiegeContentService.segmentOf(node.getRow());
        int effFloor = node.getRow() % SiegeContentService.SEGMENT_ROWS + 1
                + segment * 4 + run.getLoop() * 4;
        int partySize = (int) run.getParty().stream().filter(Combatant::isAlive).count()
                + (run.getMercenary() != null ? 1 : 0);
        // Battlegrounds scales enemies off the squad's average veteran level (+8% HP,
        // +5% damage per level), on top of the tier scalar seam. 1.0/1.0 elsewhere.
        double bgHp = run.isBattlegrounds()
                ? SiegeTuning.bgEnemyHpScalar(run.getAverageVeteranLevel(), run.getBgTierScalar()) : 1.0;
        double bgDmg = run.isBattlegrounds()
                ? SiegeTuning.bgEnemyDamageScalar(run.getAverageVeteranLevel(), run.getBgTierScalar()) : 1.0;
        if (run.getMode() == RunMode.ENDLESS) {
            // Rows run on across appended regions, so the row is the true floor.
            int floor = node.getRow() + 1;
            bgHp *= SiegeTuning.endlessEnemyHpScalar(floor);
            bgDmg *= SiegeTuning.endlessEnemyDamageScalar(floor);
        }
        if (run.getLand() != null && run.getLand().badlands()) { bgHp *= 1.25; bgDmg *= 1.15; }
        bgHp *= SiegeTuning.ROAD_FOE_SCALAR;
        bgDmg *= SiegeTuning.ROAD_FOE_SCALAR;
        // Battlegrounds foes already answer to the veterans who march there.
        if (run.getBossKills() == 0 && !run.isBattlegrounds()) bgDmg *= SiegeTuning.FIRST_LAND_DAMAGE_SCALAR;
        // The run's opening fight is a fixed yardstick — same foe for every warband,
        // so the difficulty curve starts from one known point instead of moving with
        // the starting party size. Everything after it scales as usual. Row 0 is
        // always a BATTLE and cleared before any event can ambush you, so
        // "no fight won yet" identifies exactly that first encounter; Battlegrounds
        // opts out because its whole premise is enemies scaled to veteran squads.
        boolean openingFight = run.getEnemiesDefeated() == 0
                && battleType == NodeType.BATTLE
                && !run.isBattlegrounds();
        List<Combatant> enemies = openingFight
                ? content.generateOpeningEnemies(rng(run), palette)
                : content.generateEnemies(battleType, effFloor,
                        Math.max(1, partySize), segment + run.getLoop(), rng(run), palette, bgHp, bgDmg, 0,
                        battleType == NodeType.BOSS ? watcherName(run) : null);
        if (ambush) {
            // Ambush: enemies get the drop on you — extra shield, bite, and haste.
            for (Combatant foe : enemies) {
                foe.addShield(6, SiegeCombatEngine.BATTLE_START_SHIELD_EXPIRY);
                foe.addAttackBuff(3);
                foe.setSpeed(foe.getSpeed() + 6);
            }
        }
        int seals = battleType == NodeType.BOSS ? run.getWatcherSeals() : 0;
        if (seals > 0) {
            for (Combatant foe : enemies) {
                if (!foe.isLeader()) continue;
                int hp = foe.getMaxHp() + (int) Math.round(foe.getMaxHp() * seals * SiegeTuning.SEAL_BOSS_HP_PCT / 100.0);
                foe.setBaseMaxHp(hp);
                foe.setMaxHp(hp);
                foe.setHp(hp);
                foe.addAttackBuff(seals * SiegeTuning.SEAL_BOSS_ATTACK);
            }
        }
        engine.startBattle(run, battleType, enemies, rng(run));
        if (ambush && run.getBattle() != null) run.getBattle().log("Ambush! The enemy struck first.");
        // After startBattle, which clears the shields the last fight left. Only the fight that
        // was on the card: an event that turns into one is not what the lantern showed.
        if (node.isLit() && node.isBattle()) {
            for (Combatant ally : run.getParty()) {
                if (ally.isAlive()) ally.addShield(SiegeTuning.LANTERN_FIGHT_SHIELD, SiegeCombatEngine.BATTLE_START_SHIELD_EXPIRY);
            }
            run.getBattle().log("You lit this road and came ready: the warband starts with "
                    + SiegeTuning.LANTERN_FIGHT_SHIELD + " shield.");
        }
        if (seals > 0) {
            run.getBattle().log(watcherName(run) + " wears " + seals + (seals == 1 ? " seal" : " seals")
                    + " from your steps in the dark: +" + seals * SiegeTuning.SEAL_BOSS_HP_PCT + "% health, +"
                    + seals * SiegeTuning.SEAL_BOSS_ATTACK + " attack.");
        }
    }

    // ---- Broker stall (recruit or swap Siegelings for gold) ----------------

    private static final int MERC_RENT_COST = 55;
    private static final int BROKER_HIRE_COST = 45;
    private static final int BROKER_SWAP_COST = 25;

    /**
     * Opens a broker stall. If the warband has room, Siegelings are for sale to
     * add or swap (plus one mercenary rental). If it is already full, the broker
     * still deals: recruits can only be swapped in for a current member, and two
     * mercenaries are up for rent as a temporary ally for the next battle.
     */
    private void openBroker(SiegeRun run) {
        run.setInBroker(true);
        run.setBrokerEncounter(false);
        run.setWandererScene(null);
        run.getBrokerOptions().clear();
        int oid = 0;
        boolean full = run.getParty().size() >= content.partyMax();
        List<String> names = run.getParty().stream().map(Combatant::getName).toList();
        int recruits = full ? 2 : 3;
        for (SieglingCard s : content.randomRecruits(recruits, names, rng(run), run.getLand())) {
            run.getBrokerOptions().add(CampOption.broker("b" + (oid++), s.getName(), s.getElement(),
                    s.getCardArtUrl(), s.getId(), full ? BROKER_SWAP_COST : BROKER_HIRE_COST));
        }
        for (SieglingCard s : content.mercOffers(full ? 2 : 1, rng(run), run.getLand())) {
            run.getBrokerOptions().add(CampOption.merc("b" + (oid++), s.getName(), s.getElement(),
                    s.getCardArtUrl(), s.getId(), MERC_RENT_COST));
        }
    }

    /**
     * A wandering Siegeling met on an event road when the warband is already
     * full. Rather than silently converting it to an item, the player chooses:
     * swap it in for a current member, take it along as a temporary ally for the
     * next battle, or walk on and accept its parting gift. Both takes are free
     * and the stranger only goes one way, so taking either spends the other.
     */
    private void openWandererEncounter(SiegeRun run, SieglingCard s) {
        run.setInBroker(true);
        run.setBrokerEncounter(true);
        run.setWandererScene(new SiegeRun.WandererScene("battle", "After the Battle", "⚔️",
                run.getLand() == null ? null : run.getLand().id(), "elite"));
        run.getBrokerOptions().clear();
        run.getBrokerOptions().add(CampOption.broker("w0", s.getName(), s.getElement(), s.getCardArtUrl(), s.getId(), 0));
        run.getBrokerOptions().add(CampOption.merc("w1", s.getName(), s.getElement(), s.getCardArtUrl(), s.getId(), 0));
    }

    private Map<String, Object> wandererScene(SiegeRun run) {
        SiegeRun.WandererScene scene = run.getWandererScene();
        if (scene == null) return Map.of();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("source", scene.source());
        result.put("title", scene.title());
        result.put("icon", scene.icon());
        result.put("land", scene.land());
        result.put("art", scene.art());
        return result;
    }

    /** Swap cost for a recruit offer: free from a wandering stranger, else the broker's rate. */
    private int brokerSwapCost(SiegeRun run) {
        return run.isBrokerEncounter() ? 0 : BROKER_SWAP_COST;
    }

    /** Broker recruits are starter forms, but an event wanderer may be an evolved stage. */
    private Optional<SieglingCard> findRecruitCard(String id) {
        return content.findSiegling(id).or(() -> content.findAnySiegling(id));
    }

    /**
     * Rents {@code s} as the next battle's mercenary. Callers check the contract
     * slot and charge any fee first.
     */
    private Combatant contractMercenary(SiegeRun run, SieglingCard s) {
        Combatant merc = content.toMercCombatant(s);
        run.setMercenary(merc);
        run.getMercCards().clear();
        run.getMercCards().addAll(content.mercBoonCards(merc, s));
        return merc;
    }

    /**
     * Releases {@code replaceId} from the warband and seats {@code s} in its slot.
     * The leaver's gear goes back to the bag and its cards leave the deck.
     */
    private Combatant swapIntoWarband(SiegeRun run, SieglingCard s, String replaceId) {
        Combatant leaving = run.getParty().stream()
                .filter(m -> m.getId().equals(replaceId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown party member to swap out."));
        int position = leaving.getPosition();
        if (leaving.getItemId() != null) run.getInventory().add(leaving.getItemId());
        run.getParty().remove(leaving);
        run.getDeckTemplates().removeIf(c -> c.getOwnerId().equals(leaving.getId()));
        // A move the boss holds belongs to its Siegeling, and leaves the run with it.
        run.getHeldCards().removeIf(c -> c.getOwnerId().equals(leaving.getId()));
        Combatant member = content.toPartyCombatant(s, run.getParty().size());
        member.setPosition(position >= 0 ? position : run.getParty().size());
        applyJoinBonus(run, member);
        run.getParty().add(member);
        run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
        noteDiscovery(run, s.getId());
        queueRecruitReveal(run, s, member);
        run.setLastReward(s.getName() + " joins the warband — " + leaving.getName() + " parts ways.");
        return member;
    }

    /**
     * Hires a broker Siegeling. With {@code replaceId} it swaps in for that
     * party member (cheaper — the member is released and its cards leave the
     * deck); without it the recruit joins an open warband slot.
     */
    private Map<String, Object> brokerHireImpl(String token, String optionId, String replaceId) {
        SiegeRun run = require(token);
        if (!run.isInBroker()) throw new IllegalArgumentException("There is no broker here.");
        CampOption pick = run.getBrokerOptions().stream()
                .filter(o -> o.id.equals(optionId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown broker offer."));
        if (pick.used) throw new IllegalArgumentException("That offer has already been taken.");
        if (run.getGold() < pick.cost) throw new IllegalArgumentException("Not enough gold.");

        if ("MERC".equals(pick.kind)) {
            if (run.getMercenary() != null) throw new IllegalArgumentException("A mercenary is already under contract.");
            SieglingCard s = content.findAnySiegling(pick.sieglingId)
                    .orElseThrow(() -> new IllegalArgumentException("That mercenary is gone."));
            run.addGold(-pick.cost);
            Combatant merc = contractMercenary(run, s);
            run.setLastReward(run.isBrokerEncounter()
                    ? s.getName() + " tags along — it fights your NEXT battle as a temporary ally, then goes its own way."
                    : merc.getName() + " is under contract — it fights your NEXT battle with boon cards, then departs.");
            markBrokerTaken(run, pick);
            return serialize(run);
        }

        // Siegeling hire (add to an open slot) or swap (release a current member).
        SieglingCard s = findRecruitCard(pick.sieglingId)
                .orElseThrow(() -> new IllegalArgumentException("That Siegeling is gone."));
        boolean swap = replaceId != null && !replaceId.isBlank() && !"null".equals(replaceId);
        if (!swap && run.getParty().size() >= content.partyMax()) {
            throw new IllegalArgumentException("The warband is full — swap a member or rent a mercenary instead.");
        }
        int cost = swap ? brokerSwapCost(run) : run.isBrokerEncounter() ? 0 : BROKER_HIRE_COST;
        if (run.getGold() < cost) throw new IllegalArgumentException("Not enough gold.");
        if (swap) {
            // Validate the leaver before charging so a bad id never costs gold.
            if (run.getParty().stream().noneMatch(m -> m.getId().equals(replaceId))) {
                throw new IllegalArgumentException("Unknown party member to swap out.");
            }
            run.addGold(-cost);
            swapIntoWarband(run, s, replaceId);
        } else {
            run.addGold(-cost);
            Combatant member = content.toPartyCombatant(s, run.getParty().size());
            member.setPosition(run.getParty().size());
            applyJoinBonus(run, member);
            run.getParty().add(member);
            run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
            noteDiscovery(run, s.getId());
            run.setLastReward(s.getName() + " joined the warband!");
            queueRecruitReveal(run, s, member);
        }
        markBrokerTaken(run, pick);
        return serialize(run);
    }

    /** A wandering stranger goes one way only; a broker's other offers stay open. */
    private void markBrokerTaken(SiegeRun run, CampOption pick) {
        pick.used = true;
        if (run.isBrokerEncounter()) {
            for (CampOption o : run.getBrokerOptions()) o.used = true;
        }
    }

    /** Leaves the broker stall; the node is spent. */
    private Map<String, Object> brokerLeaveImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInBroker()) return serialize(run);
        if (run.isBrokerEncounter() && run.getBrokerOptions().stream().noneMatch(o -> o.used)) {
            SiegeItem it = grantRandomItem(run);
            run.setLastReward("The wanderer goes its own way and leaves you " + (it == null ? "a parting gift" : it.name()) + ".");
        }
        run.setInBroker(false);
        run.setBrokerEncounter(false);
        run.setWandererScene(null);
        run.getBrokerOptions().clear();
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        checkpoint(run);
        return serialize(run);
    }

    // ---- Rest Camp (interactive stop: fire, trader, broker) ---------------

    /** Sets up camp: resting is free; a trader and/or Siegeling broker may be there. */
    private void openCamp(SiegeRun run) {
        run.setInCamp(true);
        run.getCampOptions().clear();
        int oid = 0;
        run.getCampOptions().add(CampOption.rest("c" + (oid++)));
        // Sleep or see: the lamp and the bed want the same hour. Only where there is dark left to cross.
        if (SiegeWatch.oilMatters(run) && run.getOil() < SiegeTuning.LANTERN_MAX_OIL) {
            run.getCampOptions().add(CampOption.trimLamp("lamp",
                    Math.min(SiegeTuning.LANTERN_TRIM_OIL, SiegeTuning.LANTERN_MAX_OIL - run.getOil())));
        }

        // Fallen Siegelings can be revived here for gold: half strength or full.
        for (Combatant member : run.getParty()) {
            if (!member.isAlive()) {
                run.getCampOptions().add(CampOption.revive("c" + (oid++), member.getId(), member.getName(), 50, 35));
                run.getCampOptions().add(CampOption.revive("c" + (oid++), member.getId(), member.getName(), 100, 70));
            }
        }

        // The last camp before a boss always has the trader, so gold always has somewhere to go.
        // The roll is still made there: a Weekly run's shared numbers must not shift.
        SiegeNode here = run.currentNode();
        boolean bossNext = here != null && SiegeWatch.rowInLand(here) == SiegeWatch.LAST_DARK_ROW + 1;
        boolean trader = rng(run).nextInt(100) < 65 || bossNext;
        boolean broker = rng(run).nextInt(100) < 45;
        boolean partyFull = run.getParty().size() >= content.partyMax();

        if (trader) {
            List<Combatant> living = run.getParty().stream().filter(Combatant::isAlive).toList();
            if (!living.isEmpty()) {
                for (int i = 0; i < 2; i++) {
                    Combatant owner = living.get(rng(run).nextInt(living.size()));
                    AbilitySpec spec = content.randomCardRewardFor(owner.getElement(), rng(run));
                    run.getCampOptions().add(CampOption.shopCard("c" + (oid++), spec, owner.getId(), owner.getName(), 25));
                }
            }
            // No meal here: the camp has its own rest, and with a sure trader before every boss
            // a second heal made the mode too easy. The caravan still sells one.
            if (SiegeWatch.oilMatters(run) && run.getOil() < SiegeTuning.LANTERN_MAX_OIL) {
                run.getCampOptions().add(CampOption.shopOil("oil", SiegeTuning.LANTERN_OIL_COST));
            }
            if (!run.getDeckTemplates().isEmpty()) {
                int idx = rng(run).nextInt(run.getDeckTemplates().size());
                AbilitySpec spec = run.getDeckTemplates().get(idx).getSpec();
                run.getCampOptions().add(CampOption.shopUpgrade("c" + (oid++), spec.name(), spec.element(), idx, 20));
            }
        }
        if (broker) {
            List<String> names = run.getParty().stream().map(Combatant::getName).toList();
            String brokerId = "c" + (oid++);
            // A full warband still gets a deal: swap a member out, or rent a
            // temporary ally for the next battle.
            content.randomRecruit(names, rng(run), run.getLand()).ifPresent(s ->
                    run.getCampOptions().add(partyFull
                            ? CampOption.brokerSwap(brokerId, s.getName(), s.getElement(), s.getCardArtUrl(), s.getId(), BROKER_SWAP_COST)
                            : CampOption.broker(brokerId, s.getName(), s.getElement(), s.getCardArtUrl(), s.getId(), BROKER_HIRE_COST)));
            if (partyFull && run.getMercenary() == null) {
                String mercId = "c" + (oid++);
                content.mercOffers(1, rng(run), run.getLand()).forEach(s ->
                        run.getCampOptions().add(CampOption.merc(mercId, s.getName(), s.getElement(),
                                s.getCardArtUrl(), s.getId(), MERC_RENT_COST)));
            }
        }

        run.setCampNote(trader && broker ? "A wandering trader and a Siegeling broker share your fire tonight."
                : trader ? "A wandering trader has set up shop by the fire."
                : broker ? "A Siegeling broker warms their hands at your fire."
                : "A quiet night. The fire crackles; the warband rests easy.");
    }

    /** Uses one camp interaction (each option once; goods cost gold). */
    private Map<String, Object> campChooseImpl(String token, String optionId, String learnerId) {
        SiegeRun run = require(token);
        if (!run.isInCamp()) throw new IllegalArgumentException("The party is not camped.");
        CampOption pick = run.getCampOptions().stream()
                .filter(o -> o.id.equals(optionId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown camp option."));
        if (pick.used) throw new IllegalArgumentException("Already used this stop.");
        if (run.getGold() < pick.cost) throw new IllegalArgumentException("Not enough gold.");
        refuseWhenFull(run, pick);
        String campLearner = shopCardLearner(run, pick, learnerId);
        if (pick.choosesLeaver() && (learnerId == null || run.getParty().stream().noneMatch(m -> m.getId().equals(learnerId)))) {
            throw new IllegalArgumentException("Choose who leaves the warband.");
        }
        if ("MERC".equals(pick.kind) && run.getMercenary() != null) {
            throw new IllegalArgumentException("A mercenary is already under contract.");
        }

        switch (pick.kind) {
            case "REST" -> {
                int healed = 0;
                for (Combatant ally : run.getParty()) {
                    if (ally.isAlive()) {
                        int before = ally.getHp();
                        ally.setHp(before + (int) Math.round(ally.getMaxHp() * 0.4));
                        healed += ally.getHp() - before;
                    }
                }
                if (run.getKnightUnit() != null && run.getKnightUnit().isAlive()) {
                    int before = run.getKnightUnit().getHp();
                    run.getKnightUnit().setHp(before + (int) Math.round(run.getKnightUnit().getMaxHp() * 0.4));
                    healed += run.getKnightUnit().getHp() - before;
                }
                run.setLastReward("The party rests: +" + healed + " HP.");
                spendCampHour(run);
            }
            case "TRIM_LAMP" -> {
                int before = run.getOil();
                run.setOil(before + SiegeTuning.LANTERN_TRIM_OIL);
                run.setLastReward("You sit up with the lamp: +" + (run.getOil() - before) + " oil. Nobody slept.");
                spendCampHour(run);
            }
            case "SHOP_OIL" -> {
                run.addGold(-pick.cost);
                run.setOil(run.getOil() + 1);
                run.setLastReward("Lamp oil bought: one more light for the road.");
            }
            // Not sold at camps any more; a run saved at one may still hold it.
            case "SHOP_HEAL" -> {
                run.addGold(-pick.cost);
                int healed = 0;
                for (Combatant ally : run.getParty()) {
                    if (ally.isAlive()) {
                        int before = ally.getHp();
                        ally.setHp(before + (int) Math.round(ally.getMaxHp() * 0.25));
                        healed += ally.getHp() - before;
                    }
                }
                run.setLastReward("Hot stew! The party recovers " + healed + " HP.");
            }
            case "SHOP_CARD" -> {
                run.addGold(-pick.cost);
                run.getDeckTemplates().add(new SiegeCard(
                        "camp-" + pick.id + "-" + run.getDeckTemplates().size(), campLearner, pick.cardSpec));
                run.setLastReward(boughtCardLine(run, pick, campLearner));
            }
            case "SHOP_UPGRADE" -> {
                run.addGold(-pick.cost);
                int idx = pick.templateIndex;
                if (idx >= 0 && idx < run.getDeckTemplates().size()) {
                    SiegeCard old = run.getDeckTemplates().get(idx);
                    AbilitySpec upgraded = content.upgradeSpec(old.getSpec());
                    run.getDeckTemplates().set(idx, new SiegeCard(old.getInstanceId(), old.getOwnerId(), upgraded));
                    run.setLastReward(old.getSpec().name() + " was honed into " + upgraded.name() + ".");
                }
            }
            case "REVIVE50", "REVIVE100" -> {
                run.addGold(-pick.cost);
                Combatant fallen = run.getParty().stream()
                        .filter(mb -> mb.getId().equals(pick.ownerId) && !mb.isAlive()).findFirst().orElse(null);
                if (fallen != null) {
                    int pct = "REVIVE100".equals(pick.kind) ? 100 : 50;
                    fallen.setHp(Math.max(1, (int) Math.round(fallen.getMaxHp() * (pct / 100.0))));
                    run.setLastReward(fallen.getName() + " rises again at " + pct + "% strength!");
                    // Both revive tiers for this member are spent together.
                    for (CampOption o : run.getCampOptions()) {
                        if (pick.ownerId != null && pick.ownerId.equals(o.ownerId)) o.used = true;
                    }
                }
            }
            case "BROKER" -> {
                run.addGold(-pick.cost);
                content.findSiegling(pick.sieglingId).ifPresent(s -> {
                    Combatant member = content.toPartyCombatant(s, run.getParty().size());
                    member.setPosition(run.getParty().size());
                    applyJoinBonus(run, member);
                    run.getParty().add(member);
                    run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
                    noteDiscovery(run, s.getId());
                    run.setLastReward(s.getName() + " joined the warband!");
                    queueRecruitReveal(run, s, member);
                });
            }
            case "BROKER_SWAP" -> {
                SieglingCard s = findRecruitCard(pick.sieglingId)
                        .orElseThrow(() -> new IllegalArgumentException("That Siegeling is gone."));
                run.addGold(-pick.cost);
                swapIntoWarband(run, s, learnerId);
            }
            case "MERC" -> {
                SieglingCard s = content.findAnySiegling(pick.sieglingId)
                        .orElseThrow(() -> new IllegalArgumentException("That mercenary is gone."));
                run.addGold(-pick.cost);
                Combatant merc = contractMercenary(run, s);
                run.setLastReward(merc.getName() + " is under contract — it fights your NEXT battle with boon cards, then departs.");
            }
            default -> { }
        }
        pick.used = true;
        return serialize(run);
    }

    /** One camp can both sell oil and trim the lamp, so either can find the lantern already full. */
    private static boolean lanternFull(SiegeRun run, CampOption o) {
        return ("SHOP_OIL".equals(o.kind) || "TRIM_LAMP".equals(o.kind)) && run.getOil() >= SiegeTuning.LANTERN_MAX_OIL;
    }

    private static void refuseWhenFull(SiegeRun run, CampOption pick) {
        if (lanternFull(run, pick)) throw new IllegalArgumentException("The lantern is already full.");
    }

    /** Resting and trimming the lamp are one choice: taking either spends both. */
    private static void spendCampHour(SiegeRun run) {
        for (CampOption o : run.getCampOptions()) {
            if ("REST".equals(o.kind) || "TRIM_LAMP".equals(o.kind)) o.used = true;
        }
    }

    /** Breaks camp: the stop is spent and the map opens up again. */
    private Map<String, Object> campLeaveImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInCamp()) return serialize(run);
        run.setInCamp(false);
        run.getCampOptions().clear();
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        checkpoint(run);
        return serialize(run);
    }

    // ---- Cache dig minigame (press your luck) ------------------------------

    private static final int CACHE_MAX_DIGS = 4;

    private void openCache(SiegeRun run) {
        run.setInCache(true);
        run.setCacheDigs(0);
        run.setCacheGold(6 + rng(run).nextInt(6));
        run.setLastReward("");
        run.getCacheOptions().clear();
        // Six cache flavours: three press-your-luck games and three puzzles.
        String game = rollCacheGame(run);
        run.getDealt().add(game);
        if ("DIG".equals(game)) {
            run.setCacheGame("DIG");
        } else if ("CHESTS".equals(game)) {
            run.setCacheGame("CHESTS");
            for (int i = 0; i < 3; i++) {
                run.getCacheOptions().add(CampOption.cache("ch" + i, "CHEST",
                        "Battered chest #" + (i + 1), "Something rattles inside… pick one chest.", 0));
            }
        } else if ("WHEEL".equals(game)) {
            run.setCacheGame("WHEEL");
            run.getCacheOptions().add(CampOption.cache("spin", "WHEEL_SPIN",
                    "Spin the Wheel of Spoils", "Stake 15 gold: it returns x0, x1, x2 or x3.", 15));
            run.getCacheOptions().add(CampOption.cache("walk", "WHEEL_LEAVE",
                    "Pocket the loose coins", "Take a safe 10 gold and move on.", 0));
        } else {
            // The rest are the three puzzle mini-games instead.
            run.setInCache(false);
            openPuzzleMinigame(run, game, "Buried Cache", "💎",
                    "The cache is sealed by an old warden's puzzle — solve it for the loot.");
        }
    }

    private static final List<String> PUZZLES = List.of("LINE", "RPS", "MATCH");

    /** One draw over the caches this Land has not dealt yet; over all of them once it has dealt every one. */
    private String rollCacheGame(SiegeRun run) {
        Map<String, Integer> odds = new LinkedHashMap<>();
        odds.put("DIG", 24);
        odds.put("CHESTS", 21);
        odds.put("WHEEL", 21);
        for (String puzzle : PUZZLES) odds.put(puzzle, 11);
        if (!run.getDealt().containsAll(odds.keySet())) odds.keySet().removeAll(run.getDealt());
        int roll = rng(run).nextInt(odds.values().stream().mapToInt(Integer::intValue).sum());
        for (Map.Entry<String, Integer> game : odds.entrySet()) {
            roll -= game.getValue();
            if (roll < 0) return game.getKey();
        }
        throw new IllegalStateException("The odds cover every roll.");
    }

    /** Resolves a CHESTS / WHEEL cache pick; the cache closes afterwards. */
    private Map<String, Object> cacheChooseImpl(String token, String optionId) {
        SiegeRun run = require(token);
        if (!run.isInCache()) throw new IllegalArgumentException("No cache here.");
        CampOption pick = run.getCacheOptions().stream()
                .filter(o -> o.id.equals(optionId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown cache option."));
        if (pick.used) throw new IllegalArgumentException("Already taken.");
        if (run.getGold() < pick.cost) throw new IllegalArgumentException("Not enough gold.");

        switch (pick.kind) {
            case "CHEST" -> {
                int roll = rng(run).nextInt(100);
                if (roll < 40) {
                    int gold = earnGold(run, 20 + rng(run).nextInt(21));
                    run.setLastReward("The chest spills " + gold + " gold!");
                } else if (roll < 65) {
                    List<Combatant> living = run.getParty().stream().filter(Combatant::isAlive).toList();
                    if (!living.isEmpty()) {
                        Combatant lucky = living.get(rng(run).nextInt(living.size()));
                        lucky.addBaseMaxHp(5);
                        run.setLastReward("A growth elixir! " + lucky.getName() + " gains +5 max HP.");
                    }
                } else if (roll < 85) {
                    int healed = 0;
                    for (Combatant ally : run.getParty()) {
                        if (ally.isAlive()) {
                            int before = ally.getHp();
                            ally.setHp(before + (int) Math.round(ally.getMaxHp() * 0.25));
                            healed += ally.getHp() - before;
                        }
                    }
                    run.setLastReward("Medical supplies! The party recovers " + healed + " HP.");
                } else {
                    for (Combatant ally : run.getParty()) {
                        if (ally.isAlive()) ally.takeDamage(5);
                    }
                    run.setLastReward("A trapped chest! The blast singes the party for 5.");
                }
            }
            case "WHEEL_SPIN" -> {
                run.addGold(-pick.cost);
                int roll = rng(run).nextInt(100);
                int mult = roll < 25 ? 0 : roll < 50 ? 1 : roll < 85 ? 2 : 3;
                if (mult > 0) {
                    int winnings = earnGold(run, pick.cost * mult);
                    run.setLastReward("The wheel lands on x" + mult + " — " + winnings + " gold!");
                } else {
                    run.setLastReward("The wheel lands on x0. The stake is gone.");
                }
            }
            case "WHEEL_LEAVE" -> {
                int gold = earnGold(run, 10);
                run.setLastReward("Pocketed " + gold + " loose gold.");
            }
            default -> { }
        }
        pick.used = true;
        run.setInCache(false);
        run.getCacheOptions().clear();
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        checkpoint(run);
        return serialize(run);
    }

    private int cacheBustChance(SiegeRun run) {
        return Math.min(85, 15 + run.getCacheDigs() * 20);
    }

    /** Digs deeper: more loot, or the cache collapses and unbanked gold is lost. */
    private Map<String, Object> cacheDigImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInCache()) throw new IllegalArgumentException("No cache to dig.");
        int bust = cacheBustChance(run);
        if (rng(run).nextInt(100) < bust) {
            run.setInCache(false);
            run.setCacheGold(0);
            SiegeNode node = run.currentNode();
            if (node != null) node.setCleared(true);
            run.setLastReward("The cache collapses! The unbanked loot is buried…");
            checkpoint(run);
            return serialize(run);
        }
        run.setCacheDigs(run.getCacheDigs() + 1);
        int roll = rng(run).nextInt(100);
        if (roll < 60) {
            int found = 8 + rng(run).nextInt(8);
            run.setCacheGold(run.getCacheGold() + found);
            run.setLastReward("Dug up " + found + " gold — bank it or dig deeper?");
        } else if (roll < 85) {
            List<Combatant> living = run.getParty().stream().filter(Combatant::isAlive).toList();
            if (!living.isEmpty()) {
                Combatant lucky = living.get(rng(run).nextInt(living.size()));
                lucky.addBaseMaxHp(3);
                run.setLastReward("An ancient tonic! " + lucky.getName() + " gains +3 max HP (kept even on a bust).");
            }
        } else {
            List<Combatant> living = run.getParty().stream().filter(Combatant::isAlive).toList();
            if (!living.isEmpty()) {
                Combatant owner = living.get(rng(run).nextInt(living.size()));
                AbilitySpec find = content.randomCardRewardFor(owner.getElement(), rng(run));
                run.getDeckTemplates().add(new SiegeCard(
                        "cache-" + run.getDeckTemplates().size(), owner.getId(), find));
                run.setLastReward("A buried technique! " + owner.getName() + " learns " + find.name() + " (kept even on a bust).");
            }
        }
        // The floor gives way after enough digging: bank automatically.
        if (run.getCacheDigs() >= CACHE_MAX_DIGS) {
            return cacheTakeImpl(token);
        }
        return serialize(run);
    }

    /** Banks the loot and seals the cache. */
    private Map<String, Object> cacheTakeImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInCache()) return serialize(run);
        int banked = earnGold(run, run.getCacheGold());
        run.setInCache(false);
        run.setCacheGold(0);
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        run.setLastReward("Banked " + banked + " gold from the cache.");
        checkpoint(run);
        return serialize(run);
    }

    // ---- Puzzle mini-games (LINE / RPS / MATCH) ----------------------------
    // Server holds all hidden state and validates every outcome — the client is
    // never trusted. Reachable from caches (openCache) and events (openEvent);
    // both frame the puzzle with their own title/prompt/icon. Rewards run through
    // earnGold so the knight's LOOT passive applies, exactly like other caches.

    /** Enters a puzzle mini-game with the given framing and freshly generated hidden state. */
    private void openPuzzleMinigame(SiegeRun run, String type, String title, String icon, String prompt) {
        run.setInMinigame(true);
        run.setMinigameType(type);
        run.setMinigameTitle(title);
        run.getJournal().retitle(title);
        run.setMinigameIcon(icon);
        run.setMinigamePrompt(prompt);
        run.setLastReward("");
        switch (type) {
            case "LINE" -> run.setMinigameState(SiegePuzzles.generateLine(rng(run)));
            case "RPS" -> run.setMinigameState(SiegePuzzles.generateRps(rng(run)));
            default -> run.setMinigameState(SiegePuzzles.generateMatch(rng(run)));
        }
    }

    /** Closes the puzzle and clears the node, mirroring how a cache seals itself. */
    private void endMinigame(SiegeRun run) {
        journalOutcome(run, "puzzle");
        run.setInMinigame(false);
        run.setMinigameState(null);
        run.setMinigameType("");
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        checkpoint(run);
    }

    /** LINE: validate the submitted paths; a full solve pays a large reward. */
    Map<String, Object> minigameLineSubmit(String token, Object rawPaths) {
        SiegeRun run = require(token);
        if (!run.isInMinigame() || !"LINE".equals(run.getMinigameType())) {
            throw new IllegalArgumentException("There is no line puzzle to solve here.");
        }
        SiegePuzzles.LineBoard board = (SiegePuzzles.LineBoard) run.getMinigameState();
        List<List<int[]>> paths = parseLinePaths(rawPaths, board.colors());
        if (!SiegePuzzles.validateLine(board, paths)) {
            throw new IllegalArgumentException(
                    "The circuit isn't solved — every colour must link its runes without crossing or reusing a tile.");
        }
        int gold = earnGold(run, 40 + rng(run).nextInt(21)); // 40–60: a large cache-tier reward
        awardPartyXp(run, SiegeTuning.XP_PUZZLE_PERFECT); // solving the circuit is a perfect clear
        run.setLastReward("Every rune connects — the seal shatters! +" + gold + " gold.");
        endMinigame(run);
        return serialize(run);
    }

    /** LINE: bail out for a small consolation instead of solving. */
    Map<String, Object> minigameGiveUp(String token) {
        SiegeRun run = require(token);
        if (!run.isInMinigame()) return serialize(run);
        int gold = earnGold(run, 8);
        run.setLastReward("You step away from the puzzle and pocket a few loose coins. +" + gold + " gold.");
        endMinigame(run);
        return serialize(run);
    }

    /** RPS: resolve one round of the committed best-of-three; win the match for good gold. */
    Map<String, Object> minigameRpsThrow(String token, String choice) {
        SiegeRun run = require(token);
        if (!run.isInMinigame() || !"RPS".equals(run.getMinigameType())) {
            throw new IllegalArgumentException("There is no wager to play here.");
        }
        String player = choice == null ? "" : choice.toUpperCase(java.util.Locale.ROOT);
        if (!SiegePuzzles.isRpsThrow(player)) throw new IllegalArgumentException("Throw rock, paper or scissors.");
        SiegePuzzles.RpsMatch match = (SiegePuzzles.RpsMatch) run.getMinigameState();
        if (match.over || match.round >= match.npcThrows.size()) {
            throw new IllegalArgumentException("The match is already decided.");
        }
        String npc = match.npcThrows.get(match.round);
        int result = SiegePuzzles.rpsOutcome(player, npc);
        String verdict = result > 0 ? "you win" : result < 0 ? "you lose" : "a tie";
        if (result > 0) match.playerWins++;
        else if (result < 0) match.npcWins++;
        match.log.add("Round " + (match.round + 1) + ": " + player + " vs " + npc + " — " + verdict + ".");
        match.round++;

        boolean decided = match.playerWins >= 2 || match.npcWins >= 2 || match.round >= match.npcThrows.size();
        if (decided) {
            match.over = true;
            match.playerWon = match.playerWins > match.npcWins;
            if (match.playerWon) {
                int gold = earnGold(run, 30 + rng(run).nextInt(16)); // 30–45
                awardPartyXp(run, SiegeTuning.XP_PUZZLE_PERFECT); // winning the match is a clear
                run.setLastReward("You take the match " + match.playerWins + "–" + match.npcWins
                        + "! The gambler pays up: +" + gold + " gold.");
            } else {
                int gold = earnGold(run, 8);
                run.setLastReward("The gambler wins " + match.npcWins + "–" + match.playerWins
                        + ". They flick you " + gold + " gold for the show.");
            }
            endMinigame(run);
        } else {
            run.setLastReward("");
        }
        return serialize(run);
    }

    /** MATCH: reveal each tap immediately; resolve the pair after the second tile. */
    Map<String, Object> minigameMatchFlip(String token, int index) {
        SiegeRun run = require(token);
        if (!run.isInMinigame() || !"MATCH".equals(run.getMinigameType())) {
            throw new IllegalArgumentException("There are no tiles to flip here.");
        }
        SiegePuzzles.MatchBoard board = (SiegePuzzles.MatchBoard) run.getMinigameState();
        int n = board.symbols.size();
        if (index < 0 || index >= n) {
            throw new IllegalArgumentException("Pick a face-down tile.");
        }
        if (board.matched[index]) {
            throw new IllegalArgumentException("That tile is already face-up.");
        }
        if (board.pendingFlip < 0) {
            board.pendingFlip = index;
            board.lastFlip = new int[]{index};
            board.lastFlipMatched = false;
            return serialize(run);
        }
        if (board.pendingFlip == index) {
            throw new IllegalArgumentException("Pick a different face-down tile.");
        }
        int a = board.pendingFlip;
        int b = index;
        board.pendingFlip = -1;
        board.lastFlip = new int[]{a, b};
        boolean isPair = board.symbols.get(a).equals(board.symbols.get(b));
        board.lastFlipMatched = isPair;
        if (isPair) {
            board.matched[a] = true;
            board.matched[b] = true;
            board.pairsFound++;
            int gold = earnGold(run, 6);
            run.setLastReward("A matching pair! +" + gold + " gold.");
        } else {
            board.misses++;
            run.setLastReward("");
        }
        if (board.pairsFound >= SiegePuzzles.MATCH_PAIRS) {
            int bonus = earnGold(run, 20);
            awardPartyXp(run, SiegeTuning.XP_PUZZLE_PERFECT); // all pairs cleared
            run.setLastReward("Every tile matched! The vault yields a bonus of " + bonus + " gold.");
            endMinigame(run);
        } else if (board.misses >= SiegePuzzles.MATCH_MAX_MISSES) {
            run.setLastReward("The tiles reseal after too many misses. You keep what you matched.");
            endMinigame(run);
        }
        return serialize(run);
    }

    /** Coerces the raw JSON {@code [{color, cells:[[r,c],…]}]} into typed paths per colour. */
    private List<List<int[]>> parseLinePaths(Object raw, int colors) {
        List<List<int[]>> result = new ArrayList<>();
        for (int i = 0; i < colors; i++) result.add(null);
        if (!(raw instanceof List<?> list)) return result;
        for (Object o : list) {
            if (!(o instanceof Map<?, ?> map)) continue;
            int color = asInt(map.get("color"), -1);
            if (color < 0 || color >= colors) continue;
            List<int[]> cells = new ArrayList<>();
            if (map.get("cells") instanceof List<?> cl) {
                for (Object ce : cl) {
                    if (ce instanceof List<?> pair && pair.size() == 2) {
                        cells.add(new int[]{asInt(pair.get(0), -1), asInt(pair.get(1), -1)});
                    }
                }
            }
            result.set(color, cells);
        }
        return result;
    }

    private static int asInt(Object o, int def) {
        if (o instanceof Number num) return num.intValue();
        try { return Integer.parseInt(String.valueOf(o)); } catch (NumberFormatException e) { return def; }
    }

    /** Client-facing view of the active puzzle — hidden solution/board data stays server-side. */
    private Map<String, Object> serializeMinigame(SiegeRun run) {
        Map<String, Object> m = new LinkedHashMap<>();
        String type = run.getMinigameType();
        m.put("type", type);
        m.put("title", run.getMinigameTitle());
        m.put("prompt", run.getMinigamePrompt());
        m.put("icon", run.getMinigameIcon());
        Object st = run.getMinigameState();
        if ("LINE".equals(type) && st instanceof SiegePuzzles.LineBoard board) {
            m.put("size", board.size);
            m.put("colors", board.colors());
            List<Map<String, Object>> eps = new ArrayList<>();
            for (int c = 0; c < board.colors(); c++) {
                int[] ep = board.endpoints.get(c);
                Map<String, Object> em = new LinkedHashMap<>();
                em.put("color", c);
                em.put("a", List.of(ep[0], ep[1]));
                em.put("b", List.of(ep[2], ep[3]));
                eps.add(em);
            }
            m.put("endpoints", eps);
        } else if ("RPS".equals(type) && st instanceof SiegePuzzles.RpsMatch match) {
            m.put("bestOf", 3);
            m.put("round", match.round);
            m.put("playerWins", match.playerWins);
            m.put("npcWins", match.npcWins);
            m.put("throws", List.of(SiegePuzzles.RPS_THROWS));
            if (match.round < match.tells.size()) m.put("tell", match.tells.get(match.round));
            m.put("log", new ArrayList<>(match.log));
        } else if ("MATCH".equals(type) && st instanceof SiegePuzzles.MatchBoard board) {
            m.put("size", 4);
            m.put("misses", board.misses);
            m.put("maxMisses", SiegePuzzles.MATCH_MAX_MISSES);
            m.put("pairsFound", board.pairsFound);
            m.put("totalPairs", SiegePuzzles.MATCH_PAIRS);
            List<Map<String, Object>> cells = new ArrayList<>();
            for (int i = 0; i < board.symbols.size(); i++) {
                Map<String, Object> cm = new LinkedHashMap<>();
                cm.put("index", i);
                cm.put("matched", board.matched[i]);
                cm.put("symbol", board.matched[i] ? board.symbols.get(i) : null);
                cells.add(cm);
            }
            m.put("cells", cells);
            if (board.lastFlip != null) {
                Map<String, Object> flip = new LinkedHashMap<>();
                flip.put("a", board.lastFlip[0]);
                flip.put("symbolA", board.symbols.get(board.lastFlip[0]));
                if (board.lastFlip.length > 1) {
                    flip.put("b", board.lastFlip[1]);
                    flip.put("symbolB", board.symbols.get(board.lastFlip[1]));
                }
                flip.put("matched", board.lastFlipMatched);
                m.put("flip", flip);
            }
        }
        return m;
    }

    /** Applies battle outcome; a win off a boss row queues reward choices. */
    Map<String, Object> continueRun(String token, String authorizationHeader) {
        // Serialize per-run: a timeout retry / double Claim Rewards click otherwise
        // re-enters while the first call is still granting gold/XP and double-pays.
        Session session = requireSession(token);
        synchronized (session) {
            session.lastSeen = Instant.now();
            return continueRunLocked(session.run, authorizationHeader);
        }
    }

    private Map<String, Object> continueRunLocked(SiegeRun run, String authorizationHeader) {
        SiegeBattle battle = run.getBattle();
        if (battle == null) {
            maybeRetryEndRewards(run, authorizationHeader);
            return serialize(run);
        }
        if (battle.getPhase() == BattlePhase.WON) {
            SiegeNode node = run.currentNode();
            if (node != null) node.setCleared(true);
            run.setNodesCleared(run.getNodesCleared() + 1);
            int foes = (int) battle.getCombatants().stream().filter(c -> c.getSide() == Side.ENEMY).count();
            run.setEnemiesDefeated(run.getEnemiesDefeated() + foes);
            int depth = node == null ? 1 : node.getRow() + 1 + run.getLoop() * SiegeContentService.MAP_ROWS;
            boolean bossWin = node != null && node.getType() == NodeType.BOSS;
            run.getScoreTally().syncWarband(run);
            run.getScoreTally().battleWon(foes, depth, battle.getRoundNumber(), bossWin, run.getBossKills() + 1);
            // A short breather after victory.
            for (Combatant ally : run.getParty()) {
                if (ally.isAlive()) ally.heal((int) Math.round(ally.getMaxHp() * 0.12));
            }
            boolean wasBoss = node != null && node.getType() == NodeType.BOSS;
            boolean wasElite = node != null && node.getType() == NodeType.ELITE;

            // Leveling: every living party member (and the Knight) gains battle XP,
            // plus a killing-blow bonus for units that landed a kill this fight.
            int battleXp = battleXpFor(wasBoss, wasElite);
            awardBattleXpWithRecap(run, battle, battleXp);

            journalBattle(run, battle, "WIN");
            run.setBattle(null);

            // The rented mercenary's contract ends with the battle.
            String mercNote = "";
            if (run.getMercenary() != null) {
                mercNote = " " + run.getMercenary().getName() + " collects its pay and departs.";
                run.setMercenary(null);
                run.getMercCards().clear();
            }

            // Spoils: gold scales with how deep the fight was; elites pay more.
            int floor = node == null ? 1 : node.getRow() % SiegeContentService.SEGMENT_ROWS + 1;
            int base = 10 + floor * 2 + (wasElite ? 10 : 0) + rng(run).nextInt(5);
            boolean defiantSpoils = (wasElite || wasBoss) && run.hasLandBoon(SiegeLandBoon.DEFIANT_SPOILS);
            if (defiantSpoils && run.getLand() != null && run.getLand().badlands()) grantRandomItem(run);

            boolean darkSpoils = node != null && node.isDarkSpoils();
            boolean brokeSeal = node != null && node.isSealed();
            String fallenBoss = wasBoss ? watcherName(run) : null;
            // Before the spoils are rolled and before a team is banked: both read the deck.
            SiegeCard kept = !wasBoss || run.getHeldCards().isEmpty() ? null : run.getHeldCards().get(0);
            String givenBack = wasBoss ? SiegeTable.giveBack(run) : "";
            // Apart from the last reward line, which a level-up or a recruit writes over.
            if (kept != null) run.setMoveBack(new LinkedHashMap<>(Map.of("boss", fallenBoss, "names", givenBack,
                    "tier", Math.min(run.getBossKills(), SiegeContentService.SEGMENTS - 1),
                    "nodeId", node.getId(), "owner", kept.getOwnerId(), "spec", kept.getSpec().id())));
            if (!givenBack.isEmpty()) mercNote += " " + givenBack + " is back in your deck.";

            if (wasBoss) {
                run.setBossKills(run.getBossKills() + 1);
                if (run.isBattlegrounds()) {
                    // Every Battlegrounds boss guarantees a stage-2+ reveal reward.
                    grantBossReveal(run);
                    // Tiers III+ grant a second run-wide boon pick after the first boss.
                    if (SiegeTuning.enablesSecondBoon(run.getBgTier())
                            && run.getBossKills() == 1 && run.getBoons().size() < 2) {
                        offerBoon(run);
                    }
                }
                int gold = earnGold(run, defiantSpoils ? (int) Math.round((base + 30) * 1.25) : base + 30);
                boolean finalRow = node.getRow() >= run.getMap().get(run.getMap().size() - 1).getRow();
                // STANDARD and BATTLEGROUNDS are both fixed 3-boss expeditions: beating
                // the final boss wins the run and auto-extracts the (now higher-level)
                // team. Only ENDLESS loops onward.
                boolean fixedExpedition = run.getMode() == RunMode.STANDARD || run.isBattlegrounds();
                if (finalRow && fixedExpedition) {
                    run.setStatus(RunStatus.WON);
                    run.setLastReward((run.isBattlegrounds()
                            ? "The Siegelord is defeated — Battlegrounds cleared!"
                            : "The Siegelord is defeated — the expedition is won!") + mercNote);
                    grantEndRewards(run, authorizationHeader);
                    // Beating the final boss re-extracts the leveled team automatically.
                    extractTeam(run, authorizationHeader);
                    recordRunHistory(run);
                } else if (finalRow) {
                    // Endless: the road never ends — bolt on another region.
                    run.setLoop(run.getLoop() + 1);
                    appendEndlessSegment(run, node);
                    for (Combatant ally : run.getParty()) {
                        if (ally.isAlive()) ally.heal((int) Math.round(ally.getMaxHp() * 0.3));
                    }
                    run.setLastReward("The Siegelord falls (+" + gold + " gold) — but the horizon darkens. Loop "
                            + (run.getLoop() + 1) + " begins!" + mercNote);
                    generateRewards(run, true);
                } else {
                    for (Combatant ally : run.getParty()) {
                        if (ally.isAlive()) ally.heal((int) Math.round(ally.getMaxHp() * 0.25));
                    }
                    run.setLastReward(fallenBoss + " falls (+" + gold
                            + " gold)! The path to the next region opens." + mercNote);
                    generateRewards(run, true);
                }
            } else {
                int gold = earnGold(run, defiantSpoils ? (int) Math.round(base * 1.25) : base);
                run.setLastReward("Victory! +" + gold + " gold. Choose your spoils." + mercNote);
                generateRewards(run, wasElite);
                if (darkSpoils) {
                    node.setDarkSpoils(false);
                    addDarkSpoil(run);
                }
                if (brokeSeal) {
                    run.setWatcherSeals(run.getWatcherSeals() - 1);
                    SiegeItem item = grantRandomItem(run);
                    run.setLastReward("Seal broken! " + (item == null ? "" : "It held " + item.name() + ". ")
                            + watcherName(run) + " is weaker for it. +" + gold + " gold." + mercNote);
                    Map<String, Object> broken = new LinkedHashMap<>(Map.of("kind", "BROKEN", "nodeId", node.getId(),
                            "seals", run.getWatcherSeals()));
                    if (item != null) broken.put("item", item.name());
                    run.setMapEvent(broken);
                }
                if (wasElite && SiegeWatch.oilMatters(run) && run.getOil() < SiegeTuning.LANTERN_MAX_OIL) {
                    run.setOil(run.getOil() + SiegeTuning.LANTERN_ELITE_OIL);
                    run.setLastReward(run.getLastReward() + " You take the Elite's lamp oil.");
                }
            }

            // After a battle the warband grows: a wild Siegeling may join
            // (1% stage 3, 5% stage 2) until the team is full. Recruits never
            // appear before the first combat. The Marshal muster is not here —
            // that knight picks its extra Siegeling at warband assembly instead.
            if (run.getStatus() == RunStatus.ACTIVE && run.getParty().size() < content.partyMax()) {
                joinStagedRecruit(run, " emerges from the battlefield and joins the warband!", true);
            } else if (run.getStatus() == RunStatus.ACTIVE && !wasBoss && !recruitsSuppressed(run)
                    && run.getPendingRewards().stream().noneMatch(r -> "RECRUIT".equals(r.kind()))
                    && rng(run).nextInt(100) < SiegeTuning.FULL_WARBAND_WANDERER_PCT) {
                // A full warband still meets the occasional straggler, offered as a
                // free swap/ally after the spoils pick. Skipped on boss wins (the land
                // changes under the stall) and when an elite recruit spoil already
                // covers the same choice.
                List<String> names = run.getParty().stream().map(Combatant::getName).toList();
                content.randomStagedRecruit(names, rng(run), run.getLand()).ifPresent(s -> {
                    openWandererEncounter(run, s);
                    run.setLastReward(run.getLastReward() + " " + s.getName()
                            + " emerges from the battlefield — the warband is full, but you may swap it in.");
                });
            }
            if (wasBoss && run.getStatus() == RunStatus.ACTIVE) {
                enterNextLand(run);
                run.setLastReward(run.getLastReward() + " Entering " + run.getLand().name() + ".");
            }
        } else if (battle.getPhase() == BattlePhase.LOST) {
            run.getScoreTally().syncWarband(run);
            run.getScoreTally().battleLost();
            SiegeTable.giveBack(run);
            journalBattle(run, battle, "LOSS");
            run.setStatus(RunStatus.LOST);
            run.setBattle(null);
            run.setMercenary(null);
            run.getMercCards().clear();
            run.setLastReward(run.getMode() == RunMode.ENDLESS
                    ? "The warband falls on floor " + run.floorReached() + ". Final score: " + run.getFinalScore() + "."
                    : run.isBattlegrounds()
                        ? "The squad is routed. Its veteran teams are fatigued for 24h — but survive to fight again."
                        : "The warband has fallen. The expedition ends here.");
            grantEndRewards(run, authorizationHeader);
            recordRunHistory(run);
            // Battlegrounds fatigue: lock (don't consume) the squad's source teams for 24h.
            if (run.isBattlegrounds() && !run.getSourceTeamIds().isEmpty()) {
                AccountUser bgUser = resolveUser(authorizationHeader);
                if (bgUser != null && bgUser.getId() != null) {
                    try {
                        veterans.lockTeams(bgUser.getId(), run.getSourceTeamIds(),
                                System.currentTimeMillis() + SiegeTuning.BG_FATIGUE_LOCKOUT_MS);
                    } catch (Exception ignored) {
                        // best-effort; the loss stands regardless
                    }
                }
            }
        }
        checkpoint(run);
        return serialize(run);
    }

    /** Appends one more 8-row region after the final boss for Endless mode. */
    private void appendEndlessSegment(SiegeRun run, SiegeNode bossNode) {
        int startRow = run.getMap().get(run.getMap().size() - 1).getRow() + 1;
        int startId = run.getMap().stream().mapToInt(SiegeNode::getId).max().orElse(0) + 1;
        List<SiegeNode> last = run.getMap().stream().filter(n -> SiegeWatch.landOf(n) == SiegeWatch.landOf(bossNode)).toList();
        List<SiegeNode> extra = content.generateEndlessSegment(startRow, startId, last, rng(run));
        run.getMap().addAll(extra);
        for (SiegeNode n : extra) {
            if (n.getRow() == startRow) bossNode.getNext().add(n.getId());
        }
    }

    /**
     * One-time end-of-run payout to the player's account: Siegecoins, Remnants
     * and (on a win) a random collection card. Guests see a preview only.
     */
    private void grantEndRewards(SiegeRun run, String authorizationHeader) {
        grantEndRewards(run, authorizationHeader, 1.0);
    }

    /**
     * As {@link #grantEndRewards(SiegeRun, String)} but scales the Siegecoin and
     * Remnant payout by {@code rewardMultiplier} — Endless loop-boundary extraction
     * banks the team with a ×loop multiplier (see {@link #extract}).
     */
    private void grantEndRewards(SiegeRun run, String authorizationHeader, double rewardMultiplier) {
        if (run.isEndRewardsGranted()) return;
        // Endless has no victory to pay out: ending one is a choice, so the win
        // bonus, card prize and win count would be free for ending on floor 1.
        // Its payout grows with floors, bosses and loops instead.
        boolean won = run.getStatus() == RunStatus.WON && run.getMode() != RunMode.ENDLESS;

        // Reuse a previously computed spoils map on retry so a failed Firestore write
        // cannot swap the card prize (or the coin/remnant totals) the player already saw.
        Map<String, Object> out = run.getEndRewards();
        int coins;
        int remnants;
        double mult;
        Card cardPrize;
        if (out != null && out.get("gold") instanceof Number) {
            coins = ((Number) out.get("gold")).intValue();
            remnants = out.get("remnants") instanceof Number ? ((Number) out.get("remnants")).intValue() : 0;
            mult = out.get("multiplier") instanceof Number ? ((Number) out.get("multiplier")).doubleValue() : 1.0;
            cardPrize = null;
            Object cardObj = out.get("card");
            if (cardObj instanceof Map<?, ?> cardMap && cardMap.get("id") != null) {
                cardPrize = content.findCollectionCard(String.valueOf(cardMap.get("id"))).orElse(null);
            }
        } else {
            mult = Math.max(1.0, rewardMultiplier);
            // Battlegrounds tiers scale the end payout on top of any loop multiplier.
            if (run.isBattlegrounds()) mult *= SiegeTuning.bgTierRewardMult(run.getBgTier());
            coins = (int) Math.round((15 + run.getNodesCleared() * 3 + run.getBossKills() * 20
                    + (won ? 60 : 0) + (int) Math.min(200, run.getScore() / 40)) * mult);
            remnants = (int) Math.round((10 + run.getNodesCleared() * 2 + run.getBossKills() * 10 + (won ? 40 : 0)) * mult);
            cardPrize = (won || run.getLoop() >= 1) ? content.randomCollectionCard(rng(run), run.getLand()).orElse(null) : null;
            out = new LinkedHashMap<>();
            out.put("gold", coins);
            out.put("remnants", remnants);
            out.put("multiplier", mult);
            out.put("card", cardPrize == null ? null : Map.of(
                    "id", cardPrize.getId(), "name", cardPrize.getName(),
                    "element", cardPrize.getElement().name(), "rarity", cardPrize.getRarity().name()));
            // Battlegrounds triples the end-of-run score payout, further scaled by tier.
            out.put("score", run.getFinalScore());
            out.put("scoreBreakdown", run.getScoreTally().breakdown(run));
        }

        AccountUser user = null;
        try {
            if (accountService != null) user = accountService.findUser(authorizationHeader);
        } catch (Exception ignored) {
            // treat as guest
        }
        boolean claimed = false;
        if (user != null && progressionService != null && progressionStore != null) {
            try {
                PlayerProgressionEntity progression = progressionService.getOrCreate(user);
                progression.setGold(progression.getGold() + coins);
                progression.setRemnants(progression.getRemnants() + remnants);
                if (cardPrize != null) {
                    progressionService.grantCardsWithCap(progression, List.of(cardPrize));
                }
                // Lifetime siege stats power siege-mode achievements, titles, and missions.
                progression.setSiegeRuns(progression.getSiegeRuns() + 1);
                if (won) {
                    progression.setSiegeWins(progression.getSiegeWins() + 1);
                }
                progression.setSiegeBossKills(progression.getSiegeBossKills() + Math.max(0, run.getBossKills()));
                progression.setSiegeNodesCleared(progression.getSiegeNodesCleared() + Math.max(0, run.getNodesCleared()));
                progression.setSiegeBestScore(Math.max(progression.getSiegeBestScore(), (int) Math.min(Integer.MAX_VALUE, run.getFinalScore())));
                if (run.getMode() == RunMode.ENDLESS) {
                    int score = (int) Math.min(Integer.MAX_VALUE, run.getFinalScore());
                    int floor = run.floorReached();
                    out.put("endlessPreviousBest", progression.getEndlessBestScore());
                    out.put("endlessNewBest", score > progression.getEndlessBestScore());
                    out.put("endlessFloorNewBest", floor > progression.getEndlessBestFloor());
                    progression.setEndlessBestScore(Math.max(progression.getEndlessBestScore(), score));
                    progression.setEndlessBestFloor(Math.max(progression.getEndlessBestFloor(), floor));
                    progression.setEndlessRuns(progression.getEndlessRuns() + 1);
                }
                // Siegelings met on the run become permanent starter picks. Banked
                // here (not at the moment of the find) so they are earned by
                // finishing the expedition, win or lose.
                List<String> unlockedNames = bankSieglingDiscoveries(progression, run);
                out.put("unlockedSieglings", unlockedNames);
                // Battlegrounds: award Warmarks (per boss + win bonus) and unlock the next tier on a first clear.
                if (run.isBattlegrounds()) {
                    int tier = run.getBgTier();
                    int base = run.getBossKills() * SiegeTuning.BG_WARMARKS_PER_BOSS + (won ? SiegeTuning.BG_WARMARKS_WIN : 0);
                    int warmarks = SiegeTuning.bgWarmarks(base, tier);
                    boolean firstClear = won && tier > progression.getBattlegroundsTier();
                    if (firstClear) {
                        progression.setBattlegroundsTier(tier);
                        warmarks += SiegeTuning.bgWarmarks(SiegeTuning.BG_WARMARKS_FIRST_CLEAR, tier);
                    }
                    progression.setWarmarks(progression.getWarmarks() + warmarks);
                    out.put("warmarks", warmarks);
                    out.put("tier", tier);
                    out.put("tierUnlocked", firstClear && tier < SiegeTuning.BG_MAX_TIER ? tier + 1 : 0);
                }
                progression.setUpdatedAt(Instant.now());
                progressionStore.save(progression);
                claimed = true;
                if (dailyMissionService != null) {
                    try {
                        dailyMissionService.recordSiege(user.getId(), won, run.getBossKills(), run.getNodesCleared(), coins);
                    } catch (Exception ignored) {
                        // mission counters are best-effort
                    }
                }
            } catch (Exception ignored) {
                // Keep endRewardsGranted false so state/continue can retry the bank.
            }
        }
        out.put("claimed", claimed);
        // Only true guests are a preview; a signed-in failed save must stay retryable.
        out.put("guestPreview", user == null);
        run.setEndRewards(out);
        // Guests have nowhere to bank — seal the preview. Authenticated payouts seal
        // only after the progression write succeeds, or a blip permanently eats spoils.
        if (claimed || user == null) {
            run.setEndRewardsGranted(true);
        }
    }

    /** Retries a failed authenticated end-reward bank while the finished run is still in memory. */
    private void maybeRetryEndRewards(SiegeRun run, String authorizationHeader) {
        if (run == null || run.isEndRewardsGranted()) return;
        if (run.getStatus() != RunStatus.WON && run.getStatus() != RunStatus.LOST) return;
        if (authorizationHeader == null || authorizationHeader.isBlank()) return;
        grantEndRewards(run, authorizationHeader, 1.0);
    }

    // ---- Extraction (bank a leveled team as a veteran team) ---------------

    /**
     * Ends an Endless run on the player's terms, between fights: banks the final
     * score and end-rewards (×loop multiplier). Once a boss has fallen it also
     * banks the leveled team as veterans; before that there is nothing earned to
     * bank, and allowing it would let a fresh team be banked for free. Dying ends
     * the run too, with the score, but extracts nothing.
     */
    Map<String, Object> extract(String token, String authorizationHeader) {
        Session session = requireSession(token);
        synchronized (session) {
            session.lastSeen = Instant.now();
            SiegeRun run = session.run;
            if (run.getMode() != RunMode.ENDLESS) {
                throw new IllegalArgumentException("Only Endless expeditions bank a team mid-run.");
            }
            if (run.getStatus() != RunStatus.ACTIVE) {
                throw new IllegalArgumentException("This expedition has already ended.");
            }
            if (run.getBattle() != null) {
                throw new IllegalArgumentException("Finish the battle before ending the run.");
            }
            double multiplier = Math.max(1, run.getLoop() + 1);
            boolean bankTeam = run.getBossKills() >= 1;
            SiegeTable.giveBack(run);
            run.setStatus(RunStatus.WON);
            run.setMercenary(null);
            run.getMercCards().clear();
            run.setLastReward("Endless run ended on floor " + run.floorReached() + ". Final score: " + run.getFinalScore()
                    + "." + (bankTeam ? " Your team is banked as veterans." : "")
                    + (multiplier > 1 ? " End rewards ×" + (long) multiplier + "." : ""));
            grantEndRewards(run, authorizationHeader, multiplier);
            if (bankTeam) extractTeam(run, authorizationHeader);
            recordRunHistory(run);
            checkpoint(run); // status != ACTIVE, so this clears the saved checkpoint
            return serialize(run);
        }
    }

    /**
     * Snapshots the run's leveled team (knight + party + modified deck) and banks
     * it as a veteran team. Idempotent — guarded by {@link SiegeRun#isVeteranExtracted()}.
     * Guests build the snapshot for the confirmation UI but nothing persists.
     */
    private void extractTeam(SiegeRun run, String authorizationHeader) {
        if (run.isVeteranExtracted()) return;
        Map<String, Object> snapshot = buildVeteranSnapshot(run);
        run.setVeteranTeam(snapshot);
        run.setVeteranExtracted(true);
        AccountUser user = resolveUser(authorizationHeader);
        if (user != null && user.getId() != null) {
            try {
                veterans.saveTeam(user.getId(), snapshot);
            } catch (Exception ignored) {
                // best-effort; the run outcome + local confirmation stand either way
            }
        }
    }

    /** Builds a portable snapshot of the run's leveled team at its extracted level. */
    private Map<String, Object> buildVeteranSnapshot(SiegeRun run) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("teamId", java.util.UUID.randomUUID().toString());
        t.put("extractedAt", System.currentTimeMillis());
        t.put("mode", run.getMode().name());
        t.put("loop", run.getLoop());
        t.put("score", run.getScore());
        t.put("bossKills", run.getBossKills());

        Map<String, Object> knight = new LinkedHashMap<>();
        knight.put("knightId", run.getKnightId());
        knight.put("knightName", run.getKnightName());
        knight.put("element", run.getKnightElement() == null ? null : run.getKnightElement().name());
        knight.put("passive", run.getKnightPassive() == null ? null : run.getKnightPassive().name());
        knight.put("passiveName", run.getKnightPassive() == null ? null : content.knightPassiveName(run.getKnightPassive()));
        knight.put("passiveValue", run.getKnightPassiveValue());
        knight.put("accountLevel", run.getKnightAccountLevel());
        Combatant ku = run.getKnightUnit();
        knight.put("level", ku == null ? 1 : ku.getLevel());
        knight.put("xp", ku == null ? 0 : ku.getXp());
        knight.put("maxHp", ku == null ? 0 : ku.getMaxHp());
        knight.put("baseMaxHp", ku == null ? 0 : ku.getBaseMaxHp());
        t.put("knight", knight);
        t.put("members", SiegeVeteranStore.membersOf(run.getParty()));
        t.put("deck", SiegeVeteranStore.deckOf(run.getDeckTemplates()));
        return t;
    }

    // ---- Battlegrounds (march a squad of banked veterans) -----------------

    /** Whether free recruit drops are disabled for this run (Battlegrounds only). */
    static boolean recruitsSuppressed(SiegeRun run) {
        return run != null && run.isBattlegrounds();
    }

    /**
     * Battlegrounds boss reward: a guaranteed stage-2-or-higher Siegeling reveal.
     * Recruits are suppressed in Battlegrounds (your squad is fixed), so this is a
     * one-shot reveal shown to the player rather than a new party member. Cleared
     * when the player next travels ({@link #enterNode}).
     */
    private void grantBossReveal(SiegeRun run) {
        List<String> inPlay = run.getParty().stream().map(Combatant::getName).toList();
        content.randomRevealAtLeastStage(2, inPlay, rng(run), run.getLand()).ifPresent(s -> {
            Map<String, Object> reveal = new LinkedHashMap<>();
            reveal.put("name", s.getName());
            reveal.put("element", s.getElement() == null ? null : s.getElement().name());
            reveal.put("stage", content.stageOf(s));
            reveal.put("artUrl", s.getCardArtUrl());
            run.setBossReveal(reveal);
        });
    }

    /**
     * Launches a Battlegrounds run. The client picks exactly {@link SiegeTuning#BG_SQUAD_SIZE}
     * veterans (each identified by {@code teamId}+{@code sourceCardId}) plus a veteran
     * knight (identified by its {@code knightTeamId}). Every pick is validated against
     * the signed-in user's banked veteran teams — stats, levels and decks are read
     * from the STORED snapshot, never trusted from the request.
     *
     * @param membersRaw   a list of {@code {teamId, sourceCardId}} maps (exactly 3)
     * @param knightTeamId the banked team whose veteran knight leads the squad
     */
    Map<String, Object> newBattlegrounds(String authorizationHeader, Object membersRaw, String knightTeamId, int tier) {
        AccountUser user = resolveUser(authorizationHeader);
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("Sign in and bank some veteran teams to march into Battlegrounds.");
        }
        List<Map<String, Object>> teams = listVeteranTeams(user);
        if (SiegeVeteranStore.flattenVeterans(teams).size() < SiegeTuning.BG_MIN_VETERANS) {
            throw new IllegalArgumentException("Battlegrounds needs at least " + SiegeTuning.BG_MIN_VETERANS
                    + " banked veterans — extract more teams from Siege first.");
        }
        List<String[]> picks = parseMemberPicks(membersRaw);

        // Tier gate: only tiers up to (highest cleared + 1) are selectable.
        int clearedTier = 0;
        if (progressionService != null) {
            try { clearedTier = progressionService.getOrCreate(user).getBattlegroundsTier(); }
            catch (Exception ignored) { /* treat as none cleared */ }
        }
        int chosenTier = SiegeTuning.clampTier(tier);
        if (chosenTier > clearedTier + 1) {
            throw new IllegalArgumentException("Clear tier " + (clearedTier + 1) + " before entering a higher tier.");
        }

        // Fatigue: a team locked after a loss can't be re-fielded until its timer expires.
        long now = System.currentTimeMillis();
        java.util.Set<String> involvedTeamIds = new java.util.LinkedHashSet<>();
        if (knightTeamId != null) involvedTeamIds.add(knightTeamId);
        for (String[] pick : picks) involvedTeamIds.add(pick[0]);
        for (String teamId : involvedTeamIds) {
            Map<String, Object> team = findTeam(teams, teamId);
            if (team != null && SiegeVeteranStore.isLocked(team, now)) {
                throw new IllegalArgumentException("A chosen team is fatigued from a recent defeat — pick a rested squad.");
            }
        }

        purgeStale();
        String token = generateToken();
        SiegeRun run = buildBattlegroundsRun(token, teams, picks, knightTeamId, chosenTier, involvedTeamIds);
        // Same stamp newRun applies. checkpoint() skips the account slot when
        // ownerId is blank, and boot prefers /api/siege/run/active over the
        // device token — so a Battlegrounds march started beside an expedition
        // vanished from the resume prompt (and from every other device).
        run.setOwnerId(user.getId());
        seedStartingKnightBag(run);
        run.getMap().addAll(content.generateMap(rng(run), true));
        enterNextLand(run);
        runs.put(token, new Session(run));
        checkpoint(run);
        return serialize(run);
    }

    /** Picks the pending run-start (or post-boss) Battlegrounds boon by id. */
    Map<String, Object> pickBoon(String token, String boonId) {
        SiegeRun run = require(token);
        if (!run.isAwaitingBoonPick() && !run.getLandBoonOffer().isEmpty()) {
            SiegeLandBoon boon = SiegeLandBoon.byId(boonId);
            if (boon == null || !run.getLandBoonOffer().contains(boonId)) throw new IllegalArgumentException("That boon is not on offer.");
            run.getLandBoons().add(boonId);
            run.getLandBoonOffer().clear();
            run.setLastReward(boon.name + " is active for the rest of this run.");
            checkpoint(run);
            return serialize(run);
        }
        if (!run.isBattlegrounds() || !run.isAwaitingBoonPick()) {
            throw new IllegalArgumentException("There is no boon to choose right now.");
        }
        if (!run.getBoonOffer().contains(boonId) || SiegeBoon.byId(boonId) == null) {
            throw new IllegalArgumentException("That boon is not on offer.");
        }
        run.getBoons().add(boonId);
        run.getBoonOffer().clear();
        run.setAwaitingBoonPick(false);
        SiegeBoon chosen = SiegeBoon.byId(boonId);
        run.setLastReward(chosen.icon() + " " + chosen.displayName() + " boon active — " + chosen.description());
        checkpoint(run);
        return serialize(run);
    }

    /** Sets a fresh boon offer for the run (excluding already-taken boons) and gates travel until picked. */
    private void offerBoon(SiegeRun run) {
        List<SiegeBoon> offer = SiegeBoon.offer(run.getBoons(), rng(run));
        run.getBoonOffer().clear();
        for (SiegeBoon b : offer) run.getBoonOffer().add(b.id());
        run.setAwaitingBoonPick(!run.getBoonOffer().isEmpty());
    }

    /** Parses the request's member picks into {@code [teamId, sourceCardId]} pairs (exactly the squad size). */
    private static List<String[]> parseMemberPicks(Object membersRaw) {
        List<String[]> picks = new ArrayList<>();
        if (membersRaw instanceof List<?> list) {
            for (Object o : list) {
                if (!(o instanceof Map<?, ?> m)) continue;
                String teamId = str(m.get("teamId"));
                String sourceCardId = str(m.get("sourceCardId"));
                if (teamId == null || sourceCardId == null) continue;
                picks.add(new String[] { teamId, sourceCardId });
            }
        }
        if (picks.size() != SiegeTuning.BG_SQUAD_SIZE) {
            throw new IllegalArgumentException("Pick exactly " + SiegeTuning.BG_SQUAD_SIZE + " veteran Siegelings.");
        }
        // No fielding the same banked veteran twice.
        for (int i = 0; i < picks.size(); i++) {
            for (int j = i + 1; j < picks.size(); j++) {
                if (picks.get(i)[0].equals(picks.get(j)[0]) && picks.get(i)[1].equals(picks.get(j)[1])) {
                    throw new IllegalArgumentException("You can't field the same veteran twice.");
                }
            }
        }
        return picks;
    }

    /**
     * Rebuilds a full Battlegrounds run from validated veteran picks: the party
     * Combatants at their extracted level/xp/stats/item, the merged modified deck,
     * the veteran knight, and BG-only run fields. Map generation is done by the caller.
     */
    private SiegeRun buildBattlegroundsRun(String token, List<Map<String, Object>> teams,
                                           List<String[]> picks, String knightTeamId,
                                           int tier, java.util.Collection<String> involvedTeamIds) {
        BgBuild build = buildBattlegroundsParty(teams, picks, knightTeamId);
        SiegeRun run = new SiegeRun(token);
        run.setMode(RunMode.BATTLEGROUNDS);
        run.setBgTier(tier);
        run.setBgTierScalar(SiegeTuning.bgTierScalar(tier));
        run.setAverageVeteranLevel(build.averageLevel);
        run.getSourceTeamIds().addAll(involvedTeamIds);
        // Offer the run-start boon; the player must pick before travelling.
        offerBoon(run);

        Map<String, Object> ks = build.knightSnap;
        String knightId = str(ks.get("knightId"));
        run.setKnightId(knightId);
        run.setKnightName(str(ks.get("knightName")));
        run.setKnightElement(parseElement(ks.get("element")));
        run.setKnightPassive(parsePassive(ks.get("passive")));
        run.setKnightPassiveValue(intOf(ks.get("passiveValue"), 0));
        Optional<TrainerCard> knightCard = content.findKnight(knightId);
        // Banked veterans carry the collection standing they marched out with.
        int bgAccountLevel = SiegeTuning.clampAccountLevel(intOf(ks.get("accountLevel"), 1));
        run.setKnightAccountLevel(bgAccountLevel);
        run.setKnightRarity(knightCard.map(TrainerCard::getRarity).orElse(null));
        run.setKnightActive(knightCard.map(content::knightActiveSpec).orElse(null));
        run.setKnightPassiveDesc(knightCard.map(k -> content.knightPassiveDescription(k, bgAccountLevel))
                .orElse(str(ks.get("passiveName"))));
        run.setKnightUnit(build.knightUnit);

        run.getParty().addAll(build.party);
        run.getDeckTemplates().addAll(build.deck);
        // If the stored deck predates the knight card, fall back to a fresh one.
        if (run.getKnightActive() != null
                && run.getDeckTemplates().stream().noneMatch(c -> c.getOwnerId().startsWith("knight-"))) {
            run.getDeckTemplates().add(new SiegeCard("knightcard", "knight-" + knightId, run.getKnightActive()));
        }
        return run;
    }

    /**
     * Pure reconstruction of a Battlegrounds squad from banked snapshots — no Spring
     * beans, so it is unit-testable. Validates every pick against the supplied teams
     * (throwing {@link IllegalArgumentException} if a pick or the knight team is not
     * present) and rebuilds Combatants + the merged deck from the stored snapshot.
     */
    BgBuild buildBattlegroundsParty(List<Map<String, Object>> teams,
                                    List<String[]> picks, String knightTeamId) {
        BgBuild build = new BgBuild();

        Map<String, Object> knightTeam = findTeam(teams, knightTeamId);
        if (knightTeam == null) {
            throw new IllegalArgumentException("That veteran knight is not in your banked teams.");
        }
        Map<String, Object> knightSnap = asMap(knightTeam.get("knight"));
        if (knightSnap == null) {
            throw new IllegalArgumentException("That banked team has no veteran knight to lead.");
        }
        build.knightSnap = knightSnap;
        String knightId = str(knightSnap.get("knightId"));
        build.knightUnit = rebuildKnightCombatant(knightSnap);
        // Merge the chosen knight's card(s) from its team's modified deck.
        String knightOwner = "knight-" + knightId;
        build.deck.addAll(rebuildDeck(deckOfTeam(knightTeam), knightOwner, knightOwner));

        int levelSum = 0;
        int slot = 0;
        for (String[] pick : picks) {
            String teamId = pick[0];
            String sourceCardId = pick[1];
            Map<String, Object> team = findTeam(teams, teamId);
            if (team == null) {
                throw new IllegalArgumentException("A chosen veteran is not in your banked teams.");
            }
            List<Map<String, Object>> members = membersOfTeam(team);
            int idx = indexOfMember(members, sourceCardId);
            if (idx < 0) {
                throw new IllegalArgumentException("A chosen veteran is not in your banked teams.");
            }
            Combatant member = rebuildMemberCombatant(members.get(idx), slot);
            build.party.add(member);
            levelSum += member.getLevel();
            // Deck cards for the member: matched by their original combatant id, rebound to the new one.
            String oldOwner = "ally-" + idx + "-" + sourceCardId;
            build.deck.addAll(rebuildDeck(deckOfTeam(team), oldOwner, member.getId()));
            slot++;
        }
        build.averageLevel = picks.isEmpty() ? 0 : Math.round(levelSum / (float) picks.size());
        return build;
    }

    /** Reconstructed Battlegrounds squad (party + merged deck + knight + average level). */
    static final class BgBuild {
        final List<Combatant> party = new ArrayList<>();
        final List<SiegeCard> deck = new ArrayList<>();
        Combatant knightUnit;
        Map<String, Object> knightSnap;
        int averageLevel;
    }

    /** Rebuilds one party Combatant from its veteran snapshot at its extracted level/xp/stats/item. */
    private Combatant rebuildMemberCombatant(Map<String, Object> snap, int slot) {
        String sourceCardId = str(snap.get("sourceCardId"));
        String name = str(snap.get("name"));
        Element element = parseElement(snap.get("element"));
        int maxHp = intOf(snap.get("maxHp"), 1);
        int baseMaxHp = intOf(snap.get("baseMaxHp"), maxHp);
        int baseSpeed = intOf(snap.get("baseSpeed"), intOf(snap.get("speed"), 5));
        int xp = intOf(snap.get("xp"), 0);
        String id = "ally-" + slot + "-" + sourceCardId;
        // Veteran snapshots store stats, not art: without resolving it back from the
        // catalog every Battlegrounds Siegeling fought as an element glyph instead of
        // its cutout, on the battlefield, the party rail and the resume prompt alike.
        Combatant c = new Combatant(id, name, element, Side.PLAYER, Math.max(1, baseMaxHp),
                Math.max(1, baseSpeed), sieglingArtUrl(sourceCardId));
        c.setSourceCardId(sourceCardId);
        c.setPosition(slot);
        c.setItemId(str(snap.get("itemId")));
        c.loadLeveling(xp); // re-derives level + scales maxHp/speed exactly as at extraction
        return c;
    }

    /** Rebuilds the veteran knight Combatant from its snapshot (persistent HP unit, no notch). */
    private Combatant rebuildKnightCombatant(Map<String, Object> snap) {
        String name = str(snap.get("knightName"));
        Element element = parseElement(snap.get("element"));
        int maxHp = intOf(snap.get("maxHp"), 1);
        int baseMaxHp = intOf(snap.get("baseMaxHp"), maxHp);
        int xp = intOf(snap.get("xp"), 0);
        Combatant knight = new Combatant("knight-unit", name, element, Side.PLAYER,
                Math.max(1, baseMaxHp), 5, knightArtUrl(str(snap.get("knightId"))), true);
        knight.loadLeveling(xp);
        return knight;
    }

    /**
     * Rebuilds deck cards owned by {@code oldOwner} from a stored deck, rebinding
     * them to {@code newOwner} and preserving the modified spec (smith upgrades etc.).
     * Reuses {@link #specFromMap} — the same reader that restores checkpoint decks.
     */
    private List<SiegeCard> rebuildDeck(List<Map<String, Object>> deck, String oldOwner, String newOwner) {
        List<SiegeCard> out = new ArrayList<>();
        int n = 0;
        for (Map<String, Object> card : deck) {
            if (!oldOwner.equals(str(card.get("owner")))) continue;
            Map<String, Object> specMap = asMap(card.get("spec"));
            if (specMap == null) continue;
            out.add(new SiegeCard(newOwner + "-m" + (n++), newOwner, specFromMap(specMap)));
        }
        return out;
    }

    // ---- Battlegrounds snapshot helpers (null-safe map/enum readers) -------

    private static Map<String, Object> findTeam(List<Map<String, Object>> teams, String teamId) {
        if (teams == null || teamId == null) return null;
        for (Map<String, Object> team : teams) {
            if (teamId.equals(str(team.get("teamId")))) return team;
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> membersOfTeam(Map<String, Object> team) {
        Object members = team == null ? null : team.get("members");
        List<Map<String, Object>> out = new ArrayList<>();
        if (members instanceof List<?> list) {
            for (Object o : list) {
                if (o instanceof Map<?, ?> m) out.add((Map<String, Object>) m);
            }
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> deckOfTeam(Map<String, Object> team) {
        Object deck = team == null ? null : team.get("deck");
        List<Map<String, Object>> out = new ArrayList<>();
        if (deck instanceof List<?> list) {
            for (Object o : list) {
                if (o instanceof Map<?, ?> m) out.add((Map<String, Object>) m);
            }
        }
        return out;
    }

    private static int indexOfMember(List<Map<String, Object>> members, String sourceCardId) {
        for (int i = 0; i < members.size(); i++) {
            if (sourceCardId != null && sourceCardId.equals(str(members.get(i).get("sourceCardId")))) return i;
        }
        return -1;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<?, ?> m ? (Map<String, Object>) m : null;
    }

    private static String str(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    private static int intOf(Object o, int fallback) {
        if (o instanceof Number n) return n.intValue();
        if (o == null) return fallback;
        try { return Integer.parseInt(String.valueOf(o)); } catch (NumberFormatException e) { return fallback; }
    }

    private static Element parseElement(Object o) {
        return enumOf(Element.class, o, null);
    }

    private static KnightPassive parsePassive(Object o) {
        return enumOf(KnightPassive.class, o, KnightPassive.SHIELD);
    }

    private static <E extends Enum<E>> E enumOf(Class<E> type, Object o, E fallback) {
        if (o == null) return fallback;
        try { return Enum.valueOf(type, String.valueOf(o)); } catch (IllegalArgumentException e) { return fallback; }
    }

    // ---- Smith (upgrade or scrap deck cards) ------------------------------

    private static final int SMITH_UPGRADE_COST = 30;

    private void openSmith(SiegeRun run) {
        run.setInSmith(true);
        run.getSmithOptions().clear();
        int oid = 0;
        List<SiegeCard> deck = run.getDeckTemplates();
        // Offer up to three cards to chisel (upgrade), and allow scrapping any card.
        List<Integer> idxs = new ArrayList<>();
        for (int i = 0; i < deck.size(); i++) idxs.add(i);
        Collections.shuffle(idxs, rng(run));
        for (int k = 0; k < Math.min(3, idxs.size()); k++) {
            int idx = idxs.get(k);
            AbilitySpec spec = deck.get(idx).getSpec();
            AbilitySpec up = content.upgradeSpec(spec);
            run.getSmithOptions().add(CampOption.smith("s" + (oid++), "CHISEL",
                    "Chisel " + spec.name(), spec.name() + " → " + up.name() + " ("
                            + describeUpgrade(spec, up) + ")", spec.element(), idx, SMITH_UPGRADE_COST));
        }
        run.setLastReward("");
    }

    private Map<String, Object> smithChooseImpl(String token, String optionId, Integer scrapIndex) {
        SiegeRun run = require(token);
        if (!run.isInSmith()) throw new IllegalArgumentException("There is no smith here.");
        if (scrapIndex != null) {
            int idx = scrapIndex;
            if (idx < 0 || idx >= run.getDeckTemplates().size()) throw new IllegalArgumentException("No such card.");
            if (run.getDeckTemplates().size() <= 3) throw new IllegalArgumentException("Your deck is too thin to scrap more.");
            SiegeCard removed = run.getDeckTemplates().remove(idx);
            // Scraping shifts later deck indices. Remap remaining chisel offers so they
            // keep targeting the same cards the player was shown; drop the scrapped card's offer.
            List<CampOption> remapped = new ArrayList<>();
            for (CampOption option : run.getSmithOptions()) {
                if (option.templateIndex == idx) continue;
                int mappedIndex = option.templateIndex > idx ? option.templateIndex - 1 : option.templateIndex;
                CampOption copy = CampOption.smith(option.id, option.kind, option.title, option.desc,
                        option.element, mappedIndex, option.cost);
                copy.used = option.used;
                remapped.add(copy);
            }
            run.getSmithOptions().clear();
            run.getSmithOptions().addAll(remapped);
            run.setLastReward("Scrapped " + removed.getSpec().name() + " — a leaner deck.");
            return serialize(run);
        }
        CampOption pick = run.getSmithOptions().stream().filter(o -> o.id.equals(optionId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown smith option."));
        if (pick.used) throw new IllegalArgumentException("Already forged this card.");
        if (run.getGold() < pick.cost) throw new IllegalArgumentException("Not enough gold.");
        int idx = pick.templateIndex;
        if (idx < 0 || idx >= run.getDeckTemplates().size()) throw new IllegalArgumentException("That card is gone.");
        run.addGold(-pick.cost);
        SiegeCard old = run.getDeckTemplates().get(idx);
        AbilitySpec up = content.upgradeSpec(old.getSpec());
        run.getDeckTemplates().set(idx, new SiegeCard(old.getInstanceId(), old.getOwnerId(), up));
        run.setLastReward(old.getSpec().name() + " was chiseled into " + up.name() + "!");
        pick.used = true;
        return serialize(run);
    }

    private Map<String, Object> smithLeaveImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInSmith()) return serialize(run);
        run.setInSmith(false);
        run.getSmithOptions().clear();
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        checkpoint(run);
        return serialize(run);
    }

    /**
     * Who learns a purchased move. Element moves keep the owner the offer was
     * rolled for; a universal move is taught to whichever party Siegeling the
     * buyer picked (living only, like the owners element offers are rolled
     * for). Validated before any gold moves so a bad pick costs nothing.
     */
    private String shopCardLearner(SiegeRun run, CampOption pick, String learnerId) {
        if (!pick.choosesLearner()) return pick.ownerId;
        if (learnerId == null || learnerId.isBlank()) {
            throw new IllegalArgumentException("Choose who learns " + pick.cardSpec.name() + ".");
        }
        return run.getParty().stream()
                .filter(m -> m.getId().equals(learnerId) && m.isAlive())
                .map(Combatant::getId)
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("That Siegeling can't learn this move."));
    }

    private String boughtCardLine(SiegeRun run, CampOption pick, String learnerId) {
        if (!pick.choosesLearner()) return "Bought " + pick.cardSpec.name() + " for the deck.";
        String name = run.getParty().stream().filter(m -> m.getId().equals(learnerId))
                .map(Combatant::getName).findFirst().orElse("your Siegeling");
        return name + " learned " + pick.cardSpec.name() + ".";
    }

    // ---- The boss's table (stake a move) -----------------------------------

    /**
     * Sits down with this Land's boss. Saved at once, unlike the other stops: the moves on
     * offer and the token that will come out are settled here, and a reload must meet both again.
     */
    private void openTable(SiegeRun run) {
        // A seeded run draws the same token for everyone. Any other must not work it out from
        // the token in the browser, so it rolls instead.
        int land = run.getBossKills();
        Random bag = run.getSeed() == null ? sharedRng
                : new Random(java.util.Objects.hash(runKey(run), land, "table-draw-v1"));
        SiegeTable.Sitting table = new SiegeTable.Sitting(SiegeTable.offers(run), 1 + bag.nextInt(SiegeTuning.TABLE_TOKENS));
        run.setTable(table);
        if (table.offers.isEmpty()) {
            run.setLastReward(nothingWanted(run));
            earnGold(run, SiegeTuning.TABLE_NOTHING_GOLD);
            journalOutcome(run, "table");
        }
        checkpoint(run);
    }

    private String nothingWanted(SiegeRun run) {
        return watcherName(run) + " wants none of your moves. +" + goldFor(run, SiegeTuning.TABLE_NOTHING_GOLD) + " gold for the visit.";
    }

    /**
     * Plays for one move. The two extras are flags: what they cost and what they do to the
     * odds is worked out here, never taken from the request.
     */
    Map<String, Object> tableStake(String token, String offerId, boolean safer, boolean richer) {
        Session session = requireSession(token);
        synchronized (session) {
            SiegeRun run = session.run;
            SiegeTable.Sitting table = run.getTable();
            if (table == null || table.offers.isEmpty()) throw new IllegalArgumentException("There is no game to play here.");
            if (table.result != null) return serialize(run); // a second tap on the same stake
            SiegeTable.Offer offer = null;
            for (int i = 0; i < table.offers.size(); i++) if (("t" + i).equals(offerId)) offer = table.offers.get(i);
            List<SiegeCard> copies = offer == null ? List.of() : SiegeTable.stake(run, offer);
            if (copies.isEmpty()) throw new IllegalArgumentException("Pick one of the moves on the table.");
            boolean buySafer = safer && SiegeTable.canBuySafer(run);
            int cost = SiegeTable.cost(buySafer, richer);
            if (run.getGold() < cost) throw new IllegalArgumentException("Not enough gold.");
            if (cost > 0) run.addGold(-cost);

            String boss = watcherName(run), names = SiegeTable.heldNames(copies);
            String gain = SiegeTable.gain(copies, richer);
            boolean won = SiegeTable.wins(run, table, buySafer);
            SiegeTable.settle(run, offer, won, richer);
            String line = won ? names + ": " + gain + "."
                    : boss + " holds " + names + ". Beat " + boss + " and " + (copies.size() > 1 ? "they come" : "it comes") + " back.";
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("won", won);
            result.put("owner", offer.ownerId());
            result.put("spec", offer.specId());
            result.put("line", line);
            result.put("gold", SiegeTable.goldTokens(run) + (buySafer ? 1 : 0));
            table.result = result;
            SiegeNode node = run.currentNode();
            if (node != null) node.setCleared(true);
            run.setLastReward(line);
            journalOutcome(run, "table");
            checkpoint(run);
            return serialize(run);
        }
    }

    /** Leaves the table, played or not. Sitting down taught the party something either way. */
    Map<String, Object> tableLeave(String token) {
        Session session = requireSession(token);
        synchronized (session) {
            SiegeRun run = session.run;
            SiegeTable.Sitting table = run.getTable();
            if (table == null) return serialize(run);
            if (table.result == null && !table.offers.isEmpty()) {
                run.setLastReward("You walk away from " + watcherName(run) + "'s table.");
                journalOutcome(run, "table");
            }
            run.setTable(null);
            run.setLastReward("");
            SiegeNode node = run.currentNode();
            if (node != null) node.setCleared(true);
            awardPartyXp(run, SiegeTuning.XP_EVENT_GOOD);
            checkpoint(run);
            return serialize(run);
        }
    }

    /** This Land's odds and prices, known before the party sits down: going there costs a stop. */
    private static Map<String, Object> tableTerms(SiegeRun run) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tokens", SiegeTuning.TABLE_TOKENS);
        m.put("gold", SiegeTable.goldTokens(run));
        if (SiegeTable.canBuySafer(run)) m.put("saferCost", SiegeTuning.TABLE_SAFER_COST);
        m.put("richerCost", SiegeTuning.TABLE_RICHER_COST);
        m.put("prizePct", SiegeTuning.TABLE_PRIZE_PCT - 100);
        m.put("richerPct", SiegeTuning.TABLE_RICHER_PCT - 100);
        return m;
    }

    /** The move a fallen boss gave back, with its card as the hand will draw it. */
    private Map<String, Object> serializeMoveBack(SiegeRun run) {
        Map<String, Object> back = run.getMoveBack();
        if (back == null) return null;
        Map<String, Object> m = new LinkedHashMap<>();
        for (String key : List.of("boss", "names", "tier", "nodeId")) m.put(key, back.get(key));
        SiegeTable.Offer move = new SiegeTable.Offer(str(back.get("owner")), str(back.get("spec")));
        run.getDeckTemplates().stream().filter(move::covers).findFirst().ifPresent(c -> m.put("face", partyCardFace(run, c)));
        return m;
    }

    /** The table as the player may see it: the moves, the odds and the prices, never the draw. */
    private Map<String, Object> serializeTable(SiegeRun run) {
        SiegeTable.Sitting table = run.getTable();
        if (table == null) return null;
        Map<String, Object> m = tableTerms(run);
        m.put("boss", watcherName(run));
        m.put("xp", SiegeTuning.XP_EVENT_GOOD);
        List<Map<String, Object>> offers = new ArrayList<>();
        for (int i = 0; table.result == null && i < table.offers.size(); i++) {
            List<SiegeCard> copies = SiegeTable.stake(run, table.offers.get(i));
            if (copies.isEmpty()) continue;
            SiegeCard best = copies.get(0);
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", "t" + i);
            o.put("name", best.getSpec().name());
            o.put("copies", copies.size());
            if (copies.size() < SiegeTable.copies(run, table.offers.get(i)).size()) o.put("only", true);
            o.put("gain", SiegeTable.gain(copies, false));
            o.put("richerGain", SiegeTable.gain(copies, true));
            o.put("face", partyCardFace(run, best));
            offers.add(o);
        }
        m.put("offers", offers);
        if (table.result != null) {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("won", table.result.get("won"));
            result.put("line", table.result.get("line"));
            result.put("gold", table.result.get("gold"));
            SiegeTable.Offer played = new SiegeTable.Offer(str(table.result.get("owner")), str(table.result.get("spec")));
            boolean won = Boolean.TRUE.equals(table.result.get("won"));
            (won ? run.getDeckTemplates() : run.getHeldCards()).stream().filter(played::covers)
                    .filter(c -> !won || c.getSpec().name().contains(SiegeTable.MARK)).findFirst().ifPresent(c -> result.put("face", partyCardFace(run, c)));
            m.put("result", result);
        } else if (table.offers.isEmpty()) {
            m.put("nothing", nothingWanted(run));
        }
        return m;
    }

    private Map<String, Object> partyCardFace(SiegeRun run, SiegeCard card) {
        Combatant owner = run.getParty().stream()
                .filter(c -> c.getId().equals(card.getOwnerId())).findFirst().orElse(null);
        return cardFace(run, card, card.getSpec(), owner, false);
    }

    // ---- Merchant Caravan (items + goods for gold) ------------------------

    private void openCaravan(SiegeRun run) {
        run.setInCaravan(true);
        run.getCaravanOptions().clear();
        int oid = 0;
        for (SiegeItem item : content.randomItems(3, rng(run))) {
            int cost = switch (item.kind()) { case "VITALITY" -> 45; case "SHIELD" -> 40; default -> 50; };
            run.getCaravanOptions().add(CampOption.shopItem("v" + (oid++), item, cost));
        }
        // A card and a heal round out the wares.
        List<Combatant> living = run.getParty().stream().filter(Combatant::isAlive).toList();
        if (!living.isEmpty()) {
            Combatant owner = living.get(rng(run).nextInt(living.size()));
            AbilitySpec spec = content.randomCardRewardFor(owner.getElement(), rng(run));
            run.getCaravanOptions().add(CampOption.shopCard("v" + (oid++), spec, owner.getId(), owner.getName(), 30));
        }
        run.getCaravanOptions().add(CampOption.shopHeal("v" + (oid++), 20));
        if (SiegeWatch.oilMatters(run) && run.getOil() < SiegeTuning.LANTERN_MAX_OIL) {
            run.getCaravanOptions().add(CampOption.shopOil("oil", SiegeTuning.LANTERN_OIL_COST));
        }
        run.setLastReward("");
    }

    private Map<String, Object> caravanBuyImpl(String token, String optionId, String learnerId) {
        SiegeRun run = require(token);
        if (!run.isInCaravan()) throw new IllegalArgumentException("There is no caravan here.");
        CampOption pick = run.getCaravanOptions().stream().filter(o -> o.id.equals(optionId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown wares."));
        if (pick.used) throw new IllegalArgumentException("Already bought.");
        if (run.getGold() < pick.cost) throw new IllegalArgumentException("Not enough gold.");
        refuseWhenFull(run, pick);
        String caravanLearner = shopCardLearner(run, pick, learnerId);
        run.addGold(-pick.cost);
        switch (pick.kind) {
            case "SHOP_ITEM" -> {
                run.getInventory().add(pick.sieglingId);
                SiegeItem it = content.findItem(pick.sieglingId);
                run.setLastReward("Bought " + (it == null ? "an item" : it.name()) + " — equip it from your inventory.");
            }
            case "SHOP_CARD" -> {
                run.getDeckTemplates().add(new SiegeCard(
                        "caravan-" + pick.id + "-" + run.getDeckTemplates().size(), caravanLearner, pick.cardSpec));
                run.setLastReward(boughtCardLine(run, pick, caravanLearner));
            }
            case "SHOP_HEAL" -> {
                int healed = healParty(run, 0.3);
                run.setLastReward("Supplies bought: the party recovers " + healed + " HP.");
            }
            case "SHOP_OIL" -> {
                run.setOil(run.getOil() + 1);
                run.setLastReward("Lamp oil bought: one more light for the road.");
            }
            default -> { }
        }
        pick.used = true;
        return serialize(run);
    }

    private Map<String, Object> caravanLeaveImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInCaravan()) return serialize(run);
        run.setInCaravan(false);
        run.getCaravanOptions().clear();
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        checkpoint(run);
        return serialize(run);
    }

    // ---- Event nodes ------------------------------------------------------

    private void openEvent(SiegeRun run) {
        // Roughly a third of events are actually a warden's puzzle in disguise,
        // framed with a matching event title/prompt instead of a choice list. Never one
        // this Land has already dealt.
        List<String> fresh = PUZZLES.stream().filter(p -> !run.getDealt().contains(p)).toList();
        if (rng(run).nextInt(100) < (run.getLand() == null ? 35 : 15) && !fresh.isEmpty()) {
            String type = fresh.get(rng(run).nextInt(fresh.size()));
            run.getDealt().add(type);
            String title;
            String prompt;
            String icon;
            switch (type) {
                case "LINE" -> {
                    title = "Rune Circuit";
                    icon = "🔮";
                    prompt = "Glowing runes flank a warded door. Trace each colour to its twin to break the seal.";
                }
                case "RPS" -> {
                    title = "The Wager";
                    icon = "🎲";
                    prompt = "A grinning gambler blocks the road: \"Best of three hands. Win and the purse is yours.\"";
                }
                default -> {
                    title = "The Tile Vault";
                    icon = "🁢";
                    prompt = "Sixteen carved tiles lie face-down on the vault door. Match the pairs from memory.";
                }
            }
            openPuzzleMinigame(run, type, title, icon, prompt);
            return;
        }
        SiegeContentService.EventDef own = run.getLand() == null ? null : run.getLand().event();
        SiegeContentService.EventDef def = own != null && !run.getDealt().contains(own.id()) && rng(run).nextInt(100) < 75
                ? own : content.randomEvent(rng(run), run.getDealt());
        run.getDealt().add(def.id());
        run.setInEvent(true);
        run.setEventTitle(def.title());
        run.getJournal().retitle(def.title());
        run.setEventIcon(def.icon());
        run.setEventPrompt(def.prompt());
        run.getEventOptions().clear();
        int oid = 0;
        for (SiegeContentService.EventChoice ch : def.choices()) {
            run.getEventOptions().add(CampOption.event("e" + (oid++), ch.outcome(), ch.label(), ch.flavor(), 0, ch.value()));
        }
    }

    private Map<String, Object> eventChooseImpl(String token, String optionId) {
        SiegeRun run = require(token);
        if (!run.isInEvent()) throw new IllegalArgumentException("There is no event here.");
        CampOption pick = run.getEventOptions().stream().filter(o -> o.id.equals(optionId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown choice."));
        String outcome = pick.kind.startsWith("EV_") ? pick.kind.substring(3) : pick.kind;
        int value = pick.templateIndex; // event value rides in templateIndex
        SiegeNode node = run.currentNode();

        run.setInEvent(false);
        run.getEventOptions().clear();
        boolean startedBattle = false;

        switch (outcome) {
            case "GOLD" -> run.setLastReward((pick.desc == null ? "" : pick.desc + " ") + "+" + earnGold(run, value) + " gold.");
            case "PAY_GOLD" -> {
                if (run.getGold() < value) { // can't pay -> forced fight
                    run.setInEvent(false);
                    startedBattle = true;
                    startNodeBattle(run, node, NodeType.BATTLE, true);
                    run.setLastReward("You can't pay — the bandits attack!");
                } else {
                    run.addGold(-value);
                    run.setLastReward("You pay the toll and pass.");
                }
            }
            case "SNEAK" -> {
                if (rng(run).nextBoolean()) run.setLastReward("You slip past unseen.");
                else { hurtParty(run, value); run.setLastReward("Caught! The party takes " + value + " damage escaping."); }
            }
            case "HEAL" -> run.setLastReward((pick.desc == null ? "" : pick.desc + " ") + "The party recovers " + healPartyFlat(run, value) + " HP.");
            case "AMBUSH" -> { startedBattle = true; startNodeBattle(run, node, NodeType.BATTLE, true); }
            case "AMBUSH_ELITE" -> { startedBattle = true; startNodeBattle(run, node, NodeType.ELITE, true); }
            case "ITEM_HEALTHCOST" -> {
                hurtParty(run, value);
                SiegeItem it = grantRandomItem(run);
                run.setLastReward(pick.desc + " Received " + (it == null ? "a trinket" : it.name()) + " (−" + value + " HP).");
            }
            case "BLEED_ITEM" -> {
                hurtParty(run, value);
                SiegeItem it = grantRandomItem(run);
                run.setLastReward("You bleed for it — received " + (it == null ? "a relic" : it.name()) + "!");
            }
            case "RECRUIT_CHANCE" -> {
                if (run.getParty().size() < content.partyMax() || recruitsSuppressed(run)) {
                    joinStagedRecruit(run, " tags along and joins the warband!");
                } else {
                    // A full warband meets the stranger at a free stall: swap, temporary ally, or gift.
                    List<String> names = run.getParty().stream().map(Combatant::getName).toList();
                    Optional<SieglingCard> wanderer = content.randomStagedRecruit(names, rng(run), run.getLand());
                    if (wanderer.isPresent()) {
                        openWandererEncounter(run, wanderer.get());
                        SiegeLand land = run.getLand();
                        boolean local = land != null && land.eventTitle().equals(run.getEventTitle());
                        String art = local && (land.feature() == NodeType.SMITH || land.feature() == NodeType.REST)
                                ? "shelter" : "journey";
                        run.setWandererScene(new SiegeRun.WandererScene("event", run.getEventTitle(),
                                run.getEventIcon(), land == null ? null : land.id(), art));
                        run.setLastReward(wanderer.get().getName() + " wants to travel with you, but the warband is full.");
                    } else {
                        grantRandomItem(run);
                        run.setLastReward("The warband is full — the Siegeling leaves you a parting gift instead.");
                    }
                }
            }
            case "SEARCH" -> {
                int roll = rng(run).nextInt(100);
                if (roll < 45) { SiegeItem it = grantRandomItem(run); run.setLastReward("You find " + (it == null ? "a useful item" : it.name()) + " in the wreckage."); }
                else if (roll < 70) run.setLastReward("You scavenge " + earnGold(run, 20) + " gold.");
                else { startedBattle = true; startNodeBattle(run, node, NodeType.BATTLE, true); run.setLastReward("A scavenger's trap — ambush!"); }
            }
            case "DIG_MAP" -> {
                int g = earnGold(run, 25);
                SiegeItem it = grantRandomItem(run);
                run.setLastReward("X marks the spot: +" + g + " gold and " + (it == null ? "an item" : it.name()) + "!");
            }
            case "BLESS_SPEED" -> {
                if (run.getGold() < value) run.setLastReward("You can't afford the blessing.");
                else {
                    run.addGold(-value);
                    for (Combatant c : run.getParty()) c.setBaseSpeed(c.getBaseSpeed() + 1);
                    run.setLastReward("Foresight quickens the warband: +1 speed to all Siegelings.");
                }
            }
            default -> run.setLastReward(pick.desc == null ? "You move on." : pick.desc);
        }

        if (!startedBattle) {
            // Resolving an event peacefully (no fight triggered) is a "good outcome".
            awardPartyXp(run, SiegeTuning.XP_EVENT_GOOD);
            if (node != null) node.setCleared(true);
            checkpoint(run);
        }
        return serialize(run);
    }

    // ---- Rift nodes (rare mid-run Land change) -----------------------------

    private void openRift(SiegeRun run) {
        run.setInRift(true);
    }

    /**
     * Step through the Rift. Destination Land is rolled server-side (never chosen
     * by the player) and uncleared nodes in the current segment are rethemed to
     * match — same seam as a boss transition, without a boss kill. Players who
     * want to keep the current Land use {@link #riftPass} instead.
     */
    private Map<String, Object> riftCrossImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInRift()) throw new IllegalArgumentException("There is no Rift here.");
        run.setInRift(false);
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        // Seed on history size so each Rift in a run is stable across retries but
        // cannot collide with the boss-transition land roll (lands-v1 / bossKills).
        Random landRng = new Random(java.util.Objects.hash(runKey(run), run.getLandHistory().size(), "rift-v1"));
        SiegeLand next = SiegeLand.roll(run.getLand(), run.getBossKills(), content.defaultPalette(), roadsHere(run), landRng);
        applyLandChange(run, next, landRng);
        run.setLastReward("The Rift closes. You stand in " + next.name() + ".");
        checkpoint(run);
        return serialize(run);
    }

    /**
     * Travel past the Rift without crossing: clear the node, keep the current Land.
     * Same leave shape as broker/smith — the stop is spent either way.
     */
    private Map<String, Object> riftPassImpl(String token) {
        SiegeRun run = require(token);
        if (!run.isInRift()) throw new IllegalArgumentException("There is no Rift here.");
        run.setInRift(false);
        SiegeNode node = run.currentNode();
        if (node != null) node.setCleared(true);
        String landName = run.getLand() == null ? "this Land" : run.getLand().name();
        run.setLastReward("You travel past the Rift. " + landName + " still holds.");
        checkpoint(run);
        return serialize(run);
    }

    Map<String, Object> brokerHire(String token, String optionId, String replaceId) {
        SiegeRun run = require(token);
        Map<String, Object> result = journaledChoice(run, "choice", run.getBrokerOptions(), optionId,
                () -> brokerHireImpl(token, optionId, replaceId));
        if (run.isBrokerEncounter()) checkpoint(run);
        return result;
    }
    Map<String, Object> campChoose(String token, String optionId) {
        return campChoose(token, optionId, null);
    }
    Map<String, Object> campChoose(String token, String optionId, String learnerId) {
        SiegeRun run = require(token);
        return journaledChoice(run, "choice", run.getCampOptions(), optionId, () -> campChooseImpl(token, optionId, learnerId));
    }
    Map<String, Object> cacheChoose(String token, String optionId) {
        SiegeRun run = require(token);
        return journaledChoice(run, "choice", run.getCacheOptions(), optionId, () -> cacheChooseImpl(token, optionId));
    }
    Map<String, Object> smithChoose(String token, String optionId, Integer scrapIndex) {
        SiegeRun run = require(token);
        return journaledChoice(run, "choice", run.getSmithOptions(), optionId, () -> smithChooseImpl(token, optionId, scrapIndex));
    }
    Map<String, Object> caravanBuy(String token, String optionId) {
        return caravanBuy(token, optionId, null);
    }
    Map<String, Object> caravanBuy(String token, String optionId, String learnerId) {
        SiegeRun run = require(token);
        return journaledChoice(run, "choice", run.getCaravanOptions(), optionId, () -> caravanBuyImpl(token, optionId, learnerId));
    }
    Map<String, Object> eventChoose(String token, String optionId) {
        SiegeRun run = require(token);
        return journaledChoice(run, "event", run.getEventOptions(), optionId, () -> eventChooseImpl(token, optionId));
    }
    Map<String, Object> brokerLeave(String token) {
        SiegeRun run = require(token);
        // Offers are cleared on leaving, so the full list (with what was taken)
        // is recorded first.
        run.getJournal().offers(run.getBrokerOptions());
        return brokerLeaveImpl(token);
    }
    Map<String, Object> campLeave(String token) {
        SiegeRun run = require(token);
        // Offers are cleared on leaving, so the full list (with what was taken)
        // is recorded first.
        run.getJournal().offers(run.getCampOptions());
        return campLeaveImpl(token);
    }
    Map<String, Object> smithLeave(String token) {
        SiegeRun run = require(token);
        // Offers are cleared on leaving, so the full list (with what was taken)
        // is recorded first.
        run.getJournal().offers(run.getSmithOptions());
        return smithLeaveImpl(token);
    }
    Map<String, Object> caravanLeave(String token) {
        SiegeRun run = require(token);
        // Offers are cleared on leaving, so the full list (with what was taken)
        // is recorded first.
        run.getJournal().offers(run.getCaravanOptions());
        return caravanLeaveImpl(token);
    }
    Map<String, Object> cacheDig(String token) {
        SiegeRun run = require(token);
        Map<String, Object> result = cacheDigImpl(token);
        journalOutcome(run, "cache");
        return result;
    }
    Map<String, Object> cacheTake(String token) {
        SiegeRun run = require(token);
        Map<String, Object> result = cacheTakeImpl(token);
        journalOutcome(run, "cache");
        return result;
    }
    Map<String, Object> riftCross(String token) {
        SiegeRun run = require(token);
        Map<String, Object> result = riftCrossImpl(token);
        journalOutcome(run, "rift");
        return result;
    }
    Map<String, Object> riftPass(String token) {
        SiegeRun run = require(token);
        Map<String, Object> result = riftPassImpl(token);
        journalOutcome(run, "rift");
        return result;
    }

    // ---- Siege history journal ---------------------------------------------
    // Wrappers above record what each stop offered and what came of it; the
    // purse and warband health are snapshotted by the journal itself when a stop
    // opens and closes. See SiegeRunJournal.

    private Map<String, Object> journaledChoice(SiegeRun run, String kind, List<CampOption> options, String optionId,
                                                java.util.function.Supplier<Map<String, Object>> action) {
        List<CampOption> offered = options == null ? List.of() : new ArrayList<>(options);
        CampOption pick = offered.stream().filter(o -> o.id.equals(optionId)).findFirst().orElse(null);
        Map<String, Object> result = action.get();
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("k", kind);
        if (pick != null) {
            Map<String, Object> picked = SiegeRunJournal.option(pick);
            picked.put("taken", true);
            event.put("pick", picked);
        }
        if ("event".equals(kind)) {
            // Events clear their choice list as they resolve, so the choices not
            // taken exist only in this copy.
            event.put("choices", offered.stream().map(o -> o.title).toList());
        }
        event.put("outcome", run.getLastReward());
        run.getJournal().event(event);
        return result;
    }

    private void journalOutcome(SiegeRun run, String kind) {
        String outcome = run.getLastReward();
        if (outcome == null || outcome.isBlank()) return;
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("k", kind);
        event.put("outcome", outcome);
        run.getJournal().event(event);
    }

    private void journalReward(SiegeRun run, String optionId) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("k", "reward");
        List<Map<String, Object>> offered = new ArrayList<>();
        for (RewardOption option : run.getPendingRewards()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("kind", option.kind());
            m.put("title", option.title());
            m.put("desc", option.desc());
            if (option.element() != null) m.put("element", option.element().name());
            if (option.artUrl() != null && !option.artUrl().isBlank()) m.put("art", option.artUrl());
            m.put("taken", option.id().equals(optionId));
            offered.add(m);
        }
        event.put("offers", offered);
        event.put("skipped", "skip".equalsIgnoreCase(String.valueOf(optionId)));
        run.getJournal().event(event);
    }

    private void journalBattle(SiegeRun run, SiegeBattle battle, String result) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("k", "battle");
        event.put("result", result);
        event.put("rounds", battle.getRoundNumber());
        List<Map<String, Object>> foes = new ArrayList<>();
        List<Map<String, Object>> allies = new ArrayList<>();
        for (Combatant c : battle.getCombatants()) {
            (c.getSide() == Side.ENEMY ? foes : allies).add(SiegeRunJournal.combatant(c));
        }
        event.put("foes", foes);
        event.put("allies", allies);
        run.getJournal().event(event);
        if (!foes.isEmpty()) {
            SiegeNode node = run.currentNode();
            if (node != null && node.getType() == NodeType.BOSS) {
                run.getJournal().retitle(String.valueOf(foes.get(0).get("name")));
            }
        }
    }

    /**
     * Writes the finished run to Siege history once. Guests (no owner) and a
     * missing store are skipped; a failed write is logged and retried on the
     * next end-of-run call rather than failing the player's result screen.
     */
    private void recordRunHistory(SiegeRun run) {
        if (run.isHistoryRecorded() || matchReviewStore == null) return;
        if (run.getStatus() == RunStatus.ACTIVE) return;
        String owner = run.getOwnerId();
        if (owner == null || owner.isBlank()) return;
        run.getJournal().close(run);
        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("userId", owner);
        doc.put("userDisplayName", ownerDisplayName(owner));
        doc.put("finishedAt", Instant.now());
        doc.put("result", run.getStatus() == RunStatus.WON ? "WIN" : "LOSS");
        doc.put("mode", run.getMode().name());
        if (run.getChallengeWeek() != null) doc.put("challengeWeek", run.getChallengeWeek());
        doc.put("knightName", run.getKnightName());
        doc.put("knightElement", run.getKnightElement() == null ? null : run.getKnightElement().name());
        doc.put("knightArt", knightArtUrl(run.getKnightId()));
        doc.put("outcome", run.getLastReward());
        int floor = run.currentNode() == null ? 0 : run.currentNode().getRow() + 1;
        int total = run.getMap().stream().mapToInt(SiegeNode::getRow).max().orElse(0) + 1;
        doc.put("floorReached", floor);
        doc.put("floorTotal", total);
        doc.put("title", run.getStatus() == RunStatus.WON ? "Expedition won" : "Fell on floor " + floor);
        doc.put("bossKills", run.getBossKills());
        doc.put("enemiesDefeated", run.getEnemiesDefeated());
        doc.put("goldEarned", run.getGoldEarnedTotal());
        run.getScoreTally().syncWarband(run);
        doc.put("score", run.getFinalScore());
        doc.put("scoreBreakdown", run.getScoreTally().breakdown(run));
        doc.put("goldSpent", run.getScoreTally().goldSpent());
        doc.put("siegelingsFallen", run.getScoreTally().fallen());
        doc.put("siegelingsRevived", run.getScoreTally().revived());
        doc.put("endRewards", run.getEndRewards());
        List<Map<String, Object>> map = new ArrayList<>();
        for (SiegeNode node : run.getMap()) {
            Map<String, Object> n = new LinkedHashMap<>();
            n.put("id", node.getId());
            n.put("row", node.getRow());
            n.put("col", node.getCol());
            // The Weekly map can be played again the same week, so a finished run keeps
            // the secrets it never uncovered.
            n.put("type", node.isRevealed() ? node.getType().name() : "HIDDEN");
            n.put("next", new ArrayList<>(node.getNext()));
            map.add(n);
        }
        doc.put("map", map);
        doc.put("stops", run.getJournal().stops());
        try {
            matchReviewStore.saveSiegeRun("siege-" + java.util.UUID.randomUUID(), doc);
            run.setHistoryRecorded(true);
        } catch (RuntimeException ex) {
            log.warn("Unable to record Siege run history for {}", owner, ex);
        }
    }

    /** The name the Siege leaderboard shows; a lookup failure must not cost the run its history. */
    private String ownerDisplayName(String ownerId) {
        if (accountService == null) return null;
        try {
            AccountUser user = accountService.findById(ownerId);
            return user == null ? null : user.getDisplayName();
        } catch (RuntimeException ex) {
            return null;
        }
    }

    // ---- Items (equip / unequip) ------------------------------------------

    Map<String, Object> equipItem(String token, String itemId, String memberId) {
        SiegeRun run = require(token);
        if (run.getKnightBag().contains(itemId)) {
            throw new IllegalArgumentException("Knight consumables must be used from the knight's bag.");
        }
        if (!run.getInventory().contains(itemId)) throw new IllegalArgumentException("That item is not in your inventory.");
        Combatant member = run.getParty().stream().filter(m -> m.getId().equals(memberId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown Siegeling."));
        SiegeItem item = content.findItem(itemId);
        if (item == null) throw new IllegalArgumentException("Unknown item.");
        if (item.consumable()) throw new IllegalArgumentException("That item cannot be equipped.");
        validateEvolutionSigilEquip(member, item);
        // Unequip whatever the member currently holds (back to inventory).
        if (member.getItemId() != null) unequipToInventory(run, member);
        run.getInventory().remove(itemId);
        member.setItemId(itemId);
        if ("VITALITY".equals(item.kind())) { member.addBaseMaxHp(item.value()); }
        run.setLastReward(member.getName() + " equips " + item.name() + ".");
        checkpoint(run);
        return serialize(run);
    }

    private void validateEvolutionSigilEquip(Combatant member, SiegeItem item) {
        if (!item.evolutionSigil()) return;
        String cardId = member.getSourceCardId();
        if (cardId == null || cardId.isBlank()) {
            throw new IllegalArgumentException(member.getName() + " cannot equip an evolution sigil.");
        }
        if ("EVOLUTION2".equals(item.kind())) {
            if (!content.hasStage3EvolutionChain(cardId)) {
                throw new IllegalArgumentException(member.getName()
                        + " does not have a stage-3 evolution — only those Siegelings can equip an Evolution 2 Sigil.");
            }
        } else if (content.evolutionOf(cardId).isEmpty()) {
            throw new IllegalArgumentException(member.getName() + " has no evolution path for an Evolution Sigil.");
        }
    }

    Map<String, Object> unequipItem(String token, String memberId) {
        SiegeRun run = require(token);
        Combatant member = run.getParty().stream().filter(m -> m.getId().equals(memberId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown Siegeling."));
        if (member.getItemId() == null) return serialize(run);
        unequipToInventory(run, member);
        checkpoint(run);
        return serialize(run);
    }

    /** Use a knight-bag consumable on a party member or the knight: body { token, itemId, targetId }. */
    Map<String, Object> useKnightItem(String token, String itemId, String targetId) {
        SiegeRun run = require(token);
        if (targetId == null || targetId.isBlank()) throw new IllegalArgumentException("Choose a target.");
        if (!run.getKnightBag().contains(itemId)) throw new IllegalArgumentException("That item is not in the knight's bag.");
        SiegeItem item = content.findItem(itemId);
        if (item == null || !item.consumable()) throw new IllegalArgumentException("Unknown consumable.");

        SiegeBattle battle = run.getBattle();
        if (battle != null && battle.getPhase() != BattlePhase.PLAYER_INPUT) {
            throw new IllegalArgumentException("Cannot use items right now.");
        }

        Combatant target = resolveKnightItemTarget(run, battle, targetId);
        if (target == null) throw new IllegalArgumentException("Unknown target.");
        if (target.getSide() != Side.PLAYER) {
            throw new IllegalArgumentException("Knight items can only target your warband.");
        }
        Combatant merc = run.getMercenary();
        if (merc != null && merc.getId().equals(target.getId())) {
            throw new IllegalArgumentException("Mercenaries cannot use the knight's supplies.");
        }

        switch (item.kind()) {
            case "REVIVE" -> {
                if (target.isAlive()) throw new IllegalArgumentException("That Siegeling is still standing.");
                if (target.isKnight()) throw new IllegalArgumentException("The knight cannot be revived with a card.");
                int hp = Math.max(1, (int) Math.round(target.getMaxHp() * (item.value() / 100.0)));
                target.setHp(hp);
                run.setLastReward(target.getName() + " rises again at " + item.value() + "% strength!");
                if (battle != null) {
                    battle.log(run.getKnightName() + " plays " + item.name() + " — " + target.getName() + " returns!");
                    battle.event("revive", "targetId", target.getId(), "hp", target.getHp(), "maxHp", target.getMaxHp());
                }
            }
            case "HEAL" -> {
                if (!target.isAlive()) throw new IllegalArgumentException("That ally has fallen — use a Revive Card instead.");
                int before = target.getHp();
                target.setHp(before + (int) Math.round(target.getMaxHp() * (item.value() / 100.0)));
                int healed = target.getHp() - before;
                run.setLastReward(target.getName() + " drinks " + item.name() + " (+ " + healed + " HP).");
                if (battle != null) {
                    battle.log(run.getKnightName() + " shares " + item.name() + " with " + target.getName() + ".");
                    battle.event("heal", "targetId", target.getId(), "amount", healed, "hp", target.getHp());
                }
            }
            default -> throw new IllegalArgumentException("That item cannot be used.");
        }

        run.getKnightBag().remove(itemId);
        checkpoint(run);
        return serialize(run);
    }

    private Combatant resolveKnightItemTarget(SiegeRun run, SiegeBattle battle, String targetId) {
        if (battle != null) {
            for (Combatant c : battle.getCombatants()) {
                if (c.getId().equals(targetId)) return c;
            }
            return null;
        }
        Combatant knight = run.getKnightUnit();
        if (knight != null && knight.getId().equals(targetId)) return knight;
        return run.getParty().stream().filter(m -> m.getId().equals(targetId)).findFirst().orElse(null);
    }

    private void unequipToInventory(SiegeRun run, Combatant member) {
        SiegeItem item = content.findItem(member.getItemId());
        if (item != null && "VITALITY".equals(item.kind())) {
            member.addBaseMaxHp(-item.value());
        }
        run.getInventory().add(member.getItemId());
        member.setItemId(null);
    }

    // ---- Small shared helpers ---------------------------------------------

    private int healParty(SiegeRun run, double frac) {
        int healed = 0;
        for (Combatant ally : run.getParty()) {
            if (ally.isAlive()) { int b = ally.getHp(); ally.setHp(b + (int) Math.round(ally.getMaxHp() * frac)); healed += ally.getHp() - b; }
        }
        if (run.getKnightUnit() != null && run.getKnightUnit().isAlive()) {
            int b = run.getKnightUnit().getHp();
            run.getKnightUnit().setHp(b + (int) Math.round(run.getKnightUnit().getMaxHp() * frac));
            healed += run.getKnightUnit().getHp() - b;
        }
        return healed;
    }

    private int healPartyFlat(SiegeRun run, int amount) {
        int healed = 0;
        for (Combatant ally : run.getParty()) {
            if (ally.isAlive()) { int b = ally.getHp(); ally.heal(amount); healed += ally.getHp() - b; }
        }
        return healed;
    }

    private void hurtParty(SiegeRun run, int amount) {
        for (Combatant ally : run.getParty()) if (ally.isAlive()) ally.takeDamage(amount);
    }

    private SiegeItem grantRandomItem(SiegeRun run) {
        List<SiegeItem> items = content.randomItems(1, rng(run));
        if (items.isEmpty()) return null;
        run.getInventory().add(items.get(0).id());
        return items.get(0);
    }

    // ---- Rewards ----------------------------------------------------------

    /** Percent chance a normal win also offers an evolution sigil. */
    private static final int SIGIL_REWARD_CHANCE = 22;
    /** Elites are the reliable source of sigils. */
    private static final int SIGIL_REWARD_CHANCE_ELITE = 40;
    /** Of the sigil offers, the share that upgrade to the stage-3 sigil. */
    private static final int SIGIL_REWARD_STAGE3_SHARE = 25;

    private void generateRewards(SiegeRun run, boolean elite) {
        run.getPendingRewards().clear();
        int optId = 0;

        // Two new-card offers, each bound to a random living Siegeling.
        List<Combatant> living = run.getParty().stream().filter(Combatant::isAlive).toList();
        if (living.isEmpty()) return;
        Combatant first = living.get(rng(run).nextInt(living.size()));
        AbilitySpec firstCard = content.randomCardRewardFor(first.getElement(), rng(run));
        Combatant second = living.get(rng(run).nextInt(living.size()));
        Random cardRoll = rng(run);
        AbilitySpec secondCard = content.randomCardRewardFor(second.getElement(), cardRoll);
        // Different learners already give the player a choice about where to invest.
        List<AbilitySpec> offers = first == second
                ? content.balanceRewards(first.getElement(), firstCard, secondCard, cardRoll)
                : List.of(firstCard, secondCard);
        for (int i = 0; i < offers.size(); i++) {
            Combatant owner = i == 0 ? first : second;
            AbilitySpec spec = offers.get(i);
            String description = spec.effect() == Effect.DAMAGE
                    ? "Deal " + spec.value() + " damage to "
                        + (spec.target() == TargetKind.ALL_ENEMIES ? "all enemies" : "one enemy")
                    : spec.description();
            run.getPendingRewards().add(RewardOption.card(
                    "r" + (optId++),
                    spec.name(),
                    description + " · learned by " + owner.getName(),
                    spec.element(), spec, owner.getId()));
        }

        // Elite wins can recruit a new Siegeling; with a full warband the spoil
        // becomes a swap (picking it opens the free wanderer stall). Otherwise
        // offer an upgrade to a random existing card.
        boolean recruited = false;
        boolean partyFull = run.getParty().size() >= content.partyMax();
        boolean offerRecruit = elite && !(partyFull && recruitsSuppressed(run));
        if (offerRecruit) {
            List<String> names = run.getParty().stream().map(Combatant::getName).toList();
            var recruit = content.randomRecruit(names, rng(run), run.getLand());
            if (recruit.isPresent()) {
                var s = recruit.get();
                run.getPendingRewards().add(RewardOption.recruit(
                        "r" + (optId++),
                        partyFull ? "Swap in " + s.getName() : s.getName() + " joins!",
                        partyFull
                                ? s.getName() + " (" + s.getElement().name() + ") wants in — the warband is full, so choose a member to send away (or take it as a one-battle ally)."
                                : s.getName() + " (" + s.getElement().name() + ") joins the warband with its moves.",
                        s.getElement(), s.getCardArtUrl(), s.getId()));
                recruited = true;
            }
        }
        if (!recruited && !run.getDeckTemplates().isEmpty()) {
            int idx = rng(run).nextInt(run.getDeckTemplates().size());
            SiegeCard target = run.getDeckTemplates().get(idx);
            // Half the time the spoil is a named upgrade (a CardMod) instead of +power.
            Random modRng = rng(run);
            CardMod mod = modRng.nextInt(100) < SiegeTuning.MOD_REWARD_CHANCE
                    ? CardMod.weightedPick(CardMod.fitting(target.getSpec()), modRng) : null;
            String modKind = mod == null ? null : CardMod.kindFor(mod, target.getSpec(), modRng);
            AbilitySpec upgraded = rewardUpgradeSpec(target.getSpec(), modKind);
            run.getPendingRewards().add(RewardOption.upgrade(
                    "r" + (optId++),
                    mod == null ? "Upgrade " + target.getSpec().name()
                            : mod.icon() + " " + mod.displayName() + ": " + target.getSpec().name(),
                    mod == null
                            ? target.getSpec().name() + " becomes " + upgraded.name() + " ("
                                    + describeUpgrade(target.getSpec(), upgraded) + ")."
                            : CardMod.describe(target.getSpec(), modKind),
                    target.getSpec().element(), idx, modKind));
        }
        if (run.getLand() != null && "GOLD".equals(run.getLand().perk())) {
            List<SiegeItem> items = content.randomItems(1, rng(run));
            if (!items.isEmpty()) {
                SiegeItem item = items.get(0);
                run.getPendingRewards().add(RewardOption.item("r" + (optId++), item.icon() + " " + item.name(), item.effectText(), item.id()));
            }
        }
        addEvolutionSigilOffer(run, living, elite, optId);
    }

    /** A fight walked into blind offers one more spoil than usual: an item. */
    private void addDarkSpoil(SiegeRun run) {
        List<SiegeItem> items = content.randomItems(1, rng(run));
        if (run.getPendingRewards().isEmpty() || items.isEmpty()) return;
        SiegeItem item = items.get(0);
        run.getPendingRewards().add(RewardOption.item("dark", item.icon() + " " + item.name(),
                "Found in the dark · " + item.effectText(), item.id()));
    }

    /**
     * Sometimes adds an evolution sigil to the spoils — the item that starts a
     * Siegeling's battle already evolved. Only offered when somebody in the
     * warband could actually equip it and none is already spare, so the choice
     * is never a dead pick.
     */
    private void addEvolutionSigilOffer(SiegeRun run, List<Combatant> living, boolean elite, int optId) {
        if (rng(run).nextInt(100) >= (elite ? SIGIL_REWARD_CHANCE_ELITE : SIGIL_REWARD_CHANCE)) return;
        boolean stage3 = living.stream().anyMatch(m -> m.getSourceCardId() != null
                && content.hasStage3EvolutionChain(m.getSourceCardId()));
        // The stage-3 sigil is the rarer prize, and only when someone can use it.
        String itemId = stage3 && rng(run).nextInt(100) < SIGIL_REWARD_STAGE3_SHARE
                ? "evolution-2-sigil" : "evolution-sigil";
        boolean usable = living.stream().anyMatch(m -> {
            String cardId = m.getSourceCardId();
            if (cardId == null || cardId.isBlank()) return false;
            return "evolution-2-sigil".equals(itemId)
                    ? content.hasStage3EvolutionChain(cardId)
                    : content.evolutionOf(cardId).isPresent();
        });
        if (!usable || run.getInventory().contains(itemId)) return;
        SiegeItem item = content.findItem(itemId);
        if (item == null) return;
        run.getPendingRewards().add(RewardOption.item(
                "r" + optId, item.icon() + " " + item.name(),
                item.effectText() + " · equip it from your inventory.", item.id()));
    }

    private String describeUpgrade(AbilitySpec from, AbilitySpec to) {
        if (to.value() != from.value() && to.actionCost() != from.actionCost()) {
            return from.value() + "→" + to.value() + " power, " + from.actionCost() + "→" + to.actionCost() + " actions";
        }
        if (to.value() != from.value()) return from.value() + "→" + to.value() + " power";
        return from.actionCost() + "→" + to.actionCost() + " actions";
    }

    /** Applies the chosen reward ("skip" forfeits the choice). */
    Map<String, Object> chooseReward(String token, String optionId) {
        SiegeRun run = require(token);
        if (run.getPendingRewards().isEmpty()) return serialize(run);
        journalReward(run, optionId);
        if (!"skip".equalsIgnoreCase(String.valueOf(optionId))) {
            RewardOption pick = run.getPendingRewards().stream()
                    .filter(o -> o.id().equals(optionId)).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Unknown reward option."));
            applyReward(run, pick);
        } else {
            run.setLastReward("The party pressed on without spoils.");
        }
        run.getPendingRewards().clear();
        run.setLastXpRecap(null);
        checkpoint(run);
        return serialize(run);
    }

    private void applyReward(SiegeRun run, RewardOption pick) {
        switch (pick.kind()) {
            case "CARD" -> {
                run.getDeckTemplates().add(new SiegeCard(
                        "reward-" + pick.id() + "-" + run.getDeckTemplates().size(),
                        pick.ownerId(), pick.cardSpec()));
                run.setLastReward("Added " + pick.cardSpec().name() + " to the deck.");
            }
            case "UPGRADE" -> {
                int idx = pick.templateIndex();
                if (idx >= 0 && idx < run.getDeckTemplates().size()) {
                    SiegeCard old = run.getDeckTemplates().get(idx);
                    AbilitySpec upgraded = rewardUpgradeSpec(old.getSpec(), pick.upgradeKind());
                    run.getDeckTemplates().set(idx, new SiegeCard(old.getInstanceId(), old.getOwnerId(), upgraded));
                    run.setLastReward(old.getSpec().name() + " was upgraded to " + upgraded.name() + ".");
                }
            }
            case "ITEM" -> {
                SiegeItem item = content.findItem(pick.itemId());
                if (item != null) {
                    run.getInventory().add(item.id());
                    run.setLastReward(item.name() + " went into your pack — equip it from Items.");
                }
            }
            case "RECRUIT" -> content.findSiegling(pick.sieglingId()).ifPresent(s -> {
                if (run.getParty().size() >= content.partyMax()) {
                    openWandererEncounter(run, s);
                    run.setLastReward(s.getName() + " wants to join, but the warband is full — choose who to swap out.");
                    return;
                }
                Combatant member = content.toPartyCombatant(s, run.getParty().size());
                member.setPosition(run.getParty().size());
                applyJoinBonus(run, member);
                run.getParty().add(member);
                run.getDeckTemplates().addAll(content.deckCardsFor(s, member.getId()));
                noteDiscovery(run, s.getId());
                run.setLastReward(s.getName() + " joined the warband!");
                queueRecruitReveal(run, s, member);
            });
            default -> { }
        }
    }

    Map<String, Object> playCard(String token, String cardInstanceId, String targetId) {
        SiegeRun run = require(token);
        SiegeCombatEngine.PlayResult result = engine.playCard(run, cardInstanceId, targetId, rng(run));
        checkpoint(run);
        Map<String, Object> out = serialize(run);
        if (!result.ok && result.message != null) out.put("error", result.message);
        return out;
    }

    Map<String, Object> endTurn(String token) {
        SiegeRun run = require(token);
        engine.endPlayerTurn(run, rng(run));
        checkpoint(run);
        return serialize(run);
    }

    /** Fires the Knight Ultimate (not a card; 0 AP; needs 20 Charge). */
    Map<String, Object> knightUltimate(String token) {
        SiegeRun run = require(token);
        SiegeCombatEngine.PlayResult result = engine.useKnightUltimate(run, rng(run));
        checkpoint(run);
        Map<String, Object> out = serialize(run);
        if (!result.ok && result.message != null) out.put("error", result.message);
        return out;
    }

    private List<Element> elementPaletteFor(SiegeRun run) {
        // Bias enemies toward elements that counter the party for a bit of tension,
        // but fall back to the live palette so content stays valid.
        return content.defaultPalette();
    }

    // ---- Knight roguelike classes (dashboard admin) -----------------------

    Map<String, Object> listItems() {
        List<Map<String, Object>> items = new ArrayList<>();
        for (SiegeItem it : content.allItems()) items.add(serializeItem(it));
        return Map.of("items", items,
                "kinds", List.of("VITALITY", "ATTACK", "SPEED", "SHIELD", "EVOLUTION", "EVOLUTION2"));
    }

    Map<String, Object> createItem(String editorToken, String name, String icon, String kind, int value) {
        if (editorAuth == null) throw new IllegalArgumentException("Editor auth is unavailable.");
        editorAuth.requireEditor(editorToken);
        content.createItem(name, icon, kind, value);
        return listItems();
    }

    Map<String, Object> listKnightClasses() {
        List<Map<String, Object>> knights = new ArrayList<>();
        for (TrainerCard k : content.selectableKnights()) {
            KnightPassive kind = content.knightPassiveKind(k);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", k.getId());
            m.put("name", k.getName());
            m.put("element", k.getElement().name());
            m.put("passive", kind.name());
            m.put("className", content.knightPassiveName(kind));
            m.put("overridden", content.classOverrides()
                    .containsKey(k.getId().trim().toLowerCase(java.util.Locale.ROOT)));
            knights.add(m);
        }
        List<Map<String, Object>> classes = new ArrayList<>();
        for (KnightPassive kind : KnightPassive.values()) {
            classes.add(Map.of("id", kind.name(), "name", content.knightPassiveName(kind)));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("knights", knights);
        out.put("classes", classes);
        return out;
    }

    Map<String, Object> assignKnightClass(String editorToken, String trainerId, String passiveName) {
        if (editorAuth == null) throw new IllegalArgumentException("Editor auth is unavailable.");
        editorAuth.requireEditor(editorToken); // throws when not an authenticated editor
        KnightPassive passive = null;
        if (passiveName != null && !passiveName.isBlank() && !"DEFAULT".equalsIgnoreCase(passiveName)) {
            try {
                passive = KnightPassive.valueOf(passiveName.trim().toUpperCase(java.util.Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Unknown class: " + passiveName);
            }
        }
        content.assignClass(trainerId, passive);
        return listKnightClasses();
    }

    Map<String, Object> listEvents() {
        List<Map<String, Object>> events = new ArrayList<>();
        for (SiegeContentService.EventDef ev : content.allEvents()) {
            List<Map<String, Object>> choices = new ArrayList<>();
            for (SiegeContentService.EventChoice ch : ev.choices()) {
                Map<String, Object> c = new LinkedHashMap<>();
                c.put("label", ch.label());
                c.put("outcome", ch.outcome());
                c.put("value", ch.value());
                c.put("flavor", ch.flavor());
                choices.add(c);
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", ev.id());
            m.put("title", ev.title());
            m.put("icon", ev.icon());
            m.put("prompt", ev.prompt());
            m.put("choices", choices);
            events.add(m);
        }
        List<Map<String, Object>> outcomes = new ArrayList<>();
        outcomes.add(Map.of("code", "GOLD", "description", "Grants gold (value = amount)."));
        outcomes.add(Map.of("code", "PAY_GOLD", "description", "Pays gold; ambush if you cannot afford (value = cost)."));
        outcomes.add(Map.of("code", "HEAL", "description", "Heals the whole party (value = HP)."));
        outcomes.add(Map.of("code", "SNEAK", "description", "50% pass; on fail, party takes damage (value = damage)."));
        outcomes.add(Map.of("code", "AMBUSH", "description", "Starts a battle immediately."));
        outcomes.add(Map.of("code", "AMBUSH_ELITE", "description", "Starts an elite battle immediately."));
        outcomes.add(Map.of("code", "ITEM_HEALTHCOST", "description", "Party loses HP, then receives a random item (value = HP cost)."));
        outcomes.add(Map.of("code", "BLEED_ITEM", "description", "Party loses HP, then receives a random item (value = HP cost)."));
        outcomes.add(Map.of("code", "RECRUIT_CHANCE", "description", "Recruits a Siegeling, or opens a swap choice if the warband is full."));
        outcomes.add(Map.of("code", "SEARCH", "description", "Random loot: item, gold, or ambush."));
        outcomes.add(Map.of("code", "DIG_MAP", "description", "Grants gold and a random item."));
        outcomes.add(Map.of("code", "BLESS_SPEED", "description", "Pays gold for +1 speed to all Siegelings (value = gold cost)."));
        outcomes.add(Map.of("code", "NOTHING", "description", "No mechanical effect; shows flavor text only."));
        return Map.of("events", events, "outcomes", outcomes);
    }

    @SuppressWarnings("unchecked")
    Map<String, Object> createEvent(String editorToken, String title, String icon, String prompt, Object choicesRaw) {
        if (editorAuth == null) throw new IllegalArgumentException("Editor auth is unavailable.");
        editorAuth.requireEditor(editorToken);
        List<SiegeContentService.EventChoice> choices = new ArrayList<>();
        if (choicesRaw instanceof List<?> list) {
            for (Object row : list) {
                if (!(row instanceof Map<?, ?> m)) continue;
                String label = m.get("label") == null ? "" : String.valueOf(m.get("label"));
                String outcome = m.get("outcome") == null ? "NOTHING" : String.valueOf(m.get("outcome"));
                int value = 0;
                try { value = Integer.parseInt(String.valueOf(m.get("value"))); } catch (NumberFormatException ignored) { }
                String flavor = m.get("flavor") == null ? "" : String.valueOf(m.get("flavor"));
                choices.add(new SiegeContentService.EventChoice(label, outcome, value, flavor));
            }
        }
        content.createEvent(title, icon, prompt, choices);
        return listEvents();
    }

    // ---- Serialization --------------------------------------------------

    /** Compact JSON for a list of ability specs (detail modals / shop cards). */
    /** Live amp magnitude, or the shipped default when tuning is absent. */
    private int ampValueBonus() {
        return effectTuning != null ? effectTuning.globalValue("ampValueBonus") : SiegeTuning.AMP_VALUE_BONUS;
    }

    /** Live amp cost saving, or the shipped default when tuning is absent. */
    private int ampCostReduction() {
        return effectTuning != null ? effectTuning.globalValue("ampCostReduction") : SiegeTuning.AMP_COST_REDUCTION;
    }

    private List<Map<String, Object>> serializeSpecs(List<AbilitySpec> specs) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AbilitySpec spec : specs) out.add(serializeSpec(spec));
        return out;
    }

    private Map<String, Object> serializeSpec(AbilitySpec spec) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("name", spec.name());
        s.put("element", spec.element() == null ? null : spec.element().name());
        s.put("effect", spec.effect().name());
        s.put("value", spec.value());
        s.put("actionCost", spec.actionCost());
        s.put("target", spec.target().name());
        s.put("description", spec.description());
        if (spec.buffExpires()) s.put("durationRounds", spec.durationRounds());
        if (spec.status() != null && spec.statusChance() > 0) {
            s.put("status", spec.status().name());
            s.put("statusChance", CardMod.statusChance(spec));
        }
        if (spec.hasRider()) {
            s.put("rider", spec.rider().name());
            s.put("riderValue", spec.riderValue());
        }
        putMods(s, spec);
        return s;
    }

    /** A card's named upgrades and any Infuse status, as the card face prints them. */
    private static void putMods(Map<String, Object> m, AbilitySpec spec) {
        if (spec.mods().isEmpty()) return;
        m.put("mods", CardMod.describeAll(spec));
        if (spec.infuse() != null) {
            m.put("infuse", spec.infuse().name());
            m.put("infuseChance", CardMod.infuseChance(spec));
        }
    }

    // Simulate the opening deck on copies. Never grant a discovery, heal the
    // real member or add a preview card to the Smith's permanent deck.
    private List<Map<String, Object>> buildForms(Combatant member, List<SiegeCard> templates) {
        List<Map<String, Object>> forms = new ArrayList<>();
        List<SiegeCard> deck = new ArrayList<>();
        for (SiegeCard card : templates) {
            if (member.getId().equals(card.getOwnerId())) deck.add(card);
        }
        Combatant form = member;
        for (int step = 0; step < 6; step++) {
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("name", form.getName());
            view.put("element", form.getElement() == null ? null : form.getElement().name());
            view.put("artUrl", artUrlOf(form));
            view.put("speed", form.getSpeed());
            view.put("maxHp", form.getMaxHp());
            view.put("displayCardId", form.getDisplayCardId());
            // Only send the moves learned at this step. The client already
            // has the member's permanent cards, including duplicates and mods.
            AbilitySpec special = content.specialCardFor(form);
            if (special != null) {
                Map<String, Object> card = serializeSpec(special);
                if (SiegeContentService.isSignature(special)) card.put("signature", true);
                view.put("special", card);
            }
            forms.add(view);
            SieglingCard next = content.evolutionOf(form.getSourceCardId()).orElse(null);
            if (next == null) break;
            form = content.evolve(form, next);
            int start = deck.size();
            content.addNewStageCards(next, member.getId(), form.getGrowth(), deck);
            view.put("learnNext", serializeSpecs(deck.subList(start, deck.size()).stream()
                    .map(SiegeCard::getSpec).toList()));
        }
        return forms;
    }

    Map<String, Object> serialize(SiegeRun run) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("token", run.getToken());
        m.put("status", run.getStatus().name());
        m.put("currentNodeId", run.getCurrentNodeId());
        m.put("lastReward", run.getLastReward());
        m.put("deckSize", run.getDeckTemplates().size());
        m.put("gold", run.getGold());
        m.put("mode", run.getMode().name());
        if (run.getChallengeWeek() != null) m.put("challengeWeek", run.getChallengeWeek());
        if (run.getSeed() != null) m.put("seed", Long.toHexString(run.getSeed()).toUpperCase());
        // Which account save this run occupies — the client labels the HUD and the
        // resume prompt from it, so the two modes never read as the same save.
        m.put("slot", RunSlot.of(run).name());
        m.put("slotLabel", RunSlot.of(run).label());
        // The live tally is synced on every response so falls and revives from any
        // source (combat, traps, events, camp) are caught where they happened.
        run.getScoreTally().syncWarband(run);
        m.put("score", run.getFinalScore());
        if (run.getStatus() != RunStatus.ACTIVE) m.put("scoreBreakdown", run.getScoreTally().breakdown(run));
        m.put("loop", run.getLoop());
        m.put("floorReached", run.floorReached());
        m.put("partyMax", content.partyMax());
        if (run.isBattlegrounds()) {
            // HUD badge + reward hints for the Battlegrounds run.
            m.put("battlegrounds", true);
            m.put("avgVeteranLevel", run.getAverageVeteranLevel());
            m.put("bgTierScalar", run.getBgTierScalar());
            m.put("bgTier", run.getBgTier());
            m.put("goldMult", SiegeTuning.BG_GOLD_MULT * SiegeTuning.bgTierRewardMult(run.getBgTier()));
            m.put("scoreMult", SiegeTuning.BG_SCORE_MULT * SiegeTuning.bgTierRewardMult(run.getBgTier()));
            // Active boons (chosen) + a pending offer the player must pick from.
            List<Map<String, Object>> chosen = new ArrayList<>();
            for (String id : run.getBoons()) {
                SiegeBoon b = SiegeBoon.byId(id);
                if (b != null) chosen.add(b.toMap());
            }
            m.put("boons", chosen);
            if (run.isAwaitingBoonPick()) {
                List<Map<String, Object>> offer = new ArrayList<>();
                for (String id : run.getBoonOffer()) {
                    SiegeBoon b = SiegeBoon.byId(id);
                    if (b != null) offer.add(b.toMap());
                }
                m.put("boonOffer", offer);
            } else {
                m.put("boonOffer", null);
            }
            m.put("bossReveal", run.getBossReveal());
        }
        m.put("land", run.getLand() == null ? null : run.getLand().toMap());
        m.put("landHistory", run.getLandHistory().stream().map(SiegeLand::byId).filter(java.util.Objects::nonNull).map(SiegeLand::toMap).toList());
        m.put("landSegment", run.getBossKills());
        SiegeRoads.Lean lean = roadsHere(run);
        m.put("landRoads", lean == null ? null : lean.text);
        m.put("landSegmentRows", SiegeContentService.SEGMENT_ROWS);
        m.put("landBoons", run.getLandBoons().stream().map(SiegeLandBoon::byId).filter(java.util.Objects::nonNull).map(SiegeLandBoon::toMap).toList());
        if (!run.isAwaitingBoonPick() && !run.getLandBoonOffer().isEmpty()) {
            m.put("boonOffer", run.getLandBoonOffer().stream().map(SiegeLandBoon::byId).filter(java.util.Objects::nonNull).map(SiegeLandBoon::toMap).toList());
            m.put("boonSource", "BADLANDS");
        }
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("nodesCleared", run.getNodesCleared());
        stats.put("bossKills", run.getBossKills());
        stats.put("enemiesDefeated", run.getEnemiesDefeated());
        stats.put("goldEarned", run.getGoldEarnedTotal());
        m.put("stats", stats);
        m.put("endRewards", run.getEndRewards());
        m.put("xpRecap", run.getLastXpRecap());
        // Only the head of the queue: one Siegeling picks at a time, and the next
        // offer appears as soon as this one is answered.
        m.put("ampChoice", run.getPendingAmps().isEmpty() ? null : ampChoiceWithFaces(run, run.getPendingAmps().get(0)));
        m.put("ampsPending", run.getPendingAmps().size());
        m.put("extraction", run.getVeteranTeam());
        m.put("recruit", run.getPendingRecruit());
        if (run.getMercenary() != null) {
            Combatant merc = run.getMercenary();
            m.put("mercenary", Map.of("name", merc.getName(),
                    "element", merc.getElement() == null ? "NEUTRAL" : merc.getElement().name(),
                    "hp", merc.getHp(), "maxHp", merc.getMaxHp()));
        } else {
            m.put("mercenary", null);
        }

        // Interactive camp stop (rest / trader / broker).
        if (run.isInCamp()) {
            Map<String, Object> camp = new LinkedHashMap<>();
            camp.put("note", run.getCampNote());
            List<Map<String, Object>> options = new ArrayList<>();
            for (CampOption o : run.getCampOptions()) {
                Map<String, Object> om = new LinkedHashMap<>();
                om.put("id", o.id);
                om.put("kind", o.kind);
                om.put("title", o.title);
                om.put("desc", o.desc);
                om.put("cost", o.cost);
                om.put("element", o.element == null ? null : o.element.name());
                om.put("artUrl", o.artUrl);
                om.put("used", o.used);
                om.put("affordable", run.getGold() >= o.cost && !lanternFull(run, o));
                if (o.cardSpec != null) om.put("card", serializeSpec(o.cardSpec));
                if ("SHOP_UPGRADE".equals(o.kind) && !o.used) putUpgradePreview(om, run, o.templateIndex);
                if (o.choosesLearner()) om.put("chooseLearner", true);
                if (o.choosesLeaver()) om.put("chooseLeaver", true);
                options.add(om);
            }
            camp.put("options", options);
            m.put("camp", camp);
        } else {
            m.put("camp", null);
        }

        // Cache dig minigame.
        if (run.isInCache()) {
            Map<String, Object> cache = new LinkedHashMap<>();
            cache.put("game", run.getCacheGame());
            List<Map<String, Object>> copts = new ArrayList<>();
            for (CampOption o : run.getCacheOptions()) {
                Map<String, Object> om = new LinkedHashMap<>();
                om.put("id", o.id);
                om.put("kind", o.kind);
                om.put("title", o.title);
                om.put("desc", o.desc);
                om.put("cost", o.cost);
                om.put("used", o.used);
                om.put("affordable", run.getGold() >= o.cost && !lanternFull(run, o));
                copts.add(om);
            }
            cache.put("options", copts);
            cache.put("loot", run.getCacheGold());
            cache.put("digs", run.getCacheDigs());
            cache.put("maxDigs", 4);
            cache.put("bustChance", Math.min(85, 15 + run.getCacheDigs() * 20));
            m.put("cache", cache);
        } else {
            m.put("cache", null);
        }

        // Broker stall: permanent recruits (hire into an open slot, or swap for a
        // member when full) plus mercenary rentals. A wandering-stranger encounter
        // uses the same stall with free offers and a parting gift for walking on.
        if (run.isInBroker()) {
            boolean partyFull = run.getParty().size() >= content.partyMax();
            boolean encounter = run.isBrokerEncounter();
            boolean mercOnly = run.getBrokerOptions().stream().allMatch(o -> "MERC".equals(o.kind));
            Map<String, Object> broker = new LinkedHashMap<>();
            broker.put("hireCost", encounter ? 0 : mercOnly ? MERC_RENT_COST : BROKER_HIRE_COST);
            broker.put("swapCost", encounter ? 0 : mercOnly ? MERC_RENT_COST : BROKER_SWAP_COST);
            broker.put("merc", mercOnly);
            broker.put("mercUnderContract", run.getMercenary() != null);
            broker.put("partyFull", partyFull);
            broker.put("encounter", encounter);
            if (encounter) broker.put("scene", wandererScene(run));
            List<Map<String, Object>> offers = new ArrayList<>();
            for (CampOption o : run.getBrokerOptions()) {
                Map<String, Object> om = new LinkedHashMap<>();
                boolean mercOffer = "MERC".equals(o.kind);
                om.put("id", o.id);
                om.put("kind", o.kind);
                om.put("merc", mercOffer);
                om.put("cost", o.cost);
                om.put("name", o.title.replace(" joins for hire", "").replace(" — mercenary", ""));
                om.put("element", o.element == null ? null : o.element.name());
                om.put("artUrl", o.artUrl);
                om.put("used", o.used);
                // Mercs are stocked from the full catalog (evolved stages included),
                // so they only resolve through findAnySiegling — findSiegling sees
                // starter-eligible stage-1 cards and would leave a merc statless.
                SieglingCard src = mercOffer
                        ? content.findAnySiegling(o.sieglingId).orElse(null)
                        : findRecruitCard(o.sieglingId).orElse(null);
                if (src != null) {
                    if (mercOffer) {
                        // Preview exactly what marches in: the rented body's stats and
                        // its upgraded moves plus boon cards, not the base card's.
                        Combatant preview = content.toMercCombatant(src);
                        om.put("hp", preview.getMaxHp());
                        om.put("speed", preview.getSpeed());
                        List<AbilitySpec> specs = new ArrayList<>();
                        for (SiegeCard card : content.mercBoonCards(preview, src)) specs.add(card.getSpec());
                        om.put("moves", serializeSpecs(specs));
                        om.put("evolves", false); // mercs never carry an evolution card
                    } else {
                        om.put("hp", 18 + src.getHealth() * 4);
                        om.put("speed", Math.max(4, src.getSpeed()));
                        om.put("moves", serializeSpecs(content.moveSpecs(src)));
                        om.put("evolves", content.evolutionOf(src.getId()).isPresent());
                    }
                }
                offers.add(om);
            }
            broker.put("offers", offers);
            m.put("broker", broker);
        } else {
            m.put("broker", null);
        }

        m.put("checkpoint", run.isCheckpointSaved());

        Map<String, Object> knight = new LinkedHashMap<>();
        knight.put("id", run.getKnightId());
        knight.put("name", run.getKnightName());
        knight.put("element", run.getKnightElement() == null ? null : run.getKnightElement().name());
        knight.put("passive", run.getKnightPassiveDesc());
        knight.put("passiveKind", run.getKnightPassive() == null ? null : run.getKnightPassive().name());
        knight.put("passiveName", run.getKnightPassive() == null ? null : content.knightPassiveName(run.getKnightPassive()));
        knight.put("active", run.getKnightActive() == null ? null : run.getKnightActive().name());
        knight.put("activeSpec", run.getKnightActive() == null ? null : serializeSpec(run.getKnightActive()));
        putKnightUltimate(knight, run);
        knight.put("accountLevel", run.getKnightAccountLevel());
        if (run.getKnightUnit() != null) {
            knight.put("unitId", run.getKnightUnit().getId());
            knight.put("hp", run.getKnightUnit().getHp());
            knight.put("maxHp", run.getKnightUnit().getMaxHp());
            knight.put("artUrl", run.getKnightUnit().getArtUrl() != null
                    ? run.getKnightUnit().getArtUrl() : knightArtUrl(run.getKnightId()));
            knight.put("alive", run.getKnightUnit().isAlive());
            putKnightLeveling(knight, run.getKnightUnit());
        }
        m.put("knight", knight);

        List<Map<String, Object>> party = new ArrayList<>();
        for (Combatant c : run.getParty()) {
            Map<String, Object> pm = serializeCombatant(c, false);
            // This member's cards in the shared deck — powers the detail modal.
            List<AbilitySpec> cards = new ArrayList<>();
            for (SiegeCard card : run.getDeckTemplates()) {
                if (card.getOwnerId().equals(c.getId())) cards.add(card.getSpec());
            }
            pm.put("cards", serializeSpecs(cards));
            if (run.getBattle() == null || run.getBattle().isOver()) {
                pm.put("forms", buildForms(c, run.getDeckTemplates()));
            }
            pm.put("evolvesTo", content.evolutionOf(c.getSourceCardId())
                    .map(SieglingCard::getName).orElse(null));
            party.add(pm);
        }
        m.put("party", party);

        // A rental under contract travels with the warband, so it stands with them
        // at every stop until its battle ends. It is kept out of "party" on purpose:
        // that list drives equipping, evolving and smith scrapping, none of which a
        // merc is eligible for. The UI appends this entry for display only.
        Combatant mercUnit = run.getMercenary();
        if (mercUnit != null) {
            Map<String, Object> mm = serializeCombatant(mercUnit, false);
            List<AbilitySpec> mercSpecs = new ArrayList<>();
            for (SiegeCard card : run.getMercCards()) mercSpecs.add(card.getSpec());
            mm.put("cards", serializeSpecs(mercSpecs));
            mm.put("merc", true);
            m.put("mercenary", mm);
        } else {
            m.put("mercenary", null);
        }

        // Deck list (indices) — powers the Smith scrap picker.
        List<Map<String, Object>> deckList = new ArrayList<>();
        List<SiegeCard> templates = run.getDeckTemplates();
        for (int i = 0; i < templates.size(); i++) {
            SiegeCard tpl = templates.get(i);
            AbilitySpec spec = tpl.getSpec();
            Combatant owner = run.getParty().stream()
                    .filter(c -> c.getId().equals(tpl.getOwnerId())).findFirst().orElse(null);
            Map<String, Object> d = new LinkedHashMap<>();
            d.put("index", i);
            d.put("ownerId", tpl.getOwnerId());
            d.put("name", spec.name());
            d.put("element", spec.element() == null ? null : spec.element().name());
            d.put("owner", owner == null ? (tpl.getOwnerId().startsWith("knight-") ? run.getKnightName() : "—") : owner.getName());
            deckList.add(d);
        }
        m.put("deckList", deckList);

        // Inventory (unequipped items) + full item catalog for equip UI.
        List<Map<String, Object>> inv = new ArrayList<>();
        for (String id : run.getInventory()) {
            Map<String, Object> im = serializeItem(content.findItem(id));
            if (im != null) inv.add(im);
        }
        m.put("inventory", inv);

        List<Map<String, Object>> knightBag = new ArrayList<>();
        for (String id : run.getKnightBag()) {
            Map<String, Object> im = serializeItem(content.findItem(id));
            if (im != null) knightBag.add(im);
        }
        m.put("knightBag", knightBag);

        // Smith / Caravan / Event interactive stops.
        m.put("smith", run.isInSmith() ? serializeOptionStop(run, run.getSmithOptions(), null) : null);
        m.put("caravan", run.isInCaravan() ? serializeOptionStop(run, run.getCaravanOptions(), null) : null);
        if (run.isInEvent()) {
            Map<String, Object> ev = serializeOptionStop(run, run.getEventOptions(), null, true);
            ev.put("title", run.getEventTitle());
            ev.put("prompt", run.getEventPrompt());
            ev.put("icon", run.getEventIcon());
            m.put("event", ev);
        } else {
            m.put("event", null);
        }
        m.put("rift", run.isInRift() ? java.util.Map.of("open", true) : null);
        m.put("table", serializeTable(run));
        m.put("tableTerms", tableTerms(run));
        m.put("moveBack", serializeMoveBack(run));

        // Cache/event puzzle mini-game (LINE / RPS / MATCH).
        m.put("minigame", run.isInMinigame() ? serializeMinigame(run) : null);

        List<Integer> reachable = run.reachableNodeIds();
        List<Map<String, Object>> map = new ArrayList<>();
        for (SiegeNode node : run.getMap()) {
            Map<String, Object> n = new LinkedHashMap<>();
            n.put("id", node.getId());
            n.put("row", node.getRow());
            n.put("col", node.getCol());
            if (node.isRevealed()) {
                n.put("type", node.getType().name());
                n.put("label", node.getLabel());
            } else {
                // A face-down stop leaves the server as its card back and nothing else.
                SiegeWatch.Sign sign = SiegeWatch.landOf(node) > run.getBossKills()
                        ? SiegeWatch.Sign.UNKNOWN : SiegeWatch.Sign.of(node.getType());
                n.put("type", "HIDDEN");
                n.put("sign", sign.name());
                n.put("label", sign.label);
            }
            if (node.isSealed()) {
                n.put("sealed", true);
                n.put("sealedOver", node.getSealedOver());
            }
            // Only while it still means something: the shield is for the fight on the card.
            if (node.isLit() && node.isBattle() && !node.isCleared()) n.put("lit", true);
            n.put("cleared", node.isCleared());
            n.put("current", node.getId() == run.getCurrentNodeId());
            n.put("reachable", reachable.contains(node.getId()));
            n.put("next", new ArrayList<>(node.getNext()));
            map.add(n);
        }
        m.put("map", map);
        m.put("lantern", serializeLantern(run));
        m.put("watcher", serializeWatcher(run));
        m.put("mapEvent", run.getMapEvent());
        // Said on the map, so nobody walks to a forge they cannot pay.
        m.put("smithCost", SMITH_UPGRADE_COST);

        List<Map<String, Object>> rewards = new ArrayList<>();
        for (RewardOption option : run.getPendingRewards()) {
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("id", option.id());
            r.put("kind", option.kind());
            r.put("title", option.title());
            r.put("desc", option.desc());
            r.put("element", option.element() == null ? null : option.element().name());
            r.put("artUrl", option.artUrl());
            if ("UPGRADE".equals(option.kind())) {
                putUpgradePreview(r, run, option.templateIndex(), option.upgradeKind());
                if (option.upgradeKind() != null && option.templateIndex() >= 0
                        && option.templateIndex() < run.getDeckTemplates().size()) {
                    AbilitySpec before = run.getDeckTemplates().get(option.templateIndex()).getSpec();
                    putModPick(r, rewardUpgradeSpec(before, option.upgradeKind()), option.upgradeKind());
                }
            }
            if (option.itemId() != null) {
                SiegeItem item = content.findItem(option.itemId());
                r.put("itemId", option.itemId());
                r.put("itemIcon", item == null ? null : item.icon());
            }
            if (option.cardSpec() != null) {
                putRewardCardFace(r, run, option);
                r.put("cardEffect", option.cardSpec().effect().name());
                r.put("cardValue", option.cardSpec().value());
                r.put("cardCost", option.cardSpec().actionCost());
                r.put("cardTarget", option.cardSpec().target().name());
            }
            rewards.add(r);
        }
        m.put("pendingRewards", rewards);

        SiegeBattle battle = run.getBattle();
        m.put("battle", battle == null ? null : serializeBattle(run, battle));
        return m;
    }

    /** The lantern and the price of not using it; null on a map with no face-down cards. */
    private Map<String, Object> serializeLantern(SiegeRun run) {
        if (run.getStatus() != RunStatus.ACTIVE || !SiegeWatch.hasLantern(run)) return null;
        Combatant scout = run.isPathfinderUsed() ? null : SiegeWatch.pathfinder(run);
        List<SiegeNode> reach = SiegeWatch.lanternReach(run);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("oil", run.getOil());
        m.put("max", SiegeTuning.LANTERN_MAX_OIL);
        // Ids only: which cards the light would touch, never what they are.
        m.put("reach", reach.stream().map(SiegeNode::getId).toList());
        m.put("canLight", !reach.isEmpty() && (scout != null || run.getOil() > 0));
        if (scout != null) m.put("scout", Map.of("id", scout.getId(), "name", scout.getName()));
        // Who can read which card beside the party. The signs are on the card backs already.
        List<Map<String, Object>> readers = new ArrayList<>();
        SiegeWatch.scouts(run).forEach((node, c) -> readers.add(
                Map.of("nodeId", node.getId(), "id", c.getId(), "name", c.getName())));
        m.put("readers", readers);
        if (scout == null && !run.isPathfinderUsed()) {
            m.put("noses", run.getParty().stream().filter(c -> c.isAlive() && SiegeWatch.knows(c.getElement()) != null)
                    .map(c -> Map.of("id", c.getId(), "name", c.getName(), "sign", SiegeWatch.knows(c.getElement()).name())).toList());
        }
        m.put("darkGold", goldFor(run, SiegeTuning.darkStepGold(run.getDarkStreak())));
        m.put("darkStreak", run.getDarkStreak());
        m.put("fightShield", SiegeTuning.LANTERN_FIGHT_SHIELD);
        return m;
    }

    private Map<String, Object> serializeWatcher(SiegeRun run) {
        String name = watcherName(run);
        SiegeWatch.Habit habit = SiegeWatch.Habit.of(name);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("tier", Math.min(run.getBossKills(), SiegeContentService.SEGMENTS - 1));
        m.put("habit", habit.name());
        m.put("habitText", habit.text);
        m.put("seals", run.getWatcherSeals());
        m.put("sealHealthPct", SiegeTuning.SEAL_BOSS_HP_PCT);
        m.put("sealAttack", SiegeTuning.SEAL_BOSS_ATTACK);
        m.put("sealsOnBoard", SiegeTuning.SEALS_ON_BOARD);
        if (!run.getHeldCards().isEmpty()) {
            m.put("holds", SiegeTable.heldNames(run.getHeldCards()));
            m.put("holdsOwner", run.getHeldCards().get(0).getOwnerId());
        }
        // An empty place in the warband shows in no average, and it hurts in every Land.
        m.put("warbandSize", run.getParty().size());
        m.put("fallen", (int) run.getParty().stream().filter(ally -> !ally.isAlive()).count());
        // Battlegrounds squads arrive already levelled, and its foes scale to them.
        int aim = run.isBattlegrounds() ? 0 : SiegeTuning.bossLevel(run.getBossKills());
        if (aim > 0) {
            m.put("levelAim", aim);
            m.put("warbandLevel", (int) Math.round(run.getParty().stream().filter(Combatant::isAlive)
                    .mapToInt(Combatant::getLevel).average().orElse(1)));
        }
        return m;
    }

    private Map<String, Object> serializeBattle(SiegeRun run, SiegeBattle battle) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("phase", battle.getPhase().name());
        b.put("roundNumber", battle.getRoundNumber());
        b.put("playerActsFirst", battle.isPlayerActsFirst());
        b.put("playerSpeed", battle.getPlayerSpeed());
        b.put("enemySpeed", battle.getEnemySpeed());
        b.put("actionPoints", battle.getActionPoints());
        b.put("maxActionPoints", SiegeBattle.ACTIONS_PER_TURN);
        b.put("handMax", SiegeBattle.HAND_MAX);
        b.put("leadId", battle.getLeadId());
        SiegeAdvantage.ensureOrder(battle);
        b.put("advantageHolderId", battle.getAdvantageHolderId());
        b.put("advantageCycle", battle.getAdvantageCycle());
        b.put("nodeType", battle.getNodeType().name());
        b.put("deckCount", battle.getDeck().size());
        b.put("discardCount", battle.getDiscard().size());
        b.put("log", new ArrayList<>(battle.getLog()));
        // Structured turn ledger: each action with the card behind it, by round.
        b.put("turnLog", new ArrayList<>(battle.getTurnLog()));
        b.put("xpPreview", battleXpPreview(run, battle));

        // The Knight: HP, Ultimate Charge, and readiness for the HUD.
        Combatant knightUnit = battle.knight();
        Map<String, Object> knight = new LinkedHashMap<>();
        knight.put("id", run.getKnightId());
        knight.put("name", run.getKnightName());
        knight.put("element", run.getKnightElement() == null ? null : run.getKnightElement().name());
        if (knightUnit != null) {
            knight.put("id", knightUnit.getId());
            knight.put("hp", knightUnit.getHp());
            knight.put("maxHp", knightUnit.getMaxHp());
            knight.put("artUrl", knightUnit.getArtUrl() != null
                    ? knightUnit.getArtUrl() : knightArtUrl(run.getKnightId()));
            putKnightLeveling(knight, knightUnit);
        }
        knight.put("charge", battle.getKnightCharge());
        knight.put("ultCost", SiegeBattle.KNIGHT_ULT_COST);
        knight.put("passiveKind", run.getKnightPassive() == null ? null : run.getKnightPassive().name());
        // The battle HUD opens a knight sheet, so it needs the passive spelled
        // out, not just its enum key.
        knight.put("passiveName", run.getKnightPassive() == null ? null : content.knightPassiveName(run.getKnightPassive()));
        knight.put("passive", run.getKnightPassiveDesc());
        putKnightUltimate(knight, run);
        knight.put("ultReady", knightUnit != null && knightUnit.isAlive()
                && battle.getKnightCharge() >= SiegeBattle.KNIGHT_ULT_COST);
        b.put("knight", knight);

        List<Map<String, Object>> allies = new ArrayList<>();
        List<Map<String, Object>> foes = new ArrayList<>();
        for (Combatant c : battle.getCombatants()) {
            if (c.isKnight()) continue;
            Map<String, Object> cm = serializeCombatant(c, c.getSide() == Side.ENEMY,
                    battle.getRoundNumber());
            boolean advantaged = SiegeAdvantage.holds(battle, c);
            cm.put("advantaged", advantaged);
            if (advantaged && c.getIntent() != null) {
                cm.put("advantageText", SiegeAdvantage.riderText(c.getIntent().element(), c.getIntent().target()));
            }
            if (c.getSide() == Side.PLAYER) allies.add(cm); else foes.add(cm);
        }
        // Present the line in notch order so positions read left → right.
        allies.sort((x, y) -> Integer.compare((int) x.getOrDefault("position", 0), (int) y.getOrDefault("position", 0)));
        b.put("allies", allies);
        b.put("enemies", foes);

        List<Map<String, Object>> advantageOrder = new ArrayList<>();
        for (String id : battle.getAdvantageOrder()) {
            Combatant c = battle.findCombatant(id);
            if (c == null) continue;
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", c.getId());
            entry.put("name", c.getName());
            entry.put("element", c.getElement() == null ? null : c.getElement().name());
            entry.put("side", c.getSide() == Side.PLAYER ? "PLAYER" : "ENEMY");
            entry.put("effectiveSpeed", c.effectiveSpeed());
            entry.put("position", c.getPosition());
            entry.put("artUrl", c.getArtUrl());
            entry.put("alive", c.isAlive());
            advantageOrder.add(entry);
        }
        b.put("advantageOrder", advantageOrder);
        Combatant advantageHolder = battle.findCombatant(battle.getAdvantageHolderId());
        b.put("advantageActiveForPlayer", battle.getPhase() == BattlePhase.PLAYER_INPUT
                && advantageHolder != null && advantageHolder.getSide() == Side.PLAYER && advantageHolder.isAlive());

        // Which notches are threatened by telegraphed enemy attacks. A stunned
        // foe skips its action (see SiegeCombatEngine#enemyTurn), so its
        // telegraph is not a threat and must not mark a notch.
        List<Integer> targetedPositions = new ArrayList<>();
        boolean sweepIncoming = false;
        for (Combatant foe : battle.living(Side.ENEMY)) {
            AbilitySpec intent = foe.getIntent();
            if (intent == null || intent.effect() != Effect.DAMAGE) continue;
            if (foe.has(StatusKind.STUN)) continue;
            if (intent.target() == TargetKind.ALL_ENEMIES) sweepIncoming = true;
            else if (foe.getIntentPosition() >= 0 && !targetedPositions.contains(foe.getIntentPosition())) {
                targetedPositions.add(foe.getIntentPosition());
            }
        }
        b.put("targetedPositions", targetedPositions);
        b.put("sweepIncoming", sweepIncoming);

        // Presentation events since the last response, for client playback.
        b.put("events", new ArrayList<>(battle.getEvents()));
        battle.getEvents().clear();

        List<Map<String, Object>> hand = new ArrayList<>();
        boolean playerTurn = battle.getPhase() == BattlePhase.PLAYER_INPUT;
        for (SiegeCard card : battle.getHand()) {
            AbilitySpec spec = card.getSpec();
            Combatant owner = battle.findCombatant(card.getOwnerId());
            boolean knightCard = card.getOwnerId().startsWith(SiegeCombatEngine.KNIGHT_OWNER_PREFIX);
            boolean ownerAlive = knightCard
                    ? (knightUnit != null ? knightUnit.isAlive() : !battle.living(Side.PLAYER).isEmpty())
                    : owner != null && owner.isAlive();
            boolean ownerReady = knightCard || owner == null || !owner.has(StatusKind.STUN);
            Combatant swinging = knightCard ? knightUnit : owner;
            int displayCost = engine.effectiveCost(battle, spec, swinging);
            boolean affordable = battle.getActionPoints() >= displayCost;
            // Evolution cards also require the owner's gauge (5 AP of own moves).
            boolean signature = SiegeContentService.isSignature(spec);
            boolean gaugeOk = (spec.effect() != Effect.EVOLVE && !signature)
                    || (owner != null && owner.getApSpent() >= SiegeBattle.EVOLVE_GAUGE);
            Map<String, Object> h = new LinkedHashMap<>();
            h.put("instanceId", card.getInstanceId());
            h.put("name", spec.name());
            h.put("element", spec.element().name());
            h.put("effect", spec.effect().name());
            h.put("value", spec.value());
            if (spec.effect() == Effect.DAMAGE || spec.effect() == Effect.HEAL
                    || spec.effect() == Effect.SHIELD || spec.effect() == Effect.MAX_HP_BOOST) {
                // Attack buffs + Blind (Light −1) land on the unit that will act,
                // so the hand preview matches the resolved number.
                int preview = spec.value() + (spec.effect() == Effect.DAMAGE && swinging != null
                        ? swinging.getAttackBuff() : 0);
                if (swinging != null && swinging.has(StatusKind.BLIND)) {
                    preview = Math.max(0, preview - 1);
                }
                preview = engine.previewModPower(battle, swinging, spec, preview);
                h.put("boostedValue", preview);
            }
            h.put("target", spec.target().name());
            h.put("actionCost", displayCost);
            h.put("description", spec.description());
            if (spec.buffExpires()) h.put("durationRounds", spec.durationRounds());
            if (spec.status() != null && spec.statusChance() > 0) {
                h.put("status", spec.status().name());
                h.put("statusChance", CardMod.statusChance(spec));
            }
            putMods(h, spec);
            h.put("ownerId", card.getOwnerId());
            h.put("ownerName", knightCard ? run.getKnightName() : (owner == null ? "" : owner.getName()));
            boolean advantaged = !knightCard && owner != null && SiegeAdvantage.holds(battle, owner);
            h.put("advantaged", advantaged);
            if (advantaged) h.put("advantageText", SiegeAdvantage.riderText(spec.element(), spec.target()));
            h.put("needsTarget", spec.needsExplicitTarget());
            if (signature) h.put("signature", true);
            putOwnerCardArt(h, owner, knightCard);
            putEvolveTarget(h, spec);
            if ((spec.effect() == Effect.EVOLVE || signature) && owner != null) {
                h.put("gauge", Math.min(owner.getApSpent(), SiegeBattle.EVOLVE_GAUGE));
                h.put("gaugeMax", SiegeBattle.EVOLVE_GAUGE);
            }
            h.put("playable", playerTurn && ownerAlive && ownerReady && affordable && gaugeOk);
            hand.add(h);
        }
        b.put("hand", hand);

        // The draw pile is deliberately sorted, not in draw order: the player
        // is entitled to know *what* is left, not what comes next.
        List<SiegeCard> deckView = new ArrayList<>(battle.getDeck());
        deckView.sort(Comparator.comparing((SiegeCard c) -> c.getOwnerId())
                .thenComparing(c -> c.getSpec().name()));
        List<Map<String, Object>> deck = new ArrayList<>();
        for (SiegeCard card : deckView) deck.add(pileCard(run, battle, card));
        b.put("deck", deck);

        // Discard runs most-recently-played first, which is the order a player
        // actually asks about ("what did I just burn?").
        List<Map<String, Object>> discard = new ArrayList<>();
        List<SiegeCard> pile = battle.getDiscard();
        for (int i = pile.size() - 1; i >= 0; i--) discard.add(pileCard(run, battle, pile.get(i)));
        b.put("discard", discard);
        return b;
    }

    /** Whether this final-form unit still has a Signature Ultimate to charge this battle. */
    private boolean battleHasSignatureFor(Combatant c) {
        return !c.isSignatureUsed() && content.findAnySiegling(c.getSourceCardId()).isPresent();
    }

    /** A card in the draw or discard pile: the same face the hand shows, minus
     *  everything that only means something for a card you could play now. */
    private Map<String, Object> pileCard(SiegeRun run, SiegeBattle battle, SiegeCard card) {
        boolean knightCard = card.getOwnerId().startsWith(SiegeCombatEngine.KNIGHT_OWNER_PREFIX);
        return cardFace(run, card, card.getSpec(), battle.findCombatant(card.getOwnerId()), knightCard);
    }

    /**
     * An upgrade offer's two faces, drawn as the hand draws the card: the deck card
     * as it is now ({@code upgradeFrom}) and as the upgrade leaves it ({@code upgradeTo}).
     * Shared by the victory reward, the camp's Sharpen and the smith's Chisel.
     */
    private void putUpgradePreview(Map<String, Object> m, SiegeRun run, int templateIndex) {
        putUpgradePreview(m, run, templateIndex, null);
    }

    /** A victory upgrade is +power, or a named upgrade when {@code modKind} is set; the name gains a "+" either way. */
    private AbilitySpec rewardUpgradeSpec(AbilitySpec spec, String modKind) {
        if (CardMod.isModKind(modKind) && CardMod.fromKind(modKind) != null) {
            return CardMod.apply(spec, modKind, spec.name() + " +");
        }
        return content.upgradeSpec(spec);
    }

    private void putUpgradePreview(Map<String, Object> m, SiegeRun run, int templateIndex, String modKind) {
        if (content == null || templateIndex < 0 || templateIndex >= run.getDeckTemplates().size()) return;
        SiegeCard card = run.getDeckTemplates().get(templateIndex);
        boolean knightCard = card.getOwnerId().startsWith(SiegeCombatEngine.KNIGHT_OWNER_PREFIX);
        Combatant owner = knightCard ? null : run.getParty().stream()
                .filter(c -> card.getOwnerId().equals(c.getId())).findFirst().orElse(null);
        m.put("upgradeFrom", cardFace(run, card, card.getSpec(), owner, knightCard));
        m.put("upgradeTo", cardFace(run, card, rewardUpgradeSpec(card.getSpec(), modKind), owner, knightCard));
    }

    /**
     * A new-card reward drawn as the hand will draw it once it joins the deck:
     * the move on its owner's card art. Presentation only — the option itself
     * is unchanged and the face is rebuilt on every serialize.
     */
    private void putRewardCardFace(Map<String, Object> m, SiegeRun run, RewardOption option) {
        if (content == null || option.cardSpec() == null || option.ownerId() == null) return;
        boolean knightCard = option.ownerId().startsWith(SiegeCombatEngine.KNIGHT_OWNER_PREFIX);
        Combatant owner = knightCard ? null : run.getParty().stream()
                .filter(c -> option.ownerId().equals(c.getId())).findFirst().orElse(null);
        SiegeCard preview = new SiegeCard("reward-" + option.id(), option.ownerId(), option.cardSpec());
        m.put("cardFace", cardFace(run, preview, option.cardSpec(), owner, knightCard));
    }

    /**
     * The level-up offer as the client shows it: each option also carries the
     * move's card face as it is now ({@code faceFrom}) and as the amplification
     * leaves it ({@code faceTo}), so the picker can draw the real cards with the
     * change on them. Built on a copy: the stored offer rides the run snapshot,
     * and card faces (art placement, notches) do not belong in a save.
     */
    @SuppressWarnings("unchecked")
    private Map<String, Object> ampChoiceWithFaces(SiegeRun run, Map<String, Object> offer) {
        Map<String, Object> out = new LinkedHashMap<>(offer);
        Object raw = offer.get("options");
        if (content == null || !(raw instanceof List<?> list)) return out;
        String unitId = String.valueOf(offer.get("unitId"));
        Combatant owner = run.getParty().stream()
                .filter(c -> c.getId().equals(unitId)).findFirst().orElse(null);
        List<Map<String, Object>> options = new ArrayList<>();
        for (Object o : list) {
            if (!(o instanceof Map<?, ?> opt)) continue;
            Map<String, Object> copy = new LinkedHashMap<>((Map<String, Object>) opt);
            String moveId = String.valueOf(copy.get("moveId"));
            String kind = String.valueOf(copy.get("kind"));
            SiegeCard card = run.getDeckTemplates().stream()
                    .filter(c -> c.getOwnerId().equals(unitId) && c.getSpec().id().equals(moveId))
                    .findFirst().orElse(null);
            if (card != null) {
                copy.put("faceFrom", cardFace(run, card, card.getSpec(), owner, false));
                copy.put("faceTo", cardFace(run, card, ampedSpec(card.getSpec(), kind), owner, false));
            }
            options.add(copy);
        }
        out.put("options", options);
        return out;
    }

    /** A move card's face outside the live hand: what it does and whose art it wears. */
    private Map<String, Object> cardFace(SiegeRun run, SiegeCard card, AbilitySpec spec, Combatant owner,
                                         boolean knightCard) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("instanceId", card.getInstanceId());
        m.put("name", spec.name());
        m.put("element", spec.element().name());
        m.put("effect", spec.effect().name());
        m.put("value", spec.value());
        m.put("target", spec.target().name());
        m.put("actionCost", spec.actionCost());
        m.put("description", spec.description());
        if (spec.buffExpires()) m.put("durationRounds", spec.durationRounds());
        if (spec.status() != null && spec.statusChance() > 0) {
            m.put("status", spec.status().name());
            m.put("statusChance", CardMod.statusChance(spec));
        }
        putMods(m, spec);
        m.put("ownerId", card.getOwnerId());
        m.put("ownerName", knightCard ? run.getKnightName() : (owner == null ? "" : owner.getName()));
        if (SiegeContentService.isSignature(spec)) m.put("signature", true);
        if (knightCard) m.put("knightCard", true);
        putOwnerCardArt(m, owner, knightCard);
        putEvolveTarget(m, spec);
        return m;
    }

    /** The owner's standard Arena card art for a move card (the form it shows now). */
    private void putOwnerCardArt(Map<String, Object> m, Combatant owner, boolean knightCard) {
        if (knightCard || owner == null || content == null) return;
        content.findAnySiegling(owner.getDisplayCardId()).ifPresent(card -> {
            Map<String, Object> art = standardCardArt(card);
            if (art != null) m.put("cardArt", art);
            m.put("notches", notchList(card));
        });
    }

    /** The card's notches, which the Arena frame prints in its perimeter sockets. */
    private static List<Map<String, Object>> notchList(SieglingCard card) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (card.getNotches() == null) return out;
        for (com.sieglings.model.Notch n : card.getNotches()) {
            if (n == null || n.direction() == null || n.element() == null) continue;
            Map<String, Object> nm = new LinkedHashMap<>();
            nm.put("direction", n.direction().name());
            nm.put("element", n.element().name());
            out.add(nm);
        }
        return out;
    }

    /**
     * The card's standard art as the Arena draws it: the dashboard upload plus
     * its mode and placement, so the hand frames the illustration exactly as
     * the card editor tuned it. Null when the card has no uploaded art.
     */
    private Map<String, Object> standardCardArt(SieglingCard card) {
        String url = card.getCardArtUrl();
        String holoUrl = card.getHolographicCardArtUrl();
        boolean hasHolo = holoUrl != null && !holoUrl.isBlank();
        if ((url == null || url.isBlank()) && !hasHolo) return null;
        Map<String, Object> art = new LinkedHashMap<>();
        // The client keys the player's owned finish (Holo/SP/HSP/Gold/…) to this id,
        // exactly as the Arena keys GameController#finishFor to the card on the table.
        art.put("id", card.getId());
        if (card.isHolographic()) art.put("holographic", true);
        art.put("url", url == null ? null : url.trim());
        art.put("mode", card.getCardArtMode());
        art.put("offsetX", card.getCardArtOffsetX());
        art.put("offsetY", card.getCardArtOffsetY());
        art.put("offsetXPct", card.getCardArtOffsetXPct());
        art.put("offsetYPct", card.getCardArtOffsetYPct());
        art.put("scale", card.getCardArtScale());
        art.put("rotation", card.getCardArtRotation());
        if (hasHolo) {
            // The SP art shown from the SP tier up (SP, HSP, GSP, GSPx), with its own placement.
            art.put("holoUrl", holoUrl.trim());
            art.put("holoMode", card.getHolographicCardArtMode());
            art.put("holoOffsetXPct", card.getHolographicCardArtOffsetXPct());
            art.put("holoOffsetYPct", card.getHolographicCardArtOffsetYPct());
            art.put("holoScale", card.getHolographicCardArtScale());
            art.put("holoRotation", card.getHolographicCardArtRotation());
        }
        return art;
    }

    /** Spec-id prefix {@link SiegeContentService#evolveCardSpec} stamps on an Evolution card. */
    private static final String EVOLVE_SPEC_PREFIX = "evo:";

    /**
     * An Evolution card is drawn as the form it evolves into (the Arena's
     * evolution card), so its face needs that form's name, art and rarity —
     * the spec only carries the target id.
     */
    private void putEvolveTarget(Map<String, Object> m, AbilitySpec spec) {
        if (spec.effect() != Effect.EVOLVE || spec.id() == null || !spec.id().startsWith(EVOLVE_SPEC_PREFIX)) return;
        content.findAnySiegling(spec.id().substring(EVOLVE_SPEC_PREFIX.length())).ifPresent(evo -> {
            m.put("evolveToName", evo.getName());
            m.put("evolveToArtUrl", evo.getCardArtUrl());
            Map<String, Object> art = standardCardArt(evo);
            if (art != null) m.put("evolveToCardArt", art);
            m.put("evolveToNotches", notchList(evo));
            m.put("evolveToRarity", evo.getRarity() == null ? null : evo.getRarity().name());
            m.put("evolveToElement", evo.getElement() == null ? null : evo.getElement().name());
        });
    }

    private Map<String, Object> serializeItem(SiegeItem item) {
        if (item == null) return null;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", item.id());
        m.put("name", item.name());
        m.put("icon", item.icon());
        m.put("kind", item.kind());
        m.put("value", item.value());
        m.put("effect", item.effectText());
        m.put("desc", item.desc());
        return m;
    }

    private Map<String, Object> serializeOptionStop(SiegeRun run, List<CampOption> options, String note) {
        return serializeOptionStop(run, options, note, false);
    }

    /**
     * @param hideOutcome an event stop: send the action the player is choosing and
     *                    nothing that says what it pays out. A shop tells you what
     *                    you are buying, but an event choice is a gamble — the
     *                    flavour line, the outcome code and its value all describe
     *                    the result, so none of them leave the server until the
     *                    choice is made and the outcome popup reports it.
     */
    private Map<String, Object> serializeOptionStop(SiegeRun run, List<CampOption> options, String note,
                                                    boolean hideOutcome) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (note != null) out.put("note", note);
        List<Map<String, Object>> opts = new ArrayList<>();
        for (CampOption o : options) {
            Map<String, Object> om = new LinkedHashMap<>();
            om.put("id", o.id);
            om.put("kind", hideOutcome ? "EVENT_CHOICE" : o.kind);
            om.put("title", o.title);
            om.put("desc", hideOutcome ? null : o.desc);
            om.put("cost", o.cost);
            om.put("element", o.element == null ? null : o.element.name());
            om.put("used", o.used);
            om.put("affordable", run.getGold() >= o.cost && !lanternFull(run, o));
            om.put("templateIndex", hideOutcome ? 0 : o.templateIndex);
            if (!hideOutcome && "CHISEL".equals(o.kind) && !o.used) putUpgradePreview(om, run, o.templateIndex);
            if (!hideOutcome && "SHOP_ITEM".equals(o.kind) && o.sieglingId != null) {
                om.put("item", serializeItem(content.findItem(o.sieglingId)));
            }
            if (!hideOutcome && o.choosesLearner()) om.put("chooseLearner", true);
            opts.add(om);
        }
        out.put("options", opts);
        return out;
    }

    /**
     * The authored physical size band of the card a unit is drawn from, or null when it
     * is not a Siegeling at all (the SiegeKnight). Unset bands fall back to the
     * rarity/evolution-depth default, the same call {@code KeepService} makes — the
     * catalog normally fills this in at load, so the fallback only covers cards that
     * arrived straight from a Firestore override.
     */
    private String sizeBandOf(Combatant c) {
        return content.findAnySiegling(c.getDisplayCardId())
                .map(card -> (card.getSize() != null ? card.getSize()
                        : SieglingSize.defaultFor(card.getRarity(), content.stageOf(card) - 1)).name())
                .orElse(null);
    }

    /** Adds the SiegeKnight's leveling fields (badge + XP bar) to a serialized knight map. */
    /**
     * The class Ultimate this run's knight will fire, quoted at the magnitude it
     * currently has — the HUD reads it so the button says what it does before the
     * player spends 20 Charge on it.
     */
    private void putKnightUltimate(Map<String, Object> knight, SiegeRun run) {
        KnightPassive kind = run.getKnightPassive();
        int runLevel = run.getKnightUnit() == null ? 1 : run.getKnightUnit().getLevel();
        knight.put("ultimateName", content.knightUltimateName(kind));
        knight.put("ultimateDesc", content.knightUltimateDescription(
                kind, run.getKnightAccountLevel(), run.getKnightRarity(), runLevel));
        knight.put("ultimateValue", content.knightUltimateValue(
                kind, run.getKnightAccountLevel(), run.getKnightRarity(), runLevel));
    }

    private void putKnightLeveling(Map<String, Object> knight, Combatant unit) {
        knight.put("level", unit.getLevel());
        knight.put("xp", unit.getXp());
        knight.put("xpToNext", SiegeTuning.xpToNext(unit.getXp()));
        knight.put("xpInLevel", unit.getXp() - SiegeTuning.xpForLevel(unit.getLevel()));
        knight.put("xpSpan", unit.getLevel() >= SiegeTuning.MAX_LEVEL ? 0
                : SiegeTuning.xpForLevel(unit.getLevel() + 1) - SiegeTuning.xpForLevel(unit.getLevel()));
        knight.put("leveledThisBattle", unit.isLeveledRecently());
    }

    /**
     * Card art for a Siegeling id, or null when the catalog has none. Null-safe on
     * {@code content} because the Battlegrounds rebuild is exercised by pure,
     * Firestore-free tests that construct this service without Spring.
     */
    private String sieglingArtUrl(String sieglingId) {
        if (content == null) return null;
        return content.findAnySiegling(sieglingId).map(SieglingCard::getCardArtUrl).orElse(null);
    }

    /** Card art for a SiegeKnight id, or null when the catalog has none. */
    private String knightArtUrl(String knightId) {
        if (content == null) return null;
        return content.findKnight(knightId).map(TrainerCard::getCardArtUrl).orElse(null);
    }

    /**
     * The art a unit is drawn with, falling back to the card it is drawn from. The
     * fallback is what makes an already-saved Battlegrounds run render: its combatants
     * were persisted with no art at all, and every surface that shows a unit — the
     * battlefield sprite, the party rail, the resume prompt — reads this one field.
     */
    private String artUrlOf(Combatant c) {
        if (c.getArtUrl() != null && !c.getArtUrl().isBlank()) return c.getArtUrl();
        if (c.isKnight()) return null;
        return sieglingArtUrl(c.getDisplayCardId());
    }

    private Map<String, Object> serializeCombatant(Combatant c, boolean includeAbilities) {
        return serializeCombatant(c, includeAbilities, 0);
    }

    /**
     * @param roundNumber the battle's current round, so buff badges can show how
     *                    many rounds each one has left; 0 outside a battle, where
     *                    no timed buff is ever standing.
     */
    private Map<String, Object> serializeCombatant(Combatant c, boolean includeAbilities, int roundNumber) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", c.getId());
        m.put("name", c.getName());
        m.put("element", c.getElement() == null ? null : c.getElement().name());
        m.put("side", c.getSide().name());
        m.put("hp", c.getHp());
        m.put("maxHp", c.getMaxHp());
        m.put("shield", c.getShield());
        m.put("speed", c.getSpeed());
        m.put("baseSpeed", c.getBaseSpeed());
        m.put("effectiveSpeed", c.effectiveSpeed());
        m.put("attackBuff", c.getAttackBuff());
        // The badge needs the timed slice and its remaining window separately: the
        // battle-long part (knight passive, item) has no countdown to show.
        m.put("attackBuffTimed", c.timedBonus(Combatant.BuffStat.ATTACK));
        m.put("attackBuffRounds", c.buffRoundsLeft(Combatant.BuffStat.ATTACK, roundNumber));
        m.put("speedBuffTimed", c.timedBonus(Combatant.BuffStat.SPEED));
        m.put("speedBuffRounds", c.buffRoundsLeft(Combatant.BuffStat.SPEED, roundNumber));
        m.put("maxHpBonus", c.getBattleMaxHpBonus());
        // Leveling (drives the level badge + XP bar on the unit chip).
        m.put("level", c.getLevel());
        m.put("xp", c.getXp());
        m.put("xpToNext", SiegeTuning.xpToNext(c.getXp()));
        m.put("xpInLevel", c.getXp() - SiegeTuning.xpForLevel(c.getLevel()));
        m.put("xpSpan", c.getLevel() >= SiegeTuning.MAX_LEVEL ? 0
                : SiegeTuning.xpForLevel(c.getLevel() + 1) - SiegeTuning.xpForLevel(c.getLevel()));
        m.put("leveledThisBattle", c.isLeveledRecently());
        m.put("sourceCardId", c.getSourceCardId());
        // The form on screen (it changes as the unit evolves): the client keys the
        // player's sprite finish (Shiny / Gold / Gold Aura) to the card it shows.
        m.put("displayCardId", c.getDisplayCardId());
        // Picks the rarity variant of the painted card frame the hand draws its moves on.
        m.put("rarity", content.findAnySiegling(c.getDisplayCardId())
                .map(s -> s.getRarity() == null ? null : s.getRarity().name()).orElse(null));
        m.put("itemId", c.getItemId());
        m.put("item", c.getItemId() == null ? null : serializeItem(content.findItem(c.getItemId())));
        m.put("alive", c.isAlive());
        m.put("artUrl", artUrlOf(c));
        m.put("shadeOf", c.getShadeOf());
        m.put("position", c.getPosition());
        List<String> statuses = new ArrayList<>();
        for (StatusKind s : c.getStatuses().keySet()) statuses.add(s.name());
        m.put("statuses", statuses);
        Map<String, Integer> statusRounds = new LinkedHashMap<>();
        c.getStatuses().forEach((status, rounds) -> statusRounds.put(status.name(), rounds));
        m.put("statusRounds", statusRounds);
        // How far along an evolution line the unit currently stands. Derived from the
        // catalog stage of its source card: a Siegeling recruited at stage 2/3 reports that
        // stage before any battle evolution, and playing an EVOLVE card rewrites
        // sourceCardId to the evolved card (SiegeContentService#evolve), so stageOf already
        // folds in battle evolutions — walking the evolvedFrom chain on top would double-count.
        int evoStage = content.findAnySiegling(c.getDisplayCardId()).map(content::stageOf).orElse(1) - 1;
        m.put("evoStage", evoStage);
        // Sprite size, though, is the authored band — NOT the depth above. Depth is only one
        // of the inputs SieglingSize#defaultFor uses, and a designer can pin the band per card
        // in the dashboard, so a stage-1 bruiser marked LARGE has to stand like one (the
        // reported Kilokong merc). Resolved exactly as KeepService resolves its residents,
        // so a Siegeling reads at the same relative scale in the Keep and on the battlefield.
        // Both fields read the display card, so shades and mercs — which carry no
        // sourceCardId on purpose — are sized from the art they actually wear.
        m.put("size", sizeBandOf(c));
        // Evolution gauge for player Siegelings (AP spent on own moves this battle).
        if (c.getSide() == Side.PLAYER && !c.isKnight()) {
            boolean hasEvolution = content.evolutionOf(c.getSourceCardId()).isPresent();
            m.put("hasEvolution", hasEvolution);
            m.put("hasStage3Evolution", content.hasStage3EvolutionChain(c.getSourceCardId()));
            // A final form keeps the same gauge, now charging its Signature Ultimate.
            boolean hasSignature = !hasEvolution && battleHasSignatureFor(c);
            m.put("hasSignature", hasSignature);
            if (hasEvolution || hasSignature) {
                m.put("evoGauge", Math.min(c.getApSpent(), SiegeBattle.EVOLVE_GAUGE));
                m.put("evoGaugeMax", SiegeBattle.EVOLVE_GAUGE);
                m.put("evoReady", c.getApSpent() >= SiegeBattle.EVOLVE_GAUGE);
            }
        }
        if (includeAbilities) {
            // The squad's headline foe (boss/elite) — the client badges it so it reads
            // apart from the minions escorting it.
            m.put("leader", c.isLeader());
            // Full ability specs so the detail popup can show what enemies do.
            m.put("abilities", serializeSpecs(c.getAbilities()));
            AbilitySpec intent = c.getIntent();
            if (intent != null) {
                Map<String, Object> im = new LinkedHashMap<>();
                im.put("name", intent.name());
                im.put("effect", intent.effect().name());
                im.put("value", intent.value());
                im.put("sweep", intent.target() == TargetKind.ALL_ENEMIES);
                im.put("position", c.getIntentPosition());
                m.put("intent", im);
            }
        }
        return m;
    }

    // ---- Helpers --------------------------------------------------------

    private SiegeRun require(String token) {
        return requireSession(token).run;
    }

    private Session requireSession(String token) {
        if (token == null) {
            throw new IllegalArgumentException("Run not found. Start a new expedition.");
        }
        Session session = runs.get(token);
        if (session == null) {
            Optional<SiegeRun> restored = checkpoints.load(token).flatMap(snap -> restoreRun(token, snap));
            if (restored.isEmpty()) {
                throw new IllegalArgumentException("Run not found. Start a new expedition.");
            }
            session = new Session(restored.get());
            Session raced = runs.putIfAbsent(token, session);
            if (raced != null) {
                session = raced;
            }
        }
        session.lastSeen = Instant.now();
        return session;
    }

    private String generateToken() {
        byte[] bytes = new byte[24];
        String token;
        do {
            tokenRandom.nextBytes(bytes);
            token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        } while (runs.containsKey(token));
        return token;
    }

    private void purgeStale() {
        Instant cutoff = Instant.now().minus(RUN_TTL);
        runs.values().removeIf(s -> s.lastSeen.isBefore(cutoff));
    }
}
