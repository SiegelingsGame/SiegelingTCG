package com.sieglings.campaign;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The Act 1 story tables live twice: CampaignContent (server) and js/campaign-story.js (client). Keep them equal. */
class CampaignStoryTablesTest {

    private static final Map<String, String> LAND_OF_ELEMENT = Map.of("FIRE", "fire", "EARTH", "earth", "ICE", "ice", "WIND", "wind");
    private static final Map<String, String> RIVAL_NAME = Map.of("tessa", "Tessa", "kellan", "Kellan", "milo", "Milo", "nia", "Nia");

    @Test
    void knightingsAndOuterKnightsMatchTheClientTables() throws Exception {
        String js = Files.readString(Path.of("src/main/resources/static/js/campaign-story.js"));
        Matcher row = Pattern.compile("(FIRE|EARTH|ICE|WIND): \\{ pyla: '(\\w+)', tweeg: '(\\w+)', glacia: '(\\w+)', 'ser-airek': '(\\w+)' \\}").matcher(js);
        int rows = 0;
        while (row.find()) {
            rows++;
            Map<String, String> server = CampaignContent.KNIGHTED_BY_STARTER_LAND.get(LAND_OF_ELEMENT.get(row.group(1)));
            assertEquals(RIVAL_NAME.get(row.group(2)), server.get("fire"), row.group());
            assertEquals(RIVAL_NAME.get(row.group(3)), server.get("earth"), row.group());
            assertEquals(RIVAL_NAME.get(row.group(4)), server.get("ice"), row.group());
            assertEquals(RIVAL_NAME.get(row.group(5)), server.get("wind"), row.group());
        }
        assertEquals(4, rows);
        Matcher outer = Pattern.compile("(FIRE|EARTH|ICE|WIND): \\{ element: '(\\w+)', trainer: '(\\w+)' \\}").matcher(js);
        int outers = 0;
        while (outer.find()) {
            outers++;
            String land = LAND_OF_ELEMENT.get(outer.group(1));
            assertEquals(outer.group(2), CampaignContent.OUTER_KNIGHT_ELEMENT_BY_STARTER_LAND.get(land));
            assertEquals(outer.group(3), CampaignContent.OUTER_KNIGHT_BY_STARTER_LAND.get(land));
        }
        assertEquals(4, outers);
    }

    @Test
    void theFoilIsTheRivalYourOwnKnightKnights() {
        // The foil guards their own Knight's road; your affinity Knight knights them at the ceremony.
        for (String home : LAND_OF_ELEMENT.values()) {
            String road = CampaignContent.FOIL_ROAD_BY_STARTER_LAND.get(home);
            String foil = CampaignContent.ROAD_RIVAL_SQUIRE.get(road);
            assertEquals(foil, CampaignContent.KNIGHTED_BY_STARTER_LAND.get(home).get(home), home);
            assertTrue(!road.equals(home), home);
        }
    }

    @Test
    void everyRealmShopSellsItsTownAndItsElementsCave() {
        Map<String, String> caves = Map.of("fire", "cinder-maw", "ice", "frozen-gullet", "earth", "mossroot", "wind", "whisper-hollow",
                "water", "tidewell", "metal", "ironvein", "electric", "thunderburrow", "poison", "mirefall", "light", "dawnlit");
        for (String land : "fire ice earth wind water metal electric poison shadow undead psychic light".split(" ")) {
            List<CampaignPlaces.MapStock> maps = CampaignPlaces.maps(land + "-shop");
            assertEquals(new CampaignPlaces.MapStock(land, 10), maps.get(0));
            assertEquals(caves.containsKey(land) ? List.of(new CampaignPlaces.MapStock(caves.get(land), 15)) : List.of(), maps.subList(1, maps.size()), land);
            if (caves.containsKey(land)) assertEquals(land, CampaignPlaces.denLand(caves.get(land)));
        }
        assertEquals(List.of(new CampaignPlaces.MapStock("sanctuary", 10), new CampaignPlaces.MapStock("wildlands", 25),
                new CampaignPlaces.MapStock("hollow-gaze", 15)), CampaignPlaces.maps("provisions"));
    }

    @Test
    void hamletsBrokersAndTradersSellNoMaps() {
        int silent = 0;
        for (String area : "sanctuary wildlands fire ice earth wind water metal electric poison shadow undead psychic light".split(" ")) {
            for (Map<String, Object> room : CampaignPlaces.roomsView(area)) {
                String id = (String) room.get("id");
                if (id.equals("provisions") || "shop".equals(room.get("kind"))) continue;
                assertEquals(List.of(), CampaignPlaces.maps(id), id);
                silent++;
            }
        }
        assertTrue(silent > 100, "looked at every other door");
        assertEquals(List.of(), CampaignPlaces.maps(null));
    }
}
