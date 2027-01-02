package com.sieglings.adventure;

import com.sieglings.model.TrainerCard;
import com.sieglings.model.enums.Element;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Package bridge so Campaign mode can run a one-off Siege AP capture without
 * living inside {@link SiegeService}'s expedition lifecycle.
 */
@Service
public class CampaignWildSupport {

    @Autowired private SiegeContentService content;
    @Autowired private SiegeCombatEngine combat;
    @Autowired private SiegeService siegeService;

    private final Map<String, SiegeRun> byCampaignToken = new ConcurrentHashMap<>();
    private final Map<String, Integer> fleeTries = new ConcurrentHashMap<>();
    private final java.util.Set<String> fled = ConcurrentHashMap.newKeySet();

    public record StartResult(String captureCardId, String captureName) {}

    public StartResult start(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                             SiegeLand land, Random rng) {
        return start(campaignToken, squire, party, land, rng, null);
    }

    /**
     * @param leadCardId the roaming Siegeling Bob walked into: it leads the wild pack (and
     *                   is what a win catches); null lets the pack pick its own lead.
     */
    public StartResult start(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                             SiegeLand land, Random rng, String leadCardId) {
        SiegeRun siege = new SiegeRun("campaign-wild-" + campaignToken);
        siege.setKnightId(squire.getId());
        siege.setKnightName(squire.getName());
        siege.setKnightElement(squire.getElement());
        siege.setKnightPassive(KnightPassive.HEALTH);
        siege.setKnightPassiveValue(1);
        siege.setKnightPassiveDesc("Front Row allies gain +1 max Health");
        siege.setKnightUnit(content.toKnightCombatant(squire));
        siege.setKnightActive(content.knightActiveSpec(squire));

        int slot = 0;
        for (Map.Entry<String, SieglingGrowth> fighter : party.entrySet()) {
            if (slot >= 3) break;
            var opt = content.findAnySiegling(fighter.getKey());
            if (opt.isEmpty()) continue;
            Combatant member = content.toPartyCombatant(opt.get(), slot, fighter.getValue());
            siege.getParty().add(member);
            siege.getDeckTemplates().addAll(content.deckCardsFor(opt.get(), member.getId(), fighter.getValue()));
            slot++;
        }
        if (siege.getParty().isEmpty()) {
            throw new IllegalStateException("No warband ready for a wild capture.");
        }
        if (siege.getKnightActive() != null) {
            siege.getDeckTemplates().add(new SiegeCard("knightcard", "knight-" + squire.getId(), siege.getKnightActive()));
        }
        siege.setLand(land);
        siege.getMap().add(new SiegeNode(0, 0, 0, NodeType.BATTLE, "Wild encounter"));
        siege.setCurrentNodeId(0);

        List<Element> palette = land.weightedPalette(List.of(land.elements().get(0)));
        // Open-world fights are three a side; their strength still follows the warband's size.
        List<Combatant> foes = content.generateEnemies(NodeType.BATTLE, 1,
                Math.max(1, siege.getParty().size()), 0, rng, palette, foeHealth(party), foeDamage(party), 3);
        if (foes.isEmpty()) {
            throw new IllegalStateException("No wild Siegelings appeared.");
        }
        // Local catalogs often lack uploaded cardArtUrl, so shadeCard leaves foes
        // nameless-of-art. Assign a SiegeSprites-backed card id so the campaign UI
        // can crop idle strips (and captures can resolve to a real roster card).
        java.util.Set<String> avoid = new java.util.HashSet<>(party.keySet());
        for (Combatant foe : foes) {
            paintFoeSilhouette(foe, avoid, rng);
            if (foe.getDisplayCardId() != null) avoid.add(foe.getDisplayCardId());
        }
        Combatant primary = foes.get(0);
        if (leadCardId != null && content.findAnySiegling(leadCardId).isPresent()) {
            primary.setArtCardId(leadCardId);
            // A pack member built from a real card shows that card; repoint it at the lead.
            if (primary.getDisplayCardId() != null && !leadCardId.equals(primary.getDisplayCardId())) {
                primary.setSourceCardId(leadCardId);
            }
            content.findAnySiegling(leadCardId).ifPresent(s -> primary.setShadeOf(s.getName()));
        }
        String captureId = primary.getDisplayCardId();
        combat.startBattle(siege, NodeType.BATTLE, foes, rng);
        announceFoeLevel(siege, party);
        byCampaignToken.put(campaignToken, siege);
        String captureName = primary.getShadeOf() != null
                ? ("Shade of " + primary.getShadeOf())
                : primary.getName();
        return new StartResult(captureId, captureName);
    }

