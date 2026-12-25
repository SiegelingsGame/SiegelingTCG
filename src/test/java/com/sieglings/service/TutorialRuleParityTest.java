package com.sieglings.service;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The Arena tutorial now states cost and evolution rules outright, and copy that
 * contradicts the engine is worse than no copy at all. These assertions pin the
 * two claims that are easy to get backwards, against the engine source itself.
 */
class TutorialRuleParityTest {

    private static String read(String path) throws Exception {
        return Files.readString(Path.of(path));
    }

    private static int countOf(String haystack, String needle) {
        int n = 0;
        for (int i = haystack.indexOf(needle); i >= 0; i = haystack.indexOf(needle, i + needle.length())) {
            n++;
        }
        return n;
    }

    @Test
    void onlySpellsSpendEnergy() throws Exception {
        String gameService = read("src/main/java/com/sieglings/service/GameService.java");

        // A Siegeling placement gates on canAfford...
        assertTrue(gameService.contains(
                        "energyService.canAfford(state, isPlayerSide, siegling.getCostElement(), siegling.getCostAmount())"),
                "Siegeling placement must still gate on canAfford — the tutorial tells the player "
                        + "the cost has to be on tap.");

        // ...and never calls spendEnergy for one, which is exactly why the tip
        // says "it does not spend it" rather than "pay".
        assertTrue(!gameService.contains("spendEnergy(state, isPlayerSide, siegling."),
                "A Siegeling's cost must stay a requirement, not a payment — the tutorial copy "
                        + "says placing does not spend it.");

        // Spells do spend, which is the contrast the tip draws.
        assertTrue(gameService.contains(
                        "energyService.spendEnergy(state, isPlayerSide, spell.getCostElement(), spell.getCostAmount())"),
                "Spells must still spend energy — the tutorial contrasts them with Siegelings.");
        // A trap only reads the opponent's energy. Its own player pays nothing, and nor does the AI.
        assertTrue(!gameService.contains("trap.getCostAmount())")
                        && !read("src/main/java/com/sieglings/service/AIService.java").contains("trap.getCostAmount())"),
                "Playing a trap must not spend energy on either side.");
    }

    @Test
    void evolutionStillRequiresASurvivedBattlePhase() throws Exception {
        String gameService = read("src/main/java/com/sieglings/service/GameService.java");
        assertTrue(gameService.contains("getBattlePhasesSeen() <= 0"),
                "Evolution must still require a completed battle phase — the tutorial states it "
                        + "as one of the two preconditions.");
    }

    /** One step's own text: from its id to the next step's. */
    private static String step(String tutorial, String id) {
        int at = tutorial.indexOf("{ id: '" + id + "'");
        assertTrue(at >= 0, "The tutorial must still have the step " + id + ".");
        int end = tutorial.indexOf("{ id: '", at + 8);
        return end > at ? tutorial.substring(at, end) : tutorial.substring(at);
    }

    private static String tutorial() throws Exception {
        return read("src/main/resources/static/js/arena-tutorial.js").replace("\r\n", "\n");
    }

