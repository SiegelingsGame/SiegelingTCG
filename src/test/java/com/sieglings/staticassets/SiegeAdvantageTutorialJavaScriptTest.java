package com.sieglings.staticassets;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertTrue;

class SiegeAdvantageTutorialJavaScriptTest {

    private static final Path ADVENTURE_JS = Path.of("src/main/resources/static/js/adventure.js");
    private static final Path TUTORIAL_JS = Path.of("src/main/resources/static/js/siege-tutorial.js");
    private static final Path ADVENTURE_HTML = Path.of("src/main/resources/static/adventure.html");

    @Test
    void everySieglingCardSheetExplainsItsAdvantageRider() throws IOException {
        String source = Files.readString(ADVENTURE_JS);

        for (String element : new String[] {
                "FIRE", "EARTH", "WIND", "WATER", "ICE",
                "ELECTRIC", "METAL", "SHADOW", "UNDEAD", "PSYCHIC"
        }) {
            assertTrue(source.contains(element + ": ["), element + " needs friendly and hostile Advantage copy.");
        }
        assertTrue(source.contains("function advantageRiderText(spec)"));
        assertTrue(source.contains("um-card-advantage"), "The shared unit modal must render the rider for every card surface.");
    }

    @Test
    void tutorialBuildsAndAdvancesTheAdvantageQueueAndAppliesSearDamage() throws IOException {
        String source = Files.readString(TUTORIAL_JS);

        assertTrue(source.contains("rebuildAdvantage(false);"), "The first battle must start with the fastest holder.");
        assertTrue(source.contains("advanceAdvantage(events, 'PLAYER');"));
        assertTrue(source.contains("advanceAdvantage(events, 'ENEMY');"));
        assertTrue(source.contains("holder.side !== completedSide"),
                "A holder must keep the token until its own team finishes a turn.");
        assertTrue(source.contains("damage(target, 2, events, owner.id, c.element, BURN_FX);"),
                "Fire's tutorial rider must deal its additional two damage, and burn it on the card "
                        + "the attack already struck rather than flying a second projectile.");
        assertTrue(source.contains("var BURN_FX = { visual: 'burn' };"),
                "The burn presentation flag must stay in step with SiegeCombatEngine.advantageDamage.");
        assertTrue(source.contains("triggerAdvantage(owner, c, marks, events);"),
                "Damage cards must resolve their Advantage rider after their base hit.");
    }

    @Test
    void anAdvantagedShadePrintsItsRiderInsideItsIntentWindow() throws IOException {
        String adventure = Files.readString(ADVENTURE_JS);
        String tutorial = Files.readString(TUTORIAL_JS);

        // The plate derives the rider from the telegraphed intent when the state
        // does not spell it out, so a shade holding Advantage never shows a bare
        // intent while its card sheet explains a rider.
        assertTrue(adventure.contains("u.advantaged || u.id === b.advantageHolderId"),
                "The plate must treat the Advantage holder as advantaged.");
        assertTrue(adventure.contains("(u.advantageText || advantageRiderText(u.intent))"),
                "The plate must fall back to the shared rider table for a shade's intent.");
        assertTrue(adventure.contains("advantageRiderText: function (spec)"),
                "The rider wording must be shared with the tutorial sim, not copied.");

        // The tutorial's shades telegraph element and target, which is what the
        // rider text is derived from, and they resolve every element's rider.
        assertTrue(tutorial.contains("element: ability.element || f.element, target: 'ENEMY_SINGLE',"),
                "Tutorial intents must carry the element and target their rider reads.");
        assertTrue(tutorial.contains("u.advantageText = u.advantaged && u.intent ? riderTextFor(u.intent) : null;"),
                "An advantaged tutorial shade must publish its rider text.");
        for (String element : new String[] {
                "FIRE", "EARTH", "WIND", "WATER", "ICE",
                "ELECTRIC", "METAL", "SHADOW", "UNDEAD", "PSYCHIC"
        }) {
            assertTrue(tutorial.contains("case '" + element + "':"),
                    element + " needs a resolved Advantage rider in the tutorial sim.");
        }
    }

    @Test
    void aBattleStepWaitsForItsOwnProjectileBeforeTheNextTipOpens() throws IOException {
        String adventure = Files.readString(ADVENTURE_JS);
        String tutorial = Files.readString(TUTORIAL_JS);

        // The reader covers every presentation that must hold a tip: battle playback
        // (state.busy) and the Land interstitial, which covers the map outright.
        assertTrue(adventure.contains("presentationBusy: function () { return !!state.busy")
                        && adventure.contains("!!state.landTransition; }"),
                "The coach needs a reader for playback still running.");
        assertTrue(tutorial.contains("function settled(condition)"),
                "Battle waits must be wrapped so a tip cannot open over a projectile.");
        assertTrue(tutorial.contains("window.SiegeClient.presentationBusy()"),
                "The wrapper must consult the live presentation, not a timer.");
        // Every in-battle wait releases on an action whose animation is still
        // playing when the sim resolves it.
        assertTrue(tutorial.contains("until: settled(function () { return flags.played > 0; }) },"),
                "The targeting step must outlast the attack it asked for.");
        assertTrue(tutorial.contains("until: settled(function () { return M.battle && M.battle.roundNumber > 1; }) },"),
                "The end-turn step must outlast the foes' answering blows.");
        assertTrue(tutorial.contains("until: settled(function () { return flags.ulted; }),"),
                "The Ultimate step must outlast its own cinematic.");
        assertTrue(tutorial.contains("until: settled(function () { return !M.battle || M.battle.phase === 'WON'; }) },"),
                "The free-play step must outlast the killing blow.");
    }

