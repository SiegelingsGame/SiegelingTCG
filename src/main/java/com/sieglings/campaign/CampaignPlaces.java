package com.sieglings.campaign;

import com.sieglings.adventure.SiegeLand;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

final class CampaignPlaces {
    record Stock(String itemId, int price) {}
    /** A treasure chest in a cave: gold, an item, or both. Each chest pays once per run. */
    record Chest(String id, String cave, int gold, String itemId) {}
    /** The paper map of one area. Never a held item: buying it only marks the area as known (CampaignRun.maps). */
    record MapStock(String areaId, int price) {}
    record Room(String id, String area, String name, String keeper, List<Stock> stock, String kind) {
        Room(String id, String area, String name, String keeper, List<Stock> stock) {
            this(id, area, name, keeper, stock, "");
        }
    }

    static final String TEMPLE_SUFFIX = "-temple";

    private record City(String area, String shop, String merchant, String broker, String trader, String resident, int specialty) {
        Stream<Room> rooms() {
            List<Stock> wares = List.of(new Stock("oak-charm", 10), new Stock("vital-seed", 12),
                    new Stock("swift-feather", 16), new Stock("ironbark-plate", 30),
                    new Stock("heart-ember", 30), new Stock("gale-spur", 30));
            Stream<Room> neighbors = Stream.of(
                    new Room(area + "-broker", area, "Siegeling Broker", broker, List.of(), "broker"),
                    new Room(area + "-trader", area, "Roadside Trader", trader, List.of(), "trader"),
                    new Room(area + "-home", area, resident + "’s House", resident, List.of(), "home"));
            if (shop == null) return neighbors; // Sanctuary already has Sunleaf Provisions and the forge.
            // A realm's landmark is its Legendary Temple: its hall is a room like any other, and its trials start inside.
            return Stream.concat(neighbors, Stream.of(new Room(area + "-shop", area, shop, merchant,
                    List.of(wares.get(specialty), wares.get((specialty + 1) % 3), wares.get(specialty + 3)), "shop"),
                    new Room(area + TEMPLE_SUFFIX, area, CampaignContent.templeName(area, area), "", List.of(), "temple")));
        }
    }

    private static final List<City> CITIES = List.of(
            new City("sanctuary", null, null, "Nell", "Barto", "Wren", 0),
            new City("fire", "Coalbright Supply", "Enna", "Flint", "Brass", "Tavi", 1),
            new City("ice", "Snowcap Stores", "Olle", "Lyra", "Noll", "Edda", 0),
            new City("earth", "Underleaf Goods", "Sorrel", "Cobb", "Reed", "Alba", 0),
            new City("wind", "Kite & Cord", "Kit", "Perrin", "Gust", "Sella", 2),
            new City("water", "Shell Quay Supply", "Coral", "Maris", "Finch", "Ludo", 1),
            new City("metal", "Rivet Row Goods", "Bron", "Vera", "Clink", "Dell", 0),
            new City("electric", "Copper Coil Supply", "Cora", "Volt", "Sparks", "Remy", 2),
            new City("poison", "Reedwick Remedies", "Sage", "Rue", "Mallow", "Nim", 1),
            new City("shadow", "Veilwood Stores", "Dusk", "Onyx", "Vesper", "Orla", 2),
            new City("undead", "Lantern Goods", "Moth", "Hush", "Pale", "Elsie", 0),
            new City("psychic", "The Dream Cabinet", "Lark", "Lyric", "Muse", "Oren", 2),
            new City("light", "Sunrise Supply", "Auri", "Halo", "Sol", "Dara", 1));
    record Quest(String id, String room, String title, String brief, String found, int reward) {}
    record Village(String id, String name, String keeper, String supply, String errand) {
        Room room() {
            return new Room(id, "wildlands", name, keeper, List.of(
                    new Stock(supply, 12), new Stock("oak-charm", 10)));
        }

        Quest quest() {
            return new Quest(id + "-errand", id, "A delivery for " + name,
                    "Look for the " + errand + " southwest of " + name + " on the Wildlands map.",
                    "You found the " + errand + ". Bring it to " + keeper + " in " + name + ".", 16);
        }
    }
    enum QuestStage { AVAILABLE, ACTIVE, FOUND, COMPLETE }