    @Test
    void tutorialCopyMatchesThoseRules() throws Exception {
        String tutorial = tutorial();

        // Costs. Evolving checks the pool and leaves it; a spell drains it.
        assertTrue(step(tutorial, "t2-evolve").contains("It does <b>not</b> use it up."),
                "The evolution step must keep saying its cost is a requirement, not a payment.");
        assertTrue(step(tutorial, "t2-evolve").contains("lasted a <b>whole battle</b>"),
                "The evolution step must keep naming the battle-phase requirement.");
        assertTrue(step(tutorial, "t3-wipe").contains("<b>spends</b> its energy"),
                "The spell step must keep the contrast: spells do spend.");
        assertTrue(step(tutorial, "first-choose").contains("<b>Moves never use energy up</b>"),
                "New players saved their good moves for later. The first move must say it costs nothing to use.");

        // The action count is taught before the enemy visibly uses it.
        assertTrue(step(tutorial, "t2-actions").contains("<b>1 action, plus 1 for each energy</b>"),
                "The Setup budget must be stated.");
        assertTrue(tutorial.indexOf("{ id: 't2-actions'") < tutorial.indexOf("{ id: 't2-end'"),
                "The budget must be taught before the enemy's round-two Setup, where it plays several cards.");

        // How a match is won and lost, with the bounty numbers the engine charges.
        String kill = step(tutorial, "kill");
        assertTrue(kill.contains("<b>5</b> for a Common, up to <b>10</b> for a Legendary") && kill.contains("no Siegelings"),
                "Siege Damage and the empty-board rule are how a match ends. Both must be taught.");
        assertTrue(kill.contains("<b>Siege damage</b>")
                        && read("src/main/resources/static/js/action-queue.js").contains("'Siege damage'"),
                "The name the tutorial teaches must be the one the damage banner prints.");

        // A trap's number is read off the OTHER side, the way EnergyService.canTriggerTrap does.
        String trap = step(tutorial, "t3-trap");
        assertTrue(trap.contains("works <b>right away</b>") && trap.contains("costs <b>nobody</b> energy") && trap.contains("The enemy only has to <b>have</b>"),
                "A trap resolves when it is played, costs nobody energy, and only asks that the enemy has some.");
        assertTrue(trap.contains("!trapTriggerMet()")
                        && tutorial.contains("return need <= 0 || enemyPoolFor(t.trapBucketElement) >= need;"),
                "The trap step must be skipped when the server would refuse the trap.");

        // Matchups are +1 and -1, never a multiplier.
        assertTrue(step(tutorial, "target").contains("<b>1 more</b>") && step(tutorial, "target").contains("<b>1 less</b>"),
                "Weak is +1 damage and Strong is -1.");

        // Both link kinds, each in the round whose budget allows it.
        assertTrue(step(tutorial, "t2-notches").contains("<b>same element</b> gives <b>1 energy</b>")
                        && step(tutorial, "t3-link-combo").contains("works as <b>1 energy of either element</b>"),
                "A matching link makes energy, and a mixed one makes a combo that pays for either element.");
        assertTrue(tutorial.indexOf("{ id: 'gate-t3'") < tutorial.indexOf("{ id: 't3-link-combo'"),
                "The combo needs a third Siegeling, so it belongs behind the round-three gate.");
    }

    /**
     * No Arena step may name a card, a speed or a number the live card data can
     * change. Card names in copy come from the state, so an edit on the live
     * dashboard cannot make a tip lie.
     */
    @Test
    void theArenaScriptReadsCardsFromTheMatch() throws Exception {
        String tutorial = tutorial();
        String steps = tutorial.substring(tutorial.indexOf("function buildSteps()"));
        for (String name : new String[]{"Pylook", "Sundile", "Raydile", "Falcool", "Squire Bud", "Shatter Seal", "Ashen Ward"}) {
            for (String line : steps.split("\n")) {
                assertTrue(line.trim().startsWith("//") || !line.contains(name),
                        name + " is hard-coded in a step: read it from the match instead.");
            }
        }
        // Cost of the one card the server deals into this match itself.
        assertTrue(steps.contains("ashfallCost()"), "Ashfall's cost must be read off the card.");
    }

    /** The match has a real end: the script hands over, then waits for a winner. */
    @Test
    void theArenaTutorialRunsToARealWinner() throws Exception {
        String tutorial = tutorial();
        String basic = tutorial.substring(tutorial.indexOf("function buildSteps()"), tutorial.indexOf("function buildAdvancedSteps()"));
        assertTrue(step(basic, "free-play").contains("until: ended") && step(basic, "free-play").contains("quiet: true"),
                "After round three the player finishes the match, and the coach only watches.");
        assertTrue(basic.indexOf("{ id: 'free-play'") < basic.indexOf("{ id: 'done'"),
                "The closing card comes after the result, not at 25 against 45.");
        assertTrue(tutorial.contains("function ended() { var g = gs(); return !!(g && (g.winner || g.gameOver)); }"),
                "'Over' must mean the game says it is over.");
        assertTrue(step(tutorial, "adv-free-play").contains("until: ended"),
                "The Advanced match ends the same way.");
        String game = read("src/main/resources/static/js/game.js");
        assertTrue(game.contains("ArenaTutorial?.dockHint?.()"),
                "The line under the dock must take the coach's wording, so the two never disagree.");
    }

