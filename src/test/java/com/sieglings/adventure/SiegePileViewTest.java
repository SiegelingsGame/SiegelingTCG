package com.sieglings.adventure;

import com.sieglings.model.TrainerCard;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The battle sheet lets a player read the draw and discard piles, not just the
 * hand, so the serialized battle has to carry both as full card faces — and the
 * draw pile must not leak the order it will be drawn in.
 */
@SpringBootTest
class SiegePileViewTest {

    @Autowired
    private SiegeService siegeService;

    @Autowired
    private SiegeContentService content;

    private String startRunInBattle() {
        TrainerCard knight = SiegeStarterTestSupport.starterKnight(content);
        List<String> warband = SiegeStarterTestSupport.starterIds(
                content, knight, content.selectableSieglings().getFirst());
        String token = (String) siegeService.newRun(null, knight.getId(), warband, "STANDARD").get("token");
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        siegeService.enterNode(token, run.reachableNodeIds().stream().findFirst().orElseThrow());
        assertNotNull(run.getBattle(), "row 0 is a battle node");
        return token;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> battle(Map<String, Object> state) {
        return (Map<String, Object>) state.get("battle");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> pile(Map<String, Object> battle, String key) {
        return (List<Map<String, Object>>) battle.get(key);
    }

    /**
     * Ordinary move cards to play, pulled from hand and draw pile alike. The
     * opening hand is a random draw, and Evolution / Signature cards (gauge-locked)
     * share it, so a test that needs N plays must not bet on the shuffle. The
     * picked cards are put in hand, AP is topped up, and the foe is made too
     * sturdy to die so the battle stays open for the assertions.
     */
    private static List<SiegeCard> ordinaryPlays(SiegeBattle battle, int count, boolean freeOnly) {
        List<SiegeCard> pool = new ArrayList<>(battle.getHand());
        pool.addAll(battle.getDeck());
        List<SiegeCard> picks = pool.stream()
                .filter(c -> c.getSpec().effect() != Effect.EVOLVE && !SiegeContentService.isSignature(c.getSpec())
                        && !c.getOwnerId().startsWith(SiegeCombatEngine.KNIGHT_OWNER_PREFIX)
                        && (!freeOnly || c.getSpec().actionCost() == 0))
                .limit(count).toList();
        for (SiegeCard c : picks) {
            if (battle.getDeck().remove(c)) battle.getHand().add(c);
        }
        battle.setActionPoints(20);
        for (Combatant foe : battle.living(Side.ENEMY)) {
            foe.setMaxHp(999);
            foe.setHp(999);
        }
        return picks;
    }

    @Test
    void deckAndDiscardAreSerializedAsReadableCards() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        SiegeBattle battle = run.getBattle();

        // A starter hand can swallow the whole deck, so play a card to be sure
        // there is something in each list worth reading.
        SiegeCard played = ordinaryPlays(battle, 1, false).getFirst();
        String foe = battle.living(Side.ENEMY).getFirst().getId();
        siegeService.playCard(token, played.getInstanceId(), foe);

        Map<String, Object> b = battle(siegeService.state(token));
        List<Map<String, Object>> deck = pile(b, "deck");
        List<Map<String, Object>> discard = pile(b, "discard");
        assertNotNull(deck);
        assertEquals(b.get("deckCount"), deck.size(), "deck list matches the HUD counter");
        assertEquals(b.get("discardCount"), discard.size(), "discard list matches the HUD counter");
        assertFalse(discard.isEmpty(), "the card just played is in the discard");

        Map<String, Object> card = discard.getFirst();
        assertEquals(played.getInstanceId(), card.get("instanceId"));
        for (String field : List.of("instanceId", "name", "element", "effect",
                "value", "target", "actionCost", "description", "ownerId", "ownerName")) {
            assertNotNull(card.get(field), field + " is on a pile card face");
        }
        assertFalse(card.containsKey("playable"), "pile cards are a reference, not a play");
    }

    @Test
    @SuppressWarnings("unchecked")
    void everyCardCarriesTheArenaFaceItIsPrintedOn() {
        String token = startRunInBattle();
        Map<String, Object> b = battle(siegeService.state(token));
        List<Map<String, Object>> cards = new ArrayList<>();
        cards.addAll(pile(b, "hand"));
        cards.addAll(pile(b, "deck"));
        cards.addAll(pile(b, "discard"));
        assertFalse(cards.isEmpty());

        boolean sawSiegling = false;
        boolean sawKnight = false;
        boolean sawEvolution = false;
        boolean sawSignature = false;
        for (Map<String, Object> card : cards) {
            Map<String, Object> face = (Map<String, Object>) card.get("face");
            assertNotNull(face, card.get("name") + " has an arena face");
            String kind = String.valueOf(face.get("kind"));
            assertNotNull(face.get("cardName"), kind + " face names its card");
            assertNotNull(face.get("element"), kind + " face has an element");
            if ("SIEGLING".equals(kind)) {
                sawSiegling = true;
                assertNotNull(face.get("health"), "printed HP is on the Siegeling card");
                assertNotNull(face.get("speed"), "printed SPD is on the Siegeling card");
                assertTrue(face.get("notches") instanceof List, "notches travel with the card");
                assertEquals(card.get("ownerName"), face.get("cardName"),
                        "a move is printed on its owner's card");
                if (Boolean.TRUE.equals(card.get("signature"))) sawSignature = true;
            } else if ("KNIGHT".equals(kind)) {
                sawKnight = true;
                assertEquals(card.get("ownerName"), face.get("cardName"));
            } else if ("EVOLUTION".equals(kind)) {
                sawEvolution = true;
                assertTrue(String.valueOf(face.get("evolvesFromName")).length() > 0,
                        "an evolution card says what it evolves from");
                assertNotNull(face.get("evolveGauge"), "the gauge requirement travels with the card");
                assertTrue(String.valueOf(card.get("name")).startsWith("Evolve:"),
                        "the move name stays the evolution action");
            } else {
                throw new AssertionError("unexpected face kind " + kind);
            }
            // The wire name stays the move. The client joins it with the Siegeling.
            assertNotNull(card.get("name"));
            assertFalse(String.valueOf(card.get("name")).contains(" · "),
                    "the server does not pre-join the display name");
        }
        assertTrue(sawSiegling, "the opening battle deals Siegeling moves");
        assertTrue(sawKnight, "the knight's move is in the deck");
        assertTrue(sawEvolution || sawSignature, "each Siegeling deals an evolution card or a signature");
    }

    @Test
    void drawPileIsSortedRatherThanInDrawOrder() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        SiegeBattle battle = run.getBattle();
        // Force cards back into the draw pile so there is an order to compare.
        battle.getDeck().addAll(new ArrayList<>(battle.getHand()));
        battle.getHand().clear();
        assertFalse(battle.getDeck().isEmpty());

        List<Map<String, Object>> deck = pile(battle(siegeService.state(token)), "deck");
        List<String> wireNames = deck.stream()
                .map(c -> c.get("ownerId") + "|" + c.get("name")).toList();
        List<String> expected = new ArrayList<>(battle.getDeck().stream()
                .map(c -> c.getOwnerId() + "|" + c.getSpec().name()).toList());
        expected.sort(null);
        assertEquals(expected, wireNames, "wire order is sorted by owner then card name");
    }

    @Test
    void discardRunsMostRecentFirst() {
        String token = startRunInBattle();
        SiegeRun run = siegeService.lookup(token).orElseThrow();
        SiegeBattle battle = run.getBattle();
        String foe = battle.living(Side.ENEMY).getFirst().getId();
        List<SiegeCard> plays = ordinaryPlays(battle, 2, false);
        assertEquals(2, plays.size(), "the warband carries at least two ordinary moves");
        for (SiegeCard c : plays) siegeService.playCard(token, c.getInstanceId(), foe);

        List<Map<String, Object>> discard = pile(battle(siegeService.state(token)), "discard");
        assertEquals(run.getBattle().getDiscard().size(), discard.size());
        assertEquals(plays.get(1).getInstanceId(), discard.getFirst().get("instanceId"),
                "the most recently played card reads first");
    }
}
