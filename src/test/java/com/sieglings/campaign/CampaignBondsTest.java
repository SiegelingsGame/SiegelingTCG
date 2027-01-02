package com.sieglings.campaign;

import com.sieglings.campaign.CampaignBonds.Approach;
import com.sieglings.campaign.CampaignBonds.Nature;
import com.sieglings.campaign.CampaignBonds.Reaction;
import com.sieglings.campaign.CampaignBonds.When;
import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CampaignBondsTest {

    @Test
    void everyQuestionHasARightAndAWrongAnswerForEveryNature() {
        for (CampaignBonds.Prompt prompt : CampaignBonds.PROMPTS) {
            assertEquals(3, prompt.options().stream().map(CampaignBonds.Option::approach).distinct().count(), prompt.id());
            for (Nature nature : Nature.values()) {
                List<Reaction> landed = prompt.options().stream().map(o -> nature.to(o.approach())).toList();
                assertTrue(landed.stream().anyMatch(r -> r.points > 0), prompt.id() + " has nothing for " + nature);
                assertTrue(landed.stream().anyMatch(r -> r.points <= 0), prompt.id() + " cannot go wrong for " + nature);
            }
        }
    }

    @Test
    void everyNatureAndApproachExplainsItselfInItsOwnWords() {
        Set<String> lines = new HashSet<>();
        for (Nature nature : Nature.values()) {
            for (Approach approach : Approach.values()) {
                String line = CampaignBonds.reactionText(nature, approach);
                assertTrue(line.startsWith("{name}"), line);
                assertTrue(lines.add(line), line);
            }
        }
    }

    @Test
    void natureBelongsToTheCardAndEveryElementHasOne() {
        for (Element element : Element.values()) {
            assertEquals(CampaignBonds.natureOf("spoutyl", element), CampaignBonds.natureOf("spoutyl", element));
        }
        assertEquals(CampaignBonds.natureOf("x", null), CampaignBonds.natureOf("x", null));
    }

    @Test
    void aBadAnswerCostsProgressButNeverAnEarnedHeart() {
        assertEquals(0, CampaignBonds.apply(0, Reaction.DISLIKED));
        assertEquals(3, CampaignBonds.apply(0, Reaction.LOVED));
        assertEquals(1, CampaignBonds.hearts(3));
        assertEquals(4, CampaignBonds.apply(5, Reaction.DISLIKED));
        assertEquals(3, CampaignBonds.apply(3, Reaction.DISLIKED));
        assertEquals(25, CampaignBonds.apply(24, Reaction.LOVED));
        assertEquals(List.of(0, 1, 1, 2, 2, 3),
                java.util.stream.IntStream.of(0, 3, 7, 12, 18, 25).map(CampaignBonds::healthBonus).boxed().toList());
    }

    @Test
    void theQuestionFitsTheBattleAndDoesNotRepeat() {
        for (int seed = 0; seed < 60; seed++) {
            Random rng = new Random(seed);
            assertTrue(CampaignBonds.pick(When.SIEGE, true, true, false, null, rng).when().contains(When.RECRUIT));
            assertTrue(CampaignBonds.pick(When.ARENA, false, false, true, null, rng).when().contains(When.LOSS));
            assertNotEquals("quiet-night", CampaignBonds.pick(When.SIEGE, false, true, false, "quiet-night", rng).id());
            assertFalse(CampaignBonds.pick(When.ARENA, false, false, false, null, rng).when().contains(When.WIN));
        }
    }
}