    private static final List<Village> VILLAGES = List.of(
            new Village("dewmoor", "Dewmoor", "Old Marrow", "vital-seed", "seed box"),
            new Village("fernhollow", "Fernhollow", "Pip Fernwhistle", "swift-feather", "mail satchel"),
            new Village("crossgate", "Crossgate Stop", "Warden Hobb", "vital-seed", "road ledger"),
            new Village("windrow", "Windrow", "Linnet Gale", "swift-feather", "kite spool"),
            new Village("pinecrest", "Pinecrest", "Brother Aldous", "vital-seed", "bundle of candles"),
            new Village("ashgrove", "Ashgrove", "Cinder Pell", "heart-ember", "charcoal sack"),
            new Village("tinker", "Tinker Wagons", "Tilda Tinker", "swift-feather", "tool roll"),
            new Village("harrow", "Harrow Rest", "Maud Harrow", "vital-seed", "linen bundle"),
            new Village("mossbank", "Mossbank", "Fenwick Moss", "vital-seed", "garden trug"),
            new Village("galemoor", "Galemoor", "Aster Quill", "swift-feather", "ink case"),
            new Village("cinderrest", "Cinder Rest", "Bram Cinderrest", "heart-ember", "spice tin"),
            new Village("frostpine", "Frostpine", "Nilla Frostpine", "swift-feather", "lamp oil crate")
    );

    private static final List<Room> ROOMS = Stream.concat(Stream.of(
            new Room("provisions", "sanctuary", "Sunleaf Provisions", "Mira", List.of(
                    new Stock("vital-seed", 12), new Stock("swift-feather", 16))),
            new Room("forge", "sanctuary", "Ember & Anvil", "Smith Rowan", List.of(
                    new Stock("oak-charm", 10), new Stock("ironbark-plate", 30))),
            new Room("lodge", "sanctuary", "Scout Lodge", "Scout Iona", List.of()),
            new Room("hollow-gaze", "wildlands", "Hollow Gaze Cave", "", List.of()),
            new Room("cinder-maw", "wildlands", "Cinder Maw", "", List.of()),
            new Room("frozen-gullet", "wildlands", "Frozen Gullet", "", List.of()),
            new Room("mossroot", "wildlands", "Mossroot Cavern", "", List.of()),
            new Room("whisper-hollow", "wildlands", "Whisper Hollow", "", List.of())
    ), Stream.concat(VILLAGES.stream().map(Village::room), CITIES.stream().flatMap(City::rooms))).toList();

    /** Three chests per cave: two in side chambers and a richer one at the far end. */
    private static final List<Chest> CHESTS = List.of(
            new Chest("hollow-gaze-a", "hollow-gaze", 12, null),
            new Chest("hollow-gaze-b", "hollow-gaze", 0, "vital-seed"),
            new Chest("hollow-gaze-c", "hollow-gaze", 30, "swift-feather"),
            new Chest("cinder-maw-a", "cinder-maw", 15, null),
            new Chest("cinder-maw-b", "cinder-maw", 0, "oak-charm"),
            new Chest("cinder-maw-c", "cinder-maw", 25, "heart-ember"),
            new Chest("frozen-gullet-a", "frozen-gullet", 14, null),
            new Chest("frozen-gullet-b", "frozen-gullet", 0, "swift-feather"),
            new Chest("frozen-gullet-c", "frozen-gullet", 25, "gale-spur"),
            new Chest("mossroot-a", "mossroot", 12, null),
            new Chest("mossroot-b", "mossroot", 0, "vital-seed"),
            new Chest("mossroot-c", "mossroot", 25, "ironbark-plate"),
            new Chest("whisper-hollow-a", "whisper-hollow", 18, null),
            new Chest("whisper-hollow-b", "whisper-hollow", 0, "oak-charm"),
            new Chest("whisper-hollow-c", "whisper-hollow", 40, "sigil-aegis")
    );

    /** The element Land each cave belongs to: its wild Siegelings and its ambushing trainers draw from it. */
    private static final Map<String, String> CAVE_LANDS = Map.of(
            "hollow-gaze", "wind", "cinder-maw", "fire", "frozen-gullet", "ice",
            "mossroot", "earth", "whisper-hollow", "wind");

    private static final int TOWN_MAP = 10, CAVE_MAP = 15, WILDLANDS_MAP = 25;

    /**
     * Who sells which map. Each realm's own shop has its town and the cave of its element. Two caves draw from Wind:
     * Zephyr Reach has Whisper Hollow, and Hollow Gaze, just outside the city gate, is at Sunleaf Provisions.
     * Hamlets, brokers and traders sell none.
     */
    static List<MapStock> maps(String roomId) {
        if ("provisions".equals(roomId)) {
            return List.of(new MapStock("sanctuary", TOWN_MAP), new MapStock("wildlands", WILDLANDS_MAP),
                    new MapStock("hollow-gaze", CAVE_MAP));
        }
        Room room = room(roomId);
        if (room == null || !"shop".equals(room.kind())) return List.of();
        return Stream.concat(Stream.of(new MapStock(room.area(), TOWN_MAP)),
                CAVE_LANDS.entrySet().stream()
                        .filter(cave -> cave.getValue().equals(room.area()) && !"hollow-gaze".equals(cave.getKey()))
                        .map(cave -> new MapStock(cave.getKey(), CAVE_MAP))).toList();
    }

