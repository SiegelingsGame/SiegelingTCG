package com.sieglings.adventure;

import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * The victory screen's top tray announces the XP that Claim Rewards will
 * award. The preview must match what continueRun then grants, unit for unit,
 * and must not move anyone's XP itself.
 */
class SiegeVictoryXpPreviewTest {

    @Test
    void previewMatchesTheXpClaimRewardsAwards() throws Exception {
        SiegeService service = new SiegeService();
        SiegeRun run = run();
        Combatant ally = run.getParty().getFirst();
        ally.addXp(45); // 5 short of level 2
        SiegeBattle battle = wonBattle(run, NodeType.ELITE);
        battle.creditKill(ally.getId());

        Map<String, Object> preview = preview(service, run, battle);
        assertNotNull(preview);
        assertEquals(45, ally.getXp(), "the preview must not award anything itself");
        assertEquals(SiegeTuning.XP_ELITE_WON, preview.get("baseXp"));

        Method award = SiegeService.class.getDeclaredMethod("awardBattleXpWithRecap", SiegeRun.class, SiegeBattle.class, int.class);
        award.setAccessible(true);
        award.invoke(service, run, battle, SiegeTuning.XP_ELITE_WON);
        Map<String, Object> recap = run.getLastXpRecap();

        assertEquals(recap.get("totalAwarded"), preview.get("totalAwarded"));
        List<Map<String, Object>> want = units(recap);
        List<Map<String, Object>> got = units(preview);
        assertEquals(want.size(), got.size());
        for (int i = 0; i < want.size(); i++) {
            assertEquals(want.get(i).get("id"), got.get(i).get("id"));
            assertEquals(want.get(i).get("xpGained"), got.get(i).get("xpGained"));
            assertEquals(want.get(i).get("killCount"), got.get(i).get("killCount"));
            assertEquals(want.get(i).get("levelAfter"), got.get(i).get("levelAfter"));
            assertEquals(want.get(i).get("leveledUp"), got.get(i).get("leveledUp"));
        }
        assertEquals(Boolean.TRUE, got.getFirst().get("leveledUp"));
        assertEquals(SiegeTuning.XP_ELITE_WON + SiegeTuning.XP_KILLING_BLOW, got.getFirst().get("xpGained"));
    }

    @Test
    void noPreviewBeforeTheBattleIsWon() throws Exception {
        SiegeService service = new SiegeService();
        SiegeRun run = run();
        SiegeBattle battle = wonBattle(run, NodeType.BATTLE);
        battle.setPhase(BattlePhase.LOST);
        assertNull(preview(service, run, battle));
        battle.setPhase(BattlePhase.PLAYER_INPUT);
        assertNull(preview(service, run, battle));
    }

    private static SiegeRun run() {
        SiegeRun run = new SiegeRun("xp-preview");
        run.setKnightId("squire-bob");
        run.setKnightName("Squire Bob");
        run.setKnightUnit(new Combatant("knight", "Squire Bob", Element.FIRE, Side.PLAYER, 40, 5, null, true));
        Combatant ally = new Combatant("ally-0", "Sprout", Element.EARTH, Side.PLAYER, 60, 6, null);
        ally.setPosition(0);
        run.getParty().add(ally);
        return run;
    }

    private static SiegeBattle wonBattle(SiegeRun run, NodeType type) {
        SiegeBattle battle = new SiegeBattle(type);
        battle.setPhase(BattlePhase.WON);
        battle.getCombatants().add(run.getParty().getFirst());
        battle.getCombatants().add(run.getKnightUnit());
        run.setBattle(battle);
        return battle;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> preview(SiegeService service, SiegeRun run, SiegeBattle battle) throws Exception {
        Method m = SiegeService.class.getDeclaredMethod("battleXpPreview", SiegeRun.class, SiegeBattle.class);
        m.setAccessible(true);
        return (Map<String, Object>) m.invoke(service, run, battle);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> units(Map<String, Object> m) {
        return (List<Map<String, Object>>) m.get("units");
    }
}