    @Test
    void speedLessonShipsTeamSpeedAndAdvantageUnderFreshPins() throws IOException {
        String tutorial = Files.readString(TUTORIAL_JS);
        String html = Files.readString(ADVENTURE_HTML);

        assertTrue(tutorial.contains("<b>Team Speed</b>"));
        // The ten-row key is gone: each card prints its own rider while it is live,
        // so the lesson points at the card instead of asking for memory work.
        assertTrue(tutorial.contains("printed <b>on the card</b>"));
        assertTrue(tutorial.contains("fastest to slowest"));

        // The SiegeKnight lesson told the player to tap the plate and then walked
        // straight on, so the sheet it was describing never opened and the two
        // effects it named were never seen. It waits for the tap, and the lesson
        // that explains them rings the effect cards inside the sheet.
        int passiveStart = tutorial.indexOf("{ id: 'passive', fight: true,");
        assertTrue(passiveStart >= 0, "The knight step must still exist.");
        int passiveEnd = tutorial.indexOf("{ id: 'passive-cards'", passiveStart);
        String passiveStep = tutorial.substring(passiveStart, passiveEnd);
        int passiveCardsEnd = tutorial.indexOf("{ id: '", passiveEnd + 8);
        String passiveCardsStep = tutorial.substring(passiveEnd, passiveCardsEnd);
        assertTrue(passiveStep.contains("'Tap your <b>SiegeKnight</b>'")
                        && passiveStep.contains("'Tap your <b>Knight</b>, then <b>SiegeKnight</b>'"),
                "The knight step must ask for the tap, not just mention it, in both layouts.");
        // Portrait phones have no plate: the Knight is the shield FAB and his
        // page opens from the battle menu's SiegeKnight wing.
        assertTrue(passiveStep.contains("return '#knightPlate';")
                        && passiveStep.contains("trayOpen('knightMenu', 'root') ? '#menuLeftBtn' : '.sn-fab'"),
                "The knight step must ring the plate on desktop and the FAB, then its wing, on phones.");
        assertTrue(passiveStep.contains("until: function () { return !hidden('unitModal') || trayOpen('knightMenu', 'knight'); }"),
                "It must WAIT for the sheet to open — without the wait, Got it skips the lesson that "
                        + "explains what the tap was for.");
        assertTrue(passiveCardsStep.contains("'#knightMenu .sfab-kblock' : '.um-effects'"),
                "The explanation must ring the two effect cards themselves. The sheet also lists the "
                        + "knight's own cards, so spotlighting the whole sheet points at the wrong half.");
        assertTrue(passiveCardsStep.contains("esc(k.passiveName)")
                        && passiveCardsStep.contains("the <b>passive</b>")
                        && passiveCardsStep.contains("esc(k.ultimateName)")
                        && passiveCardsStep.contains("the <b>Ultimate</b>"),
                "Both effects must be named from the knight data the sheet itself renders from, so the "
                        + "copy cannot name something the player is not looking at.");
        // How a run is lost is part of meeting the Knight. The old practice run
        // never said it, and its foes could not hurt him.
        assertTrue(passiveStep.contains("At 0 HP the run ends") && tutorial.contains("function hitKnight("),
                "The practice rules must match the engine: fallen Siegelings and direct hits cost the Knight HP.");
        // .um-effects is what adventure.js actually emits; a rename there would
        // leave the coach ringing nothing, silently.
        String adventureJs = Files.readString(Path.of("src/main/resources/static/js/adventure.js"));
        assertTrue(adventureJs.contains("<div class=\"um-cards-title\">Active effects</div><div class=\"um-effects\">"),
                "The unit sheet must still render its effects into .um-effects — that is the element "
                        + "the knight lesson spotlights.");
        // These pins are asserted so a content change cannot ship without a
        // refresh. They had gone stale on main — adventure.css had moved to 89
        // and adventure.js to 92 while the assertions still named 88 and 91,
        // so the test was red for everyone. Brought back in line, with
        // siege-tutorial at 16 for the evolved-card fix.
        // 4 for the .tut-locked rule: Siege shares coach.css, so a stale pin
        // here would leave the Siege coach without it.
        // A floor, not an exact number: coach.css is re-cut whenever the shared coach
        // changes (the .tut-shaded rule came in at 5), and an exact pin here goes red
        // for everyone on a change that has nothing to do with Siege.
        assertTrue(coachCssPin(html) >= 5, "coach.css pin");
        assertTrue(assetPin(html, "/css/adventure.css") >= 93, "adventure.css pin");
        assertTrue(assetPin(html, "/js/siege-tutorial.js") >= 27, "siege-tutorial.js pin");
        assertTrue(assetPin(html, "/js/adventure.js") >= 100, "adventure.js pin");
    }

    private static int coachCssPin(String markup) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern
                .compile("/css/coach\\.css\\?v=(\\d+)").matcher(markup);
        return matcher.find() ? Integer.parseInt(matcher.group(1)) : -1;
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
