package com.sieglings.campaign;

import com.sieglings.adventure.SiegeLand;
import com.sieglings.model.enums.Element;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Static campaign tables: starters, realm knights, Akhar, formations. */
public final class CampaignContent {

    private CampaignContent() {}

    public record Starter(String cardId, String name, Element element, String landId, String blurb) {}

    public static final List<Starter> STARTERS = List.of(
            new Starter("sundile", "Sundile", Element.FIRE, "fire", "A sun-warmed hatchling from Emberfall."),
            new Starter("cacty", "Cacty", Element.EARTH, "earth", "A prickly companion from Rootwild."),
            new Starter("fawny", "Fawny", Element.ICE, "ice", "A frosted fawn from Frostveil."),
            new Starter("breezee", "Breezee", Element.WIND, "wind", "A playful breeze from Zephyr Reach.")
    );

    /** Realm SiegeKnight id per Land element id (SiegeLand elemental id). */
    public static final Map<String, String> REALM_KNIGHT_BY_LAND = Map.ofEntries(
            // Named campaign NPCs hold Fire / Wind / Ice / Earth; other realms keep roster knights.
            Map.entry("fire", "pyla"),
            Map.entry("earth", "tweeg"),
            Map.entry("wind", "ser-airek"),
            Map.entry("water", "trainer04"),
            Map.entry("ice", "glacia"),
            Map.entry("shadow", "trainer07"),
            Map.entry("electric", "trainer08"),
            Map.entry("metal", "trainer23"),
            Map.entry("undead", "trainer26"),
            Map.entry("psychic", "trainer29"),
            Map.entry("poison", "trainer32"),
            Map.entry("light", "trainer35")
    );

    /** Overworld SiegeKnight NPCs you meet in Sanctuary / their home realm. */
    public static final Map<String, String> SANCTUARY_NPC_KNIGHTS = Map.of(
            "pyla", "fire",
            "ser-airek", "wind",
            "glacia", "ice",
            "tweeg", "earth"
    );

    /** Rival (road) trainer per Land — squire-tier when available. */
    public static final Map<String, String> RIVAL_TRAINER_BY_LAND = Map.ofEntries(
            Map.entry("fire", "trainer01"),
            Map.entry("earth", "trainer12"),
            Map.entry("wind", "trainer14"),
            Map.entry("water", "trainer03"),
            Map.entry("ice", "trainer20"),
            Map.entry("shadow", "trainer16"),
            Map.entry("electric", "trainer18"),
            Map.entry("metal", "trainer22"),
            Map.entry("undead", "trainer25"),
            Map.entry("psychic", "trainer28"),
            Map.entry("poison", "trainer31"),
            Map.entry("light", "trainer34")
    );

    /**
     * The rival squire who guards the Wildlands road to each core realm: the squire of that realm's Knight
     * (docs/STORYBOARD.md; the client's table is js/campaign-story.js). Road duels are named after them.
     */
    public static final Map<String, String> ROAD_RIVAL_SQUIRE = Map.of(
            "fire", "Tessa",
            "earth", "Kellan",
            "ice", "Milo",
            "wind", "Nia"
    );

    /*
     * Act 1 story tables, keyed by the starter's Land id (docs/STORYBOARD.md; the client's copy is
     * js/campaign-story.js and CampaignStoryTablesTest keeps them in step).
     */

    /** The foil: the rival squire whose element beats the starter, by the road they guard. They meet Bob at the
     *  Sanctuary gate for a friendly Siege (his first battle) instead of an Arena duel on their road. */
    public static final Map<String, String> FOIL_ROAD_BY_STARTER_LAND = Map.of(
            "fire", "earth",
            "earth", "wind",
            "ice", "fire",
            "wind", "ice"
    );

    /** Who each Knight (by realm Land id) knights at the end of Quest 1, by the starter's Land id. The affinity
     *  Knight knights the foil, last, in front of Bob; the other three have already done it when he brings their Sigil. */
    public static final Map<String, Map<String, String>> KNIGHTED_BY_STARTER_LAND = Map.of(
            "fire", Map.of("fire", "Kellan", "earth", "Tessa", "ice", "Milo", "wind", "Nia"),
            "earth", Map.of("fire", "Tessa", "earth", "Nia", "ice", "Milo", "wind", "Kellan"),
            "ice", Map.of("fire", "Milo", "earth", "Kellan", "ice", "Tessa", "wind", "Nia"),
            "wind", Map.of("fire", "Tessa", "earth", "Kellan", "ice", "Nia", "wind", "Milo")
    );

