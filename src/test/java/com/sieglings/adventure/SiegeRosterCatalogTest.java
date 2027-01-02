package com.sieglings.adventure;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sieglings.model.SieglingCard;
import com.sieglings.service.CardDefinitionService;
import com.sieglings.service.MovesPoolService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SiegeRosterCatalogTest {

    private CardDefinitionService cardDefs;
    private MovesPoolService movesPool;
    private SiegeContentService content;

    @BeforeEach
    void setUp() throws Exception {
        cardDefs = new CardDefinitionService();
        movesPool = new MovesPoolService(new ObjectMapper(), null);
        content = new SiegeContentService();

        setField(cardDefs, "movesPoolService", movesPool);
        setField(content, "cardDefs", cardDefs);
        setField(content, "movesPool", movesPool);
    }

    @Test
    void selectableSieglingsIncludeStageOneCardsWithResolvableMoves() {
        var selectable = content.selectableSieglings();
        assertFalse(selectable.isEmpty(),
                "Expedition roster should include stage-1 Siegelings with playable moves");
        assertTrue(selectable.stream().anyMatch(s -> "blanky".equals(s.getId()) || "draco".equals(s.getId())),
                "Expected common starters such as blanky or draco in the selectable roster");
    }

    @Test
    void legacyMovesRemainResolvableAfterFullDeckBuilderCatalogLoad() {
        cardDefs.getDeckBuilderCatalog();
        assertTrue(movesPool.getMove("legacy:draco:0") != null || movesPool.getMove("legacy:blanky:0") != null,
                "Legacy manual moves should stay registered after loading every element");
    }

    @Test
    void campaignLevelsReachTheSiegeAndSurviveAMidBattleEvolution() {
        SieglingCard sundile = content.findAnySiegling("sundile").orElseThrow(), raydile = content.findAnySiegling("raydile").orElseThrow();
        SieglingGrowth growth = new SieglingGrowth(5, 4, 2, SieglingGrowth.Cheaper.ALL);
        Combatant plain = content.toPartyCombatant(sundile, 0), grown = content.toPartyCombatant(sundile, 0, growth);
        assertEquals(plain.getMaxHp() + 20, grown.getMaxHp());
        assertEquals(plain.getBaseSpeed() + 4, grown.getBaseSpeed());
        assertEquals(content.evolve(plain, raydile).getBaseSpeed() + 4, content.evolve(grown, raydile).getBaseSpeed());

        List<SiegeCard> before = content.deckCardsFor(raydile, "a"), after = content.deckCardsFor(raydile, "a", growth);
        assertEquals(before.size(), after.size());
        List<SiegeCard> learned = new ArrayList<>();
        content.addNewStageCards(raydile, "a", content.evolve(grown, raydile).getGrowth(), learned);
        boolean cheaper = false;
        for (int i = 0; i < before.size(); i++) {
            AbilitySpec b = before.get(i).getSpec(), a = after.get(i).getSpec();
            assertEquals(b.value() + (b.effect() == Effect.DAMAGE ? 2 : 0), a.value());
            assertEquals(Math.max(0, b.actionCost() - 1), a.actionCost());
            cheaper |= a.actionCost() < b.actionCost();
            assertTrue(learned.stream().anyMatch(c -> c.getSpec().equals(a)), "the evolved form's new moves are leveled too");
        }
        assertTrue(cheaper);
    }

    @Test
    void foesMatchTheTeamsAverageLevel() {
        SieglingGrowth ten = new SieglingGrowth(5, 4, 2, SieglingGrowth.Cheaper.ALL), four = new SieglingGrowth(2, 1, 1, SieglingGrowth.Cheaper.NONE);
        assertEquals(1, SieglingGrowth.foeLevel(List.of(SieglingGrowth.NONE)));
        assertEquals(1, SieglingGrowth.foeLevel(List.of()));
        assertEquals(5, SieglingGrowth.foeLevel(List.of(ten, four, SieglingGrowth.NONE)));
        assertEquals(1.0, CampaignWildSupport.foeHealth(java.util.Map.of("a", SieglingGrowth.NONE)));
        assertEquals(1.27, CampaignWildSupport.foeHealth(java.util.Map.of("a", ten)), 1e-9);
        assertEquals(1.36, CampaignWildSupport.foeDamage(java.util.Map.of("a", ten)), 1e-9);
    }

    private static void setField(Object target, String name, Object value) throws Exception {
        Field field = target.getClass().getDeclaredField(name);
        field.setAccessible(true);
        field.set(target, value);
    }
}