    /**
     * A Legendary Temple Siege trial: an elite pack of the Land's element at the given floor/segment, nothing to catch.
     */
    public void startTrial(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                           SiegeLand land, Random rng, int floor, int segment) {
        startPack(campaignToken, squire, party, land, rng, NodeType.ELITE, floor, segment, "Temple trial");
    }

    /** Quest 2: an Outer trial's Siege, an elite pack of the Outer Knight's element (no capture). */
    public void startOuterTrial(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                                SiegeLand land, Random rng, int floor) {
        startPack(campaignToken, squire, party, land, rng, NodeType.ELITE, floor, 2, "Outer trial");
    }

    /**
     * A friendly Siege against a rival squire's team (Bob's first battle, the Siege tutorial): an ordinary
     * first-floor pack of the rival's element, nothing to catch.
     */
    public void startSpar(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                          SiegeLand land, Random rng) {
        startPack(campaignToken, squire, party, land, rng, NodeType.BATTLE, 1, 0, "Friendly siege");
    }

    /** A raider's ambush fought the old way: a three-a-side pack of the area's element, nothing to catch. */
    public void startRaider(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                            SiegeLand land, Random rng) {
        startPack(campaignToken, squire, party, land, rng, NodeType.BATTLE, 1, 1, "Raider siege", 3);
    }

    private void startPack(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                           SiegeLand land, Random rng, NodeType type, int floor, int segment, String label) {
        startPack(campaignToken, squire, party, land, rng, type, floor, segment, label, 0);
    }

    /** @param foeCount how many foes to field; 0 lets the encounter pick its usual squad. */
    private void startPack(String campaignToken, TrainerCard squire, Map<String, SieglingGrowth> party,
                           SiegeLand land, Random rng, NodeType type, int floor, int segment, String label, int foeCount) {
        SiegeRun siege = new SiegeRun("campaign-temple-" + campaignToken);
        siege.setKnightId(squire.getId());
        siege.setKnightName(squire.getName());
        siege.setKnightElement(squire.getElement());
        siege.setKnightPassive(KnightPassive.HEALTH);
        siege.setKnightPassiveValue(1);
        siege.setKnightPassiveDesc("Front Row allies gain +1 max Health");
        siege.setKnightUnit(content.toKnightCombatant(squire));
        siege.setKnightActive(content.knightActiveSpec(squire));
        int slot = 0;
        for (Map.Entry<String, SieglingGrowth> fighter : party.entrySet()) {
            if (slot >= 3) break;
            var opt = content.findAnySiegling(fighter.getKey());
            if (opt.isEmpty()) continue;
            Combatant member = content.toPartyCombatant(opt.get(), slot, fighter.getValue());
            siege.getParty().add(member);
            siege.getDeckTemplates().addAll(content.deckCardsFor(opt.get(), member.getId(), fighter.getValue()));
            slot++;
        }
        if (siege.getParty().isEmpty()) throw new IllegalStateException("No warband ready for the battle.");
        if (siege.getKnightActive() != null) {
            siege.getDeckTemplates().add(new SiegeCard("knightcard", "knight-" + squire.getId(), siege.getKnightActive()));
        }
        siege.setLand(land);
        siege.getMap().add(new SiegeNode(0, 0, 0, type, label));
        siege.setCurrentNodeId(0);
        List<Element> palette = land.weightedPalette(List.of(land.elements().get(0)));
        List<Combatant> foes = content.generateEnemies(type, Math.max(1, floor), Math.max(1, siege.getParty().size()),
                Math.max(0, segment), rng, palette, foeHealth(party), foeDamage(party), foeCount);
        if (foes.isEmpty()) throw new IllegalStateException("The temple stands empty.");
        java.util.Set<String> avoid = new java.util.HashSet<>(party.keySet());
        for (Combatant foe : foes) {
            paintFoeSilhouette(foe, avoid, rng);
            if (foe.getDisplayCardId() != null) avoid.add(foe.getDisplayCardId());
        }
        combat.startBattle(siege, type, foes, rng);
        announceFoeLevel(siege, party);
        byCampaignToken.put(campaignToken, siege);
    }