    /** The Outer Knight who takes Bob as personal squire at the end of Quest 1 (an element that beats the starter). */
    public static final Map<String, String> OUTER_KNIGHT_BY_STARTER_LAND = Map.of(
            "fire", "trainer04",
            "ice", "trainer32",
            "earth", "trainer23",
            "wind", "trainer08"
    );
    /**
     * Quest 2 (docs/STORYBOARD.md 1.6-1.7). Bob trains with his Outer Knight: first he drives the raiders out of
     * {@link #OUTER_TRAINING_CAVES} Wildlands caves, then he faces the four Outer trials, one per Outer Knight, in
     * {@link #TEMPLE_TRIALS} order (Siege, Arena, Siege, Arena). Passing all four readies his knighting (1.8).
     */
    public static final List<String> OUTER_TRIAL_LANDS = List.of("water", "metal", "electric", "poison");
    public static final Map<String, String> OUTER_KNIGHT_BY_LAND = Map.of(
            "water", "trainer04",
            "metal", "trainer23",
            "electric", "trainer08",
            "poison", "trainer32"
    );
    public static final int OUTER_TRAINING_CAVES = 2;
    /** Outer Siege trials run a step past the temples' (TEMPLE_SIEGE_FLOOR); Outer Knights fight at this level. */
    public static final int OUTER_SIEGE_FLOOR = 6;
    public static final int OUTER_KNIGHT_LEVEL = 5;
    /** The cosmic Legendary that interrupts Bob's knighting (live catalog card; art lives in the catalog). */
    public static final String COSMOSIS_ID = "cosmicoracle";

    /*
     * Act 2: Cosmosis (docs/STORYBOARD.md 2.1-2.6). After the interrupted knighting, the old orders send a worldwide
     * notice (2.1), Bob watches challengers fail to bond with Iternity (2.2), his friends convince him (2.3), and he
     * passes the Elder Trials at the Sanctuary Arena (2.4): each Elder Knight, then their Legendary. Then the Trial of
     * Lords (2.5): twelve Siegelords and Iternity. Then 2.6: Bob and his Outer Knight go hunting for Cosmosis, the foil is
     * revealed to have bonded with it, and the final fight at the Arena, after which Iternity and Cosmosis are both gone.
     */
    public static final List<String> ELDER_TRIAL_LANDS = List.of("light", "shadow", "psychic", "undead");
    public static final Map<String, String> ELDER_KNIGHT_BY_LAND = Map.of(
            "light", "trainer35",
            "shadow", "trainer07",
            "psychic", "trainer29",
            "undead", "trainer26"
    );
    /** Two steps per Elder realm: the Knight's duel, then the Legendary. */
    public static final int ELDER_TRIAL_STEPS = ELDER_TRIAL_LANDS.size() * 2;
    /** Elder Knights fight a level above the Outer Knights. */
    public static final int ELDER_KNIGHT_LEVEL = 6;
    /** The Iternity card's name (the Neutral Legendary in the game's data, art /img/siegelings/iternity.webp). The client's
     *  copy is CampaignStory.ACT2.iternity; change both together. */
    public static final String ITERNITY_NAME = "Iternity";
    /** Iternity's art in the game's data (a cut-out). Also used when the catalog has no Iternity card and a stand-in fights. */
    public static final String ITERNITY_ART = "/img/siegelings/iternity.webp";
    /** The catalog card id used for the Iternity fight when the live catalog has it; otherwise a stand-in Legendary is renamed. */
    public static final String ITERNITY_ID = "iternity";

    /** Dashboard notches for Iternity: Light, Shadow, Undead, and Psychic, one or two on each side. */
    public static java.util.List<com.sieglings.model.Notch> iternityNotches() {
        return java.util.List.of(
                notch("TOP_LEFT", "PSYCHIC"), notch("TOP", "LIGHT"), notch("TOP_RIGHT", "UNDEAD"),
                notch("LEFT", "SHADOW"), notch("RIGHT", "SHADOW"),
                notch("BOTTOM_LEFT", "UNDEAD"), notch("BOTTOM", "LIGHT"), notch("BOTTOM_RIGHT", "PSYCHIC"));
    }

