package com.sieglings.campaign;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The page draws the camps, wells and sights; the server pays for them. Both must know the same ones. */
class CampaignSpotsTest {

    private static String script(String name) throws IOException {
        try (InputStream in = CampaignSpotsTest.class.getResourceAsStream("/static/js/" + name)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    /** The rows of `var NAME = [ [...], [...] ];` in a script. */
    private static List<List<String>> rows(String js, String name) {
        Matcher table = Pattern.compile("var " + name + " = \\[(.*?)\\n  \\];", Pattern.DOTALL).matcher(js);
        assertTrue(table.find(), name + " is still a plain table");
        return Pattern.compile("\\[([^\\[\\]]+)]").matcher(table.group(1)).results()
                .map(row -> List.of(row.group(1).replace("'", "").split("\\s*,\\s*"))).toList();
    }

    private static Map<String, String> lands(List<List<String>> rows) {
        Map<String, String> out = new LinkedHashMap<>();
        rows.forEach(row -> out.put(row.get(0), row.get(3)));
        return out;
    }

    @Test
    void thePageAndTheServerAgreeOnCampsAndWells() throws IOException {
        String js = script("campaign-spots.js");
        Map<String, String> camps = lands(rows(js, "CAMPS"));
        assertEquals(CampaignPlaces.ambushPoints(), camps.keySet());
        camps.forEach((id, land) -> assertEquals(CampaignPlaces.ambushLand(id), land, id));
        Map<String, String> wells = lands(rows(js, "WELLS"));
        assertEquals(CampaignPlaces.wells(), wells.keySet());
        wells.forEach((id, land) -> assertEquals(CampaignPlaces.wellLand(id), land, id));
    }

    @Test
    void thePageAndTheServerAgreeOnCavesAndHovels() throws IOException {
        String js = script("campaign-rooms.js");
        Set<String> caves = new LinkedHashSet<>();
        Pattern.compile("'?([a-z-]+)'?: \\{ x: [^}]*cave: true }").matcher(js).results().forEach(m -> caves.add(m.group(1)));
        assertEquals(CampaignPlaces.caves(), caves);
        Matcher table = Pattern.compile("const HOVELS = \\[(.*?)\\n  ];", Pattern.DOTALL).matcher(js);
        assertTrue(table.find());
        Set<String> hovels = new LinkedHashSet<>();
        Pattern.compile("\\['([a-z-]+)', '[^']+', '([a-z]+)', '(raiders|nest)'").matcher(table.group(1)).results().forEach(m -> {
            hovels.add(m.group(1));
            assertEquals(CampaignPlaces.denLand(m.group(1)), m.group(2), m.group(1));
            assertEquals(CampaignPlaces.raidersInside(m.group(1)), "raiders".equals(m.group(3)), m.group(1));
            assertEquals(CampaignPlaces.wildInside(m.group(1)), "nest".equals(m.group(3)), m.group(1));
        });
        assertEquals(CampaignPlaces.hovels(), hovels);
    }

    @Test
    void thePageAndTheServerAgreeOnSights() throws IOException {
        Set<String> wild = new LinkedHashSet<>();
        String js = script("campaign-spots.js");
        rows(js, "SIGHTS").forEach(row -> wild.add(row.get(0)));
        rows(script("campaign-wayside.js"), "WONDERS").forEach(row -> wild.add(row.get(0) + "-" + row.get(1)));
        assertEquals(CampaignPlaces.wildSights(), wild);
        Matcher city = Pattern.compile("var CITY = \\{(.*?)}").matcher(js);
        assertTrue(city.find());
        Pattern.compile("([A-Z]):").matcher(city.group(1)).results().forEach(k ->
                assertTrue(CampaignPlaces.isSight("fire", "fire-" + k.group(1).toLowerCase()), k.group(1)));
        assertFalse(CampaignPlaces.isSight("fire", "ice-t"), "a corner of another town");
    }
}