    static boolean isCave(String id) {
        return id != null && CAVE_LANDS.containsKey(id);
    }

    static String mapName(String areaId) {
        if ("sanctuary".equals(areaId)) return "Sanctuary City";
        if ("wildlands".equals(areaId)) return "The Wildlands";
        if (isCave(areaId)) return room(areaId).name();
        SiegeLand land = SiegeLand.byId(areaId);
        return land == null ? areaId : land.name();
    }

    /** The chests a bought cave map marks. What is inside one stays a surprise, so it is not sent. */
    static Map<String, Object> mapChests(CampaignRun run) {
        Map<String, Object> out = new LinkedHashMap<>();
        run.maps.stream().filter(CampaignPlaces::isCave).forEach(cave -> out.put(cave, CHESTS.stream()
                .filter(chest -> chest.cave().equals(cave))
                .map(chest -> Map.<String, Object>of("id", chest.id(), "opened", run.lootedChests.contains(chest.id())))
                .toList()));
        return out;
    }

    static String caveLand(String roomId) {
        return roomId == null ? null : CAVE_LANDS.get(roomId);
    }

    static Chest chest(String id) {
        return CHESTS.stream().filter(chest -> chest.id().equals(id)).findFirst().orElse(null);
    }

    private static final List<Quest> QUESTS = Stream.concat(Stream.of(
            new Quest("missing-supplies", "lodge", "Missing Supplies",
                    "Recover the supply crate off the west road in the Wildlands, then bring it back to Scout Iona.",
                    "You recovered the supply crate. Return to Scout Iona at the Scout Lodge.", 24),
            new Quest("trail-beacon", "forge", "The Cold Beacon",
                    "Check the trail beacon off the north road in the Wildlands, then report back to Smith Rowan.",
                    "You checked the trail beacon. Return to Smith Rowan at Ember & Anvil.", 18),
            // Chapter 1 side quests (docs/STORYBOARD.md, Act 1 side content): each sends Bob to a corner of the
            // Wildlands he would otherwise walk past. The objective's spot is in campaign-adventure-map.js.
            new Quest("sunleaf-seeds", "provisions", "Sunleaf Seeds",
                    "Mira's courier dropped a sack of sunleaf seed near the Fernhollow meadow, south-west of the crossroads. Find it before the wild Siegelings do.",
                    "You found the seed sack, nibbled but whole. Bring it back to Mira at Sunleaf Provisions.", 20),
            new Quest("pinecrest-lantern", "provisions", "A Lantern for Pinecrest",
                    "Old Pinecrest's lantern post went dark in the last storm. Take Mira's spare wick up the north road and light it.",
                    "The Pinecrest lantern burns again. Tell Mira at Sunleaf Provisions.", 22),
            new Quest("ashgrove-ore", "forge", "Ore from Ashgrove",
                    "Smith Rowan wants a crate of cinder ore from the old Ashgrove dig, on the east road past the crossroads.",
                    "You hauled up a crate of cinder ore, still warm. Bring it to Smith Rowan at Ember & Anvil.", 26),
            new Quest("rival-watch", "lodge", "Scout's Flag",
                    "Scout Iona left a signal flag on the caravan road and lost sight of it. Find it and read which way the squires went.",
                    "The flag's knots say the squires ride for the realms. Report back to Scout Iona at the Scout Lodge.", 20)
    ), VILLAGES.stream().map(Village::quest)).toList();

    static Village village(String id) {
        return VILLAGES.stream().filter(village -> village.id().equals(id)).findFirst().orElse(null);
    }

    static Room room(String id) {
        return ROOMS.stream().filter(room -> room.id().equals(id)).findFirst().orElse(null);
    }

    static Quest quest(String id) {
        return QUESTS.stream().filter(quest -> quest.id().equals(id)).findFirst().orElse(null);
    }

    static List<Map<String, Object>> roomsView(String area) {
        return ROOMS.stream().filter(room -> room.kind().isEmpty() || room.area().equals(area)).map(room -> Map.<String, Object>of(
                "id", room.id(), "area", room.area(), "name", room.name(), "keeper", room.keeper(), "kind", room.kind(),
                "stock", room.stock().stream().map(stock -> Map.of("itemId", stock.itemId(), "price", stock.price())).toList()
        )).toList();
    }

    static List<Map<String, Object>> questsView(CampaignRun run) {
        return QUESTS.stream().map(quest -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", quest.id());
            row.put("room", quest.room());
            row.put("title", quest.title());
            row.put("brief", quest.brief());
            row.put("found", quest.found());
            row.put("reward", quest.reward());
            Village village = village(quest.room());
            if (village != null) row.put("objectiveLabel", village.errand());
            row.put("stage", run.placeQuests.getOrDefault(quest.id(), QuestStage.AVAILABLE).name());
            return row;
        }).toList();
    }

    private CampaignPlaces() {}
}