    private static com.sieglings.model.Notch notch(String direction, String element) {
        return new com.sieglings.model.Notch(
                com.sieglings.model.enums.NotchDirection.valueOf(direction),
                com.sieglings.model.enums.Element.valueOf(element));
    }
    /** The title Bob earns by bonding with Iternity (docs/STORYBOARD.md 2.5). */
    public static final String ITERNAL_LORD = "Iternal Lord";

    /*
     * 2.5 The Trial of Lords: the twelve Siegelords, one per element, then Iternity. "Final four" style: three rounds of
     * four Arena duels (the Core Lords, the Outer Lords, the Elder Lords), each round fought back to back. When
     * LORD_ROUND_RESTARTS_ON_LOSS is on, losing a duel sends Bob back to the first Lord of that round. The Siegelords are
     * the SiegeLord-tier trainers already in the trainer catalog. "Siegelord" clashes with the Siege-mode boss tier
     * (open question 2), so the name may change.
     */
    public static final List<String> LORD_TRIAL_LANDS = List.of(
            "fire", "earth", "ice", "wind",
            "water", "metal", "electric", "poison",
            "light", "shadow", "psychic", "undead");
    public static final Map<String, String> SIEGELORD_BY_LAND = Map.ofEntries(
            Map.entry("fire", "trainer10"),
            Map.entry("earth", "trainer13"),
            Map.entry("ice", "trainer21"),
            Map.entry("wind", "trainer15"),
            Map.entry("water", "trainer11"),
            Map.entry("metal", "trainer24"),
            Map.entry("electric", "trainer19"),
            Map.entry("poison", "trainer33"),
            Map.entry("light", "trainer36"),
            Map.entry("shadow", "trainer17"),
            Map.entry("psychic", "trainer30"),
            Map.entry("undead", "trainer27")
    );
    /** Lords per round: four, so twelve Lords make three rounds. */
    public static final int LORD_ROUND_SIZE = 4;
    /** PLACEHOLDER names for the three rounds (the elemental groups in docs/STORYBOARD.md). */
    public static final List<String> LORD_ROUND_NAMES = List.of("The Core Lords", "The Outer Lords", "The Elder Lords");
    public static final boolean LORD_ROUND_RESTARTS_ON_LOSS = true;
    /** Siegelords fight a level above the Elder Knights, one more Siegeling than Bob. */
    public static final int SIEGELORD_LEVEL = 7;
    /** Twelve Lord duels, then Iternity. */
    public static final int LORD_TRIAL_STEPS = LORD_TRIAL_LANDS.size();
    /** Iternity's own ward on top of the Sigil fight tables: it is the strongest thing Bob has faced. */
    public static final int ITERNITY_EXTRA_WARD = 6;
    /** Siegelings beside Iternity: the Sigil fight's escort count, at least this many. */
    public static final int ITERNITY_MIN_ESCORTS = 2;

    /*
     * 2.6 Cosmosis and the rival. The foil has bonded with Cosmosis through a ritual; that bond is how it tracked the
     * party. The final fight is the foil (as trainer) with Cosmosis and a pack of the foil's element, at the Sanctuary
     * Arena at night (PLACEHOLDER place: the storyboard does not say where Bob finds them).
     */
    /** The name Cosmosis fights under (the catalog card may still be called Cosmic Oracle). */
    public static final String COSMOSIS_NAME = "Cosmosis";
    /** Cosmosis's own ward on top of the Sigil fight tables, as Iternity's. */
    public static final int COSMOSIS_EXTRA_WARD = 6;
    /** Siegelings of the foil's element beside Cosmosis. The final team is these four plus Cosmosis. */
    public static final int COSMOSIS_ESCORTS = 4;
    /** Middle square of a 3×3 half: Iternity and Cosmosis open the final fight here. */
    public static final int ARENA_CENTER_ROW = 1;
    public static final int ARENA_CENTER_COL = 1;
    /** The foil has grown since the road: their trainer fights at the Siegelords' level. */
    public static final int FOIL_FINAL_LEVEL = SIEGELORD_LEVEL;

    public static final Map<String, String> OUTER_KNIGHT_ELEMENT_BY_STARTER_LAND = Map.of(
            "fire", "WATER",
            "ice", "POISON",
            "earth", "METAL",
            "wind", "ELECTRIC"
    );

