package com.sieglings.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.Phase;
import com.sieglings.model.enums.Rarity;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Complete game state for a single match.
 */
public class GameState {
    private Player player;
    private Player enemy;

    // Board: [row][col], row 0=BACK, 1=MIDDLE, 2=FRONT
    private CardInstance[][] playerBoard = new CardInstance[3][3];
    private CardInstance[][] enemyBoard = new CardInstance[3][3];

    private Phase currentPhase = Phase.DRAW;
    private int turnNumber = 1;
    private boolean playerTurn = true;
    private boolean gameOver = false;
    private String winner;
    private int nextPlacementOrder = 1;
    private List<String> battleQueue = new ArrayList<>();
    private int battleCursor = 0;
    private String pendingBattleInstanceId;
    /**
     * Set after a battle action resolves so the client can show that action's
     * visual result before the queue advances to the next creature or phase.
     */
    private boolean battleActionPausePending = false;
    /** Setup actions consumed this turn by Siegelings, spells, and traps. */
    private int playerPlacementsThisTurn = 0;
    private int enemyPlacementsThisTurn = 0;
    /** Perimeter call wells activated for this match; each key contributes at most one baseline energy. */
    private Map<String, Element> playerExternalSocketActivations = new LinkedHashMap<>();
    private Map<String, Element> enemyExternalSocketActivations = new LinkedHashMap<>();
    /**
     * Extra Siegeling setup placements from total pooled energy ({@link Player#sumPooledEnergy()}) for this turn only.
     * Captured when entering setup (after {@code recalculateEnergy}) so energy gained during the same setup phase
     * does not increase the budget mid-turn.
     */
    private int playerSetupEnergyPlacementBonus = 0;
    private int enemySetupEnergyPlacementBonus = 0;
    private boolean playerGoesFirst = true;
    private int setupTurnsTakenThisRound = 0;
    private boolean enemyHumanControlled = false;
    /** Fixed Tutorial Match — coach follows this state; decks are scripted. */
    private boolean tutorialMatch = false;
    /**
     * The one Siegeling the tutorial accepts on turn one. Sundile is the pinned
     * draw stack's designated "Fire socket opener", and every later lesson is
     * built on it being down: Pylook links to it in round two, and the evolution
     * needs it to have survived a full battle phase.
     */
    public static final String TUTORIAL_TURN_ONE_OPENER_ID = "sundile";
    private boolean playerMulliganPending = false;
    private boolean enemyMulliganPending = false;
    private boolean playerMulliganUsed = false;
    private boolean enemyMulliganUsed = false;
    private String matchHistoryId = UUID.randomUUID().toString();
    // The tournament an online match counts toward, carried into match history.
    private String tournamentId;

    public String getTournamentId() { return tournamentId; }
    public void setTournamentId(String tournamentId) { this.tournamentId = tournamentId; }
    private boolean matchHistoryRecorded = false;
    /** Set on an Gauntlet run's battle: the floor and encounter the client shows and returns to. */
    private Integer gauntletFloor;
    private String gauntletEncounterName;
    private boolean gauntletBossFight;
    /** Campaign Arena skirmish: wipe the enemy warband to win (HP still ends the match). */
    private boolean campaignMatch;
    private String campaignEncounterName;
    private boolean campaignOfficial;
    private boolean campaignWipeWin;
    // Sigil (Legendary) fight: the enemy AI skips row attacks aimed at an empty row here (see BattleService.withTargets).
    private boolean campaignSigilFight;
    private int campaignCoalitionBonus;
    private AdventureArenaResults adventureArenaResults;

    public record AdventureArenaResults(Element element, String landName, AdventureCompanion companion) {}
    public record AdventureCompanion(String id, String name, String artUrl) {}

    public AdventureArenaResults getAdventureArenaResults() { return adventureArenaResults; }
    public void setAdventureArenaResults(AdventureArenaResults results) { adventureArenaResults = results; }
    /** NORMAL or FORFEIT when the match ends. */
    private String endReason = "NORMAL";
    /** Display name of the player who forfeited, if any. */
    private String forfeitedBy;