    /** Siege foes are not built from cards, so a level is a share of their HP and damage: about what it gives an ally here. */
    static double foeHealth(Map<String, SieglingGrowth> party) { return 1 + 0.03 * (SieglingGrowth.foeLevel(party.values()) - 1); }
    static double foeDamage(Map<String, SieglingGrowth> party) { return 1 + 0.04 * (SieglingGrowth.foeLevel(party.values()) - 1); }

    private static void announceFoeLevel(SiegeRun siege, Map<String, SieglingGrowth> party) {
        int level = SieglingGrowth.foeLevel(party.values());
        if (level > 1) siege.getBattle().log("Your foes have grown to level " + level + ".");
    }

    /** Bonded allies open with more HP. {@code healthByCard} is in card Health, which is worth 4 HP here (toPartyCombatant). */
    public void addBondHealth(String campaignToken, Map<String, Integer> healthByCard) {
        for (Combatant ally : require(campaignToken).getParty()) {
            int health = healthByCard.getOrDefault(ally.getSourceCardId(), 0);
            if (health > 0 && ally.isAlive()) ally.addBattleMaxHp(health * 4);
        }
    }

    /** Element → shipped sprite sheets (see siege-sprites.js). */
    private static final Map<Element, String[]> SPRITE_BY_ELEMENT = Map.ofEntries(
            Map.entry(Element.FIRE, new String[] { "sundile", "raydile", "solgator" }),
            Map.entry(Element.EARTH, new String[] { "cacty", "jackedty", "cactyjackedty" }),
            Map.entry(Element.WIND, new String[] { "breezee", "gagglestand", "hurricrane" }),
            Map.entry(Element.ICE, new String[] { "fawny", "chilldoe", "frostag" }),
            Map.entry(Element.WATER, new String[] { "draco", "dracoil" }),
            Map.entry(Element.POISON, new String[] { "squirebud", "floraknight", "generoot" }),
            Map.entry(Element.LIGHT, new String[] { "squirebud", "floraknight" }),
            Map.entry(Element.SHADOW, new String[] { "draco", "dracoil" }),
            Map.entry(Element.METAL, new String[] { "cacty", "jackedty" }),
            Map.entry(Element.ELECTRIC, new String[] { "sundile", "raydile" }),
            Map.entry(Element.PSYCHIC, new String[] { "fawny", "chilldoe" }),
            Map.entry(Element.UNDEAD, new String[] { "draco", "squirebud" }));

    private void paintFoeSilhouette(Combatant foe, java.util.Set<String> avoid, Random rng) {
        if (foe.getDisplayCardId() != null) return;
        String[] pool = SPRITE_BY_ELEMENT.getOrDefault(foe.getElement(),
                new String[] { "squirebud", "sundile", "cacty", "breezee", "fawny" });
        List<String> picks = new ArrayList<>();
        for (String id : pool) {
            if (!avoid.contains(id)) picks.add(id);
        }
        if (picks.isEmpty()) {
            for (String id : pool) picks.add(id);
        }
        String id = picks.get(rng.nextInt(picks.size()));
        foe.setArtCardId(id);
        content.findAnySiegling(id).ifPresent(s -> foe.setShadeOf(s.getName()));
    }

    public void play(String campaignToken, String cardInstanceId, String targetId, Random rng) {
        SiegeRun siege = require(campaignToken);
        SiegeCombatEngine.PlayResult result = combat.playCard(siege, cardInstanceId, targetId, rng);
        if (!result.ok) throw new IllegalArgumentException(result.message);
    }

    public void endTurn(String campaignToken, Random rng) {
        SiegeRun siege = require(campaignToken);
        combat.endPlayerTurn(siege, rng);
    }

    public void useUltimate(String campaignToken, Random rng) {
        SiegeRun siege = require(campaignToken);
        SiegeCombatEngine.PlayResult result = combat.useKnightUltimate(siege, rng);
        if (!result.ok) throw new IllegalArgumentException(result.message);
    }

