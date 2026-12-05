package com.sieglings.campaign;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

final class CampaignPlaces {
    record Stock(String itemId, int price) {}
    record Room(String id, String area, String name, String keeper, List<Stock> stock) {}
    record Quest(String id, String room, String title, String brief, String found, int reward) {}
    enum QuestStage { AVAILABLE, ACTIVE, FOUND, COMPLETE }

    private static final List<Room> ROOMS = List.of(
            new Room("provisions", "sanctuary", "Sunleaf Provisions", "Mira", List.of(
                    new Stock("vital-seed", 12), new Stock("swift-feather", 16))),
            new Room("forge", "sanctuary", "Ember & Anvil", "Smith Rowan", List.of(
                    new Stock("oak-charm", 10), new Stock("ironbark-plate", 30))),
            new Room("lodge", "sanctuary", "Scout Lodge", "Scout Iona", List.of())
    );

    private static final List<Quest> QUESTS = List.of(
            new Quest("missing-supplies", "lodge", "Missing Supplies",
                    "Recover the supply crate off the west road in the Wildlands, then bring it back to Scout Iona.",
                    "You recovered the supply crate. Return to Scout Iona at the Scout Lodge.", 24),
            new Quest("trail-beacon", "forge", "The Cold Beacon",
                    "Check the trail beacon off the north road in the Wildlands, then report back to Smith Rowan.",
                    "You checked the trail beacon. Return to Smith Rowan at Ember & Anvil.", 18)
    );

    static Room room(String id) {
        return ROOMS.stream().filter(room -> room.id().equals(id)).findFirst().orElse(null);
    }

    static Quest quest(String id) {
        return QUESTS.stream().filter(quest -> quest.id().equals(id)).findFirst().orElse(null);
    }

    static List<Map<String, Object>> roomsView() {
        return ROOMS.stream().map(room -> Map.<String, Object>of(
                "id", room.id(), "area", room.area(), "name", room.name(), "keeper", room.keeper(),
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
            row.put("stage", run.placeQuests.getOrDefault(quest.id(), QuestStage.AVAILABLE).name());
            return row;
        }).toList();
    }

    private CampaignPlaces() {}
}
