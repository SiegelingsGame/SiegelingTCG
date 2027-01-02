package com.sieglings.campaign;

import com.sieglings.adventure.SieglingGrowth;
import com.sieglings.model.Ability;
import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.TargetType;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CampaignLevelsTest {

    @Test
    void everyLevelGivesOneHealthOrOneSpeedAndTheElementDecidesTheMix() {
        for (Element element : Element.values()) {
            for (int level = 1; level < CampaignLevels.MAX_LEVEL; level++) {
                SieglingGrowth a = CampaignLevels.growth(level, element), b = CampaignLevels.growth(level + 1, element);
                assertEquals(1, b.health() - a.health() + b.speed() - a.speed(), element + " " + level);
                assertTrue(b.health() >= a.health() && b.speed() >= a.speed(), element + " " + level);
                assertFalse(CampaignLevels.gains(level, level + 1, element).isEmpty());
            }
        }
        SieglingGrowth earth = CampaignLevels.growth(10, Element.EARTH), fire = CampaignLevels.growth(10, Element.FIRE),
                wind = CampaignLevels.growth(10, Element.WIND);
        assertEquals(List.of(8, 1, 5, 4, 4, 5),
                List.of(earth.health(), earth.speed(), fire.health(), fire.speed(), wind.health(), wind.speed()));
        assertEquals(SieglingGrowth.NONE, CampaignLevels.growth(1, Element.FIRE));
    }

    @Test
    void levelsFollowTotalXpAndStopAtTen() {
        assertEquals(1, CampaignLevels.levelFor(39));
        assertEquals(2, CampaignLevels.levelFor(40));
        for (int level = 1; level <= CampaignLevels.MAX_LEVEL; level++) {
            assertEquals(level, CampaignLevels.levelFor(CampaignLevels.xpAt(level)));
        }
        assertEquals(720, CampaignLevels.xpAt(10));
        assertEquals(10, CampaignLevels.levelFor(99999));
    }

    private static Ability move(String effect, int value, int cost, boolean passive) {
        Ability a = new Ability("M", "Deal " + value + " damage to 1 enemy", TargetType.SINGLE_ENEMY, null, 1, effect, value, passive);
        a.setRequiredEnergy(cost);
        return a;
    }

    private static SieglingCard at(int level) {
        SieglingCard card = new SieglingCard();
        card.setHealth(20);
        card.setSpeed(7);
        CampaignLevels.grow(card, CampaignLevels.growth(level, Element.FIRE), List.of(
                move(AbilityEffectKeys.DAMAGE, 4, 0, false), move(AbilityEffectKeys.DAMAGE, 5, 3, false),
                move(AbilityEffectKeys.HEAL, 2, 1, false), move(AbilityEffectKeys.DAMAGE_BOOST, 1, 0, true)));
        return card;
    }

    private static List<Integer> values(SieglingCard c) { return c.getCustomMoves().stream().map(Ability::getEffectValue).toList(); }
    private static List<Integer> costs(SieglingCard c) { return c.getCustomMoves().stream().map(Ability::getRequiredEnergy).toList(); }

    @Test
    void abilitiesGrowAtFourAndEightAndGetCheaperAtSevenAndTen() {
        assertFalse(at(3).hasCustomMoves());
        assertEquals(List.of(5, 6, 3, 1), values(at(4)));
        assertEquals("Deal 5 damage to 1 enemy", at(4).getCustomMoves().get(0).getDescription());
        assertEquals(List.of(0, 3, 1, 0), costs(at(6)));
        assertEquals(List.of(0, 2, 1, 0), costs(at(7)));
        assertEquals(List.of(6, 7, 4, 1), values(at(10)));
        assertEquals(List.of(0, 2, 0, 0), costs(at(10)));
        assertEquals(25, at(10).getHealth());
        assertEquals(11, at(10).getSpeed());
    }
}
