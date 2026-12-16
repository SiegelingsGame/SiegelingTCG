package com.sieglings.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.HashMap;

import static org.junit.jupiter.api.Assertions.*;

class TrainerStarterCatalogTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final TrainerCatalogService catalog = new TrainerCatalogService(mapper, null, "config", "trainers");

    @Test
    void fillsOnlyMissingRequiredStartersWithoutReplacingStoredCards() {
        ObjectNode raw = mapper.createObjectNode();
        var rows = raw.putArray("trainers");
        rows.addObject().put("id", "ser-airek").put("active", false).put("name", "My Airek");
        rows.addObject().put("id", "pyla").put("active", true).put("cardArtUrl", "/custom/fire.png");
        rows.addObject().put("id", "squire-bob").put("active", true);
        rows.addObject().put("id", "hermit").put("active", false);
        var snapshot = new TrainerCatalogService.LoadSnapshot(raw, CardOverrideStorageService.StorageBackend.FIRESTORE,
                "config/trainers", false, "tester", null);

        var hydrated = catalog.ensureStarterRoster(snapshot);
        var byId = new HashMap<String, com.fasterxml.jackson.databind.JsonNode>();
        hydrated.data().path("trainers").forEach(row -> byId.put(row.path("id").asText(), row));
        assertEquals(6, byId.size());
        assertEquals("My Airek", byId.get("ser-airek").path("name").asText());
        assertEquals("/custom/fire.png", byId.get("pyla").path("cardArtUrl").asText());
        assertTrue(byId.get("ser-airek").path("active").asBoolean());
        assertFalse(byId.get("hermit").path("active").asBoolean());
        assertEquals("Glacia", byId.get("glacia").path("name").asText());
        assertEquals(TrainerCatalogService.TWEEG_CARD_ART, byId.get("tweeg").path("cardArtUrl").asText());
        assertEquals(4, raw.path("trainers").size(), "do not mutate the live snapshot");
        assertFalse(raw.path("trainers").get(0).path("active").asBoolean());
    }
}