    @Test
    void theArenaScriptGuidesEveryTapItAsksFor() throws Exception {
        String tutorial = tutorial();
        String game = read("src/main/resources/static/js/game.js");

        // Steps whose choice the rest of the script is built on mark the card and
        // shut the others, but only when the named card can be found.
        assertTrue(tutorial.contains("lock: function () { return handCardTarget(openerCard()) ? HAND_CARDS : null; },"),
                "The opener pick must lock only when its card is findable.");
        assertTrue(step(tutorial, "t2-pick").contains("recommend: partnerTarget,")
                        && step(tutorial, "t2-pick").contains("lock: function () { return partnerTarget() ? HAND_CARDS : null; }")
                        && step(tutorial, "t2-pick").contains("(partnerCard() || {}).name"),
                "Copy, mark and lock of the partner pick must all come from the same reader.");
        assertTrue(step(tutorial, "t2-place").contains("recommend: linkCell,")
                        && tutorial.contains("score = Math.max(score, same ? 2 : 1);"),
                "The round-two placement must point at the cell that links, same element first.");
        // All nine cells glow gold in round one. A new player took the middle one
        // and got no energy.
        assertTrue(step(tutorial, "place").contains("recommend: recommendedCell,")
                        && step(tutorial, "place").contains("lock: '#playerGrid .board-cell.legal',"),
                "The first placement must leave only the socket cell open.");

        // The claim and the cast: nothing else in hand may be spent in between.
        assertTrue(tutorial.contains("var CAST_BTNS = '.spell-confirm-btn';")
                        && tutorial.contains("var CAST_FLANK = '#arenaFabDock #arenaFabClose.is-tray-action';"),
                "On a phone the Cast and Claim control is the dock's right wing.");
        String claim = step(tutorial, "t3-claim");
        assertTrue(claim.contains("recommend: claimStage,") && tutorial.contains("if (claimTrayOpen()) return CAST_FLANK;") && claim.contains("HAND_CARDS") && claim.contains("lockAll: true,")
                        && !claim.contains("HAND_LOCKED"),
                "The claim step shuts the hand but leaves the Claim wing tappable, and rings it.");
        String wipe = step(tutorial, "t3-wipe");
        assertTrue(wipe.contains("lock: HAND_CARDS, lockAll: true,") && !wipe.contains("CAST_BTNS") && !wipe.contains("HAND_LOCKED"),
                "The cast step shuts the hand but never the Cast control.");
        assertTrue(wipe.contains("theirs() === 0") && wipe.contains("until: played(")
                        && tutorial.contains("(landed() && !presentationBusy()) || !mySetup()")
                        && tutorial.contains("fn.met = landed;")
                        && tutorial.contains("q.isPresentationBusy && q.isPresentationBusy()"),
                "The cast step must outlast the knockouts, not just the state change that starts them.");
        assertTrue(step(tutorial, "t3-summon").contains("!placeableSieglingInHand()")
                        && tutorial.contains("if (mine() >= 5) return null;")
                        && tutorial.contains("return cost <= 0 || poolFor(c.costElement) >= cost;"),
                "Placeable means a base Siegeling that is affordable, with room under the cap of five.");

        // The phone's move plates live in #mobileTargetingHud. Leaving a panel out
        // makes a step name a move it then fails to mark or lock.
        assertTrue(tutorial.contains("var MOVE_PANELS = ['#battleActionPanel', '#desktopHandBattlePanel', "
                        + "'#desktopBattleActionPanel', '#mobileTargetingHud'];")
                        && tutorial.contains("var MOVE_BTNS = MOVE_PANELS.map(")
                        && tutorial.contains(".battle-ability-move-name"),
                "The move-button selector must cover every panel and match on the printed name.");
        assertTrue(game.contains("battleTargeting: () => isBattleTargetSelectionActive(),")
                        && step(tutorial, "first-choose").contains("battleTargeting()"),
                "The coach must be able to tell 'pick a move' from 'pick a target'.");
        assertTrue(step(tutorial, "target").contains("highlight: targetableHighlight,")
                        && tutorial.contains("'#enemyGrid .board-cell.targetable'"),
                "Every legal target must be lit, or the others read as disabled.");

        // Gates open on something strictly later than the moment they are reached.
        assertTrue(tutorial.contains("function battleTwoDone()")
                        && tutorial.contains("return phase() !== 'BATTLE' || turn() >= 3;"),
                "'Battle two is over' must not mean 'battle two began'.");
        assertTrue(step(tutorial, "gate-t2").contains("turn() >= 2") && step(tutorial, "gate-t3").contains("turn() >= 3")
                        && step(tutorial, "gate-free").contains("turn() > 3 || ended()"),
                "Each round's steps must wait for that round.");
        // Every step that waits inside Setup gives the wait up when Setup ends.
        for (String id : new String[]{"pick", "place", "endturn", "t2-pick", "t2-place", "t2-evolve", "t2-evolve-place", "t2-end",
                "t3-pick", "t3-link-combo", "t3-trap", "t3-claim", "t3-wipe", "t3-summon", "t3-end"}) {
            String body = step(tutorial, id);
            String until = body.contains("until:") ? body.substring(body.indexOf("until:")) : "";
            // played() ends in "|| !mySetup()" itself, asserted with the cast step above.
            assertTrue(until.contains("!mySetup()") || until.startsWith("until: played("),
                    id + " must let go when Setup ends, or it holds the match hostage.");
        }
        // The Knight is taught once, in whichever round the help would not be wasted,
        // or else in a line of the hand-over: its button glows from round two on.
        assertTrue(tutorial.contains("knightStep('t2-knight', 2, R2)") && tutorial.contains("knightStep('t3-knight', 3, R3)")
                        && tutorial.contains("until: function () { return !knightUsableNow() || !mySetup(); } };")
                        && tutorial.contains("!mySetup() || seen.knightTaught || !knightWorthUsing()")
                        && step(tutorial, "free").contains("seen.knightTaught ? '' : knightRule()"),
                "The Knight must be taught exactly once.");
        // Finishing Setup with an empty board leaves the script nothing to teach on.
        String end = step(tutorial, "endturn");
        assertTrue(end.contains("requires: function () { return mine() > 0; }")
                        && end.contains("recoverTo: 'pick'") && end.contains("recoverNote:"),
                "endturn must send a player with an empty board back to the placement.");

        // Skipped turns look like a fault unless the game says so.
        assertTrue(game.contains("function announceSkippedMoves(") && step(tutorial, "after-battle").contains("had no move it could use")
                        && step(tutorial, "after-battle").contains("var f = fallenName()"),
                "A skipped turn must be announced and explained once, and never said of a Siegeling that fell.");
    }

