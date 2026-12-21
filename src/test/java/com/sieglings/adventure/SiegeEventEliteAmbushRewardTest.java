package com.sieglings.adventure;

import com.sieglings.model.TrainerCard;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Monster Tracks ("Follow the tracks") starts an elite fight while the party
 * is still standing on an EVENT node. Claim Rewards must pay that fight as an
 * elite, matching the victory-screen XP preview.
 */
@SpringBootTest
class SiegeEventEliteAmbushRewardTest {

    @Autowired
    private SiegeService siegeService;

    @Autowired
    private SiegeContentService content;

    @Test
    void eliteAmbushOnAnEventNodePaysEliteXpAndMatchesThePreview() throws Exception {
        TrainerCard knight = SiegeStarterTestSupport.starterKnight(content);
        List<String> warband = SiegeStarterTestSupport.starterIds(
                content, knight, SiegeStarterTestSupport.freeSelectable(content).getFirst());
        String token = (String) siegeService.newRun(null, knight.getId(), warband, "STANDARD").get("token");
        SiegeRun run = siegeService.lookup(token).orElseThrow();

        SiegeNode event = new SiegeNode(9_001, 2, 0, NodeType.EVENT, "Monster Tracks");
        run.getMap().add(event);
        run.setCurrentNodeId(event.getId());

        Method start = SiegeService.class.getDeclaredMethod(
                "startNodeBattle", SiegeRun.class, SiegeNode.class, NodeType.class, boolean.class);
        start.setAccessible(true);
        start.invoke(siegeService, run, event, NodeType.ELITE, true);
        assertNotNull(run.getBattle());
        assertEquals(NodeType.ELITE, run.getBattle().getNodeType());
        assertEquals(NodeType.EVENT, run.currentNode().getType());

        for (Combatant foe : run.getBattle().getCombatants()) {
            if (foe.getSide() == Side.ENEMY) foe.setHp(0);
        }
        siegeService.endTurn(token);
        assertEquals(BattlePhase.WON, run.getBattle().getPhase());

        @SuppressWarnings("unchecked")
        Map<String, Object> battleView = (Map<String, Object>) siegeService.serialize(run).get("battle");
        @SuppressWarnings("unchecked")
        Map<String, Object> preview = (Map<String, Object>) battleView.get("xpPreview");
        assertNotNull(preview);
        assertEquals(SiegeTuning.XP_ELITE_WON, preview.get("baseXp"));

        Combatant hero = run.getParty().getFirst();
        int xpBefore = hero.getXp();
        int goldBefore = run.getGold();
        siegeService.continueRun(token, null);

        int xpGained = hero.getXp() - xpBefore;
        assertEquals(SiegeTuning.XP_ELITE_WON, xpGained,
                "an elite ambush must award elite battle XP, not a normal fight's");
        assertEquals(preview.get("baseXp"), xpGained,
                "Claim Rewards must award the XP the victory tray just announced");

        int floor = event.getRow() % SiegeContentService.SEGMENT_ROWS + 1;
        int eliteGoldFloor = 10 + floor * 2 + 10;
        assertTrue(run.getGold() - goldBefore >= eliteGoldFloor,
                "elite spoils add +10 gold on top of the floor payout");
        assertTrue(run.getPendingRewards().stream()
                        .anyMatch(o -> "RECRUIT".equals(o.kind()) || "UPGRADE".equals(o.kind())),
                "elite wins still open the spoils pick");
        assertTrue(event.isCleared());
    }
}
