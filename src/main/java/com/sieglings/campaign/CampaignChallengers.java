package com.sieglings.campaign;

import com.sieglings.model.enums.Element;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Optional Adventure encounters. A duo shares one id, Arena board and reward. */
final class CampaignChallengers {
    record Member(String sprite, String name, String line, Element element, int x, int y) {}
    record Challenge(String id, String name, String area, List<Member> members) {
        boolean duo() { return members.size() > 1; }
        int gold() { return duo() ? 18 : 10; }
        int xp() { return duo() ? 40 : 25; }

        Map<String, Object> view(CampaignRun run) {
            return Map.of("id", id, "name", name, "cleared", run.clearedChallengers.contains(id),
                    "members", members.stream().map(m -> Map.of("sprite", m.sprite(), "name", m.name(),
                            "line", m.line(), "x", m.x(), "y", m.y())).toList());
        }
    }

    private static final List<Challenge> ALL = List.of(
            solo("orchard-keeper", "Orchard Keeper", "wildlands", Element.EARTH, 2380, 3650,
                    "Mind the seedlings. The road's wide enough for a friendly match."),
            solo("road-courier", "Road Courier", "wildlands", Element.WIND, 2605, 2630,
                    "My next delivery can wait. Let's see who's quicker."),
            solo("forge-squire", "Forge Squire", "fire", Element.FIRE, 770, 460,
                    "The forge can wait. Let's see if my guard holds."),
            solo("gale-squire", "Gale Squire", "wind", Element.WIND, 770, 460,
                    "The wind's up. That's usually when I find my best matches."),
            solo("veteran-duelist", "Veteran Duelist", "wildlands", Element.ICE, 2585, 1160,
                    "A steady hand beats a fast one. Care to test that?"),
            solo("hill-shepherd", "Hill Shepherd", "wildlands", Element.EARTH, 3195, 3230,
                    "The flock can watch. They won't tell anyone who lost."),
            new Challenge("ferrykeepers", "The Ferrykeepers", "wildlands", List.of(
                    new Member("ferry-captain", "Ferry Captain",
                            "Waiting on the tide? Show us how your team handles a current.", Element.WATER, 2040, 2240),
                    new Member("retired-ferryman", "Retired Ferryman",
                            "Retired from rowing, not from battling. We go in together.", Element.EARTH, 2090, 2265))),
            new Challenge("night-patrol", "The Night Patrol", "wildlands", List.of(
                    new Member("trail-scout", "Trail Scout",
                            "Hold up. Can you handle yourself after dark?", Element.WIND, 3110, 1960),
                    new Member("lantern-squire", "Lantern Squire",
                            "I brought the light. We'll see how we do as a team.", Element.FIRE, 3160, 1985)))
    );

    /**
     * A practice ring in each realm city, so a town always has a duel left in it: whoever keeps the ring that day, never a
     * named character. The page stands it at the plan's M corner, so its place here is not used.
     */
    private static final Map<String, String> RING_KEEPERS = Map.ofEntries(
            Map.entry("fire", "trail-scout"), Map.entry("ice", "road-courier"), Map.entry("wind", "hill-shepherd"),
            Map.entry("earth", "lantern-squire"), Map.entry("water", "retired-ferryman"), Map.entry("metal", "forge-squire"),
            Map.entry("electric", "gale-squire"), Map.entry("poison", "orchard-keeper"), Map.entry("light", "ferry-captain"),
            Map.entry("shadow", "trail-scout"), Map.entry("psychic", "road-courier"), Map.entry("undead", "lantern-squire"));
    static final String RING = "-ring";

    private static Challenge ring(String id) {
        if (id == null || !id.endsWith(RING)) return null;
        String land = id.substring(0, id.length() - RING.length()), sprite = RING_KEEPERS.get(land);
        return sprite == null ? null : ringKeeper(id, land, sprite);
    }

    private static Challenge ringKeeper(String id, String land, String sprite) {
        return new Challenge(id, "Ring Keeper", land, List.of(new Member(sprite, "Ring Keeper",
                "The practice ring is open to anyone. Friendly rules, as many rounds as you like.",
                Element.valueOf(land.toUpperCase()), 0, 0)));
    }

    /** The practice ring where Bob is, as the page reads a challenger; null outside the realm cities. */
    static Map<String, Object> ringView(CampaignRun run) {
        Challenge c = ring(run.area + RING);
        return c == null || !available(c, run) ? null : c.view(run);
    }

    private static Challenge solo(String id, String name, String area, Element element, int x, int y, String line) {
        return new Challenge(id, name, area, List.of(new Member(id, name, line, element, x, y)));
    }

    private static boolean available(Challenge c, CampaignRun run) {
        return run.interior == null && Objects.equals(c.area(), run.area) && !CampaignService.sparOpen(run);
    }

    static Challenge forId(String id) {
        return ALL.stream().filter(c -> c.id().equals(id)).findFirst().orElseGet(() -> ring(id));
    }

    static Challenge require(String id, CampaignRun run) {
        Challenge c = forId(id);
        if (c == null || !available(c, run)) throw new IllegalArgumentException("That challenger is not available here.");
        return c;
    }

    static List<Map<String, Object>> view(CampaignRun run) {
        return ALL.stream().filter(c -> available(c, run)).map(c -> c.view(run)).toList();
    }

    private CampaignChallengers() {}
}