    /**
     * Try to run from a wild fight. The odds follow team Speed (faster warbands get away more often) and climb 15% with
     * every failed try, held between 25% and 90%. A failed try spends the turn: the enemy acts as after End Turn.
     * A successful one ends the battle with no winner; {@link #fled} tells the campaign it was an escape, not a loss.
     */
    public boolean flee(String campaignToken, Random rng) {
        SiegeRun siege = require(campaignToken);
        SiegeBattle battle = siege.getBattle();
        if (battle.getPhase() != BattlePhase.PLAYER_INPUT) throw new IllegalStateException("Wait for your turn to run.");
        int tries = fleeTries.merge(campaignToken, 1, Integer::sum);
        int odds = fleeOdds(battle.getPlayerSpeed(), battle.getEnemySpeed(), tries);
        if (rng.nextInt(100) < odds) {
            battle.log("You got away safely!");
            battle.event("fled", "odds", odds);
            battle.setPhase(BattlePhase.LOST);
            fled.add(campaignToken);
            return true;
        }
        battle.log("Couldn't get away! (" + odds + "% chance)");
        battle.event("fleeFailed", "odds", odds);
        battle.setActionPoints(0);   // the attempt is the turn: nothing left over to bank as Knight Charge
        combat.endPlayerTurn(siege, rng);
        return false;
    }

    static int fleeOdds(int playerSpeed, int enemySpeed, int tries) {
        double ratio = (playerSpeed + 1.0) / (enemySpeed + 1.0);
        int odds = (int) Math.round(20 + 30 * ratio) + 15 * (tries - 1);
        return Math.max(25, Math.min(90, odds));
    }

    public boolean fled(String campaignToken) {
        return fled.contains(campaignToken);
    }

    public boolean isOver(String campaignToken) {
        SiegeRun siege = byCampaignToken.get(campaignToken);
        if (siege == null) return true;
        SiegeBattle battle = siege.getBattle();
        return battle != null && battle.isOver();
    }

    public boolean won(String campaignToken) {
        SiegeRun siege = byCampaignToken.get(campaignToken);
        if (siege == null) return false;
        SiegeBattle battle = siege.getBattle();
        return battle != null && battle.getPhase() == BattlePhase.WON;
    }

    public void clear(String campaignToken) {
        byCampaignToken.remove(campaignToken);
        fleeTries.remove(campaignToken);
        fled.remove(campaignToken);
    }

    /** Use the same battle payload and event stream as a regular Siege expedition. */
    public Map<String, Object> battleView(String campaignToken) {
        return siegeService.serialize(require(campaignToken));
    }

    /** Compact read-only snapshot for the campaign resume screen; null when no live battle is open. */
    public Map<String, Object> summary(String campaignToken) {
        SiegeRun siege = byCampaignToken.get(campaignToken);
        if (siege == null || siege.getBattle() == null) return null;
        SiegeBattle battle = siege.getBattle();
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("turn", Math.max(1, battle.getRoundNumber()));
        if (siege.getLand() != null && !siege.getLand().elements().isEmpty()) {
            out.put("element", siege.getLand().elements().get(0).name().toLowerCase());
        }
        List<Map<String, Object>> playerUnits = new ArrayList<>();
        List<Map<String, Object>> enemyUnits = new ArrayList<>();
        int playerHp = 0, playerMaxHp = 0, enemyHp = 0, enemyMaxHp = 0;
        for (Combatant c : battle.getCombatants()) {
            if (c == null || c.isKnight()) continue;
            Map<String, Object> row = new java.util.LinkedHashMap<>();
            row.put("id", c.getDisplayCardId() != null ? c.getDisplayCardId() : c.getId());
            row.put("name", c.getName());
            row.put("element", c.getElement() == null ? "NEUTRAL" : c.getElement().name());
            row.put("hp", Math.max(0, c.getHp()));
            row.put("maxHp", Math.max(1, c.getMaxHp()));
            if (c.getArtUrl() != null) row.put("artUrl", c.getArtUrl());
            if (c.getSide() == Side.PLAYER) {
                playerHp += Math.max(0, c.getHp());
                playerMaxHp += Math.max(1, c.getMaxHp());
                if (c.isAlive()) playerUnits.add(row);
            } else {
                enemyHp += Math.max(0, c.getHp());
                enemyMaxHp += Math.max(1, c.getMaxHp());
                if (c.isAlive()) enemyUnits.add(row);
            }
        }
        out.put("playerHp", playerHp);
        out.put("playerMaxHp", Math.max(1, playerMaxHp));
        out.put("enemyHp", enemyHp);
        out.put("enemyMaxHp", Math.max(1, enemyMaxHp));
        out.put("playerUnits", playerUnits);
        out.put("enemyUnits", enemyUnits);
        return out;
    }

    private SiegeRun require(String campaignToken) {
        SiegeRun siege = byCampaignToken.get(campaignToken);
        if (siege == null || siege.getBattle() == null) {
            throw new IllegalStateException("No wild battle in progress.");
        }
        return siege;
    }
}
