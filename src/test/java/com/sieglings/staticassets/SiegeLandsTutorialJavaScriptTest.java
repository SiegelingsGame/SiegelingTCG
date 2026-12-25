package com.sieglings.staticassets;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertTrue;

class SiegeLandsTutorialJavaScriptTest {

    @Test
    void tutorialIntroducesTheLiveLandBannerRulesAndBossTransitionInOrder() throws Exception {
        String tutorial = Files.readString(Path.of("src/main/resources/static/js/siege-tutorial.js"));
        String html = Files.readString(Path.of("src/main/resources/static/adventure.html"));

        assertTrue(tutorial.contains("land: land, landHistory: [land], landSegment: 0, landSegmentRows: 9"),
                "the simulated expedition must render through the real Lands UI");
        assertTrue(tutorial.contains("background: '/img/lands/fire.webp'")
                        && tutorial.contains("effect: 'FIRE Siegelings start battles with +1 Attack.'"),
                "the tutorial Land must use the same wire shape and production art as a real run");

        // The first fight comes before the Land: a new player met seven panels about
        // places before playing a card. The Land is taught before the first choice
        // of road, which is where it starts to matter.
        int welcome = tutorial.indexOf("{ id: 'welcome'");
        int map = tutorial.indexOf("{ id: 'map'");
        int fight = tutorial.indexOf("{ id: 'targeting'");
        int open = tutorial.indexOf("{ id: 'land-open'");
        int rules = tutorial.indexOf("{ id: 'land-rules'");
        int fork = tutorial.indexOf("{ id: 'branch-1'");
        assertTrue(welcome >= 0 && welcome < map && map < fight && fight < open && open < rules && rules < fork,
                "Fight first, then the Land, then the first choice of road");

        assertTrue(tutorial.contains("target: '#mapLand'")
                        && tutorial.contains("until: function () { return !hidden('landModal'); }")
                        && tutorial.contains("target: '#landDetails .land-rule', avoid: '#landClose'")
                        && tutorial.contains("until: function () { return hidden('landModal'); }"),
                "the coach must open and close the actual Land details panel instead of describing a mockup");
        String panel = Files.readString(Path.of("src/main/resources/static/js/adventure.js"));
        assertTrue(panel.contains("Rare lands and Badlands"),
                "the Land panel the lesson opens must name both later Land categories (the Rift tip no longer does)");
        assertTrue(tutorial.contains("avoid: ['#eventScreen .location-copy', '#eventChoices button']")
                        && tutorial.contains("avoid: ['.inv-target-action', '#invParty > *']"),
                "the event tip must stay off the story, and the bag tip off the Equip buttons");
        assertTrue(tutorial.contains("['_draw', '_discard'].forEach")
                        && tutorial.contains("['_hand'].forEach"),
                "evolving swaps the cards in hand only, as SiegeContentService.upgradeHandCards does");
        assertTrue(tutorial.contains("type: 'RIFT'") && tutorial.contains("label: 'Rift'"),
                "the tutorial map must place a Rift beside the cache");
        assertTrue(tutorial.contains("label: 'Buried Cache', next: [11]")
                        && tutorial.contains("label: 'Rift', next: [12]")
                        && tutorial.contains("label: 'Deep Rift', next: [13]")
                        && tutorial.contains("label: 'Sealed Cache', next: [13]"),
                "Cache/Rift must be a Merc-Post→Ember-Forge diamond: each first pick edges to the other type");
        assertTrue(tutorial.contains("{ id: 'branch-3'")
                        && tutorial.contains("{ id: 'rift-a'")
                        && tutorial.contains("{ id: 'other-lane-3'"),
                "cache and Rift must be taught as a choose-one-then-the-other fork");
        assertTrue(tutorial.contains("/api/siege/rift/cross")
                        && tutorial.contains("Frostveil"),
                "the simulated Rift must cross through the real endpoint and show a new Land");
        assertTrue(tutorial.contains("artUrl: '/img/knights/squire-bob-full-card.png'")
                        && tutorial.contains("artUrl: k.artUrl || null"),
                "tutorial Squire Bob must carry the same knight card art a live run uses");
        assertTrue(tutorial.contains("/api/siege/rift/pass")
                        && tutorial.contains("travel past"),
                "tutorial must teach that a Rift can be passed without changing Land");
        assertTrue(assetPin(html, "/js/siege-tutorial.js") >= 27,
                "the changed tutorial bundle needs a fresh production cache pin");
        assertTrue(html.contains("id=\"riftScreen\"") && html.contains("id=\"riftCrossBtn\"")
                        && html.contains("id=\"riftPassBtn\"")
                        && html.contains("Travel past"),
                "the Rift location screen must offer step-through and travel-past");
        assertTrue(assetPin(html, "/js/adventure.js") >= 100,
                "adventure.js must be cache-bumped with the Rift pass handler");
    }

    /** The practice run ends at a boss that is really fought, not at a closing slide. */
    @Test
    void practiceEndsWithARealBossFight() throws Exception {
        String tutorial = Files.readString(Path.of("src/main/resources/static/js/siege-tutorial.js"));
        int fight = tutorial.indexOf("{ id: 'boss-fight'");
        int play = tutorial.indexOf("{ id: 'boss-play'");
        int done = tutorial.indexOf("{ id: 'done'");
        assertTrue(tutorial.contains("'The Siegelord'") && fight > 0 && fight < play && play < done,
                "the boss is played, then the tutorial closes");
        assertTrue(tutorial.substring(play, done).contains("flags.bossWon"),
                "the end must wait for the boss to fall");
        assertTrue(tutorial.contains("phase = 'LOST'"),
                "a Knight at 0 HP must lose the fight here as it does in a real run");
    }

    /**
     * Cache pins are floors, not exact numbers: every later Siege change re-cuts
     * these bundles, and an exact pin here goes red for a change that has nothing
     * to do with this lesson.
     */
    private static int assetPin(String markup, String path) {
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile(java.util.regex.Pattern.quote(path) + "\\?v=(\\d+)").matcher(markup);
        return m.find() ? Integer.parseInt(m.group(1)) : -1;
    }
}