    /** The game currently ends when Bob is assigned to his Outer Knight (end of Quest 1); Raidlord Akhar is Act 3, so his fortress stays sealed. */
    public static final boolean AKHAR_OPEN_IN_QUEST_ONE = false;

    /** The Legendary guarding each element's shrine; beating it earns that element's Sigil. */
    public static final Map<String, String> LEGENDARY_BY_ELEMENT = Map.ofEntries(
            Map.entry("fire", "pylord"),
            Map.entry("ice", "glaciemperor"),
            Map.entry("wind", "aerovane"),
            Map.entry("earth", "gymstone"),
            Map.entry("water", "conchious"),
            Map.entry("electric", "new-siegli"),
            Map.entry("metal", "siegebot"),
            Map.entry("shadow", "penitence"),
            Map.entry("undead", "mors"),
            Map.entry("psychic", "gos"),
            Map.entry("poison", "toxsleaf"),
            Map.entry("light", "patience")
    );

    public static final String AKHAR_ID = "raidlord-akhar";
    public static final String SQUIRE_ID = "squire-bob";

    public static final int OFFICIAL_HP = 50;
    public static final int RIVAL_HP = 25;
    public static final int RALLIES_TO_UNLOCK_AKHAR = 4;
    /** Akhar's fortress opens once this many Legendaries have fallen in their temples. */
    public static final int SIGILS_TO_UNLOCK_AKHAR = 4;

    // ---- Legendary Temples -------------------------------------------------------------------------------
    // Beating a Land's SiegeKnight reveals its temple. Inside: these trials in order, then the Legendary.

    public enum TrialKind { SIEGE, ARENA }

    public static final List<TrialKind> TEMPLE_TRIALS = List.of(TrialKind.SIEGE, TrialKind.ARENA, TrialKind.SIEGE, TrialKind.ARENA);

    /** Siege trial difficulty: floor and segment fed to the Siege enemy generator (elite packs). */
    public static final int TEMPLE_SIEGE_FLOOR = 4;
    /** Arena trial: Temple Warden trainer level and how many more Siegelings than the player it fields. */
    public static final int TEMPLE_WARDEN_LEVEL = 4;
    public static final int TEMPLE_WARDEN_EXTRA = 1;

    // ---- Sigil fights scale with the Arena party ----------------------------------------------------------------
    // Three Siegelings is the expected party, one is near impossible without a strong setup, and two is hard.
    // Bigger parties face more escorts and extra health so a full ArenaTeam still has a real fight. Index =
    // party size (1..ARENA_PARTY_MAX, a bigger party counts as the max); tuned with SigilBalanceSimTest against
    // the targets 1: ~0%, 2: ~25%, 3: ~60%, 4-5: ~65-70% wins (see progress.md, December 11, 2026).

    /** Siegelings beside the Legendary (the board holds five a side, so four at most). */
    static final int[] LEGENDARY_ESCORTS_BY_PARTY = {2, 2, 1, 1, 2, 2};
    /** Extra max health for the Legendary itself; the enemy side's starting health grows by the same amount. */
    static final int[] LEGENDARY_WARD_BY_PARTY = {0, 0, 0, 0, 0, 4};
    /** Extra max health for each escort. */
    static final int[] LEGENDARY_ESCORT_WARD_BY_PARTY = {0, 0, 5, 0, 0, 8};

    private static int byParty(int[] table, int partySize) {
        return table[Math.max(1, Math.min(table.length - 1, partySize))];
    }

    public static int legendaryEscorts(int partySize) { return byParty(LEGENDARY_ESCORTS_BY_PARTY, partySize); }

    public static int legendaryWard(int partySize) { return byParty(LEGENDARY_WARD_BY_PARTY, partySize); }

    public static int legendaryEscortWard(int partySize) { return byParty(LEGENDARY_ESCORT_WARD_BY_PARTY, partySize); }

