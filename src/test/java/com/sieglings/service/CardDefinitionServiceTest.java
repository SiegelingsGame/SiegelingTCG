package com.sieglings.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sieglings.model.Card;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.SpellCard;
import com.sieglings.model.TrapCard;
import com.sieglings.model.enums.Rarity;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.TargetType;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertIterableEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CardDefinitionServiceTest {

    private final CardDefinitionService cardDefinitions = new CardDefinitionService();

    @Test
    void deckOptionsLeadWithTheMainFourElements() {
        List<CardDefinitionService.DeckOption> options = cardDefinitions.getDeckOptions();
        List<Element> leadingSingletons = options.stream()
                .filter(option -> option.elements().size() == 1)
                .map(option -> option.elements().get(0))
                .distinct()
                .toList();

        assertEquals(
                List.of(Element.FIRE, Element.ICE, Element.EARTH, Element.WIND),
                leadingSingletons.subList(0, 4),
                "Fire, Ice, Earth, and Wind singleton decks must lead the list."
        );
        assertTrue(
                options.stream().limit(4).allMatch(option -> option.elements().size() == 1
                        && PlayerProgressionService.FREE_DECK_ELEMENTS.contains(option.elements().get(0))),
                "The first four options should be the free main-four singletons, not mixed Fire decks."
        );
        List<Element> leadingElements = options.stream()
                .map(option -> option.elements().get(0))
                .distinct()
                .toList();
        assertIterableEquals(
                LiveElementCatalogService.DEFAULT_GAMEPLAY_ELEMENT_ORDER.stream()
                        .filter(leadingElements::contains)
                        .toList(),
                leadingElements,
                "Deck order follows the canonical roster order among leading elements."
        );
    }

    @Test
    void everyPresetDeckUsesBalancedPresetComposition() {
        Map<String, SieglingCard> sieglingsById = cardDefinitions.getDeckBuilderCatalog().stream()
                .filter(SieglingCard.class::isInstance)
                .map(SieglingCard.class::cast)
                .collect(Collectors.toMap(Card::getId, card -> card, (left, right) -> left, LinkedHashMap::new));
        Map<String, Set<String>> lineIdsByRoot = buildLineIdsByRoot(sieglingsById);

        for (CardDefinitionService.DeckOption option : cardDefinitions.getDeckOptions()) {
            List<Card> deck = cardDefinitions.buildDeckById(option.id());
            Map<String, Long> countsById = deck.stream()
                    .collect(Collectors.groupingBy(Card::getId, LinkedHashMap::new, Collectors.counting()));

            assertEquals(40, deck.size(), option.name() + " should contain exactly 40 cards.");
            assertEquals(20, deck.stream().filter(SieglingCard.class::isInstance).count(),
                    option.name() + " should contain exactly 20 Siegelings.");
            assertEquals(10, deck.stream().filter(SpellCard.class::isInstance).count(),
                    option.name() + " should contain exactly 10 spells.");
            assertEquals(10, deck.stream().filter(TrapCard.class::isInstance).count(),
                    option.name() + " should contain exactly 10 traps.");

            countsById.forEach((cardId, count) ->
                    assertTrue(count <= cardDefinitions.getDeckBuilderMaxCopies(),
                            option.name() + " should not include more than 3 copies of " + cardId + "."));

            Map<String, Long> sieglingCounts = deck.stream()
                    .filter(SieglingCard.class::isInstance)
                    .map(SieglingCard.class::cast)
                    .collect(Collectors.groupingBy(card -> resolveLineRoot(card, sieglingsById), Collectors.counting()));

            for (Map.Entry<String, Long> entry : sieglingCounts.entrySet()) {
                Set<String> expectedLineIds = lineIdsByRoot.get(entry.getKey());
                List<String> missingIds = expectedLineIds.stream()
                        .filter(cardId -> !countsById.containsKey(cardId))
                        .sorted()
                        .toList();
                assertTrue(missingIds.isEmpty(),
                        option.name() + " should include the full evolution tree for line " + entry.getKey()
                                + " but is missing " + missingIds + ".");
            }
        }
    }

    @Test
    void inactivePresetDecksAreHiddenAndDefaultFallsBackToFirstActiveDeck() {
        CardDefinitionService service = serviceWithPresetDecks(List.of(
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "deck_fire_earth",
                        "Ashen Roots",
                        "Disabled default deck.",
                        List.of(Element.FIRE, Element.EARTH),
                        "trainer05",
                        false,
                        List.of()
                ),
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "custom_active",
                        "Active Custom",
                        "Shown in game options.",
                        List.of(Element.WATER),
                        "trainer04",
                        true,
                        List.of()
                )
        ));

        List<CardDefinitionService.DeckOption> deckOptions = service.getDeckOptions();

        assertEquals(List.of("custom_active"), deckOptions.stream().map(CardDefinitionService.DeckOption::id).toList());
        assertEquals("custom_active", service.getDefaultDeckOption().orElseThrow().id());
    }

    @Test
    void explicitPresetDeckCardListsBuildExactDeckContents() {
        List<String> seedIds = cardDefinitions.getDeckBuilderCatalog().stream()
                .limit(10)
                .map(Card::getId)
                .toList();
        List<String> explicitDeck = new ArrayList<>();
        for (String cardId : seedIds) {
            explicitDeck.add(cardId);
            explicitDeck.add(cardId);
            explicitDeck.add(cardId);
        }

        CardDefinitionService service = serviceWithPresetDecks(List.of(
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "exact_list",
                        "Exact List",
                        "Uses explicit cards.",
                        List.of(Element.EARTH),
                        "trainer05",
                        true,
                        explicitDeck
                )
        ));

        List<Card> builtDeck = service.buildDeckById("exact_list");

        assertEquals(30, builtDeck.size());
        assertIterableEquals(explicitDeck, builtDeck.stream().map(Card::getId).toList());

        List<Map<String, Object>> counts = service.deckCardCounts("exact_list");
        assertEquals(10, counts.size());
        assertTrue(counts.stream().allMatch(row -> ((Number) row.get("count")).intValue() == 3));
    }

    @Test
    void deckBuilderCatalogIsMemoizedAndCopiedForCallers() {
        List<String> seedIds = cardDefinitions.getDeckBuilderCatalog().stream()
                .map(Card::getId)
                .limit(10)
                .toList();
        List<String> explicitDeck = new ArrayList<>();
        for (String cardId : seedIds) {
            explicitDeck.add(cardId);
            explicitDeck.add(cardId);
            explicitDeck.add(cardId);
        }
        // Mirror production: live preset decks author an explicit cardIds list.
        // Counting those must not rebuild the catalog per id the way the old
        // findCardDefinition → getDeckBuilderCatalog path did (~9s warm).
        CardDefinitionService service = serviceWithPresetDecks(List.of(
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "perf_a", "Perf A", "Explicit.", List.of(Element.FIRE), "trainer05", true, explicitDeck),
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "perf_b", "Perf B", "Explicit.", List.of(Element.ICE), "trainer05", true, explicitDeck),
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "perf_c", "Perf C", "Explicit.", List.of(Element.EARTH), "trainer05", true, explicitDeck),
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "perf_d", "Perf D", "Explicit.", List.of(Element.WIND), "trainer05", true, explicitDeck),
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "perf_e", "Perf E", "Explicit.", List.of(Element.WATER), "trainer05", true, explicitDeck),
                new PresetDeckCatalogService.PresetDeckDefinition(
                        "perf_f", "Perf F", "Explicit.", List.of(Element.ELECTRIC), "trainer05", true, explicitDeck)
        ));

        List<Card> first = service.getDeckBuilderCatalog();
        assertTrue(first.size() > 50, "Catalog should include the live roster.");

        Card firstCard = first.get(0);
        String originalName = firstCard.getName();
        firstCard.setName("CORRUPTED-MEMO-PROBE");

        List<Card> second = service.getDeckBuilderCatalog();
        assertEquals(first.size(), second.size());
        assertEquals(originalName, second.get(0).getName(),
                "getDeckBuilderCatalog must return defensive copies from the memo.");

        long started = System.nanoTime();
        for (int i = 0; i < 200; i++) {
            for (CardDefinitionService.DeckOption option : service.getDeckOptions()) {
                List<Map<String, Object>> counts = service.deckCardCounts(option.id());
                assertEquals(10, counts.size(), option.id() + " should summarize the explicit list.");
            }
        }
        long elapsedMs = (System.nanoTime() - started) / 1_000_000L;
        System.out.println("deckCardCounts_200_passes_ms=" + elapsedMs
                + " decks=" + service.getDeckOptions().size()
                + " catalog=" + second.size());
        assertTrue(elapsedMs < 500L,
                "Repeated deckCardCounts over authored cardIds should finish in under 500ms, took "
                        + elapsedMs + "ms");
    }

    @Test
    void liveElementRosterHidesDecksAndCatalogEntriesForInactiveElements() {
        CardDefinitionService service = serviceWithLiveElements(Set.of(Element.FIRE, Element.EARTH, Element.WATER, Element.WIND));
        assertTrue(service.getDeckOptions().stream().noneMatch(deck -> deck.id().equals("deck_ice")));
        assertTrue(service.getActiveLiveElementNames().containsAll(List.of("FIRE", "WATER")));
        assertTrue(service.getActiveLiveElementNames().stream().noneMatch(name -> name.equals("ICE")));
        assertTrue(service.getDeckBuilderCatalog().stream().noneMatch(card -> card.getElement() == Element.ICE));
    }

    @Test
    void inactiveTrainerDefinitionsAreHiddenFromTrainerOptionsButStillResolvableById() {
        CardDefinitionService service = serviceWithTrainerDefinitions(List.of(
                new TrainerCatalogService.TrainerDefinition(
                        "trainer_active",
                        "Active Marshal",
                        Element.FIRE,
                        Rarity.RARE,
                        "SiegeKnight",
                        true,
                        false,
                        new ManualSieglingCatalog.ManualAbilityDefinition(
                                "Battle Orders",
                                "All Fire allies gain +1 attack damage",
                                TargetType.PASSIVE,
                                null,
                                null,
                                0,
                                "damage_boost",
                                1,
                                true,
                                null,
                                0,
                                null
                        ),
                        new ManualSieglingCatalog.ManualAbilityDefinition(
                                "Flare Call",
                                "Deal 3 damage to 1 enemy",
                                TargetType.SINGLE_ENEMY,
                                null,
                                null,
                                1,
                                "damage",
                                3,
                                false,
                                Element.FIRE,
                                1,
                                null
                        )
                ),
                new TrainerCatalogService.TrainerDefinition(
                        "trainer_inactive",
                        "Retired Marshal",
                        Element.WATER,
                        Rarity.RARE,
                        "SiegeKnight",
                        false,
                        false,
                        new ManualSieglingCatalog.ManualAbilityDefinition(
                                "Old Guard",
                                "All Water allies gain +1 max Health",
                                TargetType.PASSIVE,
                                null,
                                null,
                                0,
                                "health_boost",
                                1,
                                true,
                                null,
                                0,
                                null
                        ),
                        new ManualSieglingCatalog.ManualAbilityDefinition(
                                "Tidal Seal",
                                "Freeze 1 enemy",
                                TargetType.SINGLE_ENEMY,
                                null,
                                null,
                                1,
                                "freeze",
                                1,
                                false,
                                Element.WATER,
                                1,
                                null
                        )
                )
        ));

        List<String> trainerOptionIds = service.getTrainerOptions().stream().map(Card::getId).toList();
        assertEquals(List.of("trainer_active", "squire-bob", "pyla", "ser-airek"), trainerOptionIds);
        assertEquals("Retired Marshal", service.getTrainerById("trainer_inactive").getName());
        assertEquals(true, service.hasTrainer("trainer_inactive"));
        assertEquals(false, service.isTrainerActive("trainer_inactive"));
    }

    @Test
    void trainerEnergyMoveKeepsItsChosenPoolAndApSeparateFromCost() {
        var surge = new ManualSieglingCatalog.ManualAbilityDefinition(
                "Surge", "", TargetType.ALL_ALLIES, Element.WATER, null, 0,
                "energy_boost", 2, "SCALE", 4, false, Element.FIRE, 1, null);
        var service = serviceWithTrainerDefinitions(List.of(new TrainerCatalogService.TrainerDefinition(
                "surge", "Surge", Element.FIRE, Rarity.RARE, "SiegeKnight", true, false, null, surge)));
        var move = service.getTrainerById("surge").getActiveAbility();
        assertEquals(Element.WATER, move.getTargetElement());
        assertEquals(2, move.getEffectValue());
        assertEquals(4, move.getEffectValueMax());
        assertEquals("SCALE", move.getEffectValueMode());
        assertEquals(1, move.getRequiredEnergy());
    }

    @Test
    void trainerArtCropKeepsDashboardPercentageOffsetsInGameCatalog() {
        CardDefinitionService service = serviceWithTrainerDefinitions(List.of(
                new TrainerCatalogService.TrainerDefinition(
                        "isaac-tesla",
                        "Isaac Tesla",
                        Element.ELECTRIC,
                        Rarity.COMMON,
                        "Raider",
                        true,
                        false,
                        null,
                        null,
                        "https://example.test/isaac-tesla.png",
                        "OVERLAY",
                        -12.0,
                        8.0,
                        4.5,
                        -7.25,
                        1.43,
                        0.0,
                        false,
                        false,
                        null
                )
        ));

        var trainer = service.getTrainerById("isaac-tesla");

        assertEquals(4.5, trainer.getCardArtOffsetXPct());
        assertEquals(-7.25, trainer.getCardArtOffsetYPct());
        assertEquals(1.43, trainer.getCardArtScale());
        assertEquals("OVERLAY", trainer.getCardArtMode());
    }

    @Test
    void trainerOverlayTemplateReachesGameCatalogAndUnknownValuesFallBackToClassic() {
        CardDefinitionService service = serviceWithTrainerDefinitions(List.of(
                new TrainerCatalogService.TrainerDefinition(
                        "corner-knight", "Corner Knight", Element.FIRE, Rarity.RARE, "Raider",
                        true, false, null, null,
                        "https://example.test/corner-knight.png", "OVERLAY",
                        null, null, null, null, null, null,
                        false, false, null,
                        "CORNER_CREST"
                )
        ));

        var trainer = service.getTrainerById("corner-knight");
        assertEquals("CORNER_CREST", trainer.getCardTemplate());
        assertEquals("CORNER_CREST", trainer.copy().getCardTemplate());

        assertEquals("CORNER_CREST", TrainerCatalogService.normalizeCardTemplate(" corner_crest "));
        assertNull(TrainerCatalogService.normalizeCardTemplate("CLASSIC"));
        assertNull(TrainerCatalogService.normalizeCardTemplate(null));
    }

    @Test
    void customDeckResolvesEditorCopySuffixesOnCardIds() {
        List<String> seedIds = cardDefinitions.getDeckBuilderCatalog().stream()
                .map(Card::getId)
                .filter(id -> !"trap03".equals(id))
                .limit(9)
                .toList();
        assertEquals(9, seedIds.size(), "Need 9 catalog cards other than trap03 for a 30-card deck.");

        List<String> deck = new ArrayList<>();
        for (String id : seedIds) {
            deck.add(id);
            deck.add(id);
            deck.add(id);
        }
        deck.add("trap03");
        deck.add("trap03-copy");
        deck.add("trap03-copy-copy");

        List<Card> built = cardDefinitions.buildCustomDeck(deck);
        assertEquals(30, built.size());
        assertEquals(3, built.stream().filter(c -> "trap03".equals(c.getId())).count());
    }

    @Test
    void customDeckRejectsUnknownIdsAfterCopySuffixStripping() {
        List<String> seedIds = cardDefinitions.getDeckBuilderCatalog().stream()
                .map(Card::getId)
                .limit(10)
                .toList();
        List<String> deck = new ArrayList<>();
        for (String cardId : seedIds) {
            deck.add(cardId);
            deck.add(cardId);
            deck.add(cardId);
        }
        deck.set(deck.size() - 1, "not-a-real-card-copy");

        assertThrows(IllegalArgumentException.class, () -> cardDefinitions.buildCustomDeck(deck));
    }

    private Map<String, Set<String>> buildLineIdsByRoot(Map<String, SieglingCard> sieglingsById) {
        Map<String, List<SieglingCard>> byRoot = new HashMap<>();
        for (SieglingCard card : sieglingsById.values()) {
            byRoot.computeIfAbsent(resolveLineRoot(card, sieglingsById), ignored -> new ArrayList<>()).add(card);
        }

        return byRoot.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        entry -> entry.getValue().stream()
                                .sorted(Comparator.comparing(Card::getId))
                                .map(Card::getId)
                                .collect(Collectors.toCollection(java.util.LinkedHashSet::new))
                ));
    }

    @Test
    void poisonAndLightSieglingsReachTheCatalogWhenTheirElementIsLive() throws Exception {
        // The per-element roster loader once stopped at Psychic, so dashboard-authored
        // Poison and Light Siegelings never reached the binder or deck builder even
        // with both elements switched on.
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode file;
        try (var in = getClass().getClassLoader().getResourceAsStream(ManualSieglingCatalog.RESOURCE_PATH)) {
            file = (ObjectNode) mapper.readTree(in);
        }
        ArrayNode cards = (ArrayNode) file.get("cards");
        ObjectNode draco = null;
        for (JsonNode card : cards) {
            if ("draco".equals(card.path("id").asText())) draco = (ObjectNode) card;
        }
        assertTrue(draco != null, "fixture expects the classpath Draco override");
        for (Element element : List.of(Element.POISON, Element.LIGHT)) {
            ObjectNode extra = draco.deepCopy();
            String id = "test-" + element.name().toLowerCase();
            extra.put("id", id);
            extra.put("name", "Test " + element.name());
            extra.put("element", element.name());
            for (JsonNode notch : extra.withArray("notches")) ((ObjectNode) notch).put("element", element.name());
            for (JsonNode ability : extra.withArray("abilities")) ((ObjectNode) ability).putNull("requiredElement");
            cards.add(extra);
        }

        CardOverrideStorageService storage = new CardOverrideStorageService(
                mapper, false, "", "", "(default)", "appConfig", "cardOverrides") {
            @Override
            public LoadSnapshot loadSnapshot() {
                return new LoadSnapshot(file, StorageBackend.values()[0], null, false, null, null);
            }
        };
        storage.registerInstance();
        try {
            Set<Element> live = new LinkedHashSet<>(LiveElementCatalogService.DEFAULT_GAMEPLAY_ELEMENT_ORDER);
            Set<String> ids = serviceWithLiveElements(live).getDeckBuilderCatalog().stream()
                    .map(Card::getId)
                    .collect(Collectors.toSet());
            assertTrue(ids.contains("test-poison"), "Poison Siegeling missing from catalog");
            assertTrue(ids.contains("test-light"), "Light Siegeling missing from catalog");
        } finally {
            storage.cleanup();
        }
    }

    @Test
    void iternityAndCosmosisKeepTheDashboardNotchElements() {
        SieglingCard iternity = cardDefinitions.getDeckBuilderCatalog().stream()
                .filter(card -> "iternity".equals(card.getId()))
                .map(SieglingCard.class::cast)
                .findFirst()
                .orElseThrow();
        SieglingCard cosmosis = cardDefinitions.getDeckBuilderCatalog().stream()
                .filter(card -> "cosmicoracle".equals(card.getId()))
                .map(SieglingCard.class::cast)
                .findFirst()
                .orElseThrow();
        assertEquals(List.of("PSYCHIC", "LIGHT", "UNDEAD", "SHADOW", "SHADOW", "UNDEAD", "LIGHT", "PSYCHIC"),
                iternity.getNotches().stream().map(notch -> notch.element().name()).toList());
        assertEquals(List.of("ELECTRIC", "EARTH", "METAL", "WIND", "FIRE", "POISON", "ICE", "WATER"),
                cosmosis.getNotches().stream().map(notch -> notch.element().name()).toList());
    }

    @Test
    void neutralSieglingsReachTheCatalogWhateverElementsAreLive() throws Exception {
        // Neutral is not a gameplay element, so the roster loader skipped it and
        // dashboard-authored Neutral Siegelings (e.g. Cosmosis) never reached the
        // binder or deck builder. Like Neutral spells, they are always live.
        ObjectMapper mapper = new ObjectMapper();
        ObjectNode file;
        try (var in = getClass().getClassLoader().getResourceAsStream(ManualSieglingCatalog.RESOURCE_PATH)) {
            file = (ObjectNode) mapper.readTree(in);
        }
        ArrayNode cards = (ArrayNode) file.get("cards");
        ObjectNode draco = null;
        for (JsonNode card : cards) {
            if ("draco".equals(card.path("id").asText())) draco = (ObjectNode) card;
        }
        assertTrue(draco != null, "fixture expects the classpath Draco override");
        ObjectNode neutral = draco.deepCopy();
        neutral.put("id", "test-neutral");
        neutral.put("name", "Test Neutral");
        neutral.put("element", Element.NEUTRAL.name());
        neutral.putNull("evolvesFromId");
        neutral.putNull("evolvesToId");
        for (JsonNode ability : neutral.withArray("abilities")) ((ObjectNode) ability).putNull("requiredElement");
        cards.add(neutral);

        CardOverrideStorageService storage = new CardOverrideStorageService(
                mapper, false, "", "", "(default)", "appConfig", "cardOverrides") {
            @Override
            public LoadSnapshot loadSnapshot() {
                return new LoadSnapshot(file, StorageBackend.values()[0], null, false, null, null);
            }
        };
        storage.registerInstance();
        try {
            Card found = serviceWithLiveElements(Set.of(Element.FIRE)).getDeckBuilderCatalog().stream()
                    .filter(card -> "test-neutral".equals(card.getId()))
                    .findFirst()
                    .orElse(null);
            assertTrue(found != null, "Neutral Siegeling missing from catalog");
            assertEquals(Element.NEUTRAL, found.getElement());
        } finally {
            storage.cleanup();
        }
    }

    private String resolveLineRoot(SieglingCard card, Map<String, SieglingCard> sieglingsById) {
        SieglingCard current = card;
        while (current.getEvolvesFromId() != null && sieglingsById.containsKey(current.getEvolvesFromId())) {
            current = sieglingsById.get(current.getEvolvesFromId());
        }
        return current.getId();
    }

    private CardDefinitionService serviceWithPresetDecks(List<PresetDeckCatalogService.PresetDeckDefinition> definitions) {
        CardDefinitionService service = new CardDefinitionService();
        PresetDeckCatalogService presetDeckCatalogService = new PresetDeckCatalogService(
                new ObjectMapper(),
                new CardOverrideStorageService(new ObjectMapper(), false, "", "", "(default)", "appConfig", "cardOverrides"),
                "appConfig",
                "presetDecks"
        ) {
            @Override
            public List<PresetDeckDefinition> loadDefinitionsForGame() {
                return definitions;
            }
        };

        try {
            Field field = CardDefinitionService.class.getDeclaredField("presetDeckCatalogService");
            field.setAccessible(true);
            field.set(service, presetDeckCatalogService);
            return service;
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException("Unable to inject preset deck catalog service for test setup.", ex);
        }
    }

    private CardDefinitionService serviceWithLiveElements(Set<Element> active) {
        CardDefinitionService service = new CardDefinitionService();
        CardOverrideStorageService storage = new CardOverrideStorageService(
                new ObjectMapper(),
                false,
                "",
                "",
                "(default)",
                "appConfig",
                "cardOverrides"
        );
        LiveElementCatalogService liveCatalog = new LiveElementCatalogService(
                new ObjectMapper(),
                storage,
                "appConfig",
                "liveElements"
        ) {
            @Override
            public Set<Element> loadActiveElementsForGame() {
                return new LinkedHashSet<>(active);
            }
        };
        try {
            Field field = CardDefinitionService.class.getDeclaredField("liveElementCatalogService");
            field.setAccessible(true);
            field.set(service, liveCatalog);
            return service;
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException("Unable to inject live element catalog for test setup.", ex);
        }
    }

    private CardDefinitionService serviceWithTrainerDefinitions(List<TrainerCatalogService.TrainerDefinition> definitions) {
        CardDefinitionService service = new CardDefinitionService();
        TrainerCatalogService trainerCatalogService = new TrainerCatalogService(
                new ObjectMapper(),
                new CardOverrideStorageService(new ObjectMapper(), false, "", "", "(default)", "appConfig", "cardOverrides"),
                "appConfig",
                "trainerCards"
        ) {
            @Override
            public List<TrainerDefinition> loadDefinitionsForGame() {
                return definitions;
            }
        };

        try {
            Field field = CardDefinitionService.class.getDeclaredField("trainerCatalogService");
            field.setAccessible(true);
            field.set(service, trainerCatalogService);
            return service;
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException("Unable to inject trainer catalog service for test setup.", ex);
        }
    }
}
