package com.sieglings.campaign;

import com.sieglings.adventure.CampaignWildSupport;
import com.sieglings.adventure.SiegeLand;
import com.sieglings.adventure.SieglingGrowth;
import com.sieglings.campaign.CampaignRun.ArenaKind;
import com.sieglings.campaign.CampaignRun.Phase;
import com.sieglings.model.Card;
import com.sieglings.model.GameState;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.SpellCard;
import com.sieglings.model.TrainerCard;
import com.sieglings.model.TrapCard;
import com.sieglings.model.enums.Element;
import com.sieglings.persistence.entity.AccountUser;
import com.sieglings.service.CardDefinitionService;
import com.sieglings.service.GameService;
import com.sieglings.service.MovesPoolService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.sieglings.model.CardInstance;
import com.sieglings.model.enums.Rarity;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

@Service
public class CampaignService {

    private static final int STRATEGY_HAND = 4;

    @Autowired private CardDefinitionService cardDefs;
    @Autowired private GameService gameService;
    @Autowired private CampaignWildSupport wildSupport;
    @Autowired private MovesPoolService movesPool;
    @Autowired private CampaignRunStore store;

    private final Map<String, CampaignRun> runs = new ConcurrentHashMap<>();
    private final SecureRandom tokens = new SecureRandom();
    private volatile Function<Card, Map<String, Object>> clientCardJson;
    private volatile Function<TrainerCard, Map<String, Object>> clientTrainerJson;

    void useClientCardJson(Function<Card, Map<String, Object>> serializer) {
        this.clientCardJson = serializer;
    }

    void useClientTrainerJson(Function<TrainerCard, Map<String, Object>> serializer) {
        this.clientTrainerJson = serializer;
    }

