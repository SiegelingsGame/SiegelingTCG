package com.sieglings.campaign;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Durable campaign save. Arena fights hand off to the Battle Table via {@link #battleToken};
 * wild captures live in {@code CampaignWildSupport} keyed by this run's token.
 */
public class CampaignRun {

    public enum Phase {
        NEW_GAME,
        WORLD,
        LAND,
        WILD_BATTLE,
        ARENA_BATTLE,
        RALLY,
        AKHAR_READY,
        VICTORY,
        DEFEAT,
        OVER
    }

    public enum ArenaKind {
        RIVAL,
        KNIGHT,
        AKHAR,
        /** A roaming wild Siegeling met in the open world; winning captures it. */
        WILD,
        /** A Land's elemental Legendary at its shrine; winning earns that element's Sigil. */
        LEGENDARY,
        /** A trainer who jumps out in a Wildlands cave; winning pays gold and clears that cave's ambush. */
        AMBUSH,
        /** An Arena trial inside a Land's Legendary Temple; winning advances that temple's trials. */
        TEMPLE,
        /** Quest 2: an Outer trial in the Arena against an Outer Knight; winning advances CampaignRun.outerTrials. */
        OUTER,
        /** Optional solo or duo trainer challenge; rewards only the first win. */
        CHALLENGER,
        /** Act 2 (2.4): an Elder Trial at the Sanctuary Arena, an Elder Knight or their Legendary; winning advances CampaignRun.elderTrials. */
        ELDER,
        /** Act 2 (2.5): the Trial of Lords at the Sanctuary Arena, a Siegelord or (after all twelve) Iternity; winning advances CampaignRun.lordTrials. */
        LORD,
        /** Act 2 (2.6): the final fight at the Sanctuary Arena, the foil and Cosmosis; winning ends Act 2. */
        COSMOSIS
    }

    /** ArenaTeam: most Siegelings placed on the Battle Table board. */
    public static final int ARENA_PARTY_MAX = 5;
    /** SiegeSquad: Siege-mode (wild) battles field three, standing left, center and right. */
    public static final int SIEGE_SQUAD_MAX = 3;

    public String token;
    public String ownerUserId = "";
    public String playerName = "Squire";
    public Phase phase = Phase.NEW_GAME;
    public long savedAtMillis = System.currentTimeMillis();

    /** Chosen starter card id (sundile / cacty / fawny / breezee). */
    public String starterId;
    public String starterElement;
    /** Always squire-bob for campaign. */
    public String trainerId = "squire-bob";

    /** Owned Siegeling card ids (campaign roster). */
    public List<String> roster = new ArrayList<>();
    /** ArenaTeam: up to {@link #ARENA_PARTY_MAX} card ids placed for Arena battles. */
    public List<String> arenaPreset = new ArrayList<>();
    /** Board cell (row * 3 + col on the player's half; row 0 is the front line) per preset card. */
    public Map<String, Integer> presetCells = new LinkedHashMap<>();

    /** SiegeSquad slots in order left, center, right; null marks an empty slot. */
    public List<String> siegeSquad = new ArrayList<>();
    /** The roster Siegeling that walks behind Bob in the overworld. */
    public String followerId;

    /** Where Bob is walking: "sanctuary", "wildlands", or a Land id. Battles return here. */
    public String area = "sanctuary";
    public String interior;
    public String villageSave;
    public Set<String> restedVillages = new LinkedHashSet<>();
    public Map<String, CampaignPlaces.QuestStage> placeQuests = new LinkedHashMap<>();

    /** Squire Bob's SiegeKnight level and experience toward the next one. */
    public int level = 1;
    public int xp;

    /** Unequipped campaign items (ids from {@link CampaignItems}); duplicates allowed. */
    public List<String> items = new ArrayList<>();
    /** Legendary Temple trials cleared per Land id (0..CampaignContent.TEMPLE_TRIALS.size()). */
    public Map<String, Integer> templeTrials = new LinkedHashMap<>();
    /** Set while a temple Siege trial is underway: the Land whose temple it belongs to. */
    public String pendingTempleLandId;
    /** Strategy and Deception card ids the player brings to Arena fights. Seeded from the starter's element; more are
     *  learned at the Scout Lodge. Empty on older saves: the service seeds it on first use. */
    public List<String> strategyCards = new ArrayList<>();
    /** Item held by each roster Siegeling. */
    public Map<String, String> equipped = new LinkedHashMap<>();

    /** Bond points per roster Siegeling ({@link CampaignBonds}). An entry, even 0, means Bob has answered it once and knows its nature. */
    public Map<String, Integer> bonds = new LinkedHashMap<>();
    /** The bonding moment of the latest battle. It stays after it is answered, so one battle can never pay twice. */
    public BondOffer bondOffer;

    public static class BondOffer {
        /** The Arena match it belongs to; null for a Siege. */
        public String battleToken;
        public String cardId;
        public String promptId;
        /** It joined in this very battle. */
        public boolean recruit;
        /** What the player was told, once answered. */
        public Map<String, Object> result;
    }

    /** Total XP per roster Siegeling ({@link CampaignLevels}); absent means level 1 with none. */
    public Map<String, Integer> siegelingXp = new LinkedHashMap<>();
    /** What the latest battle taught the team, for its results card; null when it taught nothing. */
    public TeamXp teamXp;
    /** What the starter has evolved into; null while it is still {@link #starterId}, which the story goes by. */
    public String starterFormId;
    /** Forms roster Siegelings have evolved out of for good. They still count as caught in the CoDex. */
    public Set<String> outgrown = new LinkedHashSet<>();

    public static class TeamXp {
        /** The Arena match it is for, so one match cannot pay twice; null for a Siege. */
        public String battleToken;
        public int amount;
        public List<LevelUp> levelUps = new ArrayList<>();
    }

    public static class LevelUp {
        public String cardId;
        public int from;
        public int to;
    }

    /** Element ids whose Legendary has been defeated (one Sigil each). */
    public Set<String> sigils = new LinkedHashSet<>();
    /** Card ids met in battle; caught ones live in {@link #roster}. Drives the CoDex. */
    public Set<String> seen = new LinkedHashSet<>();
    /** Newest-last quest journal: {at, kind, text}. */
    public List<Map<String, Object>> journal = new ArrayList<>();

    /** The wild Siegeling an Arena WILD battle is for (captured on a win). */
    public String pendingWildCardId;
    public String pendingArenaArea;

    public String currentLandId;
    public Set<String> unlockedLandIds = new LinkedHashSet<>();
    public Set<String> ralliedLandIds = new LinkedHashSet<>();
    public Set<String> clearedRivalLandIds = new LinkedHashSet<>();

    /** Areas and caves whose paper map Bob has bought. Not items. Empty on older saves. */
    public Set<String> maps = new LinkedHashSet<>();
    /** Areas and caves Bob has been in, so a map drawn on one phone is not blank on another (CampaignService.noteVisited). */
    public Set<String> visitedAreas = new LinkedHashSet<>();
    /** Cave chests already opened this run (ids from {@link CampaignPlaces}). */
    public Set<String> lootedChests = new LinkedHashSet<>();
    /** Caves whose ambushing trainer has been beaten. */
    public Set<String> ambushCleared = new LinkedHashSet<>();
    /** Raider camps out in the Wildlands beaten at least once ({@link CampaignPlaces#ambushLand}). Never mixed into
     *  {@link #ambushCleared}: that set is training, and opens the Outer trials. */
    public Set<String> ambushPointsBeaten = new LinkedHashSet<>();
    /** Elemental wells Bob has woken ({@link CampaignPlaces#wellLand}). */
    public Set<String> wells = new LinkedHashSet<>();
    /** Landmarks, wonders and city corners Bob has found ({@link CampaignPlaces#isSight}); each pays once. */
    public Set<String> sights = new LinkedHashSet<>();
    /** SiegeKnights still in Sanctuary City after the opening (sprite ids: pyla, tweeg, glacia, ser-airek).
     *  Talking to one sends them home; leaving the city sends the rest. Empty on saves from before the scene. */
    public Set<String> cityKnights = new LinkedHashSet<>();

    /** Act 1 story (docs/STORYBOARD.md). The foil's friendly Siege at the Sanctuary gate is done (won). */
    public boolean sparDone;
    /** Set while that friendly Siege is underway. */
    public boolean pendingSpar;
    /** A raider's Siege (an ambush in a cave or out in the Wildlands) is under way: no catch, loot on a win. */
    public boolean pendingRaider;
    /** The Wildlands raider camp the open fight belongs to, Siege or Arena; null for a cave or a raider met by chance. */
    public String pendingAmbushPoint;
    /** The elemental well the open wild fight is for. */
    public String pendingWell;
    /** Realm Land ids whose Knight has shown Bob the squire they knighted (the reveal plays once each). */
    public Set<String> knightingsSeen = new LinkedHashSet<>();
    /** The Outer Knight (trainer id) Bob was assigned to at the knighting ceremony; set = Quest 1 complete (where the game ends for now). */
    public String outerKnightId;
    /** Quest 2 (1.6): Bob has met his Outer Knight in Sanctuary City and sworn as their personal squire. */
    public boolean squireSworn;
    /** Quest 2 (1.7): Outer trials passed, 0 to 4, in CampaignContent.OUTER_TRIAL_LANDS order. */
    public int outerTrials;
    /** Set while an Outer trial's Siege is underway. */
    public boolean pendingOuterTrial;
    /** 1.8: Bob's knighting ceremony, interrupted by Cosmosis. The end of Act 1, as far as the game goes for now. */
    public boolean actOneComplete;

    /** Act 2 (docs/STORYBOARD.md 2.1): Bob has heard the worldwide notice about Iternity. */
    public boolean act2Notice;
    /** 2.2: Bob has watched the challengers fail to bond with Iternity at the Sanctuary Arena. */
    public boolean act2Watched;
    /** 2.3: Bob's friends have convinced him to finish his trials. */
    public boolean act2Resolved;
    /** 2.4: Elder Trial steps won, 0 to 8: for each of CampaignContent.ELDER_TRIAL_LANDS, the Elder Knight, then their Legendary. */
    public int elderTrials;
    /**
     * 2.5: Siegelords beaten in the Trial of Lords, 0 to 12, in CampaignContent.LORD_TRIAL_LANDS order. A loss can send it
     * back to the start of the round of four (CampaignContent.LORD_ROUND_RESTARTS_ON_LOSS).
     */
    public int lordTrials;
    /** 2.5: Bob beat Iternity after the twelve Lords and bonded with it: he is the Iternal Lord. */
    public boolean iternityBonded;
    /** 2.6: Bob and his Outer Knight worked out that something leads Cosmosis to them, and went hunting for it. */
    public boolean act2Hunted;
    /** 2.6: Bob beat the foil and Cosmosis at the Arena, and Iternity and Cosmosis are both gone: Act 2 is complete. */
    public boolean cosmosisDefeated;
    /** 2.6: Bob benched Iternity before the Cosmosis fight. The default board puts Iternity in the center. */
    public boolean cosmosisIternityBenched;

    public int gold;
    public String lastMessage = "";
    public String battleToken;
    public ArenaKind pendingArenaKind;
    public String pendingArenaLandId;
    public String pendingChallengerId;
    public Set<String> clearedChallengers = new LinkedHashSet<>();
    public boolean lastBattleWon;
    public String lastBattleEncounter;

    public String pendingCaptureCardId;
    public String pendingCaptureName;

    /** The squad as the Siege engine fields it: filled slots, left to right. */
    public List<String> squadInOrder() {
        List<String> out = new ArrayList<>();
        for (String id : siegeSquad) if (id != null && !id.isBlank() && roster.contains(id)) out.add(id);
        return out;
    }

    public int maxPresetSize() {
        return Math.min(ARENA_PARTY_MAX, Math.max(1, roster.size()));
    }

    public static int xpToNext(int level) {
        return 100 * Math.max(1, level);
    }

    public static final int MAX_LEVEL = 10;
}