    public static final Map<String, String> TEMPLE_NAME_BY_LAND = Map.ofEntries(
            Map.entry("ice", "Glacier Temple"),
            Map.entry("earth", "Rootheart Temple"),
            Map.entry("fire", "Cinder Temple"),
            Map.entry("wind", "Skyspire Temple"),
            // The owner's names for the Outer and Elder realms' temples (2026-12-22, from the region atlas draft, #1412).
            Map.entry("water", "Conch Vault"),
            Map.entry("metal", "Iron Foundry Depths"),
            Map.entry("electric", "Thunder Relay Tower"),
            Map.entry("poison", "Glassroot Conservatory"),
            Map.entry("light", "Temple of the First Lantern"),
            Map.entry("shadow", "The Unlit Archive"),
            Map.entry("psychic", "The Folded Observatory"),
            Map.entry("undead", "Crypt of the Last Watch"));

    /** What the realm's knight tells you about the temple once you beat them. */
    public static final Map<String, String> TEMPLE_LORE_BY_LAND = Map.of(
            "ice", "Glacia: “Beneath Frostveil's snow sleeps the Glacier Temple. Pass its trials and Glaciemperor will face you. Do not let the cold make you slow.”",
            "earth", "Tweeg: “The Rootheart Temple grows under the oldest grove in Rootwild. Gymstone waits past its trials. Dig in, Squire.”",
            "fire", "Pyla: “The Cinder Temple burns at the heart of Emberfall. Its keepers test every challenger before Pylord rises. Bring water you trust.”",
            "wind", "Airek: “The Skyspire Temple stands where the gales meet over Zephyr Reach. Clear its trials and Aerovane will take the sky against you.”");

    public static String templeName(String landId, String landName) {
        String named = landId == null ? null : TEMPLE_NAME_BY_LAND.get(landId);
        return named != null ? named : (landName == null ? "Legendary Temple" : landName + " Temple");
    }

    /** The temple's name for use after "the" in a sentence: some names carry their own ("The Unlit Archive"). */
    public static String templeNameAfterThe(String landId, String landName) {
        String name = templeName(landId, landName);
        return name.startsWith("The ") ? name.substring(4) : name;
    }

    /**
     * Player-side default cells for N=1..5 (row, col) on the player's 3×3 half. Row 2 is
     * the front line (it faces the enemy's row 2; EffectService targets rows 2 → 0), so
     * defaults fill the front first.
     */
    public static final int[][] PLAYER_SLOTS = {{2, 1}, {2, 0}, {2, 2}, {1, 1}, {1, 0}};
    /** Enemy-side placement cells (mirror of Gauntlet pack slots). */
    public static final int[][] ENEMY_SLOTS = {{2, 1}, {2, 0}, {2, 2}, {1, 1}, {1, 0}};

    /**
     * The SiegeKnight who senses a shared affinity with the starter you pick in the
     * prologue and invites you to their Land: your opening quest. Keyed by starter
     * Land id; matches SANCTUARY_NPC_KNIGHTS.
     */
    public static final Map<String, String> AFFINITY_KNIGHT_NAME = Map.of(
            "fire", "Pyla",
            "earth", "Tweeg",
            "ice", "Glacia",
            "wind", "Ser Airek"
    );

    /** Siegelings of the starter's element to rally on the way, before facing that Knight. */
    public static final int OPENING_RALLY_TARGET = 2;

    public static Starter starterById(String id) {
        if (id == null) return null;
        for (Starter s : STARTERS) {
            if (s.cardId().equalsIgnoreCase(id)) return s;
        }
        return null;
    }

    public static List<SiegeLand> elementalLands() {
        return SiegeLand.ALL.stream().filter(l -> "ELEMENTAL".equals(l.kind())).toList();
    }

    public static Map<String, Object> starterJson(Starter s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.cardId());
        m.put("name", s.name());
        m.put("element", s.element().name());
        m.put("landId", s.landId());
        m.put("blurb", s.blurb());
        SiegeLand land = SiegeLand.byId(s.landId());
        if (land != null) {
            m.put("landName", land.name());
            m.put("background", land.background());
        }
        return m;
    }

    /** Arena battles field at most three Siegelings a side, whatever the roster size. */
    public static int partySizeFor(CampaignRun.ArenaKind kind, int rosterSize) {
        return Math.min(CampaignRun.ARENA_PARTY_MAX, Math.max(1, rosterSize));
    }

    public static int playerHpFor(CampaignRun.ArenaKind kind) {
        return kind == CampaignRun.ArenaKind.RIVAL || kind == CampaignRun.ArenaKind.AMBUSH ? RIVAL_HP : OFFICIAL_HP;
    }
}
