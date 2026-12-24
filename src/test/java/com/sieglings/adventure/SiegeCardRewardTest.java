package com.sieglings.adventure;

import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class SiegeCardRewardTest {

    @Autowired
    private SiegeContentService content;

    private final Random rng = new Random(42);

    private SieglingCard fireSiegling;

    @BeforeEach
    void setUp() {
        fireSiegling = SiegeStarterTestSupport.freeSelectable(content).stream()
                .filter(s -> s.getElement() == Element.FIRE)
                .findFirst()
                .orElse(null);
    }

    @Test
    void rewardMovesMatchOwnerElementOrAreNeutral() {
        if (fireSiegling == null) return;
        Set<Element> seen = new HashSet<>();
        for (int i = 0; i < 40; i++) {
            AbilitySpec spec = content.randomCardRewardFor(Element.FIRE, rng);
            seen.add(spec.element());
            assertTrue(spec.element() == Element.FIRE || spec.element() == Element.NEUTRAL,
                    "Reward move must be FIRE or neutral, got " + spec.element());
        }
        assertTrue(seen.contains(Element.FIRE) || seen.contains(Element.NEUTRAL));
    }

    @Test
    void proceduralNeutralMovesAreUniversal() {
        for (int i = 0; i < 20; i++) {
            AbilitySpec spec = content.randomCardRewardFor(Element.ICE, new Random(i));
            if (spec.element() == Element.NEUTRAL) {
                assertTrue(spec.id().startsWith("neutral-gen-") || spec.description().contains("universal"));
            }
        }
        var move = content.generateNeutralMove(new Random(7));
        assertEquals(Element.NEUTRAL, move.element());
        assertFalse(move.name().isBlank());
    }

    @Test
    void lightSweepTradesPowerAndSlowForOneAp() {
        Random lowRoll = new Random(0) {
            @Override public int nextInt(int bound) { return 0; }
            @Override public boolean nextBoolean() { return false; }
        };
        AbilitySpec sweep = content.randomCardRewardFor(Element.ICE, lowRoll);
        assertEquals(TargetKind.ALL_ENEMIES, sweep.target());
        assertEquals(5, sweep.value());
        assertEquals(1, sweep.actionCost());
        AbilitySpec hail = new AbilitySpec("ice-hailstorm", "Hailstorm", Element.ICE,
                Effect.DAMAGE, 6, TargetKind.ALL_ENEMIES, 2, "", StatusKind.SLOW, 30);
        assertEquals(List.of(sweep, hail), content.balanceRewards(Element.ICE, sweep, hail, lowRoll));

        AbilitySpec push = sweep.with("Tactical Push", 5, 2);
        assertEquals(List.of(sweep, hail), content.balanceRewards(Element.ICE, push, hail, lowRoll));
        assertEquals(List.of(hail, sweep), content.balanceRewards(Element.ICE, hail, push, lowRoll));
        AbilitySpec heavy = push.with("Heavy", 7, 2);
        assertEquals(List.of(heavy, hail), content.balanceRewards(Element.ICE, heavy, hail, lowRoll));

        // Even a generator stuck on identical rolls must leave two playable choices.
        var offers = content.balanceRewards(Element.ICE, sweep, sweep, lowRoll);
        assertEquals(Effect.HEAL, offers.getFirst().effect());
        assertEquals(sweep, offers.getLast());
    }

    @Test
    void sameLearnerOffersAlwaysHaveATradeoff() {
        for (int i = 0; i < 300; i++) {
            AbilitySpec a = content.randomCardRewardFor(Element.ICE, rng);
            AbilitySpec b = content.randomCardRewardFor(Element.ICE, rng);
            var pair = content.balanceRewards(Element.ICE, a, b, rng);
            assertFalse(SiegeContentService.coversReward(pair.getFirst(), pair.getLast()));
            assertFalse(SiegeContentService.coversReward(pair.getLast(), pair.getFirst()));
        }
    }

    @Test
    void evolvedPreviewMovesComeFromEvolvedForm() {
        SieglingCard base = SiegeStarterTestSupport.freeSelectable(content).stream()
                .filter(s -> content.evolutionOf(s.getId()).isPresent())
                .findFirst()
                .orElse(null);
        if (base == null) return;
        SieglingCard evo = content.evolutionOf(base.getId()).orElseThrow();
        Set<String> evoMoveNames = new HashSet<>();
        content.moveSpecs(evo).forEach(s -> evoMoveNames.add(s.name()));

        // Upgrading the hand both rewrites the cards and reports the previews the client morphs to.
        List<SiegeCard> hand = new ArrayList<>();
        for (AbilitySpec spec : content.moveSpecs(base)) {
            hand.add(new SiegeCard("hand-" + spec.id(), "member-1", spec));
        }
        assertFalse(hand.isEmpty());
        List<Map<String, Object>> previews = content.upgradeHandCards(evo, "member-1", hand, rng);
        assertEquals(hand.size(), previews.size(), "every owned card in hand is rewritten");
        for (SiegeCard card : hand) {
            assertTrue(evoMoveNames.contains(card.getSpec().name()),
                    "Hand card should be an evolved-form move: " + card.getSpec().name());
        }
        for (Map<String, Object> preview : previews) {
            assertTrue(evoMoveNames.contains(preview.get("name")),
                    "Preview move should be from evolved form: " + preview.get("name"));
        }
    }
}