    @Test
    void theAdvancedChapterPlaysAFreshMatch() throws Exception {
        String tutorial = tutorial();
        String game = read("src/main/resources/static/js/game.js");
        assertTrue(game.contains("async function startAdvancedTutorialMatch()")
                        && game.contains("setMatchMode('tutorial')")
                        && game.contains("advancedTutorialActive = wantsAdvanced;"),
                "The end screen must be able to deal a fresh tutorial match for the advanced run.");
        assertTrue(game.contains("btnAdvanced.hidden = !(tutorialMatchActive && result === 'WIN') || advancedTutorialActive;"),
                "The advanced offer belongs on a tutorial WIN only, and not on the advanced match's own.");
        assertTrue(game.contains("sessionStorage.getItem(ADVANCED_TUTORIAL_KEY)"),
                "The request must survive the match restart, which rebuilds this page state.");
        assertTrue(tutorial.contains("startAdvanced: startAdvancedFromFreshMatch,"),
                "The tutorial must expose an entry that opens the advanced script from turn one.");
        assertTrue(tutorial.contains("{ id: 'adv-welcome'")
                        && tutorial.contains("{ id: 'adv-cast-deception'")
                        && tutorial.contains("{ id: 'adv-wait-action'"),
                "The advanced chapter must PLAY: a prepared board, a trap, then a real battle action.");
    }