    public Map<String, Object> options(AccountUser user) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> starters = new ArrayList<>();
        for (CampaignContent.Starter s : CampaignContent.STARTERS) {
            Map<String, Object> row = CampaignContent.starterJson(s);
            cardDefs.findCardCopy(s.cardId()).ifPresent(card -> {
                if (clientCardJson != null) row.put("card", clientCardJson.apply(card));
                row.put("artUrl", card.getCardArtUrl());
            });
            starters.add(row);
        }
        out.put("starters", starters);
        out.put("squireId", CampaignContent.SQUIRE_ID);
        out.put("ralliesToUnlockAkhar", CampaignContent.RALLIES_TO_UNLOCK_AKHAR);
        return out;
    }

    public Optional<String> latestRunToken(AccountUser user) {
        if (user == null || user.getId() == null) return Optional.empty();
        return store.latestTokenFor(user.getId()).filter(t -> {
            try {
                view(t);
                return true;
            } catch (Exception e) {
                return false;
            }
        });
    }

    public CampaignRun start(AccountUser user, String starterId, String playerName) {
        CampaignContent.Starter starter = CampaignContent.starterById(starterId);
        if (starter == null) {
            throw new IllegalArgumentException("Pick Sundile, Cacty, Fawny, or Breezee.");
        }
        if (cardDefs.findCardCopy(starter.cardId()).isEmpty()) {
            throw new IllegalArgumentException("Starter card is missing from the catalog.");
        }
        CampaignRun run = new CampaignRun();
        run.token = newToken();
        run.ownerUserId = user == null || user.getId() == null ? "" : user.getId();
        run.playerName = playerName == null || playerName.isBlank() ? "Squire" : playerName.trim();
        run.starterId = starter.cardId();
        run.starterElement = starter.element().name();
        run.trainerId = CampaignContent.SQUIRE_ID;
        run.roster.add(starter.cardId());
        run.arenaPreset.add(starter.cardId());
        // Cell 7 = row 2, middle column: the front line's center.
        run.presetCells.put(starter.cardId(), 7);
        run.siegeSquad = new ArrayList<>(java.util.Arrays.asList(null, starter.cardId(), null));
        run.followerId = starter.cardId();
        run.seen.add(starter.cardId());
        run.items.add("oak-charm");
        run.strategyCards.addAll(starterStrategies(starter.element()));
        run.area = "sanctuary";
        // The four Knights ride in with Bob and register their teams at the Arena before heading home.
        run.cityKnights.addAll(CITY_KNIGHTS);
        run.unlockedLandIds.add(starter.landId());
        // Soft-unlock adjacent starter lands so the world map is not a single tile.
        for (CampaignContent.Starter s : CampaignContent.STARTERS) {
            run.unlockedLandIds.add(s.landId());
        }
        run.currentLandId = starter.landId();
        run.phase = Phase.WORLD;
        String knight = CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(starter.landId(), "A SiegeKnight");
        SiegeLand home = SiegeLand.byId(starter.landId());
        String homeName = home != null ? home.name() : "their Land";
        run.lastMessage = knight + " is waiting for you in " + homeName + ". Take the south gate to the Wildlands.";
        run.gold = 20;
        journal(run, "story", "Freed the raiders’ captives. " + starter.name() + " chose you, and " + knight
                + " sensed your shared affinity and invited you to " + homeName + ". Rally "
                + CampaignContent.OPENING_RALLY_TARGET + " more " + titleCase(starter.element().name())
                + " Siegelings there, then defeat " + knight + ".");
        journal(run, "story", "The road ahead: beat Glacia, Tweeg, Pyla and Airek, earn the Sigil of each Legendary Temple, and show every"
                + " Knight their Sigil. Bring all four to " + knight + " for the knighting ceremony.");
        return persist(run);
    }

    public CampaignRun view(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            return run;
        }
    }

    public CampaignRun enterLand(String token, String landId) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
            SiegeLand land = SiegeLand.byId(landId);
            if (land == null || !"ELEMENTAL".equals(land.kind())) {
                throw new IllegalArgumentException("Unknown Land.");
            }
            if (!run.unlockedLandIds.contains(landId) && !run.ralliedLandIds.contains(landId)) {
                throw new IllegalArgumentException(land.name() + " is still sealed.");
            }
            run.currentLandId = landId;
            run.phase = Phase.LAND;
            run.interior = null;
            run.villageSave = null;
            run.area = landId;
            run.lastMessage = "You enter " + land.name() + ".";
            return persist(run);
        }
    }

    public CampaignRun setPreset(String token, List<String> cardIds) {
        return setPreset(token, cardIds, null);
    }

    /**
     * Saves the Arena party (at most {@link CampaignRun#ARENA_PARTY_MAX}) and where each
     * stands. Requested cells pass through the battle's own opening-placement rules, so
     * the saved cells are where the units will really stand.
     */
    public CampaignRun setPreset(String token, List<String> cardIds, Map<String, Integer> cells) {
        return setPreset(token, cardIds, cells, false);
    }

    public CampaignRun setPreset(String token, List<String> cardIds, Map<String, Integer> cells, boolean cosmosisFight) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (cardIds == null || cardIds.isEmpty()) {
                throw new IllegalArgumentException("Pick at least one Siegeling for your Arena preset.");
            }
            String guestId = cosmosisFight ? iternityFightId(run) : null;
            List<String> clean = new ArrayList<>();
            boolean fieldIternity = false;
            for (String id : cardIds) {
                if (id == null || id.isBlank()) continue;
                if (guestId != null && guestId.equals(id)) {
                    fieldIternity = true;
                    continue;
                }
                if (!run.roster.contains(id)) {
                    throw new IllegalArgumentException(id + " is not in your campaign roster.");
                }
                if (!clean.contains(id)) clean.add(id);
                if (clean.size() >= CampaignRun.ARENA_PARTY_MAX) break;
            }
            if (fieldIternity && clean.size() > CampaignRun.ARENA_PARTY_MAX - 1) {
                clean = new ArrayList<>(clean.subList(0, CampaignRun.ARENA_PARTY_MAX - 1));
            }
            if (cosmosisFight && "COSMOSIS".equals(act2Next(run))) run.cosmosisIternityBenched = !fieldIternity;
            if (clean.isEmpty() && !fieldIternity) throw new IllegalArgumentException("Pick at least one Siegeling.");
            if (!clean.isEmpty()) {
                Map<String, Integer> wanted = new LinkedHashMap<>();
                Set<Integer> taken = new LinkedHashSet<>();
                for (String id : clean) {
                    Integer cell = cells == null ? null : cells.get(id);
                    if (cell == null) cell = run.presetCells.get(id);
                    if (cell == null || cell < 0 || cell > 8 || taken.contains(cell)) cell = firstFreeCell(taken);
                    taken.add(cell);
                    wanted.put(id, cell);
                }
                run.arenaPreset = clean;
                run.presetCells = resolveCells(clean, wanted);
            }
            run.lastMessage = fieldIternity
                    ? "Iternity stands in the center. The team builds off its notches."
                    : "Arena party set (" + run.arenaPreset.size() + ").";
            return persist(run);
        }
    }

    private static int firstFreeCell(Set<Integer> taken) {
        for (int[] slot : CampaignContent.PLAYER_SLOTS) {
            int cell = slot[0] * 3 + slot[1];
            if (!taken.contains(cell)) return cell;
        }
        for (int c = 0; c < 9; c++) if (!taken.contains(c)) return c;
        return 0;
    }

    /** Runs the preset through the battle's opening placement; keeps requested cells that are legal. */
    private Map<String, Integer> resolveCells(List<String> ids, Map<String, Integer> wanted) {
        List<GameService.GauntletPlacement> board = new ArrayList<>();
        for (String id : ids) {
            Card card = cardDefs.findCardCopy(id).orElse(null);
            if (!(card instanceof SieglingCard siegling)) continue;
            int cell = wanted.getOrDefault(id, 1);
            board.add(new GameService.GauntletPlacement(siegling, cell / 3, cell % 3));
        }
        Map<String, Integer> out = new LinkedHashMap<>();
        List<Map.Entry<String, int[]>> placed = gameService.previewCampaignBoard(board);
        if (placed == null || placed.isEmpty()) {
            out.putAll(wanted);
            return out;
        }
        for (Map.Entry<String, int[]> e : placed) {
            out.put(e.getKey(), e.getValue()[0] * 3 + e.getValue()[1]);
        }
        for (String id : ids) out.putIfAbsent(id, wanted.get(id));
        return out;
    }

    /** Where Bob is walking, so a battle sends him back to the same place. */
    public CampaignRun setArea(String token, String area) {
        CampaignRun run = require(token);
        synchronized (run) {
            String clean = area == null ? "" : area.trim().toLowerCase();
            if (!clean.equals("sanctuary") && !clean.equals("wildlands") && SiegeLand.byId(clean) == null) {
                throw new IllegalArgumentException("Unknown area.");
            }
            run.area = clean;
            run.interior = null;
            run.villageSave = null;
            // Walking out of the city: the Knights you did not talk to have set off for their realms.
            if (!"sanctuary".equals(clean)) run.cityKnights.clear();
            if ("wildlands".equals(clean)) {
                run.lastMessage = sparOpen(run)
                        ? foilName(run) + " is waiting just outside the gate."
                        : "Frostveil lies north, Zephyr Reach west, and Emberfall east.";
            } else if ("sanctuary".equals(clean)) {
                run.lastMessage = "The south gate leads to the Wildlands.";
            }
            // Leaving a Land for the Sanctuary or the Wildlands puts the run back on the world map.
            if (SiegeLand.byId(clean) == null && (run.phase == Phase.LAND || run.phase == Phase.RALLY)) {
                run.phase = akharOpen(run) ? Phase.AKHAR_READY : Phase.WORLD;
            }
            return persist(run);
        }
    }

    /** Sprite ids of the Knights who walk into Sanctuary City with Bob after the opening. */
    static final List<String> CITY_KNIGHTS = List.of("ser-airek", "pyla", "tweeg", "glacia");

    /** Bob talked to a Knight in Sanctuary City: they finish their errand and leave for their realm. */
    public CampaignRun meetCityKnight(String token, String knightId) {
        CampaignRun run = require(token);
        synchronized (run) {
            String id = knightId == null ? "" : knightId.trim().toLowerCase();
            if (!run.cityKnights.remove(id)) return run;
            String name = CITY_KNIGHT_NAMES.getOrDefault(id, "The SiegeKnight");
            run.lastMessage = name + " heads out of the city gate.";
            return persist(run);
        }
    }

    private static final Map<String, String> CITY_KNIGHT_NAMES = Map.of(
            "pyla", "Pyla", "tweeg", "Tweeg", "glacia", "Glacia", "ser-airek", "Ser Airek");

    public CampaignRun visitRoom(String token, String roomId) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            if (roomId == null || roomId.isBlank()) {
                if (run.interior == null) return run;
                run.interior = CampaignPlaces.hamletOf(run.interior);   // out of a hamlet's house is back into the hamlet
                run.villageSave = null;
                run.lastMessage = "";
                return persist(run);
            }
            CampaignPlaces.Room room = CampaignPlaces.room(roomId);
            if (room == null || !room.area().equals(run.area)) {
                throw new IllegalArgumentException("That door is not in this area.");
            }
            if (roomId.equals(run.interior)) return run;
            String hamlet = CampaignPlaces.hamletOf(roomId);
            if (hamlet != null && !hamlet.equals(run.interior)) throw new IllegalArgumentException("That door is not in this area.");
            if (run.interior != null && hamlet == null) throw new IllegalArgumentException("Leave the room first.");
            if ("temple".equals(room.kind())) {
                SiegeLand land = SiegeLand.byId(room.area());
                if (land == null || "LOCKED".equals(templeNext(run, land))) {
                    throw new IllegalArgumentException("Beat this Land's SiegeKnight to learn the way into the " + room.name() + ".");
                }
            }
            run.interior = roomId;
            run.villageSave = null;
            run.lastMessage = "";
            return persist(run);
        }
    }

    public CampaignRun useVillagePoint(String token, String action) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            CampaignPlaces.Village village = CampaignPlaces.village(run.interior);
            if (village == null) throw new IllegalArgumentException("You must be in a village.");
            switch (action == null ? "" : action) {
                case "save" -> {
                    run.villageSave = village.id();
                    run.lastMessage = "Progress saved at the " + village.name() + " waystone.";
                }
                case "rest" -> {
                    run.lastMessage = "You and your Siegelings rest by the fire.";
                    if (run.restedVillages.add(village.id())) {
                        run.items.add("vital-seed");
                        run.lastMessage += " The host gives you a Vital Seed for the road.";
                        journal(run, "item", run.lastMessage);
                    }
                }
                default -> throw new IllegalArgumentException("Unknown village service.");
            }
            return persist(run);
        }
    }

    /** Buys an area's paper map. It never becomes an item: the run only remembers that this area is known. */
    public CampaignRun buyMap(String token, String areaId) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            CampaignPlaces.MapStock map = CampaignPlaces.maps(run.interior).stream()
                    .filter(entry -> entry.areaId().equals(areaId)).findFirst().orElse(null);
            // One answer for "not here" and "sealed", so asking for a sealed realm's map says nothing about it.
            if (map == null || !mapAllowed(run, areaId)) throw new IllegalArgumentException("This shop does not sell that map.");
            if (run.maps.contains(areaId)) throw new IllegalArgumentException("You already have that map.");
            if (run.gold < map.price()) throw new IllegalArgumentException("You do not have enough campaign gold.");
            run.gold -= map.price();
            run.maps.add(areaId);
            run.lastMessage = "Bought the map of " + CampaignPlaces.mapName(areaId) + " for " + map.price() + " gold.";
            journal(run, "item", run.lastMessage);
            return persist(run);
        }
    }

    /** Never a sealed realm. The Wildlands and the caves are for sale before Bob has been there: that is when a map helps. */
    private static boolean mapAllowed(CampaignRun run, String areaId) {
        return !sealedLand(run, areaId);
    }

    private static boolean sealedLand(CampaignRun run, String areaId) {
        return SiegeLand.byId(areaId) != null && !run.unlockedLandIds.contains(areaId) && !run.ralliedLandIds.contains(areaId);
    }

    /** The maps on this shop's counter, the bought ones included so the shop can say so. */
    private static List<Map<String, Object>> mapStockView(CampaignRun run) {
        return CampaignPlaces.maps(run.interior).stream().filter(map -> mapAllowed(run, map.areaId()))
                .map(map -> Map.<String, Object>of("areaId", map.areaId(), "name", CampaignPlaces.mapName(map.areaId()),
                        "price", map.price(), "owned", run.maps.contains(map.areaId()))).toList();
    }

    /**
     * Where Bob has been, read from what the run already records, so a save from before this list fills it on first load.
     * A core realm's beaten rival proves nothing: the foil's Siege at the Sanctuary gate clears one from afar.
     */
    private static void noteVisited(CampaignRun run) {
        Set<String> been = new LinkedHashSet<>(run.ralliedLandIds);
        been.add("sanctuary");   // every campaign starts here
        been.add(run.area);
        CampaignPlaces.Room room = CampaignPlaces.room(run.interior);
        if (room != null) {
            been.add(room.area());
            if (CampaignPlaces.isCave(room.id())) been.add(room.id());
        }
        Set<String> core = CampaignContent.STARTERS.stream().map(CampaignContent.Starter::landId).collect(java.util.stream.Collectors.toSet());
        run.clearedRivalLandIds.stream().filter(id -> !core.contains(id)).forEach(been::add);
        run.templeTrials.forEach((land, won) -> { if (won != null && won > 0) been.add(land); });
        been.addAll(run.sigils);   // a realm's id is its element
        run.lootedChests.stream().map(CampaignPlaces::chest).filter(java.util.Objects::nonNull).forEach(chest -> been.add(chest.cave()));
        been.addAll(run.ambushCleared);
        if (run.sparDone || !run.restedVillages.isEmpty() || been.stream().anyMatch(CampaignPlaces::isCave)) been.add("wildlands");
        been.stream().filter(id -> "sanctuary".equals(id) || "wildlands".equals(id) || CampaignPlaces.isCave(id)
                || SiegeLand.byId(id) != null && !sealedLand(run, id)).forEach(run.visitedAreas::add);
    }

    public CampaignRun buyRoomItem(String token, String itemId) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            CampaignPlaces.Room room = CampaignPlaces.room(run.interior);
            CampaignPlaces.Stock stock = room == null ? null : room.stock().stream()
                    .filter(entry -> entry.itemId().equals(itemId)).findFirst().orElse(null);
            if (stock == null) throw new IllegalArgumentException("This shop does not sell that item.");
            if (run.gold < stock.price()) throw new IllegalArgumentException("You do not have enough campaign gold.");
            CampaignItems.Item item = CampaignItems.byId(stock.itemId());
            run.gold -= stock.price();
            run.items.add(item.id());
            run.lastMessage = "Bought " + item.name() + " for " + stock.price() + " gold.";
            journal(run, "item", run.lastMessage);
            return persist(run);
        }
    }

    private record RoomOffer(SieglingCard card, String itemId, int cost) {}

    // A city's two counters share the same eligibility rules as wild catches. Keep the selection stable
    // across reloads and journal entries, and only offer companions missing from this run.
    private List<RoomOffer> roomOffers(CampaignRun run) {
        CampaignPlaces.Room room = CampaignPlaces.room(run.interior);
        if (room == null || !room.area().equals(run.area)) return List.of();
        boolean barter = "trader".equals(room.kind());
        if (!barter && !"broker".equals(room.kind())) return List.of();
        List<SieglingCard> pool = wildPool(run, "sanctuary".equals(run.area) ? "wildlands" : run.area);
        // Some elements are switched off in the live catalog. Visiting caravans bring other unlocked elements.
        if (pool.stream().noneMatch(card -> !run.roster.contains(card.getId()))) pool = wildPool(run, "wildlands");
        pool.sort(java.util.Comparator.comparing(SieglingCard::getId));
        Collections.shuffle(pool, new Random((run.token + "|" + room.id()).hashCode()));
        List<String> goods = List.of("oak-charm", "vital-seed", "swift-feather");
        List<RoomOffer> offers = new ArrayList<>();
        for (int i = 0; i < pool.size(); i++) {
            SieglingCard card = pool.get(i);
            if (run.roster.contains(card.getId())) continue;
            boolean common = card.getRarity() == Rarity.COMMON;
            offers.add(barter ? new RoomOffer(card, goods.get(i % goods.size()), common ? 2 : 3)
                    : new RoomOffer(card, null, common ? 20 : 32));
            if (offers.size() == 3) break;
        }
        return offers;
    }

    public CampaignRun recruit(String token, String cardId, String roomId, String itemId, int cost) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            // Match the displayed quote as well as the card. A second tab can change rooms or refresh the stock.
            RoomOffer offer = roomOffers(run).stream().filter(o -> o.card().getId().equals(cardId)
                    && run.interior.equals(roomId) && java.util.Objects.equals(itemId, o.itemId())
                    && cost == o.cost()).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("That offer is no longer available."));
            String payment;
            if (itemId == null) {
                if (run.gold < cost) throw new IllegalArgumentException("Not enough campaign gold.");
                run.gold -= cost;
                payment = cost + " gold";
            } else {
                if (Collections.frequency(run.items, itemId) < cost) throw new IllegalArgumentException("Not enough spare items in your bag.");
                for (int i = 0; i < cost; i++) run.items.remove(itemId);
                payment = cost + " × " + CampaignItems.byId(itemId).name();
            }
            run.roster.add(cardId);
            run.seen.add(cardId);
            joinTeams(run, cardId);
            run.lastMessage = offer.card().getName() + " joined your roster for " + payment + ".";
            journal(run, "capture", run.lastMessage);
            return persist(run);
        }
    }

    /** Opens a cave chest: the player must be inside that cave, and each chest pays once. */
    public CampaignRun lootChest(String token, String chestId) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            CampaignPlaces.Chest chest = CampaignPlaces.chest(chestId);
            if (chest == null || run.interior == null || !chest.cave().equals(run.interior)) {
                throw new IllegalArgumentException("There is no chest here.");
            }
            if (!run.lootedChests.add(chest.id())) throw new IllegalArgumentException("That chest is already empty.");
            StringBuilder found = new StringBuilder();
            if (chest.gold() > 0) {
                run.gold += chest.gold();
                found.append(chest.gold()).append(" gold");
            }
            CampaignItems.Item item = CampaignItems.byId(chest.itemId());
            if (item != null) {
                run.items.add(item.id());
                if (found.length() > 0) found.append(" and ");
                found.append(item.name());
            }
            run.lastMessage = (CampaignPlaces.homeFind(chest.id()) != null ? "You looked around the house and found " : "You opened a chest and found ") + found + ".";
            journal(run, "item", run.lastMessage);
            return persist(run);
        }
    }

    public CampaignRun advancePlaceQuest(String token, String questId, String action) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            CampaignPlaces.Quest quest = CampaignPlaces.quest(questId);
            if (quest == null) throw new IllegalArgumentException("Unknown quest.");
            CampaignPlaces.QuestStage stage = run.placeQuests.getOrDefault(questId, CampaignPlaces.QuestStage.AVAILABLE);
            if ("accept".equals(action) && quest.room().equals(run.interior) && stage == CampaignPlaces.QuestStage.AVAILABLE) {
                run.placeQuests.put(questId, CampaignPlaces.QuestStage.ACTIVE);
                run.lastMessage = quest.brief();
            } else if ("inspect".equals(action) && run.interior == null && "wildlands".equals(run.area)
                    && stage == CampaignPlaces.QuestStage.ACTIVE) {
                run.placeQuests.put(questId, CampaignPlaces.QuestStage.FOUND);
                run.lastMessage = quest.found();
            } else if ("claim".equals(action) && quest.room().equals(run.interior) && stage == CampaignPlaces.QuestStage.FOUND) {
                run.placeQuests.put(questId, CampaignPlaces.QuestStage.COMPLETE);
                run.gold += quest.reward();
                run.lastMessage = quest.title() + " complete. Earned " + quest.reward() + " gold.";
            } else {
                throw new IllegalArgumentException("That quest step is not available here.");
            }
            journal(run, "quest", run.lastMessage);
            return persist(run);
        }
    }

    private static void requireWalking(CampaignRun run) {
        requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
    }

    /**
     * SiegeSquad for Siege-mode (wild) battles: three slots, left, center and right.
     * Null or blank leaves a slot empty; a Siegeling can stand in one slot only.
     */
    public CampaignRun setSquad(String token, List<String> slots) {
        CampaignRun run = require(token);
        synchronized (run) {
            List<String> clean = new ArrayList<>();
            for (int i = 0; i < CampaignRun.SIEGE_SQUAD_MAX; i++) {
                String id = slots != null && i < slots.size() ? slots.get(i) : null;
                if (id == null || id.isBlank() || "null".equals(id)) { clean.add(null); continue; }
                if (!run.roster.contains(id)) throw new IllegalArgumentException(id + " is not in your campaign roster.");
                if (clean.contains(id)) throw new IllegalArgumentException(cardName(id) + " can only stand in one slot.");
                clean.add(id);
            }
            if (clean.stream().allMatch(java.util.Objects::isNull)) {
                throw new IllegalArgumentException("Your SiegeSquad needs at least one Siegeling.");
            }
            run.siegeSquad = clean;
            run.lastMessage = "SiegeSquad set.";
            return persist(run);
        }
    }

    /** Which roster Siegeling walks behind Bob in the overworld. */
    public CampaignRun setFollower(String token, String cardId) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (cardId == null || !run.roster.contains(cardId)) {
                throw new IllegalArgumentException("That Siegeling is not in your roster.");
            }
            run.followerId = cardId;
            run.lastMessage = cardName(cardId) + " now follows you.";
            return persist(run);
        }
    }

    /** Hands an item to a roster Siegeling (or takes it back with a null item). */
    public CampaignRun equip(String token, String cardId, String itemId) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (cardId == null || !run.roster.contains(cardId)) {
                throw new IllegalArgumentException("That Siegeling is not in your roster.");
            }
            String held = run.equipped.remove(cardId);
            if (held != null) run.items.add(held);
            if (itemId != null && !itemId.isBlank()) {
                if (!run.items.remove(itemId)) {
                    if (held != null) { run.items.remove(held); run.equipped.put(cardId, held); }
                    throw new IllegalArgumentException("You do not have that item.");
                }
                run.equipped.put(cardId, itemId);
                CampaignItems.Item item = CampaignItems.byId(itemId);
                run.lastMessage = cardName(cardId) + " now holds " + (item == null ? itemId : item.name()) + ".";
            } else {
                run.lastMessage = cardName(cardId) + " holds nothing.";
            }
            return persist(run);
        }
    }

    // ---- Wild (Siege AP) -------------------------------------------------

    public CampaignRun startWild(String token) {
        return startWild(token, null, null);
    }

    /**
     * A Siege-mode wild battle: the SiegeSquad (left, center, right) against a wild pack led
     * by the roamer Bob walked into, from wherever he is walking (a Land or the Wildlands).
     * Winning catches the lead.
     */
    public CampaignRun startWild(String token, String leadCardId, String area) {
        CampaignRun run = require(token);
        synchronized (run) {
            String denLand = CampaignPlaces.denLand(run.interior);
            if (run.interior != null && !CampaignPlaces.wildInside(run.interior)) throw new IllegalArgumentException("Leave the room before starting an encounter.");
            settleArenaIfNeeded(run);
            requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
            String fightArea = area == null || area.isBlank() ? run.area : area.trim().toLowerCase();
            // Inside a cave the roamers come from the cave's own element, even if that Land is not open yet.
            String poolArea = denLand != null ? denLand : fightArea;
            if (leadCardId != null && !leadCardId.isBlank() && !wildPoolIds(run, poolArea).contains(leadCardId)) {
                throw new IllegalArgumentException("That Siegeling does not roam here.");
            }
            SiegeLand land = landFor(run, fightArea, leadCardId);
            if (land == null) throw new IllegalArgumentException("Nothing roams here.");

            startWildPack(run, land, leadCardId, fightArea);
            run.lastMessage = "A wild " + run.pendingCaptureName + " blocks the path!";
            return persist(run);
        }
    }

    /** Opens the Siege against a wild pack of the Land, led by leadCardId when one is given. */
    private void startWildPack(CampaignRun run, SiegeLand land, String leadCardId, String fightArea) {
        TrainerCard squire = cardDefs.getActiveTrainerById(CampaignContent.SQUIRE_ID)
                .orElseThrow(() -> new IllegalStateException("Squire Bob missing."));
        Random rng = new Random(run.token.hashCode() ^ System.nanoTime());
        CampaignWildSupport.StartResult started = wildSupport.start(run.token, squire, siegeParty(run), land, rng,
                leadCardId == null || leadCardId.isBlank() ? null : leadCardId);
        wildSupport.addBondHealth(run.token, bondHealth(run));
        run.pendingCaptureCardId = started.captureCardId();
        run.pendingCaptureName = started.captureName();
        run.pendingArenaArea = fightArea;
        run.pendingWell = null;
        if (started.captureCardId() != null) run.seen.add(started.captureCardId());
        run.phase = Phase.WILD_BATTLE;
    }

    /**
     * Challenge an elemental well in the Wildlands: a wild pack of its element guards it. The first win wakes the well; an
     * awake one can be challenged again and pays like any other wild fight.
     */
    public CampaignRun startWell(String token, String wellId) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
            SiegeLand land = SiegeLand.byId(CampaignPlaces.wellLand(wellId));
            if (land == null || !"wildlands".equals(run.area) || run.interior != null) {
                throw new IllegalArgumentException("There is no such well here.");
            }
            startWildPack(run, land, null, run.area);
            run.pendingWell = wellId;
            run.lastMessage = run.pendingCaptureName + " guards the well!";
            return persist(run);
        }
    }

    /** Who fights a Siege: the squad, or the first of the Arena team or roster while no squad is set. */
    private static List<String> siegeTeam(CampaignRun run) {
        List<String> squad = run.squadInOrder();
        if (!squad.isEmpty()) return squad;
        List<String> fallback = run.arenaPreset.isEmpty() ? run.roster : run.arenaPreset;
        return fallback.subList(0, Math.min(CampaignRun.SIEGE_SQUAD_MAX, fallback.size()));
    }

    private Map<String, SieglingGrowth> siegeParty(CampaignRun run) {
        Map<String, SieglingGrowth> party = new LinkedHashMap<>();
        for (String id : siegeTeam(run)) party.put(id, growthOf(run, id));
        return party;
    }

    private void wakeWell(CampaignRun run, String wellId) {
        if (!run.wells.add(wellId)) return;
        SiegeLand land = SiegeLand.byId(CampaignPlaces.wellLand(wellId));
        String element = titleCase(land.elements().get(0).name().toLowerCase());
        run.gold += 15;
        gainXp(run, 20);
        run.lastMessage += " The " + element + " well wakes: 15 gold.";
        journal(run, "story", "Woke the " + element + " well in the Wildlands (" + run.wells.size() + "/" + CampaignPlaces.wells().size() + ").");
        CampaignItems.Item gift = CampaignItems.byId(CampaignPlaces.wellRegionItem(run, wellId));
        if (gift == null) return;
        run.items.add(gift.id());
        run.lastMessage += " Every well of this land runs again, and leaves you " + gift.name() + ".";
        journal(run, "item", "Found " + gift.name() + " (" + gift.effectText() + ").");
    }

    /** Places Bob has walked up to for the first time. The page sends them in batches; an unknown or old one is ignored. */
    public CampaignRun findSights(String token, List<String> ids) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            if (run.interior != null || ids == null) return run;
            int found = 0;
            for (String id : ids) if (CampaignPlaces.isSight(run.area, id) && run.sights.add(id)) found++;
            if (found == 0) return run;
            int gold = found * CampaignPlaces.SIGHT_GOLD;
            run.gold += gold;
            boolean wild = "wildlands".equals(run.area);
            long wildFound = run.sights.stream().filter(CampaignPlaces.wildSights()::contains).count();
            run.lastMessage = "Something new for the map: " + gold + " gold."
                    + (wild ? " " + wildFound + " of " + CampaignPlaces.wildSights().size() + " Wildlands sights found." : "");
            journal(run, "story", (found == 1 ? "Found a new sight" : "Found " + found + " new sights") + " in "
                    + CampaignPlaces.mapName(run.area) + ".");
            return persist(run);
        }
    }

    /** The Land whose wilds a battle draws on: the area's own, else the lead's element's. */
    private SiegeLand landFor(CampaignRun run, String area, String leadCardId) {
        SiegeLand own = SiegeLand.byId(area);
        if (own != null) return own;
        Element el = leadCardId == null ? null : cardDefs.findCardCopy(leadCardId).map(Card::getElement).orElse(null);
        for (SiegeLand l : CampaignContent.elementalLands()) {
            if (el != null && l.elements().get(0) == el) return l;
        }
        SiegeLand current = SiegeLand.byId(run.currentLandId);
        return current != null ? current : CampaignContent.elementalLands().get(0);
    }

    public Map<String, Object> wildBattle(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (run.phase != Phase.WILD_BATTLE) return Map.of();
            // An interrupted server session can leave a saved Campaign encounter
            // without its in-memory Siege battle. Resolve it as a retreat.
            if (wildSupport.isOver(run.token)) {
                finishWildIfOver(run);
                persist(run);
                return Map.of();
            }
            return sparTag(run, run.pendingSpar, wildSupport.battleView(run.token));
        }
    }

    /** The foil's friendly Siege carries who is coaching it, so the Siege page can show their tutorial tips. */
    private Map<String, Object> sparTag(CampaignRun run, boolean spar, Map<String, Object> view) {
        if (view == null) return view;
        Map<String, Object> out = new LinkedHashMap<>(view);
        out.put("canFlee", canFlee(run));   // read before the outcome clears the pending flags
        if (spar) out.put("campaignSpar", Map.of("foil", foilName(run)));
        return out;
    }

    public Map<String, Object> wildPlay(String token, String cardId, String targetId) {
        return applyWildAction(token, () -> wildSupport.play(token, cardId, targetId, new Random(System.nanoTime())));
    }

    public Map<String, Object> wildEndTurn(String token) {
        return applyWildAction(token, () -> wildSupport.endTurn(token, new Random(System.nanoTime())));
    }

    /** Run from a wild encounter. Spars and trials are challenges taken on purpose, so they cannot be fled. */
    public Map<String, Object> wildFlee(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (run.phase == Phase.WILD_BATTLE && !canFlee(run)) throw new IllegalStateException("There is no running from this fight.");
        }
        return applyWildAction(token, () -> wildSupport.flee(token, new Random(System.nanoTime())));
    }

    private static boolean canFlee(CampaignRun run) {
        return !run.pendingSpar && !run.pendingOuterTrial && run.pendingTempleLandId == null;
    }

    public Map<String, Object> wildUltimate(String token) {
        return applyWildAction(token, () -> wildSupport.useUltimate(token, new Random(System.nanoTime())));
    }

    private Map<String, Object> applyWildAction(String token, Runnable action) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (run.phase != Phase.WILD_BATTLE) return Map.of();
            if (wildSupport.isOver(run.token)) {
                finishWildIfOver(run);
                persist(run);
                return Map.of();
            }
            boolean spar = run.pendingSpar;
            action.run();
            // Keep the final play and its animations in the response even though
            // the Campaign outcome is committed before the player goes back.
            Map<String, Object> result = sparTag(run, spar, wildSupport.battleView(run.token));
            if (wildSupport.isOver(run.token)) {
                int goldBefore = run.gold;
                String captureId = run.pendingCaptureCardId;
                boolean newRecruit = wildSupport.won(run.token) && captureId != null && !run.roster.contains(captureId);
                String encounter = run.pendingCaptureName;
                boolean fledNow = wildSupport.fled(run.token);
                boolean wonNow = wildSupport.won(run.token);
                finishWildIfOver(run);
                String companionId = newRecruit && run.roster.contains(captureId) ? captureId : null;
                if (companionId == null) companionId = topLevelUp(run);
                if (companionId == null) {
                    List<String> squad = run.squadInOrder();
                    companionId = squad.isEmpty() ? run.followerId : squad.get(new Random().nextInt(squad.size()));
                }

                Map<String, Object> results = new LinkedHashMap<>();
                results.put("encounter", encounter);
                // After a spar the foil says their line in the talk that follows on the map, so the card leaves it out.
                if (!spar) results.put("summary", run.lastMessage);
                else results.put("location", "Sanctuary Gate");
                results.put("goldEarned", run.gold - goldBefore);
                if (companionId != null) {
                    cardDefs.findCardCopy(companionId).ifPresent(card -> results.put("companion", adventureCompanion(card)));
                }
                if (fledNow) results.put("fled", true);
                run.bondOffer = fledNow ? null : newBondOffer(run, null, companionId, CampaignBonds.When.SIEGE,
                        companionId != null && companionId.equals(captureId) && newRecruit, wonNow, !wonNow);
                result = new LinkedHashMap<>(result);
                result.put("campaignResults", results);
            }
            persist(run);
            return result;
        }
    }

    public CampaignRun finishWild(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            requirePhase(run, Phase.WILD_BATTLE);
            finishWildIfOver(run);
            if (run.phase == Phase.WILD_BATTLE) {
                throw new IllegalStateException("The wild fight is still going.");
            }
            return persist(run);
        }
    }

    private void finishWildIfOver(CampaignRun run) {
        if (!wildSupport.isOver(run.token)) return;
        if (run.pendingArenaArea != null) run.area = run.pendingArenaArea;
        String templeLand = run.pendingTempleLandId;
        run.pendingTempleLandId = null;
        boolean spar = run.pendingSpar;
        run.pendingSpar = false;
        boolean outer = run.pendingOuterTrial;
        run.pendingOuterTrial = false;
        boolean raider = run.pendingRaider;
        run.pendingRaider = false;
        String ambushPoint = run.pendingAmbushPoint, well = run.pendingWell;
        run.pendingAmbushPoint = null;
        run.pendingWell = null;
        // Before the settling below, which counts this raider as beaten and adds a new catch to the team.
        trainTeam(run, null, siegeTeam(run), !wildSupport.won(run.token) ? 0 : spar ? 30
                : raider ? (raiderBeaten(run, ambushPoint) ? REPEAT_RAIDER_XP : 35) : outer ? 90 : templeLand != null ? 60 : 25);
        if (spar) {
            finishSpar(run, wildSupport.won(run.token));
        } else if (raider && !wildSupport.fled(run.token)) {
            finishRaider(run, wildSupport.won(run.token), ambushPoint);
        } else if (outer) {
            if (wildSupport.won(run.token)) {
                run.lastMessage = outerTrialCleared(run);
                run.gold += 30;
                gainXp(run, 90);
            } else {
                run.lastMessage = outerKnightName(run) + " pulls you out of the fight. “Again. " + outerTrialHint(run) + "”";
            }
        } else if (templeLand != null) {
            if (wildSupport.won(run.token)) {
                run.lastMessage = templeTrialCleared(run, templeLand);
                run.gold += 20;
                gainXp(run, 60);
            } else {
                run.lastMessage = "The temple guardians drove you back. Rest and try the trial again.";
            }
        } else if (wildSupport.fled(run.token)) {
            run.lastMessage = "You slipped away from " + (run.pendingCaptureName != null ? run.pendingCaptureName : "the wild Siegelings") + ".";
        } else if (wildSupport.won(run.token)) {
            String captureId = run.pendingCaptureCardId;
            if (captureId != null && cardDefs.findCardCopy(captureId).isPresent() && !run.roster.contains(captureId)) {
                run.roster.add(captureId);
                joinTeams(run, captureId);
                // pendingCaptureName is the foe's label ("Shade of X"); the Siegeling that joins is the card itself.
                run.lastMessage = "You rallied " + cardName(captureId) + " to your cause!";
                journal(run, "capture", "Caught " + cardName(captureId) + ".");
                run.gold += 8;
            } else {
                run.lastMessage = "Victory in the wilds.";
                run.gold += 5;
            }
            gainXp(run, 25);
            if (well != null) wakeWell(run, well);
            Random rng = new Random(System.nanoTime());
            if (rng.nextInt(100) < 30) {
                CampaignItems.Item item = CampaignItems.roll(ArenaKind.WILD, rng);
                run.items.add(item.id());
                run.lastMessage += " Found " + item.name() + ".";
                journal(run, "item", "Found " + item.name() + " (" + item.effectText() + ").");
            }
        } else {
            run.lastMessage = "Your warband was driven back. Rest and try again.";
        }
        run.phase = phaseForArea(run, null);
        wildSupport.clear(run.token);
        run.pendingCaptureCardId = null;
        run.pendingCaptureName = null;
        run.pendingArenaArea = null;
    }

    /** A new catch fills a free SiegeSquad slot and a free ArenaTeam place, if there are any. */
    private void joinTeams(CampaignRun run, String cardId) {
        while (run.siegeSquad.size() < CampaignRun.SIEGE_SQUAD_MAX) run.siegeSquad.add(null);
        int[] order = {1, 0, 2};
        for (int i : order) {
            if (run.siegeSquad.get(i) == null) { run.siegeSquad.set(i, cardId); break; }
        }
        if (run.arenaPreset.size() < CampaignRun.ARENA_PARTY_MAX && !run.arenaPreset.contains(cardId)) {
            run.arenaPreset.add(cardId);
            run.presetCells.put(cardId, firstFreeCell(new LinkedHashSet<>(run.presetCells.values())));
        }
    }

    // ---- Arena (Battle Table) --------------------------------------------

    public String startArena(String token, String kindRaw) {
        return startArena(token, kindRaw, null, null);
    }

    /**
     * Opens a Battle Table match for the campaign. Every kind fields at most
     * {@link CampaignRun#ARENA_PARTY_MAX} Siegelings a side; the player's stand where the
     * preset board put them, under Squire Bob at his current level, holding their items.
     */
    public String startArena(String token, String kindRaw, String wildCardId, String area) {
        return startArena(token, kindRaw, wildCardId, area, null);
    }

    public String startArena(String token, String kindRaw, String wildCardId, String area, String roadLandId) {
        return startArena(token, kindRaw, wildCardId, area, roadLandId, null);
    }

    public String startArena(String token, String kindRaw, String wildCardId, String area, String roadLandId,
                             String challengerId) {
        return startArena(token, kindRaw, wildCardId, area, roadLandId, challengerId, null);
    }

    /** @param ambushPoint the Wildlands raider camp an AMBUSH duel was sprung at; null in a cave or by chance. */
    public String startArena(String token, String kindRaw, String wildCardId, String area, String roadLandId,
                             String challengerId, String ambushPoint) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            ArenaKind kind = parseKind(kindRaw);
            String fightArea = run.area;
            String battleLandId = run.currentLandId;
            CampaignChallengers.Challenge challenger = null;
            if (kind == ArenaKind.CHALLENGER) {
                requireWalking(run);
                challenger = CampaignChallengers.require(challengerId, run);
            } else if (roadLandId != null) {
                requirePhase(run, Phase.WORLD, Phase.AKHAR_READY);
                if (kind != ArenaKind.RIVAL || !"wildlands".equals(run.area)
                        || !CampaignContent.SANCTUARY_NPC_KNIGHTS.containsValue(roadLandId)
                        || !run.unlockedLandIds.contains(roadLandId)) {
                    throw new IllegalArgumentException("That trainer is not on this road.");
                }
                battleLandId = roadLandId;
            } else if (kind == ArenaKind.AMBUSH) {
                requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
                String denLand = CampaignPlaces.denLand(run.interior);
                // A cave's raider, or one who springs out on the open Wildlands (who prefers an Arena duel).
                if (!"wildlands".equals(run.area) || (run.interior != null && !CampaignPlaces.raidersInside(run.interior))) {
                    throw new IllegalArgumentException("Nobody ambushes you here.");
                }
                // A beaten raider comes back: every visit to their post is another fight, for less loot (raiderHaul).
                battleLandId = raiderLand(run, denLand, ambushPoint).id();
            } else if (kind == ArenaKind.AKHAR) {
                requirePhase(run, Phase.AKHAR_READY, Phase.WORLD, Phase.LAND, Phase.RALLY);
                if (!akharOpen(run)) {
                    throw new IllegalArgumentException("Defeat " + CampaignContent.SIGILS_TO_UNLOCK_AKHAR
                            + " temple Legendaries before challenging Akhar.");
                }
            } else if (kind == ArenaKind.WILD) {
                requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
                fightArea = area == null || area.isBlank() ? run.area : area.trim().toLowerCase();
                if (!wildPoolIds(run, fightArea).contains(wildCardId)) {
                    throw new IllegalArgumentException("That Siegeling does not roam here.");
                }
            } else if (kind == ArenaKind.TEMPLE) {
                requirePhase(run, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
                requireTempleLand(run, "ARENA");
                fightArea = run.currentLandId;
            } else if (kind == ArenaKind.OUTER) {
                requireWalking(run);
                requireOuterTrial(run, "ARENA");
                battleLandId = CampaignContent.OUTER_TRIAL_LANDS.get(run.outerTrials);
            } else if (kind == ArenaKind.ELDER) {
                requireWalking(run);
                requireElderTrial(run);
                battleLandId = elderTrialLand(run);
            } else if (kind == ArenaKind.LORD) {
                requireWalking(run);
                requireLordTrial(run);
                battleLandId = run.lordTrials < CampaignContent.LORD_TRIAL_STEPS ? lordTrialLand(run) : null;
            } else if (kind == ArenaKind.COSMOSIS) {
                requireWalking(run);
                requireCosmosisFight(run);
            } else if (kind == ArenaKind.LEGENDARY) {
                requirePhase(run, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
                fightArea = requireTempleLand(run, "LEGENDARY").id();
            } else {
                requirePhase(run, Phase.LAND, Phase.RALLY);
                fightArea = run.currentLandId;
            }
            if (run.arenaPreset.isEmpty()) {
                throw new IllegalArgumentException("Set your Arena preset first.");
            }

            int n = Math.min(CampaignRun.ARENA_PARTY_MAX, run.arenaPreset.size());
            List<String> playerIds = new ArrayList<>(run.arenaPreset.subList(0, Math.min(n, run.arenaPreset.size())));
            List<GameService.GauntletPlacement> playerBoard = kind == ArenaKind.COSMOSIS
                    ? cosmosisPlayerBoard(run)
                    : presetPlacements(run, playerIds);
            n = Math.max(1, playerBoard.size());
            List<Card> playerDeck = playerStrategyDeck(run, n);
            addEvolutionCards(run, playerDeck, playerBoard);

            TrainerCard playerTrainer = cardDefs.getActiveTrainerById(run.trainerId)
                    .map(t -> gameService.leveledTrainer(t, run.level))
                    .orElse(null);

            String landId = kind == ArenaKind.AKHAR || kind == ArenaKind.WILD ? null : battleLandId;
            EncounterSpec enemy = challenger != null ? challengerEncounter(challenger, n)
                    : kind == ArenaKind.WILD ? wildEncounter(run, fightArea, wildCardId)
                    : kind == ArenaKind.LEGENDARY ? legendaryEncounter(run.currentLandId, n)
                    : kind == ArenaKind.TEMPLE ? templeWardenEncounter(run, run.currentLandId, n)
                    : kind == ArenaKind.OUTER ? outerKnightEncounter(battleLandId, n)
                    : kind == ArenaKind.ELDER ? elderEncounter(run, battleLandId, n)
                    : kind == ArenaKind.LORD ? lordEncounter(run, battleLandId, n)
                    : kind == ArenaKind.COSMOSIS ? cosmosisEncounter(run, n)
                    : enemyFor(kind, landId, kind == ArenaKind.RIVAL || kind == ArenaKind.AMBUSH ? Math.min(3, n) : Math.max(3, n),
                            run.ralliedLandIds.size());
            if (kind == ArenaKind.RIVAL && roadLandId != null && CampaignContent.ROAD_RIVAL_SQUIRE.containsKey(roadLandId)) {
                // The road's guard is the realm Knight's squire: the duel carries their name.
                String squire = CampaignContent.ROAD_RIVAL_SQUIRE.get(roadLandId);
                enemy = new EncounterSpec(squire, squire, enemy.hp(), enemy.trainer(), enemy.deck(), enemy.board());
            }
            int foeLevel = SieglingGrowth.foeLevel(playerBoard.stream().map(p -> growthOf(run, p.card().getId())).toList());
            enemy = leveled(enemy, foeLevel);
            // Arena HP is the total health of the Siegelings each side fields (the old flat value is the fallback).
            int playerHp = sideHealth(fieldedBoard(playerBoard),
                    kind == ArenaKind.WILD ? CampaignContent.RIVAL_HP : CampaignContent.playerHpFor(kind));
            int enemyHp = sideHealth(enemy.board(), enemy.hp());
            // An Elder Legendary fights warded like a temple Legendary (the same party-size tables).
            boolean iternityFight = kind == ArenaKind.LORD && run.lordTrials >= CampaignContent.LORD_TRIAL_STEPS;
            boolean cosmosisFight = kind == ArenaKind.COSMOSIS;
            boolean sigilFight = kind == ArenaKind.LEGENDARY || (kind == ArenaKind.ELDER && elderLegendaryStep(run)) || iternityFight
                    || cosmosisFight;
            if (sigilFight) enemyHp += legendaryWardTotal(enemy.board(), n);
            if (iternityFight) enemyHp += CampaignContent.ITERNITY_EXTRA_WARD;
            if (cosmosisFight) enemyHp += CampaignContent.COSMOSIS_EXTRA_WARD;

            GameService.GauntletSide playerSide = new GameService.GauntletSide(
                    run.playerName, playerDeck, playerTrainer, playerHp,
                    STRATEGY_HAND, playerBoard, "Campaign preset");
            GameService.GauntletSide enemySide = new GameService.GauntletSide(
                    enemy.name(), enemy.deck(), enemy.trainer(), enemyHp,
                    STRATEGY_HAND, enemy.board(), enemy.label());

            boolean official = kind == ArenaKind.KNIGHT || kind == ArenaKind.AKHAR || kind == ArenaKind.LEGENDARY
                    || kind == ArenaKind.TEMPLE || kind == ArenaKind.OUTER || kind == ArenaKind.ELDER || kind == ArenaKind.LORD
                    || kind == ArenaKind.COSMOSIS;
            GameService.SoloHandle handle = gameService.newCampaignGame(
                    playerSide, enemySide, enemy.label(), official, true,
                    kind == ArenaKind.AKHAR ? run.ralliedLandIds.size() : 0);
            if (handle != null && handle.state() != null) {
                GameState match = handle.state();
                applyHeldItemsAndBonds(run, match);
                if (foeLevel > 1) match.log("The opposing team has grown to level " + foeLevel + ".");
                if (sigilFight) applyLegendaryWard(match, n);
                if (iternityFight) applyIternityWard(match);
                if (cosmosisFight) applyNamedWard(match, CampaignContent.COSMOSIS_NAME, CampaignContent.COSMOSIS_EXTRA_WARD,
                        CampaignContent.COSMOSIS_NAME + " pulls on the seam: +" + CampaignContent.COSMOSIS_EXTRA_WARD + " health.");
                SiegeLand arenaLand = SiegeLand.byId(challenger == null ? landId : challenger.area());
                Element arenaElement = arenaLand != null && !arenaLand.elements().isEmpty() ? arenaLand.elements().get(0)
                        : kind == ArenaKind.AKHAR ? Element.SHADOW
                        : challenger != null ? challenger.members().get(0).element()
                        : enemy.board().stream().findFirst().map(p -> p.card().getElement()).orElse(Element.NEUTRAL);
                List<GameState.AdventureCompanion> fielded = playerBoard.stream()
                        .filter(p -> run.roster.contains(p.card().getId())).map(p -> adventureCompanion(p.card())).toList();
                GameState.AdventureCompanion companion = fielded.isEmpty() ? null : fielded.get(new Random().nextInt(fielded.size()));
                match.setAdventureArenaResults(new GameState.AdventureArenaResults(arenaElement,
                        arenaLand == null ? null : arenaLand.name(), companion));
            }

            for (GameService.GauntletPlacement p : enemy.board()) {
                if (p != null && p.card() != null) run.seen.add(p.card().getId());
            }
            run.battleToken = handle.token();
            run.pendingArenaKind = kind;
            run.pendingAmbushPoint = kind == ArenaKind.AMBUSH ? ambushPoint : null;
            run.pendingChallengerId = challenger == null ? null : challenger.id();
            run.pendingArenaLandId = landId != null ? landId
                    : (kind == ArenaKind.LEGENDARY || kind == ArenaKind.TEMPLE ? run.currentLandId : null);
            run.pendingWildCardId = kind == ArenaKind.WILD ? wildCardId : null;
            run.pendingArenaArea = fightArea;
            run.lastBattleEncounter = enemy.label();
            run.phase = Phase.ARENA_BATTLE;
            persist(run);
            return handle.token();
        }
    }

    /** The Iternity card id used in the Cosmosis fight, including a stand-in when the catalog has no Iternity card. */
    private String iternityFightId(CampaignRun run) {
        if (run == null || !run.iternityBonded || !"COSMOSIS".equals(act2Next(run))) return null;
        return iternityCard().map(SieglingCard::getId).orElse(null);
    }

    /**
     * Cosmosis fight board: Iternity in the center and up to four ArenaTeam Siegelings built off its notches,
     * unless Bob benched Iternity. A benched Iternity leaves the ordinary preset, which is the weaker team.
     */
    private List<GameService.GauntletPlacement> cosmosisPlayerBoard(CampaignRun run) {
        SieglingCard iternity = run.cosmosisIternityBenched ? null : iternityCard().orElse(null);
        if (iternity == null) {
            int n = Math.min(CampaignRun.ARENA_PARTY_MAX, run.arenaPreset.size());
            return presetPlacements(run, new ArrayList<>(run.arenaPreset.subList(0, n)));
        }
        List<SieglingCard> allies = new ArrayList<>();
        for (String id : run.arenaPreset) {
            if (allies.size() >= CampaignRun.ARENA_PARTY_MAX - 1) break;
            if (id == null || id.equals(iternity.getId())) continue;
            Card card = cardDefs.findCardCopy(id).orElse(null);
            if (card instanceof SieglingCard siegling) allies.add(grown(siegling, growthOf(run, id)));
        }
        List<GameService.GauntletPlacement> board = gameService.openingAroundCenter(iternity, allies, true);
        if (board == null || board.isEmpty()) {
            board = new ArrayList<>();
            board.add(new GameService.GauntletPlacement(iternity, CampaignContent.ARENA_CENTER_ROW, CampaignContent.ARENA_CENTER_COL));
        }
        return board;
    }

    private List<GameService.GauntletPlacement> presetPlacements(CampaignRun run, List<String> ids) {
        List<GameService.GauntletPlacement> board = new ArrayList<>();
        Set<Integer> taken = new LinkedHashSet<>();
        for (String id : ids) {
            Card card = cardDefs.findCardCopy(id).orElse(null);
            if (!(card instanceof SieglingCard siegling)) continue;
            Integer cell = run.presetCells.get(id);
            if (cell == null || cell < 0 || cell > 8 || taken.contains(cell)) cell = firstFreeCell(taken);
            taken.add(cell);
            board.add(new GameService.GauntletPlacement(grown(siegling, growthOf(run, id)), cell / 3, cell % 3));
        }
        return board;
    }

    private void applyHeldItemsAndBonds(CampaignRun run, GameState state) {
        for (CardInstance unit : state.getBoardSieglings(true)) {
            if (unit == null || unit.getCard() == null) continue;
            int bond = CampaignBonds.healthBonus(run.bonds.getOrDefault(unit.getCard().getId(), 0));
            if (bond > 0) {
                unit.addMaxHealthBoost(bond);
                state.log(unit.getCard().getName() + "'s bond with Bob: +" + bond + " max Health in battle.");
            }
            CampaignItems.Item item = CampaignItems.byId(run.equipped.get(unit.getCard().getId()));
            if (item == null) continue;
            switch (item.kind()) {
                case SHIELD -> unit.addShield(item.value());
                case VITALITY -> unit.addMaxHealthBoost(item.value());
                case SPEED -> unit.setCurrentSpeed(unit.getCurrentSpeed() + item.value());
            }
            state.log(unit.getCard().getName() + "'s " + item.name() + ": " + item.effectText() + ".");
        }
    }

    public CampaignRun settle(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            return persist(run);
        }
    }

    /** Leave an unfinished Arena duel without ending the whole campaign. */
    public CampaignRun retreatArena(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            if (run.phase != Phase.ARENA_BATTLE) return persist(run);
            ArenaKind kind = run.pendingArenaKind;
            if (run.pendingArenaArea != null) run.area = run.pendingArenaArea;
            run.battleToken = null;
            run.pendingArenaKind = null;
            run.pendingArenaLandId = null;
            run.pendingArenaArea = null;
            run.pendingWildCardId = null;
            run.pendingAmbushPoint = null;
            run.lastBattleWon = false;
            run.pendingChallengerId = null;
            run.lastMessage = "You withdrew from the duel.";
            run.phase = phaseForArea(run, kind);
            return persist(run);
        }
    }

    public CampaignRun abandon(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            run.phase = Phase.OVER;
            run.lastMessage = "Campaign ended.";
            wildSupport.clear(run.token);
            run.battleToken = null;
            return persist(run);
        }
    }

    private void settleArenaIfNeeded(CampaignRun run) {
        if (run.phase != Phase.ARENA_BATTLE || run.battleToken == null) return;
        GameState state = gameService.getSoloGame(run.battleToken);
        if (state == null) {
            // Redeploy dropped the match — return to where Bob was so the fight can reopen.
            if (run.pendingArenaArea != null) run.area = run.pendingArenaArea;
            run.phase = phaseForArea(run, run.pendingArenaKind);
            run.battleToken = null;
            run.pendingArenaKind = null;
            run.pendingArenaArea = null;
            run.pendingWildCardId = null;
            run.pendingAmbushPoint = null;
            run.pendingChallengerId = null;
            run.lastMessage = "The duel was interrupted. Challenge them again.";
            return;
        }
        if (!state.isGameOver()) return;

        boolean won = state.getWinner() != null && state.getWinner().equals(state.getPlayer().getName());
        run.lastBattleWon = won;
        trainArenaTeam(run, won);
        ArenaKind kind = run.pendingArenaKind;
        String challengerId = run.pendingChallengerId;
        run.pendingChallengerId = null;
        String landId = run.pendingArenaLandId;
        String area = run.pendingArenaArea;
        String wildId = run.pendingWildCardId;
        String ambushPoint = run.pendingAmbushPoint;
        run.pendingAmbushPoint = null;
        run.battleToken = null;
        run.pendingArenaKind = null;
        run.pendingArenaLandId = null;
        run.pendingArenaArea = null;
        run.pendingWildCardId = null;
        if (area != null && !area.isBlank()) run.area = area;

        if (!won) {
            run.lastMessage = kind == ArenaKind.WILD ? "The wild Siegeling got away. Rest and try again."
                    : kind == ArenaKind.LORD ? lordTrialLost(run)
                    : kind == ArenaKind.COSMOSIS ? foilName(run) + " and " + CampaignContent.COSMOSIS_NAME
                            + " hold the Arena. Rest, and face them again."
                    : "Defeat. Regroup and try again.";
            run.phase = phaseForArea(run, kind);
            return;
        }

        if (kind == ArenaKind.CHALLENGER) {
            run.phase = phaseForArea(run, kind);
            CampaignChallengers.Challenge c = CampaignChallengers.forId(challengerId);
            if (c == null) { run.lastMessage = "You won the friendly duel."; return; }
            boolean first = run.clearedChallengers.add(c.id());
            run.lastMessage = "You beat " + c.name() + (first ? " and earned " + c.gold() + " gold." : " in a friendly rematch.");
            if (first) {
                run.gold += c.gold();
                gainXp(run, c.xp());
                journal(run, "rival", "Won an optional duel against " + c.name() + ".");
            }
            return;
        }

        RaiderHaul haul = kind == ArenaKind.AMBUSH ? raiderHaul(run, ambushPoint) : RaiderHaul.ROAMING;
        boolean repeat = haul == RaiderHaul.REPEAT;
        run.gold += switch (kind) {
            case AKHAR -> 100;
            case LEGENDARY -> 60;
            case KNIGHT -> 40;
            case TEMPLE -> 30;
            case OUTER -> 40;
            case ELDER -> 50;
            case LORD -> run.lordTrials >= CampaignContent.LORD_TRIAL_STEPS ? 120 : 60;
            case COSMOSIS -> 150;
            case RIVAL -> 15;
            case AMBUSH -> repeat ? REPEAT_RAIDER_GOLD : haul == RaiderHaul.FIRST_CAMP ? 20 : 25;
            case WILD -> 8;
            case CHALLENGER -> 0; // Settled above without story rewards.
        };
        Random rng = new Random(System.nanoTime());
        if (kind == ArenaKind.WILD) {
            String name = cardName(wildId);
            if (wildId != null && !run.roster.contains(wildId) && cardDefs.findCardCopy(wildId).isPresent()) {
                run.roster.add(wildId);
                joinTeams(run, wildId);
                run.lastMessage = "You rallied " + name + " to your cause!";
                journal(run, "capture", "Caught " + name + ".");
            } else {
                run.lastMessage = name + " was driven off. Victory!";
            }
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.LEGENDARY && landId != null) {
            SiegeLand land = SiegeLand.byId(landId);
            String el = land == null ? landId : land.elements().get(0).name().toLowerCase();
            run.sigils.add(el);
            String legend = legendaryIdFor(el).map(this::cardName).orElse("The Legendary");
            run.lastMessage = legend + " yields. You earned the " + (land != null ? land.name() : el) + " Sigil!";
            journal(run, "sigil", "Defeated " + legend + " in the " + CampaignContent.templeNameAfterThe(landId, land == null ? null : land.name())
                    + " and earned the " + titleCase(el) + " Sigil.");
            run.phase = Phase.LAND;
            String knightName = CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(landId, "the SiegeKnight");
            run.lastMessage += " Show it to " + knightName + ".";
            if (run.sigils.size() >= CampaignContent.SIGILS_TO_UNLOCK_AKHAR) {
                String home = homeLandId(run);
                SiegeLand homeLand = SiegeLand.byId(home);
                String affinity = CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(home, "your Knight");
                journal(run, "story", "All four Sigils are yours. " + affinity + " awaits you in "
                        + (homeLand != null ? homeLand.name() : "their realm") + " for the knighting ceremony.");
            }
            if (akharOpen(run)) {
                run.lastMessage += " Raidlord Akhar's fortress stirs.";
                journal(run, "story", "Four Legendaries have fallen. Raidlord Akhar's fortress opens in the Sanctuary.");
            }
        } else if (kind == ArenaKind.TEMPLE && landId != null) {
            run.lastMessage = templeTrialCleared(run, landId);
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.OUTER) {
            run.lastMessage = outerTrialCleared(run);
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.ELDER) {
            run.lastMessage = elderTrialCleared(run);
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.LORD) {
            run.lastMessage = lordTrialCleared(run);
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.COSMOSIS) {
            run.lastMessage = cosmosisCleared(run);
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.RIVAL && landId != null) {
            run.clearedRivalLandIds.add(landId);
            // Clearing a rival unlocks that Land's knight challenge and neighbors.
            unlockNeighbors(run, landId);
            SiegeLand land = SiegeLand.byId(landId);
            run.lastMessage = "Rival defeated. The realm's SiegeKnight awaits.";
            journal(run, "rival", "Beat the rival of " + (land != null ? land.name() : landId)
                    + ". Its SiegeKnight is open.");
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.KNIGHT && landId != null) {
            run.ralliedLandIds.add(landId);
            unlockNeighbors(run, landId);
            SiegeLand land = SiegeLand.byId(landId);
            run.lastMessage = (land != null ? land.name() : "The realm") + " joins your coalition!";
            journal(run, "rally", (land != null ? land.name() : "A realm") + " joined the coalition ("
                    + run.ralliedLandIds.size() + "/" + CampaignContent.RALLIES_TO_UNLOCK_AKHAR + ").");
            run.phase = Phase.RALLY;
            // The knight points the way to their Land's Legendary Temple.
            String temple = CampaignContent.templeNameAfterThe(landId, land == null ? null : land.name());
            String lore = CampaignContent.TEMPLE_LORE_BY_LAND.get(landId);
            run.lastMessage += " The " + temple + " is open.";
            journal(run, "story", lore != null ? lore : "The way into the " + temple + " is open.");
        } else if (kind == ArenaKind.AMBUSH) {
            boolean newCave = haul == RaiderHaul.FIRST_CAVE;
            boolean inCave = CampaignPlaces.isCave(run.interior);
            run.lastMessage = "You drove off the " + (inCave ? "cave " : "") + "raider and took "
                    + (repeat ? REPEAT_RAIDER_GOLD : haul == RaiderHaul.FIRST_CAMP ? 20 : 25) + " gold." + trainingNote(run, newCave);
            journal(run, "rival", (inCave ? "Beat a trainer who ambushed you in a Wildlands cave."
                    : "Outwitted a raider in an Arena duel on the Wildlands.") + trainingNote(run, newCave));
            run.phase = phaseForArea(run, kind);
        } else if (kind == ArenaKind.AKHAR) {
            run.phase = Phase.VICTORY;
            run.lastMessage = "Raidlord Akhar falls. The realms stand united.";
            journal(run, "story", "Raidlord Akhar fell. The realms stand united.");
        } else {
            run.phase = Phase.LAND;
        }

        gainXp(run, arenaXp(kind, repeat, run.iternityBonded));
        int dropChance = switch (kind) { case WILD -> 30; case RIVAL -> 60;
            case AMBUSH -> repeat ? REPEAT_RAIDER_DROP : 100; default -> 100; };
        if (rng.nextInt(100) < dropChance) {
            CampaignItems.Item item = CampaignItems.roll(kind, rng);
            run.items.add(item.id());
            run.lastMessage += " Found " + item.name() + ".";
            journal(run, "item", "Found " + item.name() + " (" + item.effectText() + ").");
        }
    }

    /** Raidlord Akhar's fortress opens once enough temple Legendaries have fallen. */
    static boolean akharOpen(CampaignRun run) {
        return CampaignContent.AKHAR_OPEN_IN_QUEST_ONE && run.sigils.size() >= CampaignContent.SIGILS_TO_UNLOCK_AKHAR;
    }

    static int templeStep(CampaignRun run, String landId) {
        return landId == null ? 0 : Math.max(0, run.templeTrials.getOrDefault(landId, 0));
    }

    /** The next thing inside a Land's temple: SIEGE / ARENA trial, LEGENDARY, DONE, or LOCKED before its knight falls. */
    static String templeNext(CampaignRun run, SiegeLand land) {
        if (land == null) return "LOCKED";
        String el = land.elements().get(0).name().toLowerCase();
        if (run.sigils.contains(el)) return "DONE";
        if (!run.ralliedLandIds.contains(land.id())) return "LOCKED";
        int step = templeStep(run, land.id());
        if (step >= CampaignContent.TEMPLE_TRIALS.size()) return "LEGENDARY";
        return CampaignContent.TEMPLE_TRIALS.get(step).name();
    }

    private SiegeLand requireTempleLand(CampaignRun run, String expectedNext) {
        SiegeLand land = SiegeLand.byId(run.currentLandId);
        if (land == null || !land.id().equals(run.area)) throw new IllegalArgumentException("Enter a Land first.");
        String next = templeNext(run, land);
        String temple = CampaignContent.templeNameAfterThe(land.id(), land.name());
        if ("LOCKED".equals(next)) throw new IllegalArgumentException("Beat " + land.name() + "'s SiegeKnight to learn the way into the " + temple + ".");
        if ("DONE".equals(next)) throw new IllegalArgumentException("You already hold the " + land.name() + " Sigil.");
        if (!expectedNext.equals(next)) {
            throw new IllegalArgumentException("LEGENDARY".equals(expectedNext)
                    ? "Clear the " + temple + "'s trials first."
                    : "The " + temple + "'s next trial is " + ("LEGENDARY".equals(next) ? "its Legendary." : "a " + next.toLowerCase() + " battle."));
        }
        return land;
    }

    /** Starts the temple's current Siege trial: an elite wild pack, no capture. */
    public CampaignRun startTempleSiege(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            requirePhase(run, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
            SiegeLand land = requireTempleLand(run, "SIEGE");
            TrainerCard squire = cardDefs.getActiveTrainerById(CampaignContent.SQUIRE_ID)
                    .orElseThrow(() -> new IllegalStateException("Squire Bob missing."));
            int step = templeStep(run, land.id());
            Random rng = new Random(run.token.hashCode() ^ System.nanoTime());
            wildSupport.startTrial(run.token, squire, siegeParty(run), land, rng, CampaignContent.TEMPLE_SIEGE_FLOOR + step, Math.min(2, step));
            wildSupport.addBondHealth(run.token, bondHealth(run));
            String temple = CampaignContent.templeName(land.id(), land.name());
            run.pendingCaptureCardId = null;
            run.pendingCaptureName = temple + " guardians";
            run.pendingTempleLandId = land.id();
            run.pendingArenaArea = run.area;
            run.phase = Phase.WILD_BATTLE;
            run.lastMessage = temple + ", trial " + (step + 1) + " of " + CampaignContent.TEMPLE_TRIALS.size() + ": its guardians attack!";
            return persist(run);
        }
    }

    private String templeTrialCleared(CampaignRun run, String landId) {
        int step = templeStep(run, landId) + 1;
        run.templeTrials.put(landId, step);
        SiegeLand land = SiegeLand.byId(landId);
        String temple = CampaignContent.templeName(landId, land == null ? null : land.name());
        int total = CampaignContent.TEMPLE_TRIALS.size();
        String msg = step >= total
                ? temple + " trials cleared! The Legendary awaits at the inner sanctum."
                : temple + " trial " + step + " of " + total + " cleared.";
        journal(run, "rival", msg);
        return msg;
    }

    // ---- Act 1 story: the foil's friendly Siege and the knighting reveals (docs/STORYBOARD.md) ----

    /** The starter's Land id: Bob's affinity Knight's realm. */
    static String homeLandId(CampaignRun run) {
        CampaignContent.Starter s = CampaignContent.starterById(run.starterId);
        return s != null ? s.landId() : run.currentLandId;
    }

    /** The road the foil guards (the rival who takes Bob's place with his affinity Knight). */
    static String foilRoad(CampaignRun run) {
        return CampaignContent.FOIL_ROAD_BY_STARTER_LAND.get(homeLandId(run));
    }

    static String foilName(CampaignRun run) {
        return CampaignContent.ROAD_RIVAL_SQUIRE.getOrDefault(foilRoad(run), "A squire");
    }

    /** The foil still waits at the Sanctuary gate: no friendly Siege yet, and their road not beaten another way. */
    static boolean sparOpen(CampaignRun run) {
        String road = foilRoad(run);
        return !run.sparDone && road != null && !run.clearedRivalLandIds.contains(road);
    }

    /**
     * Bob's first battle: the foil's friendly Siege just outside the Sanctuary gate, the Siege tutorial. The foil's
     * team is a first-floor pack of their element; nothing is caught. Winning also clears the foil's road post.
     */
    public CampaignRun startSpar(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            requirePhase(run, Phase.WORLD, Phase.AKHAR_READY);
            if (!"wildlands".equals(run.area) || run.interior != null || !sparOpen(run)) {
                throw new IllegalArgumentException("Nobody is waiting to spar here.");
            }
            TrainerCard squire = cardDefs.getActiveTrainerById(CampaignContent.SQUIRE_ID)
                    .orElseThrow(() -> new IllegalStateException("Squire Bob missing."));
            SiegeLand land = SiegeLand.byId(foilRoad(run));
            Random rng = new Random(run.token.hashCode() ^ System.nanoTime());
            wildSupport.startSpar(run.token, squire, siegeParty(run), land, rng);
            wildSupport.addBondHealth(run.token, bondHealth(run));
            String foil = foilName(run);
            run.pendingCaptureCardId = null;
            run.pendingCaptureName = foil + "’s team";
            run.pendingTempleLandId = null;
            run.pendingSpar = true;
            run.pendingArenaArea = run.area;
            run.phase = Phase.WILD_BATTLE;
            run.lastMessage = foil + " sends out their team. A friendly Siege!";
            return persist(run);
        }
    }

    /**
     * A raider who prefers to fight the old way: a three-a-side Siege, sprung in a Wildlands cave (its ambush) or out
     * on the open Wildlands. Nothing is caught; a win drives the raider off with their loot (and clears a cave's
     * ambush, as winning its Arena duel does).
     */
    public CampaignRun startRaider(String token) {
        return startRaider(token, null);
    }

    /** What beating a raider is worth: a post pays in full once, then little, so walking in and out cannot be farmed. */
    private enum RaiderHaul { FIRST_CAVE, FIRST_CAMP, REPEAT, ROAMING }
    static final int REPEAT_RAIDER_GOLD = 8, REPEAT_RAIDER_XP = 15, REPEAT_RAIDER_DROP = 15;

    /** Whether {@link #raiderHaul} would call this raider a repeat, without counting them as beaten. */
    private static boolean raiderBeaten(CampaignRun run, String ambushPoint) {
        if (CampaignPlaces.isCave(run.interior)) return run.ambushCleared.contains(run.interior);
        if (CampaignPlaces.isHovel(run.interior)) ambushPoint = run.interior;
        return ambushPoint != null && run.ambushPointsBeaten.contains(ambushPoint);
    }

    /** Marks the raider's post as beaten and says what this win is worth. Call once per win. */
    private static RaiderHaul raiderHaul(CampaignRun run, String ambushPoint) {
        if (CampaignPlaces.isCave(run.interior)) return run.ambushCleared.add(run.interior) ? RaiderHaul.FIRST_CAVE : RaiderHaul.REPEAT;
        if (CampaignPlaces.isHovel(run.interior)) ambushPoint = run.interior;   // a hovel is a camp with a roof
        if (ambushPoint != null) return run.ambushPointsBeaten.add(ambushPoint) ? RaiderHaul.FIRST_CAMP : RaiderHaul.REPEAT;
        return RaiderHaul.ROAMING;
    }

    /** The Land a raider's team comes from: their cave's, their camp's, or one Bob knows. A camp stands only outdoors. */
    private SiegeLand raiderLand(CampaignRun run, String denLand, String ambushPoint) {
        if (ambushPoint == null) return denLand != null ? SiegeLand.byId(denLand) : landFor(run, run.area, null);
        SiegeLand camp = SiegeLand.byId(CampaignPlaces.ambushLand(ambushPoint));
        if (camp == null || denLand != null) throw new IllegalArgumentException("No raiders camp here.");
        return camp;
    }

    public CampaignRun startRaider(String token, String ambushPoint) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            requirePhase(run, Phase.WORLD, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
            String denLand = CampaignPlaces.denLand(run.interior);
            if (!"wildlands".equals(run.area) || (run.interior != null && !CampaignPlaces.raidersInside(run.interior))) {
                throw new IllegalArgumentException("No raiders lurk here.");
            }
            SiegeLand land = raiderLand(run, denLand, ambushPoint);
            TrainerCard squire = cardDefs.getActiveTrainerById(CampaignContent.SQUIRE_ID)
                    .orElseThrow(() -> new IllegalStateException("Squire Bob missing."));
            Random rng = new Random(run.token.hashCode() ^ System.nanoTime());
            wildSupport.startRaider(run.token, squire, siegeParty(run), land, rng);
            wildSupport.addBondHealth(run.token, bondHealth(run));
            run.pendingCaptureCardId = null;
            run.pendingCaptureName = "the raider’s team";
            run.pendingTempleLandId = null;
            run.pendingRaider = true;
            run.pendingAmbushPoint = ambushPoint;
            run.pendingArenaArea = run.area;
            run.phase = Phase.WILD_BATTLE;
            run.lastMessage = "The raider whistles, and their team charges in. A Siege, the old way!";
            return persist(run);
        }
    }

    private void finishRaider(CampaignRun run, boolean won, String ambushPoint) {
        if (!won) {
            run.lastMessage = "The raider’s team drove you back. They melt into the dark, laughing.";
            return;
        }
        RaiderHaul haul = raiderHaul(run, ambushPoint);
        boolean newCave = haul == RaiderHaul.FIRST_CAVE, repeat = haul == RaiderHaul.REPEAT;
        int gold = repeat ? REPEAT_RAIDER_GOLD : 20;
        run.gold += gold;
        gainXp(run, repeat ? REPEAT_RAIDER_XP : 35);
        run.lastMessage = "The raider scatters and drops their loot: " + gold + " gold." + trainingNote(run, newCave);
        Random rng = new Random(System.nanoTime());
        if (rng.nextInt(100) < (repeat ? REPEAT_RAIDER_DROP : haul == RaiderHaul.FIRST_CAMP ? 100 : 40)) {
            CampaignItems.Item item = CampaignItems.roll(ArenaKind.AMBUSH, rng);
            run.items.add(item.id());
            run.lastMessage += " Found " + item.name() + ".";
            journal(run, "item", "Found " + item.name() + " (" + item.effectText() + ").");
        }
        journal(run, "rival", "Beat a raider’s team in a Siege, the old way." + trainingNote(run, newCave));
    }

    private void finishSpar(CampaignRun run, boolean won) {
        String foil = foilName(run);
        if (!won) {
            run.lastMessage = foil + " helps you up. “Not bad for a first Siege. Again whenever you are ready.”";
            return;
        }
        run.sparDone = true;
        String road = foilRoad(run);
        if (road != null && run.clearedRivalLandIds.add(road)) unlockNeighbors(run, road);
        run.gold += 10;
        gainXp(run, 30);
        SiegeLand land = road == null ? null : SiegeLand.byId(road);
        // Bob's own Knight comes first (the pointer Bob got at the gate), so the foil's open road reads as for later.
        String home = homeLandId(run);
        SiegeLand homeLand = home == null ? null : SiegeLand.byId(home);
        String knight = CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(home, "Your Knight");
        run.lastMessage = foil + " grins. “You can really fight! " + knight + " is waiting for you in "
                + (homeLand != null ? homeLand.name() : "your realm") + ", so go! When you head for "
                + (land != null ? land.name() : "my realm") + " later, the road is yours. I will tell my Knight you passed.”";
        journal(run, "rival", "Won a friendly Siege against " + foil + " outside the Sanctuary gate, your first battle. "
                + foil + " let you pass on the road to " + (land != null ? land.name() : "their realm") + ".");
    }

    /**
     * Bob shows a Knight the Sigil of their realm. Each of the other three Knights has already knighted a rival who
     * got there first (the reveal plays once each). Bob's affinity Knight is last: with all four Sigils in hand, Bob
     * arrives as they knight the foil, and he is recommended to an Outer Knight. That ends Quest 1, as far as the game goes for now; free roam goes on.
     */
    public CampaignRun showSigil(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            requirePhase(run, Phase.LAND, Phase.RALLY, Phase.AKHAR_READY);
            SiegeLand land = SiegeLand.byId(run.currentLandId);
            if (land == null || !land.id().equals(run.area)) throw new IllegalArgumentException("Enter a Land first.");
            String el = land.elements().get(0).name().toLowerCase();
            if (!run.sigils.contains(el)) throw new IllegalArgumentException("Earn " + land.name() + "’s Sigil first.");
            String home = homeLandId(run);
            Map<String, String> knighted = CampaignContent.KNIGHTED_BY_STARTER_LAND.getOrDefault(home, Map.of());
            String knight = CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(land.id(), "The SiegeKnight");
            String squire = knighted.getOrDefault(land.id(), "a squire");
            if (!land.id().equals(home)) {
                if (run.knightingsSeen.add(land.id())) {
                    run.lastMessage = knight + " already knighted " + squire + ".";
                    journal(run, "story", "Showed " + knight + " the " + land.name() + " Sigil, but " + squire
                            + " got there first: " + knight + " has knighted them.");
                }
                return persist(run);
            }
            if (run.sigils.size() < CampaignContent.SIGILS_TO_UNLOCK_AKHAR) {
                run.lastMessage = knight + " wants to see all four Sigils.";
                return persist(run);
            }
            if (run.outerKnightId != null) return run;
            run.knightingsSeen.add(land.id());
            run.outerKnightId = CampaignContent.OUTER_KNIGHT_BY_STARTER_LAND.get(home);
            String outer = outerKnightName(run);
            run.lastMessage = "You are now squire to " + outer + ". Quest 1 complete!";
            journal(run, "story", "Arrived in " + land.name() + " with all four Sigils as " + knight + " knighted " + squire
                    + ". Only two squires are knighted a year.");
            journal(run, "story", knight + " recommended you to " + outer + ", an Outer Knight. You are their squire now. Quest 1 complete: to be continued.");
            return persist(run);
        }
    }

    // ---- Quest 2: the Outer Knight's squire, training and the four Outer trials (docs/STORYBOARD.md 1.6-1.8) ----

    /** Caves whose raider Bob has driven out since the oath (swearSquire empties the set): the Outer Knight's training counts them. */
    static int trainingCaves(CampaignRun run) {
        return run.ambushCleared.size();
    }

    /** After a newly cleared cave during the Outer Knight's training: how far the training has got, for the message and journal. */
    private static String trainingNote(CampaignRun run, boolean newCave) {
        if (!newCave || !run.squireSworn || run.outerTrials > 0) return "";
        int done = Math.min(trainingCaves(run), CampaignContent.OUTER_TRAINING_CAVES);
        return " Training: " + done + "/" + CampaignContent.OUTER_TRAINING_CAVES + " caves cleared"
                + (done >= CampaignContent.OUTER_TRAINING_CAVES ? ", so the first Outer trial is ready." : ".");
    }

    /**
     * Where Quest 2 stands: LOCKED (Quest 1 not done), MEET (the Outer Knight waits in Sanctuary City), TRAINING
     * (clear caves), SIEGE / ARENA (the next Outer trial), CEREMONY (all four passed) or DONE (Act 1 over).
     */
    static String outerNext(CampaignRun run) {
        if (run.outerKnightId == null) return "LOCKED";
        if (run.actOneComplete) return "DONE";
        if (!run.squireSworn) return "MEET";
        if (trainingCaves(run) < CampaignContent.OUTER_TRAINING_CAVES) return "TRAINING";
        if (run.outerTrials >= CampaignContent.OUTER_TRIAL_LANDS.size()) return "CEREMONY";
        return CampaignContent.TEMPLE_TRIALS.get(run.outerTrials).name();
    }

    private static void requireOuterTrial(CampaignRun run, String expected) {
        if (!"sanctuary".equals(run.area) || run.interior != null) {
            throw new IllegalArgumentException("The Outer trials are held in Sanctuary City.");
        }
        String next = outerNext(run);
        if (!expected.equals(next)) {
            throw new IllegalArgumentException(switch (next) {
                case "LOCKED" -> "Finish Quest 1 first.";
                case "MEET" -> "Find your Outer Knight by the fountain first.";
                case "TRAINING" -> "Drive the raiders out of " + CampaignContent.OUTER_TRAINING_CAVES + " Wildlands caves first.";
                case "CEREMONY", "DONE" -> "You have passed every Outer trial.";
                default -> "The next Outer trial is a " + next.toLowerCase() + " battle.";
            });
        }
    }

    /** 1.6: Bob meets his Outer Knight by the Sanctuary fountain and swears as their personal squire. */
    public CampaignRun swearSquire(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            if (!"sanctuary".equals(run.area) || run.interior != null || !"MEET".equals(outerNext(run))) {
                throw new IllegalArgumentException("Nobody is waiting for you here.");
            }
            run.squireSworn = true;
            // The training counts caves cleared after the oath, not Quest 1's: the raiders move back into every
            // cave, so the training can always be done, even by a Bob who cleared all five caves on the way.
            run.ambushCleared.clear();
            String outer = outerKnightName(run);
            run.lastMessage = "You are " + outer + "’s personal squire. Training: the raiders are back in the caves."
                    + " Drive them out of " + CampaignContent.OUTER_TRAINING_CAVES + " Wildlands caves (0/"
                    + CampaignContent.OUTER_TRAINING_CAVES + ").";
            journal(run, "story", "Swore as " + outer + "’s personal squire by the Sanctuary fountain. Quest 2 begins: train in the"
                    + " Wildlands caves, then face the four Outer trials. Pass them and you will be knighted.");
            return persist(run);
        }
    }

    /** 1.7: starts an Outer trial's Siege (trials 1 and 3): an elite pack of that Outer Knight's element. */
    public CampaignRun startOuterSiege(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            requireWalking(run);
            requireOuterTrial(run, "SIEGE");
            String landId = CampaignContent.OUTER_TRIAL_LANDS.get(run.outerTrials);
            SiegeLand land = SiegeLand.byId(landId);
            TrainerCard squire = cardDefs.getActiveTrainerById(CampaignContent.SQUIRE_ID)
                    .orElseThrow(() -> new IllegalStateException("Squire Bob missing."));
            Random rng = new Random(run.token.hashCode() ^ System.nanoTime());
            wildSupport.startOuterTrial(run.token, squire, siegeParty(run), land, rng, CampaignContent.OUTER_SIEGE_FLOOR + run.outerTrials);
            wildSupport.addBondHealth(run.token, bondHealth(run));
            String knight = trialKnightName(landId);
            run.pendingCaptureCardId = null;
            run.pendingCaptureName = knight + "’s trial pack";
            run.pendingTempleLandId = null;
            run.pendingOuterTrial = true;
            run.pendingArenaArea = run.area;
            run.phase = Phase.WILD_BATTLE;
            run.lastMessage = "Outer trial " + (run.outerTrials + 1) + " of " + CampaignContent.OUTER_TRIAL_LANDS.size()
                    + ": " + knight + " looses their pack!";
            return persist(run);
        }
    }

    /** The Outer Knight's advice after a lost Siege trial, for the element that trial fields. */
    private static String outerTrialHint(CampaignRun run) {
        int total = CampaignContent.OUTER_TRIAL_LANDS.size();
        String landId = CampaignContent.OUTER_TRIAL_LANDS.get(Math.max(0, Math.min(run.outerTrials, total - 1)));
        return switch (landId) {
            case "water" -> "Watch their tide this time.";
            case "metal" -> "Their armour holds. Wear it down before you push.";
            case "electric" -> "They strike fast. Be ready before their sparks land.";
            case "poison" -> "Their venom wears you down. End it quickly.";
            default -> "Watch how they fight this time.";
        };
    }

    private String trialKnightName(String landId) {
        String id = CampaignContent.OUTER_KNIGHT_BY_LAND.get(landId);
        return id == null ? "The Outer Knight" : cardDefs.getActiveTrainerById(id).map(TrainerCard::getName).orElse("The Outer Knight");
    }

    /** An Outer trial in the Arena: the Outer Knight of that element, leveled, with one more Siegeling than Bob. */
    private EncounterSpec outerKnightEncounter(String landId, int n) {
        SiegeLand land = SiegeLand.byId(landId);
        if (land == null) throw new IllegalArgumentException("No Outer trial is ready.");
        String trainerId = CampaignContent.OUTER_KNIGHT_BY_LAND.get(landId);
        TrainerCard trainer = trainerId == null ? null : cardDefs.getActiveTrainerById(trainerId)
                .map(t -> gameService.leveledTrainer(t, CampaignContent.OUTER_KNIGHT_LEVEL))
                .orElse(null);
        int size = Math.min(CampaignRun.ARENA_PARTY_MAX, Math.max(3, n + 1));
        List<String> ids = elementPack(land.elements().get(0), size);
        String label = (trainer != null ? trainer.getName() : "Outer Knight") + ", Outer trial";
        return new EncounterSpec(label, label, CampaignContent.OFFICIAL_HP, trainer, strategyDeck(size),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    private String outerTrialCleared(CampaignRun run) {
        int total = CampaignContent.OUTER_TRIAL_LANDS.size();
        String landId = CampaignContent.OUTER_TRIAL_LANDS.get(Math.min(run.outerTrials, total - 1));
        String knight = trialKnightName(landId);
        run.outerTrials = Math.min(total, run.outerTrials + 1);
        if (run.outerTrials >= total) {
            String msg = "All four Outer trials passed! " + outerKnightName(run) + " says your knighting will be held at the Sanctuary Arena.";
            journal(run, "story", "Passed the fourth Outer trial against " + knight + ". All four Outer Knights agree: Squire Bob will be knighted"
                    + " at the Sanctuary Arena.");
            return msg;
        }
        String msg = "Outer trial " + run.outerTrials + " of " + total + " passed: " + knight + " salutes you.";
        journal(run, "story", "Passed Outer trial " + run.outerTrials + " of " + total + " against " + knight + ".");
        return msg;
    }

    /**
     * 1.8: Bob's knighting at the Sanctuary Arena. The sword touches his shoulder as Cosmosis tears the sky open:
     * he is knighted in name, and the world breaks. The end of Act 1; the game stops here for now.
     */
    public CampaignRun knightingCeremony(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            if (!"sanctuary".equals(run.area) || run.interior != null || !"CEREMONY".equals(outerNext(run))) {
                throw new IllegalArgumentException("Your knighting is not ready yet.");
            }
            run.actOneComplete = true;
            run.lastMessage = "Act 1 complete. Cosmosis has broken the sky.";
            journal(run, "story", "Knelt at the Sanctuary Arena to be knighted by " + outerKnightName(run) + ". As the blade touched your"
                    + " shoulder, Cosmosis tore the sky open. You are a Knight in name. Everyone still calls you Squire Bob.");
            journal(run, "story", "Act 1 complete: The Squire's Road. To be continued in Act 2: Cosmosis.");
            return persist(run);
        }
    }

    // ---- Act 2: Cosmosis (docs/STORYBOARD.md 2.1-2.6) ----

    /**
     * Where Act 2 stands: LOCKED (Act 1 not done), NOTICE (2.1, the Outer Knight brings the old orders' notice), WATCH
     * (2.2, the challengers try to bond with Iternity at the Sanctuary Arena), FRIENDS (2.3, Bob's friends talk him round),
     * KNIGHT / LEGENDARY (2.4, the next Elder Trial step), LORD (2.5, the next Siegelord of the Trial of Lords), ITERNITY
     * (2.5, all twelve Lords beaten: Iternity is next), HUNT (2.6, Bob is the Iternal Lord: he and his Outer Knight go after
     * Cosmosis), COSMOSIS (2.6, the foil's reveal and the final fight at the Arena) or DONE (Act 2 is complete).
     */
    static String act2Next(CampaignRun run) {
        if (!run.actOneComplete) return "LOCKED";
        if (!run.act2Notice) return "NOTICE";
        if (!run.act2Watched) return "WATCH";
        if (!run.act2Resolved) return "FRIENDS";
        if (run.elderTrials < CampaignContent.ELDER_TRIAL_STEPS) return elderLegendaryStep(run) ? "LEGENDARY" : "KNIGHT";
        if (run.lordTrials < CampaignContent.LORD_TRIAL_STEPS) return "LORD";
        if (!run.iternityBonded) return "ITERNITY";
        if (!run.act2Hunted) return "HUNT";
        return run.cosmosisDefeated ? "DONE" : "COSMOSIS";
    }

    /** The next Elder step is a Legendary (odd steps); even steps are the Elder Knight's duel. */
    static boolean elderLegendaryStep(CampaignRun run) {
        return run.elderTrials % 2 == 1;
    }

    /** The Elder realm whose trial is next (or the last one, once all are passed). */
    static String elderTrialLand(CampaignRun run) {
        int i = Math.max(0, Math.min(run.elderTrials / 2, CampaignContent.ELDER_TRIAL_LANDS.size() - 1));
        return CampaignContent.ELDER_TRIAL_LANDS.get(i);
    }

    /**
     * Plays an Act 2 story beat that has no battle: NOTICE (2.1), WATCH (2.2), FRIENDS (2.3) or HUNT (2.6). Each is held in Sanctuary
     * City and only as the next beat, so a scene the player watched is always saved in order.
     */
    public CampaignRun advanceAct2(String token, String beat) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            if (!"sanctuary".equals(run.area) || run.interior != null) {
                throw new IllegalArgumentException("That happens in Sanctuary City.");
            }
            String want = beat == null ? "" : beat.trim().toUpperCase();
            String next = act2Next(run);
            if (!want.equals(next)) {
                throw new IllegalArgumentException("LOCKED".equals(next) ? "Finish Act 1 first." : "That is not what happens next.");
            }
            String iternity = CampaignContent.ITERNITY_NAME;
            switch (next) {
                case "NOTICE" -> {
                    run.act2Notice = true;
                    run.lastMessage = "The old orders call every Knight and Lord to try to bond with " + iternity + ". The trial is at the Sanctuary Arena.";
                    journal(run, "story", "Act 2: Cosmosis. A notice went out to the whole world: only " + iternity + " can stand against Cosmosis,"
                            + " and any Knight or Lord may try to bond with it. Many will be hurt. Some may die.");
                }
                case "WATCH" -> {
                    run.act2Watched = true;
                    run.lastMessage = "Challenger after challenger failed to bond with " + iternity + ".";
                    journal(run, "story", "Watched from the Arena stands as challenger after challenger tried to bond with " + iternity
                            + " and was thrown down. Nobody has bonded with it in centuries.");
                }
                case "FRIENDS" -> {
                    run.act2Resolved = true;
                    String first = CampaignContent.ELDER_TRIAL_LANDS.get(0);
                    run.lastMessage = "Your friends believe in you. The Elder Trials await at the Sanctuary Arena, starting with "
                            + elderKnightName(first) + ".";
                    journal(run, "story", "Your friends talked you round: finish your trials and earn your real knighting. The Elder Trials"
                            + " are held at the Sanctuary Arena: beat each Elder Knight (Light, Shadow, Psychic, Undead), then their Legendary.");
                }
                case "HUNT" -> {
                    run.act2Hunted = true;
                    run.lastMessage = "Something has been leading Cosmosis to you. " + iternity + " pulls toward the Sanctuary Arena.";
                    journal(run, "story", "Went after Cosmosis with your Outer Knight. Every time the party moved, the seam in the sky"
                            + " pulsed: something, or someone, has been telling Cosmosis where you are. " + iternity
                            + " pulls toward the Sanctuary Arena.");
                }
                default -> throw new IllegalArgumentException("That is not what happens next.");
            }
            return persist(run);
        }
    }

    private static void requireElderTrial(CampaignRun run) {
        if (!"sanctuary".equals(run.area) || run.interior != null) {
            throw new IllegalArgumentException("The Elder Trials are held at the Sanctuary Arena.");
        }
        String next = act2Next(run);
        if (!"KNIGHT".equals(next) && !"LEGENDARY".equals(next)) {
            throw new IllegalArgumentException(switch (next) {
                case "LOCKED" -> "Finish Act 1 first.";
                case "LORD", "ITERNITY", "HUNT", "COSMOSIS", "DONE" -> "You have passed every Elder Trial.";
                default -> "The Elder Trials have not begun.";
            });
        }
    }

    private String elderKnightName(String landId) {
        String id = CampaignContent.ELDER_KNIGHT_BY_LAND.get(landId);
        return id == null ? "The Elder Knight" : cardDefs.getActiveTrainerById(id).map(TrainerCard::getName).orElse("The Elder Knight");
    }

    /** An Elder Trial in the Arena: the Elder Knight (leveled, one more Siegeling than Bob), or their Legendary with escorts. */
    private EncounterSpec elderEncounter(CampaignRun run, String landId, int n) {
        if (elderLegendaryStep(run)) {
            EncounterSpec legend = legendaryEncounter(landId, n);
            String label = legend.label() + ", Elder Trial";
            return new EncounterSpec(label, label, legend.hp(), legend.trainer(), legend.deck(), legend.board());
        }
        SiegeLand land = SiegeLand.byId(landId);
        if (land == null) throw new IllegalArgumentException("No Elder Trial is ready.");
        String trainerId = CampaignContent.ELDER_KNIGHT_BY_LAND.get(landId);
        TrainerCard trainer = trainerId == null ? null : cardDefs.getActiveTrainerById(trainerId)
                .map(t -> gameService.leveledTrainer(t, CampaignContent.ELDER_KNIGHT_LEVEL))
                .orElse(null);
        int size = Math.min(CampaignRun.ARENA_PARTY_MAX, Math.max(3, n + 1));
        List<String> ids = elementPack(land.elements().get(0), size);
        String label = (trainer != null ? trainer.getName() : "Elder Knight") + ", Elder Trial";
        return new EncounterSpec(label, label, CampaignContent.OFFICIAL_HP, trainer, strategyDeck(size),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    private String elderTrialCleared(CampaignRun run) {
        int steps = CampaignContent.ELDER_TRIAL_STEPS;
        if (run.elderTrials >= steps) return "You have passed every Elder Trial.";
        String landId = elderTrialLand(run);
        SiegeLand land = SiegeLand.byId(landId);
        String el = land == null ? landId : land.elements().get(0).name().toLowerCase();
        String knight = elderKnightName(landId);
        boolean legend = elderLegendaryStep(run);
        run.elderTrials = Math.min(steps, run.elderTrials + 1);
        int realmsDone = run.elderTrials / 2;
        int realms = CampaignContent.ELDER_TRIAL_LANDS.size();
        if (!legend) {
            String legendName = legendaryIdFor(el).map(this::cardName).orElse("their Legendary");
            journal(run, "story", "Beat " + knight + " in the Elder Trial of " + titleCase(el) + ". " + legendName + " is next.");
            return knight + " yields. " + legendName + " will face you next.";
        }
        run.sigils.add(el);
        String legendName = legendaryIdFor(el).map(this::cardName).orElse("The Legendary");
        if (run.elderTrials >= steps) {
            journal(run, "story", "Beat " + legendName + " and passed the last Elder Trial. The four old orders knighted you for real:"
                    + " Sir Bob. The Trial of Lords comes next: twelve Siegelords at the Sanctuary Arena, then " + CampaignContent.ITERNITY_NAME + ".");
            return "All four Elder Trials passed! You are truly knighted. The Trial of Lords is next.";
        }
        journal(run, "sigil", "Beat " + legendName + " and passed the Elder Trial of " + titleCase(el) + " (" + realmsDone + "/" + realms + ").");
        return legendName + " yields. Elder Trial " + realmsDone + " of " + realms + " passed.";
    }

    // ---- 2.5 The Trial of Lords ----

    /** The realm of the next Siegelord (or the last one, once all twelve have fallen). */
    static String lordTrialLand(CampaignRun run) {
        int i = Math.max(0, Math.min(run.lordTrials, CampaignContent.LORD_TRIAL_LANDS.size() - 1));
        return CampaignContent.LORD_TRIAL_LANDS.get(i);
    }

    /** Which round of four a Lord step belongs to (0 Core, 1 Outer, 2 Elder). */
    static int lordRound(int step) {
        return Math.max(0, Math.min(step, CampaignContent.LORD_TRIAL_STEPS - 1)) / CampaignContent.LORD_ROUND_SIZE;
    }

    private static void requireLordTrial(CampaignRun run) {
        if (!"sanctuary".equals(run.area) || run.interior != null) {
            throw new IllegalArgumentException("The Trial of Lords is held at the Sanctuary Arena.");
        }
        String next = act2Next(run);
        if (!"LORD".equals(next) && !"ITERNITY".equals(next)) {
            throw new IllegalArgumentException(switch (next) {
                case "LOCKED" -> "Finish Act 1 first.";
                case "HUNT", "COSMOSIS", "DONE" -> "You have already bonded with " + CampaignContent.ITERNITY_NAME + ".";
                default -> "Pass the Elder Trials first.";
            });
        }
    }

    private String siegelordName(String landId) {
        String id = CampaignContent.SIEGELORD_BY_LAND.get(landId);
        String fallback = "The Siegelord of " + titleCase(landId);
        return id == null ? fallback : cardDefs.getActiveTrainerById(id).map(TrainerCard::getName).orElse(fallback);
    }

    /** A Siegelord's duel (leveled, one more Siegeling than Bob, all of their element), or Iternity after all twelve. */
    private EncounterSpec lordEncounter(CampaignRun run, String landId, int n) {
        if (run.lordTrials >= CampaignContent.LORD_TRIAL_STEPS) return iternityEncounter(n);
        SiegeLand land = SiegeLand.byId(landId);
        if (land == null) throw new IllegalArgumentException("No Siegelord is ready.");
        String trainerId = CampaignContent.SIEGELORD_BY_LAND.get(landId);
        TrainerCard trainer = trainerId == null ? null : cardDefs.getActiveTrainerById(trainerId)
                .map(t -> gameService.leveledTrainer(t, CampaignContent.SIEGELORD_LEVEL))
                .orElse(null);
        int size = Math.min(CampaignRun.ARENA_PARTY_MAX, Math.max(3, n + 1));
        List<String> ids = elementPack(land.elements().get(0), size);
        String label = siegelordName(landId) + ", Trial of Lords";
        return new EncounterSpec(label, label, CampaignContent.OFFICIAL_HP, trainer, strategyDeck(size),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    /**
     * Iternity, warded like a Sigil fight plus its own ward, with escorts drawn from across the elements. The live catalog's
     * Iternity card fights when it exists; otherwise the strongest other Legendary stands in, renamed and wearing
     * Iternity's art (PLACEHOLDER until Iternity is a Siegeling card in the catalog).
     */
    private EncounterSpec iternityEncounter(int partySize) {
        SieglingCard iternity = iternityCard()
                .orElseThrow(() -> new IllegalStateException("No Legendary in the catalog can stand in for " + CampaignContent.ITERNITY_NAME + "."));
        List<GameService.GauntletPlacement> board = new ArrayList<>();
        int[][] slots = CampaignContent.ENEMY_SLOTS;
        board.add(new GameService.GauntletPlacement(iternity, slots[0][0], slots[0][1]));
        int escorts = Math.max(CampaignContent.ITERNITY_MIN_ESCORTS, CampaignContent.legendaryEscorts(partySize));
        List<String> escortIds = mixedPack(Math.min(escorts, CampaignRun.ARENA_PARTY_MAX - 1));
        for (GameService.GauntletPlacement p : placements(escortIds, java.util.Arrays.copyOfRange(slots, 1, slots.length))) board.add(p);
        String label = CampaignContent.ITERNITY_NAME + ", Trial of Lords";
        return new EncounterSpec(label, label, CampaignContent.OFFICIAL_HP, null, strategyDeck(board.size()), board);
    }

    /** The Iternity card: the catalog's own, else a stand-in Legendary (most health, not Cosmosis) renamed with Iternity's art. */
    Optional<SieglingCard> iternityCard() {
        Card real = cardDefs.findCardCopy(CampaignContent.ITERNITY_ID).orElse(null);
        if (real instanceof SieglingCard s) return Optional.of(s);
        SieglingCard best = null;
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (!(card instanceof SieglingCard s) || card.getRarity() != Rarity.LEGENDARY) continue;
            if (CampaignContent.COSMOSIS_ID.equals(card.getId())) continue;
            if (best == null || s.getHealth() > best.getHealth()) best = s;
        }
        if (best == null) return Optional.empty();
        Card copy = cardDefs.findCardCopy(best.getId()).orElse(null);
        if (!(copy instanceof SieglingCard stand)) return Optional.empty();
        stand.setName(CampaignContent.ITERNITY_NAME);
        stand.setElement(Element.NEUTRAL);
        stand.setNotches(CampaignContent.iternityNotches());
        stand.setCardArtUrl(CampaignContent.ITERNITY_ART);
        stand.setCardArtMode("OVERLAY");
        return Optional.of(stand);
    }

    /** One unevolved Siegeling from each element in Trial of Lords order, as many as asked for. */
    private List<String> mixedPack(int n) {
        List<String> ids = new ArrayList<>();
        for (String landId : CampaignContent.LORD_TRIAL_LANDS) {
            if (ids.size() >= n) break;
            SiegeLand land = SiegeLand.byId(landId);
            if (land == null) continue;
            for (String id : elementPack(land.elements().get(0), 1)) {
                Card c = cardDefs.findCardCopy(id).orElse(null);
                if (c != null && c.getElement() == land.elements().get(0) && !ids.contains(id)) ids.add(id);
            }
        }
        if (ids.size() < n) for (String id : elementPack(null, n)) {
            if (ids.size() >= n) break;
            if (!ids.contains(id)) ids.add(id);
        }
        return ids;
    }

    /** Iternity's own ward, on top of the Sigil fight's. */
    static void applyIternityWard(GameState match) {
        applyNamedWard(match, CampaignContent.ITERNITY_NAME, CampaignContent.ITERNITY_EXTRA_WARD,
                CampaignContent.ITERNITY_NAME + " burns brighter: +" + CampaignContent.ITERNITY_EXTRA_WARD + " health.");
    }

    /** Extra health for the enemy Siegeling with this name (Iternity's or Cosmosis's own ward). */
    static void applyNamedWard(GameState match, String name, int amount, String logLine) {
        for (CardInstance unit : match.getBoardSieglings(false)) {
            if (unit == null || unit.getCard() == null) continue;
            if (!name.equals(unit.getCard().getName())) continue;
            unit.addMaxHealthBoost(amount);
            match.log(logLine);
        }
    }

    private String lordTrialCleared(CampaignRun run) {
        int steps = CampaignContent.LORD_TRIAL_STEPS;
        String iternity = CampaignContent.ITERNITY_NAME;
        if (run.lordTrials >= steps) {
            if (run.iternityBonded) return "You have already bonded with " + iternity + ".";
            run.iternityBonded = true;
            Card real = cardDefs.findCardCopy(CampaignContent.ITERNITY_ID).orElse(null);
            if (real instanceof SieglingCard && !run.roster.contains(real.getId())) {
                run.roster.add(real.getId());
                joinTeams(run, real.getId());
            }
            journal(run, "story", "Beat " + iternity + " at the end of the Trial of Lords. It bonded with you: you are the "
                    + CampaignContent.ITERNAL_LORD + ". Now to find Cosmosis: talk to your Outer Knight.");
            return iternity + " yields, and bonds with you. You are the " + CampaignContent.ITERNAL_LORD + "!";
        }
        String landId = lordTrialLand(run);
        String lord = siegelordName(landId);
        run.lordTrials = Math.min(steps, run.lordTrials + 1);
        int size = CampaignContent.LORD_ROUND_SIZE;
        if (run.lordTrials >= steps) {
            journal(run, "story", "Beat " + lord + ", the last of the twelve Siegelords. The Lords stand aside: " + iternity + " is next.");
            return "All twelve Siegelords have fallen! " + iternity + " will face you next.";
        }
        String next = siegelordName(lordTrialLand(run));
        if (run.lordTrials % size == 0) {
            String round = CampaignContent.LORD_ROUND_NAMES.get(lordRound(run.lordTrials - 1));
            journal(run, "sigil", "Beat " + lord + " and passed " + round + " (" + run.lordTrials + "/" + steps + " Lords).");
            return round + " yield. " + next + " opens the next round.";
        }
        journal(run, "story", "Beat " + lord + " in the Trial of Lords (" + run.lordTrials + "/" + steps + ").");
        return lord + " yields. " + next + " is next.";
    }

    /** A lost Trial of Lords duel: the round of four starts over when LORD_ROUND_RESTARTS_ON_LOSS is on. */
    private String lordTrialLost(CampaignRun run) {
        if (run.lordTrials >= CampaignContent.LORD_TRIAL_STEPS) {
            return CampaignContent.ITERNITY_NAME + " threw you down. The Lords will let you try again.";
        }
        int start = lordRound(run.lordTrials) * CampaignContent.LORD_ROUND_SIZE;
        if (!CampaignContent.LORD_ROUND_RESTARTS_ON_LOSS || run.lordTrials == start) {
            return "Defeat. " + siegelordName(lordTrialLand(run)) + " is waiting when you are ready.";
        }
        run.lordTrials = start;
        String round = CampaignContent.LORD_ROUND_NAMES.get(lordRound(start));
        journal(run, "story", "Lost in " + round + ". The round starts over with " + siegelordName(lordTrialLand(run)) + ".");
        return "Defeat. " + round + " must be beaten back to back: the round starts over with " + siegelordName(lordTrialLand(run)) + ".";
    }

    // ---- 2.6 Cosmosis and the rival ----

    private static void requireCosmosisFight(CampaignRun run) {
        if (!"sanctuary".equals(run.area) || run.interior != null) {
            throw new IllegalArgumentException("Cosmosis is waiting at the Sanctuary Arena.");
        }
        String next = act2Next(run);
        if (!"COSMOSIS".equals(next)) {
            throw new IllegalArgumentException(switch (next) {
                case "LOCKED" -> "Finish Act 1 first.";
                case "HUNT" -> "Talk to your Outer Knight first.";
                case "DONE" -> CampaignContent.COSMOSIS_NAME + " is gone.";
                default -> "You are not ready to face " + CampaignContent.COSMOSIS_NAME + " yet.";
            });
        }
    }

    /**
     * The final fight of Act 2: the foil as trainer (the trainer of their road, at the Siegelords' level) with Cosmosis
     * and a pack of the foil's element, warded like a Sigil fight plus Cosmosis's own ward.
     */
    private EncounterSpec cosmosisEncounter(CampaignRun run, int partySize) {
        Card c = cardDefs.findCardCopy(CampaignContent.COSMOSIS_ID).orElse(null);
        if (!(c instanceof SieglingCard cosmosis)) {
            throw new IllegalStateException(CampaignContent.COSMOSIS_NAME + " is missing from the catalog.");
        }
        cosmosis.setName(CampaignContent.COSMOSIS_NAME);
        String road = foilRoad(run);
        SiegeLand land = road == null ? null : SiegeLand.byId(road);
        String trainerId = road == null ? null : CampaignContent.RIVAL_TRAINER_BY_LAND.get(road);
        TrainerCard trainer = trainerId == null ? null : cardDefs.getActiveTrainerById(trainerId)
                .map(t -> gameService.leveledTrainer(t, CampaignContent.FOIL_FINAL_LEVEL))
                .orElse(null);
        List<SieglingCard> escorts = new ArrayList<>();
        for (String id : elementPack(land == null ? null : land.elements().get(0), CampaignContent.COSMOSIS_ESCORTS)) {
            Card copy = cardDefs.findCardCopy(id).orElse(null);
            if (copy instanceof SieglingCard siegling) escorts.add(siegling);
        }
        List<GameService.GauntletPlacement> board = gameService.openingAroundCenter(cosmosis, escorts, false);
        if (board == null || board.isEmpty()) {
            board = new ArrayList<>();
            board.add(new GameService.GauntletPlacement(cosmosis, CampaignContent.ARENA_CENTER_ROW, CampaignContent.ARENA_CENTER_COL));
        }
        String foil = foilName(run);
        String label = foil + " and " + CampaignContent.COSMOSIS_NAME;
        return new EncounterSpec(foil, label, CampaignContent.OFFICIAL_HP, trainer, strategyDeck(board.size()), board);
    }

    /**
     * Bob beat the foil and Cosmosis: Iternity and Cosmosis are both gone, and Act 2 is complete. Whether Bob keeps
     * Iternity's card and the Iternal Lord title is open (PLACEHOLDER): for now nothing is taken from his roster.
     */
    private String cosmosisCleared(CampaignRun run) {
        if (run.cosmosisDefeated) return CampaignContent.COSMOSIS_NAME + " is already gone.";
        run.cosmosisDefeated = true;
        String foil = foilName(run);
        String iternity = CampaignContent.ITERNITY_NAME;
        journal(run, "story", "Beat " + foil + " and " + CampaignContent.COSMOSIS_NAME + " at the Sanctuary Arena. " + foil
                + " had bonded with " + CampaignContent.COSMOSIS_NAME + " in secret, and that bond is how it tracked you. In the end "
                + iternity + " and " + CampaignContent.COSMOSIS_NAME + " both disappeared. Act 2 is complete.");
        return CampaignContent.COSMOSIS_NAME + " is gone, and so is " + iternity + ". Act 2 is complete!";
    }

    /** The Act 2 story as the client draws it. */
    private Map<String, Object> act2View(CampaignRun run) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("next", act2Next(run));
        m.put("iternity", CampaignContent.ITERNITY_NAME);
        m.put("elderTrials", run.elderTrials);
        m.put("elderSteps", CampaignContent.ELDER_TRIAL_STEPS);
        List<Map<String, Object>> list = new ArrayList<>();
        for (int i = 0; i < CampaignContent.ELDER_TRIAL_LANDS.size(); i++) {
            String landId = CampaignContent.ELDER_TRIAL_LANDS.get(i);
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("landId", landId);
            t.put("element", landId.toUpperCase());
            SiegeLand land = SiegeLand.byId(landId);
            if (land != null) t.put("landName", land.name());
            String kid = CampaignContent.ELDER_KNIGHT_BY_LAND.get(landId);
            t.put("knightId", kid);
            if (kid != null) cardDefs.getActiveTrainerById(kid).ifPresent(k -> {
                t.put("knight", k.getName());
                t.put("artUrl", k.getCardArtUrl());
            });
            legendaryIdFor(landId).ifPresent(lid -> {
                t.put("legendaryId", lid);
                cardDefs.findCardCopy(lid).ifPresent(c -> {
                    t.put("legendary", c.getName());
                    t.put("legendaryArt", c.getCardArtUrl());
                });
            });
            t.put("knightBeaten", run.elderTrials > i * 2);
            t.put("passed", run.elderTrials > i * 2 + 1);
            list.add(t);
        }
        m.put("elderList", list);
        m.put("lordTrials", run.lordTrials);
        m.put("lordSteps", CampaignContent.LORD_TRIAL_STEPS);
        m.put("lordRoundSize", CampaignContent.LORD_ROUND_SIZE);
        m.put("lordRoundNames", CampaignContent.LORD_ROUND_NAMES);
        m.put("lordRoundRestarts", CampaignContent.LORD_ROUND_RESTARTS_ON_LOSS);
        List<Map<String, Object>> lords = new ArrayList<>();
        for (int i = 0; i < CampaignContent.LORD_TRIAL_LANDS.size(); i++) {
            String landId = CampaignContent.LORD_TRIAL_LANDS.get(i);
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("landId", landId);
            t.put("element", landId.toUpperCase());
            t.put("round", lordRound(i));
            SiegeLand land = SiegeLand.byId(landId);
            if (land != null) t.put("landName", land.name());
            String lid = CampaignContent.SIEGELORD_BY_LAND.get(landId);
            t.put("lordId", lid);
            t.put("lord", siegelordName(landId));
            if (lid != null) cardDefs.getActiveTrainerById(lid).ifPresent(k -> t.put("artUrl", k.getCardArtUrl()));
            t.put("beaten", run.lordTrials > i);
            lords.add(t);
        }
        m.put("lordList", lords);
        m.put("iternityBonded", run.iternityBonded);
        if ("COSMOSIS".equals(act2Next(run))) {
            SieglingCard guest = iternityCard().orElse(null);
            if (guest != null) {
                m.put("iternityFightId", guest.getId());
                m.put("cosmosisIternityBenched", run.cosmosisIternityBenched);
                List<Map<String, Object>> board = new ArrayList<>();
                for (GameService.GauntletPlacement p : cosmosisPlayerBoard(run)) {
                    if (p == null || p.card() == null) continue;
                    Map<String, Object> cell = new LinkedHashMap<>();
                    cell.put("id", p.card().getId());
                    cell.put("cell", p.row() * 3 + p.col());
                    board.add(cell);
                }
                m.put("cosmosisBoard", board);
            }
        }
        m.put("iternityArt", CampaignContent.ITERNITY_ART);
        m.put("iternalLord", CampaignContent.ITERNAL_LORD);
        m.put("hunted", run.act2Hunted);
        m.put("cosmosisDefeated", run.cosmosisDefeated);
        m.put("cosmosis", CampaignContent.COSMOSIS_NAME);
        return m;
    }

    private String outerKnightName(CampaignRun run) {
        String id = run.outerKnightId;
        if (id == null) return null;
        return cardDefs.getActiveTrainerById(id).map(TrainerCard::getName).orElse("an Outer Knight");
    }

    /** The Act 1 story as the client draws it: who waits at the gate, who knighted whom, and the end of Quest 1. */
    private Map<String, Object> storyView(CampaignRun run) {
        Map<String, Object> m = new LinkedHashMap<>();
        String home = homeLandId(run);
        m.put("homeLandId", home);
        m.put("foilRoad", foilRoad(run));
        m.put("foil", foilName(run));
        m.put("sparOpen", sparOpen(run));
        m.put("sparDone", run.sparDone);
        m.put("knighted", CampaignContent.KNIGHTED_BY_STARTER_LAND.getOrDefault(home, Map.of()));
        m.put("knightingsSeen", new ArrayList<>(run.knightingsSeen));
        boolean done = run.outerKnightId != null;
        m.put("ceremonyReady", !done && run.sigils.size() >= CampaignContent.SIGILS_TO_UNLOCK_AKHAR);
        m.put("questOneComplete", done);
        String outerId = done ? run.outerKnightId : CampaignContent.OUTER_KNIGHT_BY_STARTER_LAND.get(home);
        Map<String, Object> outer = new LinkedHashMap<>();
        outer.put("id", outerId);
        outer.put("element", CampaignContent.OUTER_KNIGHT_ELEMENT_BY_STARTER_LAND.get(home));
        if (outerId != null) cardDefs.getActiveTrainerById(outerId).ifPresent(t -> {
            outer.put("name", t.getName());
            outer.put("artUrl", t.getCardArtUrl());
        });
        m.put("outerKnight", outer);
        // Quest 2
        String next = outerNext(run);
        m.put("outerNext", next);
        m.put("squireSworn", run.squireSworn);
        m.put("trainingCaves", Math.min(trainingCaves(run), CampaignContent.OUTER_TRAINING_CAVES));
        m.put("trainingCavesNeeded", CampaignContent.OUTER_TRAINING_CAVES);
        m.put("outerTrials", run.outerTrials);
        List<Map<String, Object>> trials = new ArrayList<>();
        for (int i = 0; i < CampaignContent.OUTER_TRIAL_LANDS.size(); i++) {
            String landId = CampaignContent.OUTER_TRIAL_LANDS.get(i);
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("landId", landId);
            t.put("element", landId.toUpperCase());
            t.put("kind", CampaignContent.TEMPLE_TRIALS.get(i).name());
            String kid = CampaignContent.OUTER_KNIGHT_BY_LAND.get(landId);
            t.put("knightId", kid);
            if (kid != null) cardDefs.getActiveTrainerById(kid).ifPresent(k -> {
                t.put("knight", k.getName());
                t.put("artUrl", k.getCardArtUrl());
            });
            t.put("passed", i < run.outerTrials);
            trials.add(t);
        }
        m.put("outerTrialList", trials);
        m.put("actOneComplete", run.actOneComplete);
        m.put("act2", act2View(run));
        if ("CEREMONY".equals(next) || "DONE".equals(next)) {
            // Cosmosis's art is the live catalog card's (the scene frames it in the sky).
            Map<String, Object> cosmosis = new LinkedHashMap<>();
            cosmosis.put("id", CampaignContent.COSMOSIS_ID);
            cardDefs.findCardCopy(CampaignContent.COSMOSIS_ID).ifPresent(c -> {
                cosmosis.put("name", c.getName());
                cosmosis.put("artUrl", c.getCardArtUrl());
                cosmosis.put("artMode", c.getCardArtMode());
            });
            m.put("cosmosis", cosmosis);
        }
        return m;
    }

    /** After a battle Bob returns to where he was walking. */
    private static Phase phaseForArea(CampaignRun run, ArenaKind kind) {
        if (kind == ArenaKind.AKHAR) return Phase.AKHAR_READY;
        String area = run.area == null ? "" : run.area;
        if (SiegeLand.byId(area) != null) {
            run.currentLandId = area;
            return Phase.LAND;
        }
        return akharOpen(run) ? Phase.AKHAR_READY : Phase.WORLD;
    }

    private static int arenaXp(ArenaKind kind, boolean repeatRaider, boolean iternity) {
        return switch (kind) {
            case WILD -> 25;
            case RIVAL -> 45;
            case AMBUSH -> repeatRaider ? REPEAT_RAIDER_XP : 40;
            case KNIGHT -> 90;
            case TEMPLE -> 70;
            case OUTER -> 110;
            case ELDER -> 150;
            case LORD -> iternity ? 300 : 170;
            case COSMOSIS -> 400;
            case LEGENDARY -> 140;
            case AKHAR -> 250;
            case CHALLENGER -> 0;   // paid by the challenge itself, on the first win
        };
    }

    // ---- Siegeling levels and permanent evolution (CampaignLevels) -----------------------------------------------

    /**
     * Pays the Arena team for the finished match. Runs when the results card opens, or when the duel is settled if the
     * card never did, and always before the settling: that marks raiders and challengers as beaten.
     */
    private void trainArenaTeam(CampaignRun run, boolean won) {
        if (run.teamXp != null && run.battleToken.equals(run.teamXp.battleToken)) return;
        ArenaKind kind = run.pendingArenaKind;
        CampaignChallengers.Challenge challenge = kind == ArenaKind.CHALLENGER ? CampaignChallengers.forId(run.pendingChallengerId) : null;
        int amount = !won || kind == null ? 0
                : challenge != null ? (run.clearedChallengers.contains(challenge.id()) ? 0 : challenge.xp())
                : arenaXp(kind, raiderBeaten(run, run.pendingAmbushPoint), run.lordTrials >= CampaignContent.LORD_TRIAL_STEPS);
        int n = Math.min(CampaignRun.ARENA_PARTY_MAX, run.arenaPreset.size());
        trainTeam(run, run.battleToken, run.arenaPreset.subList(0, n), amount);
    }

    /** Everyone who fought gets the full amount. */
    private void trainTeam(CampaignRun run, String battleToken, List<String> team, int amount) {
        run.teamXp = null;
        if (amount <= 0) return;
        CampaignRun.TeamXp earned = new CampaignRun.TeamXp();
        earned.battleToken = battleToken;
        earned.amount = amount;
        int full = CampaignLevels.xpAt(CampaignLevels.MAX_LEVEL);
        for (String id : team) {
            if (!run.roster.contains(id)) continue;
            int before = run.siegelingXp.getOrDefault(id, 0), after = Math.min(full, before + amount);
            run.siegelingXp.put(id, after);
            CampaignRun.LevelUp up = new CampaignRun.LevelUp();
            up.cardId = id;
            up.from = CampaignLevels.levelFor(before);
            up.to = CampaignLevels.levelFor(after);
            if (up.to == up.from) continue;
            earned.levelUps.add(up);
            journal(run, "level", cardName(id) + " reached level " + up.to + ".");
        }
        run.teamXp = earned;
    }

    /** Whoever reached the highest level in the latest battle, or null. */
    private static String topLevelUp(CampaignRun run) {
        return run.teamXp == null ? null : run.teamXp.levelUps.stream()
                .max(java.util.Comparator.comparingInt(up -> up.to)).map(up -> up.cardId).orElse(null);
    }

    private SieglingGrowth growthOf(CampaignRun run, String cardId) {
        int level = CampaignLevels.levelFor(run.siegelingXp.getOrDefault(cardId, 0));
        return level <= 1 ? SieglingGrowth.NONE
                : CampaignLevels.growth(level, cardDefs.findCardCopy(cardId).map(Card::getElement).orElse(null));
    }

    /** Puts {@code growth} on a fresh copy and hands the same copy back. */
    private SieglingCard grown(SieglingCard copy, SieglingGrowth growth) {
        if (growth != SieglingGrowth.NONE) CampaignLevels.grow(copy, growth, movesPool.resolvePrintedAbilities(copy));
        return copy;
    }

    /** Each card's next form. No card has more than one. */
    private Map<String, SieglingCard> nextForms() {
        Map<String, SieglingCard> out = new java.util.HashMap<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && s.isEvolutionCard()) out.putIfAbsent(s.getEvolvesFromId(), s);
        }
        return out;
    }

    /** The first form of a card's line. A Siegeling keeps its nature when it evolves, so the nature is read from this. */
    private CampaignBonds.Nature natureOf(Card card) {
        Card root = card;
        for (int i = 0; i < 6 && root instanceof SieglingCard s && s.isEvolutionCard(); i++) {
            Card earlier = cardDefs.findCardCopy(s.getEvolvesFromId()).orElse(null);
            if (earlier == null) break;
            root = earlier;
        }
        return CampaignBonds.natureOf(root.getId(), root.getElement());
    }

    private static String starterForm(CampaignRun run) {
        return run.starterFormId != null ? run.starterFormId : run.starterId;
    }

    /**
     * Trades a top-level Siegeling's levels for its next form, for good. It keeps its bond, its item and its places.
     * The roster holds one of each, and next forms can be caught wild, so a player who has one already must say
     * {@code release}: that one goes back to the wild, and what it held goes back in the bag.
     */
    public CampaignRun evolve(String token, String cardId, boolean release) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            if (run.phase == Phase.ARENA_BATTLE || run.phase == Phase.WILD_BATTLE) {
                throw new IllegalStateException("Finish the battle first.");
            }
            if (cardId == null || !run.roster.contains(cardId)) {
                throw new IllegalArgumentException("That Siegeling is not in your roster.");
            }
            String name = cardName(cardId);
            if (CampaignLevels.levelFor(run.siegelingXp.getOrDefault(cardId, 0)) < CampaignLevels.MAX_LEVEL) {
                throw new IllegalStateException(name + " must reach level " + CampaignLevels.MAX_LEVEL + " first.");
            }
            SieglingCard next = nextForms().get(cardId);
            if (next == null) throw new IllegalStateException(name + " is already in its final form.");
            String nextId = next.getId();
            if (run.roster.contains(nextId)) {
                if (!release) throw new IllegalStateException("You already have a " + next.getName() + ".");
                run.roster.remove(nextId);
                run.arenaPreset.remove(nextId);
                java.util.Collections.replaceAll(run.siegeSquad, nextId, null);
                run.presetCells.remove(nextId);
                run.bonds.remove(nextId);
                run.siegelingXp.remove(nextId);
                String held = run.equipped.remove(nextId);
                if (held != null) run.items.add(held);
                journal(run, "level", "Let the other " + next.getName() + " go back to the wild.");
            }
            run.siegelingXp.remove(cardId);
            if (cardId.equals(starterForm(run))) run.starterFormId = nextId;
            if (cardId.equals(run.followerId)) run.followerId = nextId;
            java.util.Collections.replaceAll(run.roster, cardId, nextId);
            java.util.Collections.replaceAll(run.arenaPreset, cardId, nextId);
            java.util.Collections.replaceAll(run.siegeSquad, cardId, nextId);
            rename(run.presetCells, cardId, nextId);
            rename(run.equipped, cardId, nextId);
            rename(run.bonds, cardId, nextId);
            run.bondOffer = null;
            run.teamXp = null;
            run.outgrown.add(cardId);
            run.seen.add(nextId);
            run.lastMessage = name + " evolved into " + next.getName() + "!";
            journal(run, "level", name + " gave up " + CampaignLevels.MAX_LEVEL + " levels and evolved into " + next.getName() + " for good.");
            return persist(run);
        }
    }

    private static <V> void rename(Map<String, V> map, String from, String to) {
        if (map.containsKey(from)) map.put(to, map.remove(from));
    }

    private void gainXp(CampaignRun run, int amount) {
        if (run.level >= CampaignRun.MAX_LEVEL) return;
        run.xp += Math.max(0, amount);
        while (run.level < CampaignRun.MAX_LEVEL && run.xp >= CampaignRun.xpToNext(run.level)) {
            run.xp -= CampaignRun.xpToNext(run.level);
            run.level++;
            run.lastMessage += " Squire Bob reached level " + run.level + "!";
            journal(run, "level", "Squire Bob reached SiegeKnight level " + run.level + ".");
        }
        if (run.level >= CampaignRun.MAX_LEVEL) run.xp = 0;
    }

    // ---- Bonding (CampaignBonds) -------------------------------------------

    private CampaignRun.BondOffer newBondOffer(CampaignRun run, String battleToken, String cardId, CampaignBonds.When mode,
                                               boolean recruit, boolean won, boolean lost) {
        if (cardId == null || (!recruit && !run.roster.contains(cardId)) || cardDefs.findCardCopy(cardId).isEmpty()) return null;
        CampaignRun.BondOffer offer = new CampaignRun.BondOffer();
        offer.battleToken = battleToken;
        offer.cardId = cardId;
        offer.recruit = recruit;
        offer.promptId = CampaignBonds.pick(mode, recruit, won, lost,
                run.bondOffer == null ? null : run.bondOffer.promptId, new Random()).id();
        return offer;
    }

    /**
     * An Arena duel is only settled once the player is back on the map, and its results card opens before that. So its
     * offer is made the first time the card asks, from the finished match.
     */
    private void openArenaBond(CampaignRun run) {
        if (run.phase != Phase.ARENA_BATTLE || run.battleToken == null) return;
        if (run.bondOffer != null && run.battleToken.equals(run.bondOffer.battleToken)) return;
        GameState match = gameService.getSoloGame(run.battleToken);
        GameState.AdventureCompanion companion = match == null || !match.isGameOver() || match.getAdventureArenaResults() == null
                ? null : match.getAdventureArenaResults().companion();
        if (companion == null) {
            run.bondOffer = null;   // never show the last battle's moment on this one
            return;
        }
        boolean won = match.getWinner() != null && match.getWinner().equals(match.getPlayer().getName());
        // A wild Siegeling beaten here joins when the duel is settled, moments from now (settleArenaIfNeeded).
        trainArenaTeam(run, won);
        boolean recruit = won && run.pendingArenaKind == ArenaKind.WILD && run.pendingWildCardId != null
                && !run.roster.contains(run.pendingWildCardId) && cardDefs.findCardCopy(run.pendingWildCardId).isPresent();
        run.bondOffer = newBondOffer(run, run.battleToken, recruit ? run.pendingWildCardId : topLevelUp(run) != null ? topLevelUp(run) : companion.id(),
                CampaignBonds.When.ARENA, recruit, won,
                !won && !"Draw".equals(match.getWinner()));
    }

    public Map<String, Object> bondOffer(String token) {
        CampaignRun run = require(token);
        synchronized (run) {
            CampaignRun.BondOffer before = run.bondOffer;
            openArenaBond(run);
            if (run.bondOffer != before) persist(run);
            return bondOfferView(run);
        }
    }

    private Map<String, Object> bondOfferView(CampaignRun run) {
        CampaignRun.BondOffer offer = run.bondOffer;
        CampaignBonds.Prompt prompt = offer == null ? null : CampaignBonds.prompt(offer.promptId);
        Card card = prompt == null ? null : cardDefs.findCardCopy(offer.cardId).orElse(null);
        if (card == null) return Map.of();
        CampaignBonds.Nature nature = natureOf(card);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("companion", cardRow(card));
        m.put("recruit", offer.recruit);
        if (run.teamXp != null) m.put("teamXp", teamXpView(run));
        m.put("prompt", named(prompt.text(), card));
        m.put("tell", named(nature.tell, card));
        m.put("options", prompt.options().stream()
                .map(o -> Map.of("id", o.approach().name(), "label", named(o.label(), card))).toList());
        m.put("bond", CampaignBonds.view(run.bonds.getOrDefault(card.getId(), 0)));
        if (run.bonds.containsKey(card.getId())) m.put("nature", CampaignBonds.natureView(nature));
        if (offer.result != null) m.put("result", offer.result);
        return m;
    }

    private Map<String, Object> teamXpView(CampaignRun run) {
        Map<String, SieglingCard> next = nextForms();
        List<Map<String, Object>> ups = new ArrayList<>();
        for (CampaignRun.LevelUp up : run.teamXp.levelUps) {
            Card card = cardDefs.findCardCopy(up.cardId).orElse(null);
            if (card == null) continue;
            List<String> gains = CampaignLevels.gains(up.from, up.to, card.getElement());
            if (up.to >= CampaignLevels.MAX_LEVEL && next.containsKey(up.cardId)) {
                gains.add("Can evolve into " + next.get(up.cardId).getName());
            }
            ups.add(Map.of("id", up.cardId, "name", card.getName(), "level", up.to, "gains", gains));
        }
        return Map.of("amount", run.teamXp.amount, "levelUps", ups);
    }

    /** One answer per battle. Asking again returns what was already decided, so a retried request is safe. */
    public Map<String, Object> answerBond(String token, String choice) {
        CampaignRun run = require(token);
        synchronized (run) {
            openArenaBond(run);
            CampaignRun.BondOffer offer = run.bondOffer;
            if (offer == null) throw new IllegalStateException("There is no one waiting to bond right now.");
            if (offer.result != null) return offer.result;
            CampaignBonds.Option picked = CampaignBonds.prompt(offer.promptId).options().stream()
                    .filter(o -> o.approach().name().equals(choice)).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("That is not one of the choices."));
            Card card = cardDefs.findCardCopy(offer.cardId)
                    .orElseThrow(() -> new IllegalStateException("That Siegeling is not here."));

            CampaignBonds.Nature nature = natureOf(card);
            CampaignBonds.Reaction reaction = nature.to(picked.approach());
            int before = run.bonds.getOrDefault(card.getId(), 0);
            int after = CampaignBonds.apply(before, reaction);
            boolean firstTime = !run.bonds.containsKey(card.getId());
            run.bonds.put(card.getId(), after);

            Map<String, Object> result = new LinkedHashMap<>();
            result.put("choice", picked.approach().name());
            result.put("reaction", reaction.name());
            result.put("headline", named(CampaignBonds.headline(reaction), card));
            result.put("text", named(CampaignBonds.reactionText(nature, picked.approach()), card));
            result.put("change", after - before);
            result.put("bond", CampaignBonds.view(after));
            result.put("nature", CampaignBonds.natureView(nature));
            result.put("natureLearned", firstTime);
            result.put("newHeart", CampaignBonds.hearts(after) > CampaignBonds.hearts(before));
            result.put("healthGained", CampaignBonds.healthBonus(after) - CampaignBonds.healthBonus(before));
            offer.result = result;
            if (CampaignBonds.hearts(after) > CampaignBonds.hearts(before)) {
                journal(run, "bond", "Your bond with " + card.getName() + " grew to " + CampaignBonds.hearts(after)
                        + " of " + CampaignBonds.HEARTS.length + " hearts.");
            }
            persist(run);
            return result;
        }
    }

    private static String named(String text, Card card) {
        return text.replace("{name}", card.getName());
    }

    private static Map<String, Integer> bondHealth(CampaignRun run) {
        Map<String, Integer> out = new LinkedHashMap<>();
        run.bonds.forEach((id, points) -> {
            int bonus = CampaignBonds.healthBonus(points);
            if (bonus > 0) out.put(id, bonus);
        });
        return out;
    }

    private static void journal(CampaignRun run, String kind, String text) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("at", System.currentTimeMillis());
        entry.put("kind", kind);
        entry.put("text", text);
        run.journal.add(entry);
        while (run.journal.size() > 80) run.journal.remove(0);
    }

    private String cardName(String id) {
        if (id == null) return "A Siegeling";
        return cardDefs.findCardCopy(id).map(Card::getName).orElse(id);
    }

    private static String titleCase(String s) {
        if (s == null || s.isEmpty()) return "";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1).toLowerCase();
    }

    /** The four core realms whose temples hold the Quest 1 Sigils. */
    static final List<String> DEBUG_CORE_LANDS = List.of("fire", "earth", "ice", "wind");

    /**
     * Playtest jump, only reachable through the password-locked debug endpoint.
     * Each grant sets the run to the moment that beat is ready to play, and a later save can jump back:
     * {@code legendaries} opens the four core Legendary fights; {@code sigils} gives the four Sigils so the home Knight
     * can send Bob to an Outer Knight; {@code squire} leaves the Outer Knight waiting by the fountain;
     * {@code trials} opens the first Outer trial; {@code ceremony} readies the knighting Cosmosis interrupts;
     * {@code act1} starts Act 2; {@code elder} starts the Elder Trials; {@code elders} starts the Trial of Lords;
     * {@code lords} starts the Iternity fight; {@code iternity} starts the hunt; {@code cosmosis} starts the reveal and the final fight.
     */
    public CampaignRun debugGrant(String token, String grant) {
        CampaignRun run = require(token);
        synchronized (run) {
            settleArenaIfNeeded(run);
            dropOpenFight(run);
            String g = grant == null ? "" : grant.trim().toLowerCase();
            if ("levels".equals(g)) {
                for (String id : run.roster) run.siegelingXp.put(id, CampaignLevels.xpAt(CampaignLevels.MAX_LEVEL));
                run.lastMessage = "Debug: every Siegeling is level " + CampaignLevels.MAX_LEVEL + ".";
                return persist(run);
            }
            int rank = debugRank(g);
            if (rank < 0) throw new IllegalArgumentException("Unknown debug grant.");
            applyDebugRank(run, rank);
            placeForDebug(run, rank);
            kitForDebug(run, rank);
            run.lastMessage = debugMessage(run, g);
            journal(run, "story", run.lastMessage);
            return persist(run);
        }
    }

    /** Story order of the debug jumps. -1 when the name is not a jump. */
    private static int debugRank(String grant) {
        return switch (grant) {
            case "legendaries" -> 0;
            case "sigils" -> 1;
            case "squire" -> 2;
            case "trials" -> 3;
            case "ceremony" -> 4;
            case "act1" -> 5;
            case "elder" -> 6;
            case "elders" -> 7;
            case "lords" -> 8;
            case "iternity" -> 9;
            case "cosmosis" -> 10;
            default -> -1;
        };
    }

    /**
     * Writes the whole story state for one rank, so a jump does not keep flags from a later beat.
     * Rank 0 clears the Sigils; every later rank keeps the four core Sigils and adds the Elder Sigils from rank 7.
     */
    private void applyDebugRank(CampaignRun run, int rank) {
        for (String landId : DEBUG_CORE_LANDS) {
            SiegeLand land = SiegeLand.byId(landId);
            if (land == null) continue;
            unlockNeighbors(run, landId);
            run.clearedRivalLandIds.add(landId);
            run.ralliedLandIds.add(landId);
            run.templeTrials.put(landId, CampaignContent.TEMPLE_TRIALS.size());
        }
        run.sigils.removeIf(el -> DEBUG_CORE_LANDS.contains(el) || CampaignContent.ELDER_TRIAL_LANDS.contains(el));
        if (rank >= 1) {
            for (String landId : DEBUG_CORE_LANDS) {
                SiegeLand land = SiegeLand.byId(landId);
                if (land != null) run.sigils.add(land.elements().get(0).name().toLowerCase());
            }
        }
        if (rank >= 1) run.sparDone = true;
        run.knightingsSeen.removeAll(DEBUG_CORE_LANDS);
        if (rank >= 2) run.knightingsSeen.addAll(DEBUG_CORE_LANDS);

        String home = homeLandId(run);
        run.outerKnightId = rank >= 2 ? CampaignContent.OUTER_KNIGHT_BY_STARTER_LAND.get(home) : null;
        run.squireSworn = rank >= 3;
        run.outerTrials = rank >= 4 ? CampaignContent.OUTER_TRIAL_LANDS.size() : 0;
        run.actOneComplete = rank >= 5;
        run.act2Notice = rank >= 6;
        run.act2Watched = rank >= 6;
        run.act2Resolved = rank >= 6;
        run.elderTrials = rank >= 7 ? CampaignContent.ELDER_TRIAL_STEPS : 0;
        if (rank >= 7) run.sigils.addAll(CampaignContent.ELDER_TRIAL_LANDS);
        run.lordTrials = rank >= 8 ? CampaignContent.LORD_TRIAL_STEPS : 0;
        run.iternityBonded = rank >= 9;
        run.act2Hunted = rank >= 10;
        run.cosmosisDefeated = false;
        run.cosmosisIternityBenched = false;

        run.ambushCleared.clear();
        // Outer trials stay shut until two caves are cleared after the oath.
        if (rank >= 3) run.ambushCleared.addAll(List.of("cinder-maw", "hollow-gaze"));
    }

    /** Puts Bob where the beat is played: the home realm for the Quest 1 send-off, Sanctuary for every later story beat. */
    private void placeForDebug(CampaignRun run, int rank) {
        run.interior = null;
        run.villageSave = null;
        run.cityKnights.clear();
        if (rank == 1) {
            String home = homeLandId(run);
            run.area = home;
            run.currentLandId = home;
            run.phase = Phase.LAND;
            return;
        }
        if (rank >= 2) {
            run.area = "sanctuary";
            run.phase = Phase.WORLD;
            return;
        }
        if (SiegeLand.byId(run.area) != null) run.phase = Phase.LAND;
        else if (run.phase != Phase.LAND) run.phase = Phase.WORLD;
    }

    /**
     * Late fights are written for a grown party. A jump raises Bob to that fight's level when he is below it
     * and fills empty party slots from base-form commons, without taking Siegelings the run already caught.
     */
    private void kitForDebug(CampaignRun run, int rank) {
        int floor = rank >= 7 ? CampaignContent.SIEGELORD_LEVEL
                : rank >= 5 ? CampaignContent.ELDER_KNIGHT_LEVEL
                : rank >= 3 ? CampaignContent.OUTER_KNIGHT_LEVEL
                : 0;
        if (floor > 0 && run.level < floor) {
            run.level = floor;
            run.xp = 0;
        }
        if (rank < 3 && rank != 0) return;
        List<Card> catalog;
        try {
            catalog = cardDefs.getDeckBuilderCatalog();
        } catch (RuntimeException ex) {
            catalog = List.of();
        }
        if (catalog != null) {
            for (Card card : catalog) {
                if (run.roster.size() >= CampaignRun.ARENA_PARTY_MAX) break;
                if (!(card instanceof SieglingCard siegling)) continue;
                if (siegling.getEvolvesFromId() != null && !siegling.getEvolvesFromId().isBlank()) continue;
                Rarity rarity = card.getRarity();
                if (rarity != Rarity.COMMON && rarity != Rarity.UNCOMMON) continue;
                if (run.roster.contains(card.getId())) continue;
                run.roster.add(card.getId());
                run.seen.add(card.getId());
            }
        }
        List<String> preset = new ArrayList<>();
        for (String id : run.arenaPreset) if (run.roster.contains(id) && !preset.contains(id)) preset.add(id);
        for (String id : run.roster) {
            if (preset.size() >= CampaignRun.ARENA_PARTY_MAX) break;
            if (!preset.contains(id)) preset.add(id);
        }
        run.arenaPreset = preset;
        Set<Integer> taken = new LinkedHashSet<>();
        Map<String, Integer> cells = new LinkedHashMap<>();
        for (String id : preset) {
            Integer cell = run.presetCells.get(id);
            if (cell == null || cell < 0 || cell > 8 || taken.contains(cell)) cell = firstFreeCell(taken);
            taken.add(cell);
            cells.put(id, cell);
        }
        run.presetCells = cells;
        List<String> squad = new ArrayList<>(java.util.Arrays.asList(null, null, null));
        int slot = 1;
        for (String id : preset) {
            if (slot > CampaignRun.SIEGE_SQUAD_MAX) break;
            // Center first, then left, then right, matching a one-Siegeling start.
            int at = slot == 1 ? 1 : slot == 2 ? 0 : 2;
            squad.set(at, id);
            slot++;
        }
        run.siegeSquad = squad;
        if (run.followerId == null || !run.roster.contains(run.followerId)) run.followerId = starterForm(run);
    }

    private String debugMessage(CampaignRun run, String grant) {
        String home = homeLandId(run);
        SiegeLand homeLand = SiegeLand.byId(home);
        String affinity = CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(home, "your Knight");
        String realm = homeLand != null ? homeLand.name() : "their realm";
        String outer = outerKnightName(run);
        if (outer == null) outer = "your Outer Knight";
        return switch (grant) {
            case "legendaries" -> "Debug: the four core temples are cleared. Each Legendary awaits.";
            case "sigils" -> "Debug: all four Sigils. Talk to " + affinity + " in " + realm
                    + ". The knighting sends you off as a squire to an Outer Knight.";
            case "squire" -> "Debug: " + outer + " is waiting by the Sanctuary fountain to take you as a squire.";
            case "trials" -> "Debug: training is done. The first Outer trial is ready in Sanctuary City.";
            case "ceremony" -> "Debug: your knighting is ready at the Sanctuary Arena. Cosmosis interrupts it.";
            case "act1" -> "Debug: Act 1 complete. Your Outer Knight waits by the Sanctuary fountain.";
            case "elder" -> "Debug: the Elder Trials are ready at the Sanctuary Arena.";
            case "elders" -> "Debug: the Trial of Lords is ready. Twelve Siegelords wait at the Sanctuary Arena.";
            case "lords" -> "Debug: all twelve Siegelords are beaten. " + CampaignContent.ITERNITY_NAME + " waits at the Sanctuary Arena.";
            case "iternity" -> "Debug: you have bonded with " + CampaignContent.ITERNITY_NAME
                    + ". Talk to your Outer Knight to go after " + CampaignContent.COSMOSIS_NAME + ".";
            case "cosmosis" -> "Debug: the reveal and the fight with " + CampaignContent.COSMOSIS_NAME
                    + " are ready at the Sanctuary Arena.";
            default -> "Debug: jumped.";
        };
    }

    /** A jump leaves any unfinished fight behind without counting it as a win or a loss. */
    private static void dropOpenFight(CampaignRun run) {
        run.battleToken = null;
        run.pendingArenaKind = null;
        run.pendingArenaLandId = null;
        run.pendingArenaArea = null;
        run.pendingWildCardId = null;
        run.pendingChallengerId = null;
        run.pendingCaptureCardId = null;
        run.pendingCaptureName = null;
        run.pendingTempleLandId = null;
        run.pendingSpar = false;
        run.pendingRaider = false;
        run.pendingAmbushPoint = null;
        run.pendingWell = null;
        run.pendingOuterTrial = false;
        if (run.phase == Phase.WILD_BATTLE || run.phase == Phase.ARENA_BATTLE
                || run.phase == Phase.VICTORY || run.phase == Phase.DEFEAT) {
            run.phase = Phase.WORLD;
        }
    }

    private void unlockNeighbors(CampaignRun run, String landId) {
        run.unlockedLandIds.add(landId);
        List<SiegeLand> lands = CampaignContent.elementalLands();
        int idx = -1;
        for (int i = 0; i < lands.size(); i++) {
            if (lands.get(i).id().equals(landId)) { idx = i; break; }
        }
        if (idx < 0) return;
        if (idx > 0) run.unlockedLandIds.add(lands.get(idx - 1).id());
        if (idx + 1 < lands.size()) run.unlockedLandIds.add(lands.get(idx + 1).id());
    }

    // ---- View ------------------------------------------------------------

    public Map<String, Object> runView(CampaignRun run) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("token", run.token);
        m.put("phase", run.phase.name());
        m.put("playerName", run.playerName);
        m.put("starterId", run.starterId);
        m.put("starterElement", run.starterElement);
        // The opening quest: the Knight who shares the starter's affinity, and their Land.
        CampaignContent.Starter opener = CampaignContent.starterById(run.starterId);
        if (opener != null) {
            SiegeLand openerLand = SiegeLand.byId(opener.landId());
            Map<String, Object> opening = new LinkedHashMap<>();
            opening.put("knight", CampaignContent.AFFINITY_KNIGHT_NAME.getOrDefault(opener.landId(), "SiegeKnight"));
            opening.put("landId", opener.landId());
            opening.put("landName", openerLand != null ? openerLand.name() : opener.landId());
            opening.put("element", opener.element().name());
            opening.put("rallyTarget", CampaignContent.OPENING_RALLY_TARGET);
            m.put("opening", opening);
        }
        m.put("trainerId", run.trainerId);
        m.put("gold", run.gold);
        m.put("lastMessage", run.lastMessage);
        m.put("currentLandId", run.currentLandId);
        m.put("cityKnights", new ArrayList<>(run.cityKnights));
        m.put("cityKnightsTotal", CITY_KNIGHTS.size());
        m.put("story", storyView(run));
        m.put("roster", new ArrayList<>(run.roster));
        m.put("arenaPreset", new ArrayList<>(run.arenaPreset));
        m.put("presetCells", new LinkedHashMap<>(run.presetCells));
        m.put("arenaPartyMax", CampaignRun.ARENA_PARTY_MAX);
        List<String> squad = new ArrayList<>(run.siegeSquad);
        while (squad.size() < CampaignRun.SIEGE_SQUAD_MAX) squad.add(null);
        m.put("siegeSquad", squad);
        m.put("siegeSquadMax", CampaignRun.SIEGE_SQUAD_MAX);
        m.put("followerId", run.followerId != null && run.roster.contains(run.followerId) ? run.followerId : starterForm(run));
        m.put("starterFormId", starterForm(run));
        m.put("area", run.area);
        m.put("interior", run.interior);
        m.put("rooms", CampaignPlaces.roomsView(run.area));
        m.put("roomOffers", roomOffers(run).stream().map(offer -> {
            Map<String, Object> row = cardRow(offer.card());
            // The offline catalog lacks the dashboard overlays. Use the bundled creature art when present.
            if (offer.card().getCardArtUrl() == null || offer.card().getCardArtUrl().isBlank()) {
                String art = "/img/siegelings/" + offer.card().getId() + ".webp";
                if (CampaignService.class.getResource("/static" + art) != null) {
                    row.put("artUrl", art);
                    row.put("cardArtMode", "OVERLAY");
                }
            }
            row.put("cost", offer.cost());
            row.put("itemId", offer.itemId());
            return row;
        }).toList());
        if (run.villageSave != null) m.put("villageSave", run.villageSave);
        m.put("lootedChests", new ArrayList<>(run.lootedChests));
        m.put("maps", new ArrayList<>(run.maps));
        m.put("visitedAreas", new ArrayList<>(run.visitedAreas));
        m.put("mapStock", mapStockView(run));
        m.put("mapChests", CampaignPlaces.mapChests(run));
        m.put("placeQuests", CampaignPlaces.questsView(run));
        m.put("level", run.level);
        m.put("xp", run.xp);
        m.put("xpToNext", run.level >= CampaignRun.MAX_LEVEL ? 0 : CampaignRun.xpToNext(run.level));
        m.put("maxLevel", CampaignRun.MAX_LEVEL);
        m.put("items", new ArrayList<>(run.items));
        ensureStrategies(run);
        List<Map<String, Object>> strategies = new ArrayList<>();
        for (String id : run.strategyCards) cardDefs.findCardCopy(id).map(this::supportView).ifPresent(strategies::add);
        m.put("strategies", strategies);
        m.put("strategyRoom", STRATEGY_ROOM);
        m.put("strategyOffers", STRATEGY_ROOM.equals(run.interior)
                ? lodgeOffers(run).stream().map(this::supportView).toList() : List.of());
        m.put("equipped", new LinkedHashMap<>(run.equipped));
        List<Map<String, Object>> itemDefs = new ArrayList<>();
        for (CampaignItems.Item item : CampaignItems.ALL) itemDefs.add(item.toMap());
        m.put("itemDefs", itemDefs);
        m.put("journal", new ArrayList<>(run.journal));
        m.put("seenCount", run.seen.size());
        // Squire Bob's card at his current level, for the Player screen.
        if (clientTrainerJson != null) {
            cardDefs.getActiveTrainerById(run.trainerId)
                    .map(t -> gameService.leveledTrainer(t, run.level))
                    .ifPresent(t -> m.put("squire", clientTrainerJson.apply(t)));
        }
        // One Sigil per elemental Land: its Legendary, and whether it has fallen.
        List<Map<String, Object>> sigils = new ArrayList<>();
        for (SiegeLand land : CampaignContent.elementalLands()) {
            String el = land.elements().get(0).name().toLowerCase();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("element", el);
            row.put("landId", land.id());
            row.put("landName", land.name());
            row.put("earned", run.sigils.contains(el));
            row.put("shrineOpen", run.ralliedLandIds.contains(land.id()));
            row.putAll(templeView(run, land));
            legendaryIdFor(el).flatMap(cardDefs::findCardCopy).ifPresent(c -> row.put("legendary", cardRow(c)));
            sigils.add(row);
        }
        m.put("sigils", sigils);
        // Roaming wild Siegelings for where Bob is walking (and the Wildlands, reachable from the Sanctuary).
        Map<String, Object> wilds = new LinkedHashMap<>();
        for (String area : List.of(run.area == null ? "sanctuary" : run.area, "wildlands")) {
            if (wilds.containsKey(area) || "sanctuary".equals(area)) continue;
            List<Map<String, Object>> rows = new ArrayList<>();
            for (String id : roamers(run, area)) {
                cardDefs.findCardCopy(id).ifPresent(c -> {
                    Map<String, Object> row = cardRow(c);
                    row.put("caught", run.roster.contains(id));
                    rows.add(row);
                });
            }
            wilds.put(area, rows);
        }
        // Inside a cave: the wild Siegelings of the cave's element, whose Land need not be open yet.
        String denLand = CampaignPlaces.denLand(run.interior);
        if (CampaignPlaces.wildInside(run.interior)) {
            List<Map<String, Object>> rows = new ArrayList<>();
            for (String id : roamers(run, denLand)) {
                cardDefs.findCardCopy(id).ifPresent(c -> {
                    Map<String, Object> row = cardRow(c);
                    row.put("caught", run.roster.contains(id));
                    rows.add(row);
                });
            }
            wilds.put("cave", rows);
        }
        m.put("challengers", CampaignChallengers.view(run));
        Map<String, Object> ring = CampaignChallengers.ringView(run);
        if (ring != null) m.put("ring", ring);
        m.put("ambushCleared", new ArrayList<>(run.ambushCleared));
        m.put("ambushPointsBeaten", new ArrayList<>(run.ambushPointsBeaten));
        m.put("wells", new ArrayList<>(run.wells));
        m.put("sights", new ArrayList<>(run.sights));
        m.put("sightsTotal", CampaignPlaces.wildSights().size());
        m.put("wilds", wilds);
        m.put("unlockedLandIds", new ArrayList<>(run.unlockedLandIds));
        m.put("ralliedLandIds", new ArrayList<>(run.ralliedLandIds));
        m.put("clearedRivalLandIds", new ArrayList<>(run.clearedRivalLandIds));
        m.put("ralliesToUnlockAkhar", CampaignContent.RALLIES_TO_UNLOCK_AKHAR);
        m.put("sigilsToUnlockAkhar", CampaignContent.SIGILS_TO_UNLOCK_AKHAR);
        m.put("akharUnlocked", akharOpen(run) || run.phase == Phase.VICTORY);
        m.put("lastBattleWon", run.lastBattleWon);
        m.put("lastBattleEncounter", run.lastBattleEncounter);
        m.put("pendingArenaKind", run.pendingArenaKind == null ? null : run.pendingArenaKind.name());
        if (run.phase == Phase.ARENA_BATTLE && run.battleToken != null) {
            m.put("soloToken", run.battleToken);
        }
        Map<String, Object> activeBattle = activeBattleView(run);
        if (activeBattle != null) {
            m.put("activeBattle", activeBattle);
        }

        List<Map<String, Object>> lands = new ArrayList<>();
        for (SiegeLand land : CampaignContent.elementalLands()) {
            Map<String, Object> row = new LinkedHashMap<>(land.toMap());
            boolean unlocked = run.unlockedLandIds.contains(land.id()) || run.ralliedLandIds.contains(land.id());
            boolean rallied = run.ralliedLandIds.contains(land.id());
            boolean rivalCleared = run.clearedRivalLandIds.contains(land.id());
            row.put("unlocked", unlocked);
            row.put("rallied", rallied);
            row.put("rivalCleared", rivalCleared);
            row.put("knightId", CampaignContent.REALM_KNIGHT_BY_LAND.get(land.id()));
            row.put("rivalId", CampaignContent.RIVAL_TRAINER_BY_LAND.get(land.id()));
            lands.add(row);
        }
        m.put("lands", lands);

        List<Map<String, Object>> rosterCards = new ArrayList<>();
        Map<String, SieglingCard> nextForms = nextForms();
        for (String id : run.roster) {
            cardDefs.findCardCopy(id).ifPresent(card -> {
                if (card instanceof SieglingCard s) grown(s, growthOf(run, id));
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("id", id);
                row.put("name", card.getName());
                row.put("element", card.getElement() == null ? null : card.getElement().name());
                row.put("artUrl", card.getCardArtUrl());
                row.put("cardArtMode", card.getCardArtMode());
                row.put("rarity", card.getRarity() == null ? null : card.getRarity().name());
                if (card instanceof SieglingCard sc) {
                    row.put("health", sc.getHealth());
                    row.put("speed", sc.getSpeed());
                    row.put("evolvesFromId", sc.getEvolvesFromId());
                }
                row.put("leveling", CampaignLevels.view(run.siegelingXp.getOrDefault(id, 0), card.getElement()));
                SieglingCard next = nextForms.get(id);
                if (next != null) {
                    Map<String, Object> form = cardRow(next);
                    form.put("health", next.getHealth());
                    form.put("speed", next.getSpeed());
                    form.put("owned", run.roster.contains(next.getId()));
                    row.put("evolvesTo", form);
                }
                row.put("bond", CampaignBonds.view(run.bonds.getOrDefault(id, 0)));
                if (run.bonds.containsKey(id)) {
                    row.put("nature", CampaignBonds.natureView(natureOf(card)));
                }
                if (clientCardJson != null) row.put("card", clientCardJson.apply(card));
                rosterCards.add(row);
            });
        }
        // The Cosmosis fight fields Iternity even when the bond did not add its card to the roster.
        if ("COSMOSIS".equals(act2Next(run))) {
            iternityCard().ifPresent(guest -> {
                boolean listed = rosterCards.stream().anyMatch(row -> guest.getId().equals(row.get("id")));
                if (listed) return;
                Map<String, Object> row = cardRow(guest);
                if (clientCardJson != null) row.put("card", clientCardJson.apply(guest));
                rosterCards.add(row);
            });
        }
        m.put("rosterCards", rosterCards);

        if (run.phase == Phase.WILD_BATTLE) {
            m.put("pendingCaptureName", run.pendingCaptureName);
        }

        if (run.currentLandId != null) {
            SiegeLand land = SiegeLand.byId(run.currentLandId);
            if (land != null) {
                Map<String, Object> current = new LinkedHashMap<>(land.toMap());
                String el = land.elements().get(0).name().toLowerCase();
                current.put("sigilEarned", run.sigils.contains(el));
                current.put("shrineOpen", run.ralliedLandIds.contains(land.id()));
                current.putAll(templeView(run, land));
                legendaryIdFor(el).flatMap(cardDefs::findCardCopy).ifPresent(c -> current.put("legendary", cardRow(c)));
                m.put("currentLand", current);
            }
        }
        return m;
    }

    // ---- Internals -------------------------------------------------------

    private record EncounterSpec(String name, String label, int hp, TrainerCard trainer,
                                 List<Card> deck, List<GameService.GauntletPlacement> board) {}

    /** The same encounter with its Siegelings grown to a level, by the same rules as the player's. */
    private EncounterSpec leveled(EncounterSpec enemy, int level) {
        if (level <= 1) return enemy;
        List<GameService.GauntletPlacement> board = enemy.board().stream().map(p -> new GameService.GauntletPlacement(
                grown(p.card().copy(), CampaignLevels.growth(level, p.card().getElement())), p.row(), p.col())).toList();
        return new EncounterSpec(enemy.name(), enemy.label(), enemy.hp(), enemy.trainer(), enemy.deck(), board);
    }

    private EncounterSpec challengerEncounter(CampaignChallengers.Challenge c, int playerSize) {
        int size = Math.max(c.members().size(), Math.min(3, playerSize));
        List<String> ids = new ArrayList<>();
        // Seed one starting unit from each partner, then fill the remaining slots from their elements.
        for (int i = 0; i < size; i++) {
            var member = c.members().get(i % c.members().size());
            var pack = elementPack(member.element(), size);
            if (!pack.isEmpty()) ids.add(pack.get(i / c.members().size()));
        }
        return new EncounterSpec(c.name(), c.name(), CampaignContent.RIVAL_HP, null, strategyDeck(size),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    private EncounterSpec enemyFor(ArenaKind kind, String landId, int n, int ralliedCount) {
        if (kind == ArenaKind.AKHAR) {
            TrainerCard akhar = cardDefs.getActiveTrainerById(CampaignContent.AKHAR_ID)
                    .map(t -> gameService.leveledTrainer(t, 5 + ralliedCount))
                    .orElseThrow(() -> new IllegalStateException("Raidlord Akhar is not in the trainer catalog."));
            List<String> ids = shadowPack(n);
            return new EncounterSpec(akhar.getName(), "Raidlord Akhar", CampaignContent.OFFICIAL_HP, akhar,
                    strategyDeck(n), placements(ids, CampaignContent.ENEMY_SLOTS));
        }
        String trainerId = kind == ArenaKind.KNIGHT
                ? CampaignContent.REALM_KNIGHT_BY_LAND.get(landId)
                : CampaignContent.RIVAL_TRAINER_BY_LAND.get(landId);
        TrainerCard trainer = trainerId == null ? null
                : cardDefs.getActiveTrainerById(trainerId)
                .map(t -> gameService.leveledTrainer(t, kind == ArenaKind.KNIGHT ? 3 : 1))
                .orElse(null);
        SiegeLand land = SiegeLand.byId(landId);
        String label = kind == ArenaKind.KNIGHT
                ? (trainer != null ? trainer.getName() : "Realm SiegeKnight")
                : (trainer != null ? trainer.getName() : "Rival Trainer");
        if (kind == ArenaKind.AMBUSH) label = "Raider " + label;
        else if (land != null) label = label + " of " + land.name();
        List<String> boardIds = elementPack(land == null ? Element.NEUTRAL : land.elements().get(0), n);
        int hp = CampaignContent.playerHpFor(kind);
        return new EncounterSpec(label, label, hp, trainer, strategyDeck(n),
                placements(boardIds, CampaignContent.ENEMY_SLOTS));
    }

    private List<GameService.GauntletPlacement> placements(List<String> cardIds, int[][] slots) {
        List<GameService.GauntletPlacement> board = new ArrayList<>();
        int i = 0;
        for (String id : cardIds) {
            if (i >= slots.length) break;
            Card card = cardDefs.findCardCopy(id).orElse(null);
            if (!(card instanceof SieglingCard siegling)) continue;
            int[] cell = slots[i++];
            board.add(new GameService.GauntletPlacement(siegling, cell[0], cell[1]));
        }
        return board;
    }

    /**
     * The preset cards that will actually stand on the board: the battle drops a card its notches can't link
     * (it goes to the deck instead), so a benched card must not add to the side's starting health. Uses the same
     * placement pass as the battle. An empty preview (nothing placeable) keeps the whole board.
     */
    private List<GameService.GauntletPlacement> fieldedBoard(List<GameService.GauntletPlacement> board) {
        if (board == null || board.isEmpty()) return board;
        Set<String> standing = new HashSet<>();
        for (Map.Entry<String, int[]> placed : gameService.previewCampaignBoard(board)) standing.add(placed.getKey());
        if (standing.isEmpty()) return board;
        List<GameService.GauntletPlacement> out = new ArrayList<>();
        for (GameService.GauntletPlacement p : board) {
            if (p != null && p.card() != null && standing.contains(p.card().getId())) out.add(p);
        }
        return out;
    }

    /** Sum of the fielded Siegelings' health; {@code fallback} when the board is empty. */
    static int sideHealth(List<GameService.GauntletPlacement> board, int fallback) {
        int total = 0;
        if (board != null) for (GameService.GauntletPlacement p : board) if (p != null && p.card() != null) total += Math.max(0, p.card().getHealth());
        return total > 0 ? total : fallback;
    }

    // ---- Player Strategies & Deceptions -------------------------------------------------------------------------

    /** Cheapest cards a fresh run can always pay for: its starter's element (or neutral), cost 2 or less. */
    static final int STARTER_STRATEGY_MAX_COST = 2;
    static final int STARTER_STRATEGIES = 6;
    static final int STARTER_DECEPTIONS = 2;
    /** The Scout Lodge teaches up to cost 3, for the elements the player's Siegelings bring. */
    static final int LODGE_MAX_COST = 3;
    static final int LODGE_OFFERS = 6;
    static final String STRATEGY_ROOM = "lodge";

    // Set.of(...).contains(null) throws, so null-check first.
    private static boolean has(Set<Element> els, Element e) { return e != null && els.contains(e); }

    static int lodgePrice(Card card) { return 15 + 10 * Math.max(0, card.getCostAmount()); }

    /** A support card the player can actually play: no Mist reaction or combo gate, affordable from these elements. */
    static boolean usableSupport(Card card, Set<Element> elements, int maxCost) {
        if (card instanceof SpellCard spell) {
            if (spell.getRequiredReaction() != null || spell.getRequiredComboSize() > 0) return false;
        } else if (card instanceof TrapCard) {
            // A Deception springs off the opponent's energy, so its "cost" is a trigger: keep it at 1 or less,
            // and theme it to the player's element (or neutral).
            Element own = card.getElement();
            return card.getCostAmount() <= Math.min(1, maxCost) && (own == null || own == Element.NEUTRAL || has(elements, own));
        } else {
            return false;
        }
        if (card.getCostAmount() > maxCost) return false;
        Element pay = card.getCostElement();
        if (card.getCostAmount() <= 0 || pay == null || pay == Element.NEUTRAL) {
            Element own = card.getElement();
            return own == null || own == Element.NEUTRAL || has(elements, own);
        }
        return has(elements, pay);
    }

    /** Matching-element cards first, then neutral ones; cheapest first, catalog order within a cost. */
    private List<Card> supportPool(Set<Element> elements, int maxCost) {
        List<Card> pool = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) if (usableSupport(card, elements, maxCost)) pool.add(card);
        pool.sort(java.util.Comparator
                .comparingInt((Card c) -> has(elements, c.getCostElement()) || has(elements, c.getElement()) ? 0 : 1)
                .thenComparingInt(Card::getCostAmount));
        return pool;
    }

    List<String> starterStrategies(Element element) {
        Set<Element> els = element == null ? Set.of() : Set.of(element);
        List<String> ids = new ArrayList<>();
        int spells = 0, traps = 0;
        List<Card> pool = supportPool(els, STARTER_STRATEGY_MAX_COST);
        for (Card card : pool) {
            if (card instanceof SpellCard && spells < STARTER_STRATEGIES) { ids.add(card.getId()); spells++; }
            else if (card instanceof TrapCard && traps < STARTER_DECEPTIONS) { ids.add(card.getId()); traps++; }
        }
        // Thin element: top up with whatever usable cards remain so the hand is never empty.
        for (Card card : pool) {
            if (ids.size() >= STARTER_STRATEGIES + STARTER_DECEPTIONS) break;
            if (!ids.contains(card.getId())) ids.add(card.getId());
        }
        return ids;
    }

    private Element starterElementOf(CampaignRun run) {
        try { return run.starterElement == null ? null : Element.valueOf(run.starterElement); }
        catch (IllegalArgumentException e) { return null; }
    }

    /** Older saves have no strategy list: give them the starter set now. */
    private void ensureStrategies(CampaignRun run) {
        if (run.strategyCards == null) run.strategyCards = new ArrayList<>();
        if (run.strategyCards.isEmpty()) run.strategyCards.addAll(starterStrategies(starterElementOf(run)));
    }

    /** Elements the player's owned Siegelings bring, plus the starter's. */
    private Set<Element> rosterElements(CampaignRun run) {
        Set<Element> els = new LinkedHashSet<>();
        Element starter = starterElementOf(run);
        if (starter != null) els.add(starter);
        for (String id : run.roster) {
            cardDefs.findCardCopy(id).map(Card::getElement).filter(e -> e != null && e != Element.NEUTRAL).ifPresent(els::add);
        }
        return els;
    }

    /**
     * Strategy-only decks left fielded Siegelings unable to evolve: each fielded
     * Siegeling's full later evolution line goes into the deck (one copy per stage).
     */
    private void addEvolutionCards(CampaignRun run, List<Card> deck, List<GameService.GauntletPlacement> board) {
        Map<String, List<SieglingCard>> evolvesTo = new LinkedHashMap<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && s.isEvolutionCard()) {
                evolvesTo.computeIfAbsent(s.getEvolvesFromId(), k -> new ArrayList<>()).add(s);
            }
        }
        java.util.Set<String> added = new java.util.HashSet<>();
        for (GameService.GauntletPlacement p : board) {
            if (p == null || p.card() == null) continue;
            // Evolving inside a battle is for that battle only, so the form on the table keeps the Siegeling's levels.
            SieglingGrowth growth = growthOf(run, p.card().getId());
            java.util.ArrayDeque<String> queue = new java.util.ArrayDeque<>(List.of(p.card().getId()));
            while (!queue.isEmpty()) {
                for (SieglingCard evo : evolvesTo.getOrDefault(queue.poll(), List.of())) {
                    if (!added.add(evo.getId())) continue;
                    cardDefs.findCardCopy(evo.getId())
                            .map(card -> card instanceof SieglingCard s ? grown(s, growth) : card).ifPresent(deck::add);
                    queue.add(evo.getId());
                }
            }
        }
        java.util.Collections.shuffle(deck);
    }

    /** The player's Arena support deck: their learned cards, repeated to fill a deck of 8 + party size. */
    private List<Card> playerStrategyDeck(CampaignRun run, int n) {
        ensureStrategies(run);
        List<Card> owned = new ArrayList<>();
        for (String id : run.strategyCards) cardDefs.findCardCopy(id).ifPresent(owned::add);
        if (owned.isEmpty()) return strategyDeck(n);
        List<Card> deck = new ArrayList<>();
        for (int i = 0; deck.size() < 8 + n; i++) {
            cardDefs.findCardCopy(owned.get(i % owned.size()).getId()).ifPresent(deck::add);
        }
        return deck;
    }

    List<Card> lodgeOffers(CampaignRun run) {
        ensureStrategies(run);
        List<Card> offers = new ArrayList<>();
        for (Card card : supportPool(rosterElements(run), LODGE_MAX_COST)) {
            if (run.strategyCards.contains(card.getId())) continue;
            offers.add(card);
            if (offers.size() >= LODGE_OFFERS) break;
        }
        return offers;
    }

    public CampaignRun learnStrategy(String token, String cardId) {
        CampaignRun run = require(token);
        synchronized (run) {
            requireWalking(run);
            if (!STRATEGY_ROOM.equals(run.interior)) throw new IllegalArgumentException("Scout Iona teaches Strategies at the Scout Lodge.");
            Card card = lodgeOffers(run).stream().filter(c -> c.getId().equals(cardId)).findFirst().orElse(null);
            if (card == null) throw new IllegalArgumentException("Scout Iona can't teach that card.");
            int price = lodgePrice(card);
            if (run.gold < price) throw new IllegalArgumentException("You do not have enough campaign gold.");
            run.gold -= price;
            run.strategyCards.add(card.getId());
            run.lastMessage = "Learned " + card.getName() + " for " + price + " gold.";
            journal(run, "item", run.lastMessage);
            return persist(run);
        }
    }

    private Map<String, Object> supportView(Card card) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", card.getId());
        m.put("name", card.getName());
        m.put("kind", card instanceof TrapCard ? "Deception" : "Strategy");
        m.put("cost", card.getCostAmount());
        m.put("costElement", card.getCostElement() == null ? null : card.getCostElement().name());
        m.put("element", card.getElement() == null ? null : card.getElement().name());
        m.put("description", card.getDescription() == null ? "" : card.getDescription());
        m.put("price", lodgePrice(card));
        return m;
    }

    private List<Card> strategyDeck(int n) {
        List<Card> deck = new ArrayList<>();
        List<Card> pool = cardDefs.getDeckBuilderCatalog();
        for (Card card : pool) {
            if (card instanceof SpellCard || card instanceof TrapCard) {
                cardDefs.findCardCopy(card.getId()).ifPresent(deck::add);
            }
            if (deck.size() >= 8 + n) break;
        }
        if (deck.isEmpty()) {
            for (Card card : pool) {
                if (card instanceof SieglingCard) continue;
                cardDefs.findCardCopy(card.getId()).ifPresent(deck::add);
                if (deck.size() >= 6) break;
            }
        }
        return deck;
    }

    private List<String> elementPack(Element element, int n) {
        List<String> ids = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (!(card instanceof SieglingCard siegling)) continue;
            if (element != null && element != Element.NEUTRAL && card.getElement() != element) continue;
            if (siegling.getEvolvesFromId() != null && !siegling.getEvolvesFromId().isBlank()) continue;
            ids.add(card.getId());
            if (ids.size() >= n) break;
        }
        if (ids.isEmpty()) {
            for (Card card : cardDefs.getDeckBuilderCatalog()) {
                if (card instanceof SieglingCard) {
                    ids.add(card.getId());
                    if (ids.size() >= n) break;
                }
            }
        }
        List<String> out = new ArrayList<>();
        for (int i = 0; i < n && !ids.isEmpty(); i++) {
            out.add(ids.get(i % ids.size()));
        }
        return out;
    }

    private List<String> shadowPack(int n) {
        List<String> ids = new ArrayList<>(elementPack(Element.SHADOW, n));
        if (ids.size() < n) {
            for (String id : elementPack(Element.UNDEAD, n)) {
                if (!ids.contains(id)) ids.add(id);
                if (ids.size() >= n) break;
            }
        }
        return ids.size() > n ? new ArrayList<>(ids.subList(0, n)) : ids;
    }

    private static ArenaKind parseKind(String raw) {
        if (raw == null) throw new IllegalArgumentException("Pick rival, knight, wild, legendary, or akhar.");
        return switch (raw.trim().toUpperCase()) {
            case "RIVAL" -> ArenaKind.RIVAL;
            case "KNIGHT" -> ArenaKind.KNIGHT;
            case "AKHAR" -> ArenaKind.AKHAR;
            case "WILD" -> ArenaKind.WILD;
            case "LEGENDARY" -> ArenaKind.LEGENDARY;
            case "TEMPLE" -> ArenaKind.TEMPLE;
            case "AMBUSH" -> ArenaKind.AMBUSH;
            case "OUTER" -> ArenaKind.OUTER;
            case "ELDER" -> ArenaKind.ELDER;
            case "LORD" -> ArenaKind.LORD;
            case "COSMOSIS" -> ArenaKind.COSMOSIS;
            case "CHALLENGER" -> ArenaKind.CHALLENGER;
            default -> throw new IllegalArgumentException("Pick rival, knight, wild, legendary, or akhar.");
        };
    }

    // ---- Open world: wild pools, Legendaries, CoDex ------------------------

    /** Element ids whose wild Siegelings roam an area: a Land's own, or every opened Land's in the Wildlands. */
    private static Set<Element> areaElements(CampaignRun run, String area) {
        Set<Element> out = new LinkedHashSet<>();
        SiegeLand land = SiegeLand.byId(area);
        if (land != null) {
            out.add(land.elements().get(0));
            return out;
        }
        if ("wildlands".equals(area)) {
            for (String id : run.unlockedLandIds) {
                SiegeLand l = SiegeLand.byId(id);
                if (l != null) out.add(l.elements().get(0));
            }
            for (String id : run.ralliedLandIds) {
                SiegeLand l = SiegeLand.byId(id);
                if (l != null) out.add(l.elements().get(0));
            }
        }
        return out;
    }

    /** Basic-stage Common/Uncommon Siegelings that can roam an area (Legendaries never roam). */
    private List<SieglingCard> wildPool(CampaignRun run, String area) {
        Set<Element> elements = areaElements(run, area);
        List<SieglingCard> out = new ArrayList<>();
        if (elements.isEmpty()) return out;
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (!(card instanceof SieglingCard s)) continue;
            if (!elements.contains(card.getElement())) continue;
            if (s.getEvolvesFromId() != null && !s.getEvolvesFromId().isBlank()) continue;
            Rarity r = card.getRarity();
            if (r != Rarity.COMMON && r != Rarity.UNCOMMON) continue;
            out.add(s);
        }
        return out;
    }

    private Set<String> wildPoolIds(CampaignRun run, String area) {
        Set<String> ids = new LinkedHashSet<>();
        for (SieglingCard s : wildPool(run, area)) ids.add(s.getId());
        return ids;
    }

    /** The roamers shown in an area this visit: a stable handful drawn from its pool. */
    private List<String> roamers(CampaignRun run, String area) {
        List<SieglingCard> pool = new ArrayList<>(wildPool(run, area));
        Collections.shuffle(pool, new Random((run.token + "|" + area + "|" + run.journal.size()).hashCode()));
        int count = "wildlands".equals(area) ? 6 : 3;
        List<String> ids = new ArrayList<>();
        for (SieglingCard s : pool) {
            if (ids.size() >= count) break;
            ids.add(s.getId());
        }
        return ids;
    }

    /** A wild pack: the roamer Bob walked into plus kin as the Squire grows stronger. */
    private EncounterSpec wildEncounter(CampaignRun run, String area, String leadId) {
        int n = Math.min(CampaignRun.ARENA_PARTY_MAX, 1 + (run.level >= 3 ? 1 : 0) + (run.level >= 6 ? 1 : 0));
        List<String> ids = new ArrayList<>();
        ids.add(leadId);
        Card lead = cardDefs.findCardCopy(leadId).orElse(null);
        List<SieglingCard> kin = new ArrayList<>(wildPool(run, area));
        Collections.shuffle(kin, new Random(System.nanoTime()));
        for (SieglingCard s : kin) {
            if (ids.size() >= n) break;
            if (lead != null && s.getElement() != lead.getElement()) continue;
            if (!ids.contains(s.getId())) ids.add(s.getId());
        }
        String name = "Wild " + cardName(leadId);
        return new EncounterSpec(name, name, 12 + 4 * ids.size(), null, strategyDeck(ids.size()),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    /** One Legendary per element; the table names the current one, the catalog is the fallback. */
    private Optional<String> legendaryIdFor(String elementId) {
        String preferred = CampaignContent.LEGENDARY_BY_ELEMENT.get(elementId);
        if (preferred != null && cardDefs.findCardCopy(preferred).filter(c -> c instanceof SieglingCard).isPresent()) {
            return Optional.of(preferred);
        }
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            // Cosmosis is the story's villain, never a realm's Legendary (it would face Bob as an Elder Trial otherwise).
            if (card instanceof SieglingCard && card.getRarity() == Rarity.LEGENDARY
                    && !CampaignContent.COSMOSIS_ID.equals(card.getId())
                    && card.getElement() != null && card.getElement().name().equalsIgnoreCase(elementId)) {
                return Optional.of(card.getId());
            }
        }
        return Optional.empty();
    }

    private Map<String, Object> templeView(CampaignRun run, SiegeLand land) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("templeName", CampaignContent.templeName(land.id(), land.name()));
        t.put("templeStep", Math.min(templeStep(run, land.id()), CampaignContent.TEMPLE_TRIALS.size()));
        t.put("templeSteps", CampaignContent.TEMPLE_TRIALS.size());
        t.put("templeTrials", CampaignContent.TEMPLE_TRIALS.stream().map(Enum::name).toList());
        t.put("templeNext", templeNext(run, land));
        String lore = CampaignContent.TEMPLE_LORE_BY_LAND.get(land.id());
        if (lore != null && run.ralliedLandIds.contains(land.id())) t.put("templeLore", lore);
        return t;
    }

    /** A temple Arena trial: a leveled warden with one more Siegeling than the player, all of the Land's element. */
    private EncounterSpec templeWardenEncounter(CampaignRun run, String landId, int n) {
        SiegeLand land = SiegeLand.byId(landId);
        if (land == null) throw new IllegalArgumentException("Enter a Land first.");
        int step = templeStep(run, landId);
        String trainerId = CampaignContent.RIVAL_TRAINER_BY_LAND.get(landId);
        TrainerCard trainer = trainerId == null ? null : cardDefs.getActiveTrainerById(trainerId)
                .map(t -> gameService.leveledTrainer(t, CampaignContent.TEMPLE_WARDEN_LEVEL + step / 2))
                .orElse(null);
        int size = Math.min(CampaignRun.ARENA_PARTY_MAX, Math.max(3, n + CampaignContent.TEMPLE_WARDEN_EXTRA));
        List<String> ids = elementPack(land.elements().get(0), size);
        String label = "Temple Warden of the " + CampaignContent.templeNameAfterThe(landId, land.name());
        return new EncounterSpec(label, label, CampaignContent.OFFICIAL_HP, trainer, strategyDeck(size),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    /** A Land's Legendary and its escorts; how many escorts depends on the player's party size. */
    private EncounterSpec legendaryEncounter(String landId, int partySize) {
        SiegeLand land = SiegeLand.byId(landId);
        if (land == null) throw new IllegalArgumentException("Enter a Land first.");
        Element element = land.elements().get(0);
        String legendId = legendaryIdFor(element.name().toLowerCase())
                .orElseThrow(() -> new IllegalStateException(land.name() + " has no Legendary in the catalog."));
        List<String> ids = new ArrayList<>();
        ids.add(legendId);
        for (String id : elementPack(element, CampaignContent.legendaryEscorts(partySize))) {
            if (ids.size() >= CampaignRun.ARENA_PARTY_MAX) break;
            ids.add(id);
        }
        String label = cardName(legendId) + " of " + land.name();
        return new EncounterSpec(label, label, CampaignContent.OFFICIAL_HP, null, strategyDeck(ids.size()),
                placements(ids, CampaignContent.ENEMY_SLOTS));
    }

    /** Health the party-size ward adds to the enemy side, matching what applyLegendaryWard grants on the board. */
    static int legendaryWardTotal(List<GameService.GauntletPlacement> board, int partySize) {
        int total = 0;
        if (board != null) for (GameService.GauntletPlacement p : board) {
            if (p == null || p.card() == null) continue;
            total += p.card().getRarity() == Rarity.LEGENDARY
                    ? CampaignContent.legendaryWard(partySize) : CampaignContent.legendaryEscortWard(partySize);
        }
        return total;
    }

    /** The temple's ward on a Sigil fight: extra health for the Legendary (and escorts) against a bigger party. */
    static void applyLegendaryWard(GameState match, int partySize) {
        match.setCampaignSigilFight(true);
        for (CardInstance unit : match.getBoardSieglings(false)) {
            if (unit == null || unit.getCard() == null) continue;
            boolean legend = unit.getCard().getRarity() == Rarity.LEGENDARY;
            int bonus = legend ? CampaignContent.legendaryWard(partySize) : CampaignContent.legendaryEscortWard(partySize);
            if (bonus <= 0) continue;
            unit.addMaxHealthBoost(bonus);
            if (legend) match.log("The temple wards " + unit.getCard().getName() + ": +" + bonus + " health.");
        }
    }

    private GameState.AdventureCompanion adventureCompanion(Card card) {
        return new GameState.AdventureCompanion(card.getId(), card.getName(), card.getCardArtUrl());
    }

    /** Live battle snapshot for the resume screen so returning players see stakes, HP, and both boards. */
    private Map<String, Object> activeBattleView(CampaignRun run) {
        if (run.phase == Phase.ARENA_BATTLE) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("mode", "ARENA");
            if (run.pendingArenaKind != null) out.put("kind", run.pendingArenaKind.name());
            if (run.lastBattleEncounter != null) out.put("encounter", run.lastBattleEncounter);
            String landId = run.pendingArenaLandId != null ? run.pendingArenaLandId
                    : (run.currentLandId != null ? run.currentLandId
                    : (SiegeLand.byId(run.pendingArenaArea) != null ? run.pendingArenaArea : null));
            if (landId != null) out.put("landId", landId);
            String area = run.pendingArenaArea != null ? run.pendingArenaArea : run.area;
            if (area != null) out.put("area", area);
            if (run.pendingWildCardId != null) out.put("wildCardId", run.pendingWildCardId);

            GameState gs = run.battleToken == null ? null : gameService.getSoloGame(run.battleToken);
            if (gs != null && !gs.isGameOver()) {
                out.put("turn", Math.max(1, gs.getTurnNumber()));
                if (gs.getCurrentPhase() != null) out.put("battlePhase", gs.getCurrentPhase().name());
                out.put("official", gs.isCampaignOfficial());
                out.put("wipeWin", gs.isCampaignWipeWin());
                String el = null;
                if (gs.getAdventureArenaResults() != null && gs.getAdventureArenaResults().element() != null) {
                    el = gs.getAdventureArenaResults().element().name().toLowerCase();
                } else if (landId != null && SiegeLand.byId(landId) != null && !SiegeLand.byId(landId).elements().isEmpty()) {
                    el = SiegeLand.byId(landId).elements().get(0).name().toLowerCase();
                }
                if (el != null) out.put("element", el);
                if (gs.getPlayer() != null) {
                    out.put("playerHp", gs.getPlayer().getHealth());
                    out.put("playerMaxHp", Math.max(1, gs.getPlayer().getMaxHealth()));
                    out.put("playerEnergy", gs.getPlayer().sumPooledEnergy());
                }
                if (gs.getEnemy() != null) {
                    out.put("enemyName", gs.getEnemy().getName());
                    out.put("enemyHp", gs.getEnemy().getHealth());
                    out.put("enemyMaxHp", Math.max(1, gs.getEnemy().getMaxHealth()));
                    out.put("enemyEnergy", gs.getEnemy().sumPooledEnergy());
                    TrainerCard enemyTrainer = gs.getEnemy().getActiveTrainer();
                    if (enemyTrainer != null) {
                        Map<String, Object> tr = new LinkedHashMap<>();
                        tr.put("id", enemyTrainer.getId());
                        tr.put("name", enemyTrainer.getName());
                        if (enemyTrainer.getCardArtUrl() != null) tr.put("artUrl", enemyTrainer.getCardArtUrl());
                        out.put("enemyTrainer", tr);
                    }
                }
                out.put("playerUnits", battleUnitRows(gs.getBoardSieglings(true)));
                out.put("enemyUnits", battleUnitRows(gs.getBoardSieglings(false)));
            } else if (landId != null && SiegeLand.byId(landId) != null && !SiegeLand.byId(landId).elements().isEmpty()) {
                out.put("element", SiegeLand.byId(landId).elements().get(0).name().toLowerCase());
            }
            return out;
        }
        if (run.phase == Phase.WILD_BATTLE) {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("mode", "SIEGE");
            String kind = run.pendingSpar ? "SPAR"
                    : run.pendingRaider ? "RAIDER"
                    : run.pendingOuterTrial ? "OUTER_SIEGE"
                    : run.pendingTempleLandId != null ? "TEMPLE_SIEGE"
                    : "WILD";
            out.put("kind", kind);
            String landId = run.pendingTempleLandId != null ? run.pendingTempleLandId
                    : (SiegeLand.byId(run.pendingArenaArea) != null ? run.pendingArenaArea : run.currentLandId);
            if (landId != null) out.put("landId", landId);
            String area = run.pendingArenaArea != null ? run.pendingArenaArea : run.area;
            if (area != null) out.put("area", area);
            if (run.pendingCaptureName != null) out.put("encounter", run.pendingCaptureName);
            Map<String, Object> live = wildSupport == null ? null : wildSupport.summary(run.token);
            if (live != null && !live.isEmpty()) out.putAll(live);
            if (!out.containsKey("element") && landId != null && SiegeLand.byId(landId) != null
                    && !SiegeLand.byId(landId).elements().isEmpty()) {
                out.put("element", SiegeLand.byId(landId).elements().get(0).name().toLowerCase());
            }
            return out;
        }
        return null;
    }

    private List<Map<String, Object>> battleUnitRows(List<CardInstance> units) {
        List<Map<String, Object>> rows = new ArrayList<>();
        if (units == null) return rows;
        for (CardInstance ci : units) {
            if (ci == null || !ci.isAlive() || ci.getCard() == null) continue;
            Map<String, Object> row = cardRow(ci.getCard());
            row.put("hp", Math.max(0, ci.getCurrentHealth()));
            row.put("maxHp", Math.max(1, ci.getEffectiveMaxHealth()));
            rows.add(row);
        }
        return rows;
    }

    private Map<String, Object> cardRow(Card card) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", card.getId());
        row.put("name", card.getName());
        row.put("element", card.getElement() == null ? null : card.getElement().name());
        row.put("rarity", card.getRarity() == null ? null : card.getRarity().name());
        row.put("artUrl", card.getCardArtUrl());
        row.put("cardArtMode", card.getCardArtMode());
        if (card instanceof SieglingCard s) {
            row.put("health", s.getHealth());
            row.put("speed", s.getSpeed());
            row.put("evolvesFromId", s.getEvolvesFromId());
        }
        return row;
    }

    /** Every Siegeling in the catalog with this run's status: caught, seen, or unknown (a silhouette). */
    public Map<String, Object> codex(String token) {
        CampaignRun run = require(token);
        List<Map<String, Object>> entries = new ArrayList<>();
        Map<String, List<String>> evolvesTo = new LinkedHashMap<>();
        List<SieglingCard> all = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s) all.add(s);
        }
        for (SieglingCard s : all) {
            String from = s.getEvolvesFromId();
            if (from != null && !from.isBlank()) evolvesTo.computeIfAbsent(from, k -> new ArrayList<>()).add(s.getId());
        }
        int caught = 0, seen = 0;
        for (SieglingCard s : all) {
            Map<String, Object> row = cardRow(s);
            String status = run.roster.contains(s.getId()) || run.outgrown.contains(s.getId()) ? "caught" : run.seen.contains(s.getId()) ? "seen" : "unknown";
            if ("caught".equals(status)) caught++;
            if (!"unknown".equals(status)) seen++;
            row.put("status", status);
            row.put("evolvesTo", evolvesTo.getOrDefault(s.getId(), List.of()));
            entries.add(row);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("entries", entries);
        out.put("total", entries.size());
        out.put("caught", caught);
        out.put("seen", seen);
        return out;
    }

    private CampaignRun require(String token) {
        if (token == null || token.isBlank()) throw new IllegalArgumentException("Missing campaign token.");
        CampaignRun run = runs.get(token);
        if (run == null) {
            run = store.load(token).orElse(null);
            if (run != null) {
                noteVisited(run);
                runs.put(token, run);
            }
        }
        if (run == null || run.phase == Phase.OVER) {
            throw new IllegalArgumentException("Campaign run not found.");
        }
        return run;
    }

    private static void requirePhase(CampaignRun run, Phase... allowed) {
        for (Phase p : allowed) if (run.phase == p) return;
        throw new IllegalStateException("That action is not available right now (" + run.phase + ").");
    }

    private CampaignRun persist(CampaignRun run) {
        run.savedAtMillis = System.currentTimeMillis();
        noteVisited(run);
        runs.put(run.token, run);
        store.save(run);
        return run;
    }

    private String newToken() {
        byte[] bytes = new byte[18];
        tokens.nextBytes(bytes);
        StringBuilder sb = new StringBuilder("camp_");
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
