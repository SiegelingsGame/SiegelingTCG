package com.sieglings.adventure;

import com.sieglings.model.SieglingCard;
import com.sieglings.model.TrainerCard;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * Warband assembly for Siege tests. Only expedition-starter knights are
 * selectable for a signed-out run, and the default starter (Squire Bob) is a
 * MARSHAL — so a legal STANDARD run needs as many starters as its muster,
 * not a hard-coded one.
 */
final class SiegeStarterTestSupport {

    private SiegeStarterTestSupport() {
    }

    /**
     * Catalog Siegelings a signed-out run may actually take. Water/Electric are
     * sold for Siegecoins (and need the card owned), so they are never legal
     * warband picks in tests that start a run as a guest.
     */
    static List<SieglingCard> freeSelectable(SiegeContentService content) {
        return content.selectableSieglings().stream()
                .filter(s -> !content.isSiegePurchaseSiegling(s))
                .toList();
    }

    static TrainerCard starterKnight(SiegeContentService content) {
        return content.selectableKnights().stream()
                .filter(k -> "squire-bob".equalsIgnoreCase(k.getId()))
                .findFirst()
                .orElseGet(() -> content.selectableKnights().getFirst());
    }

    /**
     * A full starting warband led by {@code lead}, topped up from the catalog.
     * Purchase-element Siegelings (Water/Electric) are skipped when filling: a
     * signed-out run cannot take them, so they would fail the run at Start.
     */
    static List<String> starterIds(SiegeContentService content, TrainerCard knight, SieglingCard lead) {
        List<String> ids = new ArrayList<>();
        ids.add(lead.getId());
        for (SieglingCard s : content.selectableSieglings()) {
            if (ids.size() >= content.startingPartySize(knight)) break;
            if (!ids.contains(s.getId()) && !content.isSiegePurchaseSiegling(s)) ids.add(s.getId());
        }
        return ids;
    }

    /**
     * Clears what the enemy's opening turn left on the warband. A faster enemy
     * acts before the player's first input and can roll a status: Stun refuses
     * that Siegeling's cards, Disorient sends them at another target and Burn can
     * kill a wounded unit at round end. Tests about something else start clean.
     */
    static void shakeOffOpeningTurn(SiegeRun run) {
        for (Combatant ally : run.getBattle().living(Side.PLAYER)) ally.clearStatuses();
    }

    /** Plays a card and fails with the server's reason if the play was refused. */
    static Map<String, Object> play(SiegeService service, String token, SiegeCard card, Combatant target) {
        Map<String, Object> state = service.playCard(token, card.getInstanceId(), target.getId());
        assertNull(state.get("error"), () -> card.getSpec().name() + " was refused: " + state.get("error"));
        return state;
    }

    /**
     * A full starting warband where every member satisfies {@code filter} —
     * empty when the catalog cannot supply enough of them, so callers can skip.
     */
    static List<String> starterIdsMatching(SiegeContentService content, TrainerCard knight,
                                           Predicate<SieglingCard> filter) {
        List<String> ids = content.selectableSieglings().stream()
                .filter(s -> !content.isSiegePurchaseSiegling(s))
                .filter(filter)
                .map(SieglingCard::getId)
                .distinct()
                .limit(content.startingPartySize(knight))
                .toList();
        return ids.size() == content.startingPartySize(knight) ? ids : List.of();
    }
}
