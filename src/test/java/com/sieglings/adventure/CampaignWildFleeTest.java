package com.sieglings.adventure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class CampaignWildFleeTest {

    @Test
    void evenSpeedsGiveHalfOdds() {
        assertEquals(50, CampaignWildSupport.fleeOdds(10, 10, 1));
    }

    @Test
    void fasterTeamsGetAwayMoreOftenAndOddsAreClamped() {
        assertTrue(CampaignWildSupport.fleeOdds(20, 10, 1) > CampaignWildSupport.fleeOdds(10, 20, 1));
        assertEquals(90, CampaignWildSupport.fleeOdds(50, 1, 1));
        assertEquals(25, CampaignWildSupport.fleeOdds(0, 50, 1));
    }

    @Test
    void everyFailedTryRaisesTheOdds() {
        assertEquals(CampaignWildSupport.fleeOdds(10, 10, 1) + 15, CampaignWildSupport.fleeOdds(10, 10, 2));
    }
}
