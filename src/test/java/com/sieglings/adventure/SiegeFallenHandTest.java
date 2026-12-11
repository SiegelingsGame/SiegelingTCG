package com.sieglings.adventure;

import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A fallen Siegeling's cards can't be played, so the turn's draw skips them: the playtest saw them fill the hand
 * and refuse with "That card's Siegeling has fallen".
 */
class SiegeFallenHandTest {

    private final SiegeCombatEngine engine = new SiegeCombatEngine();

    private static AbilitySpec strike() {
        return new AbilitySpec("strike", "Strike", Element.FIRE, Effect.DAMAGE, 3, TargetKind.ENEMY_SINGLE, 1, "Deals 3.");
    }

    private void draw(SiegeBattle battle, int count) throws Exception {
        Method m = SiegeCombatEngine.class.getDeclaredMethod("draw", SiegeBattle.class, int.class, Random.class);
        m.setAccessible(true);
        m.invoke(engine, battle, count, new Random(5));
    }

    private SiegeBattle battleWithFallenAlly() {
        SiegeBattle battle = new SiegeBattle(NodeType.BATTLE);
        Combatant alive = new Combatant("ally-0", "Sundile", Element.FIRE, Side.PLAYER, 20, 6, null);
        Combatant fallen = new Combatant("ally-1", "Cacty", Element.EARTH, Side.PLAYER, 20, 6, null);
        fallen.setHp(0);
        battle.getCombatants().add(alive);
        battle.getCombatants().add(fallen);
        return battle;
    }

    @Test
    void drawSkipsAFallenSiegelingsCards() throws Exception {
        SiegeBattle battle = battleWithFallenAlly();
        for (int i = 0; i < 4; i++) battle.getDeck().add(new SiegeCard("dead-" + i, "ally-1", strike()));
        for (int i = 0; i < 4; i++) battle.getDeck().add(new SiegeCard("live-" + i, "ally-0", strike()));
        for (int i = 0; i < 4; i++) battle.getDeck().add(new SiegeCard("dead2-" + i, "ally-1", strike()));

        draw(battle, 6);

        assertEquals(4, battle.getHand().size(), "only the living Siegeling's four cards can be drawn");
        assertTrue(battle.getHand().stream().allMatch(c -> "ally-0".equals(c.getOwnerId())));
        assertEquals(8, battle.getDeck().size(), "the fallen Siegeling's cards stay in the deck");
    }

    @Test
    void drawReshufflesOnlyWhenTheDiscardHoldsALiveCard() throws Exception {
        SiegeBattle battle = battleWithFallenAlly();
        battle.getDeck().add(new SiegeCard("dead-0", "ally-1", strike()));
        battle.getDiscard().add(new SiegeCard("live-0", "ally-0", strike()));
        battle.getDiscard().add(new SiegeCard("knight-0", SiegeCombatEngine.KNIGHT_OWNER_PREFIX + "bob", strike()));

        draw(battle, 3);

        assertEquals(2, battle.getHand().size());
        assertTrue(battle.getHand().stream().noneMatch(c -> "ally-1".equals(c.getOwnerId())));
        assertEquals(1, battle.getDeck().size());
    }
}
