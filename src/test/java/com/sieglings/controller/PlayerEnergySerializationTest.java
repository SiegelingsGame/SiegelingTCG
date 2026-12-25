package com.sieglings.controller;

import com.sieglings.model.GameState;
import com.sieglings.model.Player;
import com.sieglings.model.enums.Element;
import com.sieglings.service.GameService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Locale;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The client reads each pool as "<element>Energy" and treats a missing key as zero, so an
 * element left out here is energy the rules accept but the player is never shown.
 */
@SpringBootTest
class PlayerEnergySerializationTest {

    @Autowired
    private GameController controller;

    @Autowired
    private GameService gameService;

    @Test
    void everyElementsEnergyReachesTheClient() {
        GameState state = gameService.newTutorialGame("Player").state();
        Player player = state.getPlayer();
        for (Element element : Element.values()) {
            if (element == Element.NEUTRAL) continue;
            String name = element.name().charAt(0) + element.name().substring(1).toLowerCase(Locale.ROOT);
            ReflectionTestUtils.invokeMethod(player, "set" + name + "Energy", element.ordinal() + 1);
        }
        Map<String, Object> info = ReflectionTestUtils.invokeMethod(controller, "serializePlayer", state, true, true);
        for (Element element : Element.values()) {
            if (element == Element.NEUTRAL) continue;
            String key = element.name().toLowerCase(Locale.ROOT);
            assertEquals(element.ordinal() + 1, info.get(key + "Energy"), key + " energy");
            assertTrue(info.containsKey(key + "Internal"), key + " links");
            assertTrue(info.containsKey(key + "External"), key + " wells");
        }
    }
}
