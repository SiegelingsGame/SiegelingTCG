package com.sieglings.adventure;

import com.sieglings.model.enums.Element;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A wounded foe Mends only a few times a battle, and not every time it could. */
class SiegeEnemyMendLimitTest {

    private final SiegeCombatEngine engine = new SiegeCombatEngine();

    private Combatant woundedFoe() {
        Combatant foe = new Combatant("foe-1", "Tide Husk", Element.WATER, Side.ENEMY, 40, 7, null);
        foe.getAbilities().add(new AbilitySpec("ea-strike", "Strike", Element.WATER, Effect.DAMAGE, 6,
                TargetKind.ENEMY_SINGLE, 0, "Deals 6 damage to one Siegeling."));
        foe.getAbilities().add(new AbilitySpec("ea-mend", "Mend", Element.WATER, Effect.HEAL, 8,
                TargetKind.SELF, 0, "Recovers 8 HP."));
        foe.setHp(5);
        return foe;
    }

    private AbilitySpec pick(Combatant foe, Random rng) {
        try {
            Method m = SiegeCombatEngine.class.getDeclaredMethod("pickEnemyAbility", Combatant.class, Random.class);
            m.setAccessible(true);
            return (AbilitySpec) m.invoke(engine, foe, rng);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void woundedFoeSometimesMendsAndSometimesKeepsSwinging() {
        Combatant foe = woundedFoe();
        Random rng = new Random(11);
        int mends = 0;
        for (int i = 0; i < 400; i++) {
            if (pick(foe, rng).effect() == Effect.HEAL) mends++;
        }
        assertTrue(mends > 150 && mends < 330, "mended " + mends + " of 400");
    }

    @Test
    void foeStopsMendingOnceItsBudgetIsSpent() {
        Combatant foe = woundedFoe();
        foe.setMendsUsed(SiegeTuning.ENEMY_MEND_LIMIT);
        Random rng = new Random(3);
        for (int i = 0; i < 200; i++) {
            assertEquals(Effect.DAMAGE, pick(foe, rng).effect());
        }
    }
}