    /** What every tutorial leans on in the shared coach. */
    @Test
    void theCoachLocksRecoversAndLeavesCleanly() throws Exception {
        String coach = read("src/main/resources/static/js/coach.js").replace("\r\n", "\n");
        String coachCss = read("src/main/resources/static/css/coach.css");
        assertTrue(coach.contains("function applyLock(s, open)") && coach.contains("'tut-locked'"),
                "The coach must be able to shut the non-recommended members of a candidate set.");
        assertTrue(coach.contains("if (!sel || (!open && !(s && s.lockAll)))"),
                "A lock with nothing recommended must be inert unless the step declares lockAll.");
        assertTrue(coachCss.contains(".tut-locked") && coachCss.contains("pointer-events:none !important;"),
                "The lock has to actually block the tap, not just look shut.");
        assertTrue(coach.contains("clearLock();\n    clearShade();\n    if (layer) layer.classList.add('hidden');"),
                "Stopping the coach must hand every locked and shaded element back before the layer hides.");
        assertTrue(coach.contains("if (dimEl) dimEl.classList.add('hidden');"),
                "Stopping the coach must also hide the shade over the board.");
        assertTrue(coach.contains("if (s.requires && s.recoverTo && !recovered[s.id || idx])")
                        && coach.contains("if (back >= 0 && back < idx)")
                        && coach.contains("recovered[s.id || idx] = true;"),
                "Recovery goes backwards only, and once per step.");
        for (String reset : new String[]{"function start(options)", "function continueWith(newSteps, patch)"}) {
            int at = coach.indexOf(reset);
            assertTrue(at >= 0, "Missing " + reset);
            int end = coach.indexOf("\n  }", at);
            assertTrue(coach.substring(at, end).contains("recovered = {};"),
                    reset + " must clear the recovery ledger.");
        }
        assertTrue(coachCss.contains(".tut-recover"), "The recovery note needs its own treatment.");
        // A stray tap on the X used to end the tutorial for good.
        assertTrue(coach.contains("function askToLeave(") && coach.contains("function pause(") && coach.contains("function resume("),
                "Closing the coach must ask first and offer a way back.");
    }

    /**
     * Evolving is a two-tap move onto an occupied cell, which reads as illegal
     * until you have done it once, so both taps are guided and waited for.
     */
    @Test
    void theEvolutionLessonGuidesBothTapsAndWaitsForEach() throws Exception {
        String tutorial = tutorial();
        String pick = step(tutorial, "t2-evolve");
        String place = step(tutorial, "t2-evolve-place");

        assertTrue(pick.contains("until: function () { return selectedIsEvolution() || !evolutionInHand() || !mySetup(); }"),
                "The pick step must wait for the evolution to be selected.");
        assertTrue(place.contains("until: function () { return !evolutionInHand() || !selectedIsEvolution() || !mySetup(); }"),
                "The place step must wait for the evolution to leave the hand.");
        assertTrue(pick.contains("recommend: function () { return handCardTarget(evolutionInHand()); },")
                        && countOf(pick, "handCardTarget(evolutionInHand()) ? HAND_CARDS : null") == 1,
                "The pick must mark the evolution and shut the other cards.");
        assertTrue(pick.contains("!evolutionPlayable()") && place.contains("!evolutionPlayable()"),
                "Both halves are skipped unless the engine would accept the move.");

        // The base the coach rings must satisfy the engine's own conditions.
        assertTrue(tutorial.contains("cell.cardId !== evo.evolvesFromId")
                        && tutorial.contains("Number(cell.battlePhasesSeen || 0) > 0")
                        && tutorial.contains("hasCurse(cell)"),
                "Matching base, a survived battle phase, and no curse.");
        assertTrue(tutorial.contains("return c && c.type === 'SIEGLING' && c.evolvesFromId && evolutionBaseCells(c).length > 0;"),
                "evolutionInHand must only return an evolution with a legal base on the board. The hand "
                        + "holds two, and naming the other one stranded the chapter.");
        assertTrue(tutorial.contains("function baseOfEvolutionInHand()"),
                "Round one still names a base that is in hand, before any board cell exists.");
    }

    @Test
    void evolutionBaseLegalityMatchesTheEngine() throws Exception {
        String gameJs = read("src/main/resources/static/js/game.js");
        assertTrue(gameJs.contains("cell.cardId === card.evolvesFromId")
                        && gameJs.contains("Number(cell.battlePhasesSeen || 0) > 0")
                        && gameJs.contains("!cellHasAffliction(cell, 'CURSE')"),
                "getEvolutionPlacements is the rule the tutorial's ring mirrors — if it changes, "
                        + "the coach's base-cell check has to change with it.");
    }
}