    private List<String> gameLog = new ArrayList<>();
    /** Full-length, per-line replay for match review; never sent with the live state. */
    private final MatchReplayRecorder replay = new MatchReplayRecorder();

    // Track if first turn (player 1 restrictions)
    private boolean firstTurn = true;

    public GameState() {}

    public void log(String message) {
        gameLog.add("[Turn " + turnNumber + " " + currentPhase + "] " + message);
        // Recorded before the trim below: the live log keeps its last 80 lines,
        // but a review needs the whole match.
        replay.record(this, message);
        // Keep log manageable
        if (gameLog.size() > 100) {
            gameLog = new ArrayList<>(gameLog.subList(gameLog.size() - 80, gameLog.size()));
        }
    }

    public int countBoardSieglings(boolean isPlayer) {
        CardInstance[][] board = isPlayer ? playerBoard : enemyBoard;
        int count = 0;
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) {
                if (board[r][c] != null && board[r][c].isAlive()) count++;
            }
        }
        return count;
    }

    public List<CardInstance> getBoardSieglings(boolean isPlayer) {
        CardInstance[][] board = isPlayer ? playerBoard : enemyBoard;
        List<CardInstance> list = new ArrayList<>();
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) {
                if (board[r][c] != null && board[r][c].isAlive()) {
                    list.add(board[r][c]);
                }
            }
        }
        return list;
    }

    public CardInstance getAt(boolean isPlayer, int row, int col) {
        if (row < 0 || row > 2 || col < 0 || col > 2) return null;
        return isPlayer ? playerBoard[row][col] : enemyBoard[row][col];
    }

    public void setAt(boolean isPlayer, int row, int col, CardInstance instance) {
        if (isPlayer) {
            playerBoard[row][col] = instance;
        } else {
            enemyBoard[row][col] = instance;
        }
    }

    public void removeDeadSieglings() {
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) {
                if (playerBoard[r][c] != null && !playerBoard[r][c].isAlive()) {
                    CardInstance defeated = playerBoard[r][c];
                    player.getDiscard().add(defeated.getCard());
                    log(defeated.getName() + " was defeated!");
                    applyDefeatBounty(defeated, player);
                    enemy.addOpponentSieglingsDefeatedThisMatch(1);
                    playerBoard[r][c] = null;
                }
                if (enemyBoard[r][c] != null && !enemyBoard[r][c].isAlive()) {
                    CardInstance defeated = enemyBoard[r][c];
                    enemy.getDiscard().add(defeated.getCard());
                    log(defeated.getName() + " was defeated!");
                    applyDefeatBounty(defeated, enemy);
                    player.addOpponentSieglingsDefeatedThisMatch(1);
                    enemyBoard[r][c] = null;
                }
            }
        }
    }

    private void applyDefeatBounty(CardInstance defeated, Player owner) {
        if (defeated == null || owner == null) {
            return;
        }
        int bounty = defeatBounty(defeated.getCard() != null ? defeated.getCard().getRarity() : null);
        owner.takeDirectDamage(bounty);
        log(defeated.getName() + "'s bounty deals " + bounty + " damage to " + owner.getName() + "!");
    }

    private int defeatBounty(Rarity rarity) {
        if (rarity == null) {
            return 5;
        }
        return switch (rarity) {
            case COMMON -> 5;
            case UNCOMMON -> 6;
            case RARE -> 7;
            case EPIC -> 8;
            case LEGENDARY -> 10;
        };
    }

    public CardInstance findByInstanceId(String instanceId) {
        if (instanceId == null) return null;

        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 3; c++) {
                if (playerBoard[r][c] != null && instanceId.equals(playerBoard[r][c].getInstanceId())) {
                    return playerBoard[r][c];
                }
                if (enemyBoard[r][c] != null && instanceId.equals(enemyBoard[r][c].getInstanceId())) {
                    return enemyBoard[r][c];
                }
            }
        }

        return null;
    }

    public void clearBattleState() {
        battleQueue = new ArrayList<>();
        battleCursor = 0;
        pendingBattleInstanceId = null;
        battleActionPausePending = false;
    }

    /**
     * Setup action budget this turn = 1 base + total pooled energy when setup began (after draw).
     */
    public int getSieglingSetupActionBudget(boolean isPlayer) {
        int bonus = isPlayer ? playerSetupEnergyPlacementBonus : enemySetupEnergyPlacementBonus;
        return 1 + bonus;
    }

    /** Call after {@code recalculateEnergy} when entering setup (draw → setup, or AI draw → setup). */
    public void captureSieglingSetupPlacementBonusFromEnergy(boolean isPlayer) {
        if (isPlayer) {
            playerSetupEnergyPlacementBonus = player.sumPooledEnergy();
        } else {
            enemySetupEnergyPlacementBonus = enemy.sumPooledEnergy();
        }
    }

    /** Tutorial only: lets the Dummy fill its board on the round the script needs it full. */
    public void ensureEnemySetupActions(int actions) {
        enemySetupEnergyPlacementBonus = Math.max(enemySetupEnergyPlacementBonus, actions - 1);
    }

    public int getSieglingSetupActionsUsed(boolean isPlayer) {
        return isPlayer ? playerPlacementsThisTurn : enemyPlacementsThisTurn;
    }

    public boolean isSieglingSetupBudgetExhausted(boolean isPlayer) {
        return getSieglingSetupActionsUsed(isPlayer) >= getSieglingSetupActionBudget(isPlayer);
    }

    /**
     * The opening setup of whoever goes second. Their one action is the Siegeling they summon, so
     * without this every Strategy and Deception in hand was locked for the whole turn. Those cards
     * take no action here; energy costs and Deception triggers still apply.
     */
    public boolean areActionCardsFree(boolean isPlayer) {
        return firstTurn
                && currentPhase == Phase.SETUP
                && playerTurn == isPlayer
                && playerGoesFirst != isPlayer
                && setupTurnsTakenThisRound == 1;
    }

    public boolean hasPlacedSieglingThisTurn(boolean isPlayer) {
        return isSieglingSetupBudgetExhausted(isPlayer);
    }

    public void mergeExternalSocketActivations(boolean isPlayer, Map<String, Element> detected) {
        if (detected == null || detected.isEmpty()) {
            return;
        }
        Map<String, Element> target = isPlayer ? playerExternalSocketActivations : enemyExternalSocketActivations;
        for (Map.Entry<String, Element> e : detected.entrySet()) {
            if (e.getKey() != null && e.getValue() != null) {
                target.putIfAbsent(e.getKey(), e.getValue());
            }
        }
    }

    public Map<String, Element> getExternalSocketActivations(boolean isPlayer) {
        return isPlayer ? playerExternalSocketActivations : enemyExternalSocketActivations;
    }

    public void recordSieglingSetupActionConsumed(boolean isPlayer) {
        if (isPlayer) {
            playerPlacementsThisTurn++;
        } else {
            enemyPlacementsThisTurn++;
        }
    }

    public void recordSieglingPlacement(boolean isPlayer) {
        recordSieglingSetupActionConsumed(isPlayer);
    }

    public void resetPlacementsForTurn(boolean isPlayer) {
        if (isPlayer) {
            playerPlacementsThisTurn = 0;
        } else {
            enemyPlacementsThisTurn = 0;
        }
    }

    public void resetRoundOrder(boolean playerStartsRound) {
        playerGoesFirst = playerStartsRound;
        playerTurn = playerStartsRound;
        setupTurnsTakenThisRound = 0;
        playerPlacementsThisTurn = 0;
        enemyPlacementsThisTurn = 0;
    }

    public void completeSetupTurn() {
        setupTurnsTakenThisRound++;
    }

    /** The most cards a hand may hold once its owner starts acting in Setup. */
    public static final int MAX_HAND_SIZE = 7;

    /**
     * Cards this side must discard before it may do anything else. Derived from the hand rather
     * than stored: every draw (draw phase, spell, move) owes a discard the same way. A draw made
     * during battle, or on the other side's turn, is settled at that side's next Setup so the
     * battle is never interrupted. The tutorial is exempt: its draws are scripted lesson cards.
     */
    public int getPendingDiscards(boolean isPlayer) {
        if (tutorialMatch || gameOver || currentPhase != Phase.SETUP || isPlayerTurn() != isPlayer) {
            return 0;
        }
        return handOverflow(isPlayer);
    }

    public int handOverflow(boolean isPlayer) {
        Player side = isPlayer ? player : enemy;
        return side == null || tutorialMatch ? 0 : Math.max(0, side.getHand().size() - MAX_HAND_SIZE);
    }

    public boolean isMulliganPending(boolean isPlayer) {
        return isPlayer ? playerMulliganPending : enemyMulliganPending;
    }

    public void setMulliganPending(boolean isPlayer, boolean pending) {
        if (isPlayer) {
            playerMulliganPending = pending;
        } else {
            enemyMulliganPending = pending;
        }
    }

    public boolean hasUsedMulligan(boolean isPlayer) {
        return isPlayer ? playerMulliganUsed : enemyMulliganUsed;
    }

    public void setMulliganUsed(boolean isPlayer, boolean used) {
        if (isPlayer) {
            playerMulliganUsed = used;
        } else {
            enemyMulliganUsed = used;
        }
    }

    // Getters and setters
    public Player getPlayer() { return player; }
    public void setPlayer(Player player) { this.player = player; }
    public Player getEnemy() { return enemy; }
    public void setEnemy(Player enemy) { this.enemy = enemy; }
    public CardInstance[][] getPlayerBoard() { return playerBoard; }
    public CardInstance[][] getEnemyBoard() { return enemyBoard; }
    public Phase getCurrentPhase() { return currentPhase; }
    public void setCurrentPhase(Phase currentPhase) { this.currentPhase = currentPhase; }
    public int getTurnNumber() { return turnNumber; }
    public void setTurnNumber(int turnNumber) { this.turnNumber = turnNumber; }
    public boolean isPlayerTurn() { return playerTurn; }
    public void setPlayerTurn(boolean playerTurn) { this.playerTurn = playerTurn; }
    public boolean isGameOver() { return gameOver; }
    public void setGameOver(boolean gameOver) { this.gameOver = gameOver; }
    public String getWinner() { return winner; }
    public void setWinner(String winner) { this.winner = winner; }
    public int getNextPlacementOrder() { return nextPlacementOrder; }
    public int consumePlacementOrder() { return nextPlacementOrder++; }
    public List<String> getBattleQueue() { return battleQueue; }
    public void setBattleQueue(List<String> battleQueue) { this.battleQueue = battleQueue; }
    public int getBattleCursor() { return battleCursor; }
    public void setBattleCursor(int battleCursor) { this.battleCursor = battleCursor; }
    public String getPendingBattleInstanceId() { return pendingBattleInstanceId; }
    public void setPendingBattleInstanceId(String pendingBattleInstanceId) { this.pendingBattleInstanceId = pendingBattleInstanceId; }
    public boolean isBattleActionPausePending() { return battleActionPausePending; }
    public void setBattleActionPausePending(boolean battleActionPausePending) { this.battleActionPausePending = battleActionPausePending; }
    public List<String> getGameLog() { return gameLog; }
    public boolean isFirstTurn() { return firstTurn; }
    public void setFirstTurn(boolean firstTurn) { this.firstTurn = firstTurn; }
    public int getPlayerPlacementsThisTurn() { return playerPlacementsThisTurn; }
    public int getEnemyPlacementsThisTurn() { return enemyPlacementsThisTurn; }
    public boolean isPlayerGoesFirst() { return playerGoesFirst; }
    public void setPlayerGoesFirst(boolean playerGoesFirst) { this.playerGoesFirst = playerGoesFirst; }
    public int getSetupTurnsTakenThisRound() { return setupTurnsTakenThisRound; }
    public void setSetupTurnsTakenThisRound(int setupTurnsTakenThisRound) { this.setupTurnsTakenThisRound = setupTurnsTakenThisRound; }
    public boolean isEnemyHumanControlled() { return enemyHumanControlled; }
    public void setEnemyHumanControlled(boolean enemyHumanControlled) { this.enemyHumanControlled = enemyHumanControlled; }
    /**
     * While non-null, the only Siegeling the player may place. DERIVED rather than
     * stored: the first version set this when entering Setup from the draw phase,
     * and turn one does not arrive that way, so the field was still null exactly
     * when it mattered and the client locked nothing. Deriving it removes the
     * "did we remember to set it" failure entirely.
     */
    public String getTutorialRequiredPlacementId() {
        return tutorialMatch && turnNumber == 1 ? TUTORIAL_TURN_ONE_OPENER_ID : null;
    }
    public boolean isTutorialMatch() { return tutorialMatch; }
    public void setTutorialMatch(boolean tutorialMatch) { this.tutorialMatch = tutorialMatch; }
    public boolean isPlayerMulliganPending() { return playerMulliganPending; }
    public boolean isEnemyMulliganPending() { return enemyMulliganPending; }
    public boolean isPlayerMulliganUsed() { return playerMulliganUsed; }
    public boolean isEnemyMulliganUsed() { return enemyMulliganUsed; }
    @JsonIgnore
    public MatchReplayRecorder getReplay() { return replay; }
    @JsonIgnore
    public String getMatchHistoryId() {
        if (matchHistoryId == null || matchHistoryId.isBlank()) {
            matchHistoryId = UUID.randomUUID().toString();
        }
        return matchHistoryId;
    }
    public boolean isMatchHistoryRecorded() { return matchHistoryRecorded; }
    public void setMatchHistoryRecorded(boolean matchHistoryRecorded) { this.matchHistoryRecorded = matchHistoryRecorded; }
    public Integer getGauntletFloor() { return gauntletFloor; }
    public String getGauntletEncounterName() { return gauntletEncounterName; }
    public boolean isGauntletBossFight() { return gauntletBossFight; }
    public void markGauntlet(int floor, String encounterName, boolean bossFight) {
        this.gauntletFloor = floor;
        this.gauntletEncounterName = encounterName;
        this.gauntletBossFight = bossFight;
    }
    public boolean isCampaignMatch() { return campaignMatch; }
    public String getCampaignEncounterName() { return campaignEncounterName; }
    public boolean isCampaignOfficial() { return campaignOfficial; }
    public boolean isCampaignWipeWin() { return campaignWipeWin; }
    public boolean isCampaignSigilFight() { return campaignSigilFight; }
    public void setCampaignSigilFight(boolean sigilFight) { this.campaignSigilFight = sigilFight; }
    public int getCampaignCoalitionBonus() { return campaignCoalitionBonus; }
    public void markCampaign(String encounterName, boolean official, boolean wipeWin, int coalitionBonus) {
        this.campaignMatch = true;
        this.campaignEncounterName = encounterName;
        this.campaignOfficial = official;
        this.campaignWipeWin = wipeWin;
        this.campaignCoalitionBonus = Math.max(0, coalitionBonus);
    }
    public String getEndReason() { return endReason; }
    public void setEndReason(String endReason) { this.endReason = endReason; }
    public String getForfeitedBy() { return forfeitedBy; }
    public void setForfeitedBy(String forfeitedBy) { this.forfeitedBy = forfeitedBy; }
}
