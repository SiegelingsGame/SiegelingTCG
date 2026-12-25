package com.sieglings.model;

import com.sieglings.model.enums.Element;

import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/**
 * Represents a player's state: deck, hand, discard, trainer, and energy.
 */
public class Player {
    private static final int STARTING_HEALTH = 50;

    private String name;
    private boolean isHuman;
    private List<Card> deck = new ArrayList<>();
    private List<Card> hand = new ArrayList<>();
    private List<Card> discard = new ArrayList<>();
    private TrainerCard activeTrainer;
    private int health = STARTING_HEALTH;
    /** Gauntlet runs start sides below the standard 50 and cap heals there, so the ceiling is per player. */
    private int maxHealth = STARTING_HEALTH;
    private String accountUserId;
    private String loadoutLabel;
    /** Cosmetic selected by this account; the default is neutral and never comes from the trainer element. */
    private String battlefieldSkinId = "elemental-confluence";

    private int fireEnergy;
    private int earthEnergy;
    private int windEnergy;
    private int waterEnergy;
    private int iceEnergy;
    private int shadowEnergy;
    private int electricEnergy;
    private int metalEnergy;
    private int undeadEnergy;
    private int psychicEnergy;
    private int poisonEnergy;
    private int lightEnergy;
    private boolean mistActive;
    /**
     * Combo points still able to pay a cost this phase. Each one counts as 1 energy
     * of every element it contains, and as 1 toward {@link #sumPooledEnergy()}.
     * Spending a spell removes the combo it paid with, so the same point cannot
     * also pay the other element. Mid-phase recalculation rebuilds the list from
     * the board but leaves spent lattice points out, matching solid-energy debt.
     * Board {@code comboPoints} stay put: combo requirements still read the live links.
     */
    private final List<List<Element>> spendableCombos = new ArrayList<>();
    private final List<String> spendableComboKeys = new ArrayList<>();
    private final LinkedHashSet<String> spentComboKeys = new LinkedHashSet<>();
    private final Map<Element, Integer> temporaryEnergyAdjustments = new EnumMap<>(Element.class);
    /**
     * Energy from an active {@code energy_boost}. Live from the moment the card resolves,
     * through the owner's next Setup phase, and dropped as the Battle phase opens.
     */
    private final Map<Element, Integer> overchargeEnergy = new EnumMap<>(Element.class);

    /** Counts for the current match; persisted to match_history for registered users. */
    private int spellsCastThisMatch;
    private int trapsSprungThisMatch;
    private int opponentSieglingsDefeatedThisMatch;

    public Player() {}

    public Player(String name, boolean isHuman) {
        this.name = name;
        this.isHuman = isHuman;
    }

    public void shuffleDeck() {
        Collections.shuffle(deck);
    }

    public Card drawCard() {
        if (deck.isEmpty()) return null;
        Card card = deck.remove(0);
        hand.add(card);
        return card;
    }

    /**
     * Placement and casting find a hand card by id, which picks the first copy. Gauntlet copies
     * of one card can carry different upgrades, so the copy the player actually picked is
     * swapped into that first slot. The two share an id, so the hand still reads the same.
     */
    public void preferHandCopy(String cardId, Integer handIndex) {
        if (cardId == null || handIndex == null || handIndex < 0 || handIndex >= hand.size()) {
            return;
        }
        Card picked = hand.get(handIndex);
        if (!cardId.equals(picked.getId())) {
            return;
        }
        for (int i = 0; i < handIndex; i++) {
            if (cardId.equals(hand.get(i).getId())) {
                hand.set(handIndex, hand.get(i));
                hand.set(i, picked);
                return;
            }
        }
    }

    public void removeFromHand(Card card) {
        hand.remove(card);
    }

    public void takeDirectDamage(int amount) {
        health = Math.max(0, health - Math.max(0, amount));
    }

    public void healPlayer(int amount) {
        health = Math.min(maxHealth, health + Math.max(0, amount));
    }

    public void mulliganHand(int handSize) {
        deck.addAll(hand);
        hand.clear();
        shuffleDeck();
        for (int i = 0; i < handSize; i++) {
            drawCard();
        }
    }

    /**
     * Shuffles the chosen hand cards into the deck, then draws the same number of replacements.
     * Indices are 0-based positions in the current hand before any removal.
     */
    public void mulliganHandAtIndices(List<Integer> indices) {
        mulliganHandAtIndices(indices, true);
    }

    /**
     * Returns chosen hand cards into the deck, then draws the same number of replacements.
     * When {@code shuffle} is false, returned cards go to the bottom and the top of the
     * deck stays intact — used by the Arena tutorial so a practice redraw cannot scramble
     * the scripted lesson order.
     */
    public void mulliganHandAtIndices(List<Integer> indices, boolean shuffle) {
        if (indices == null || indices.isEmpty()) {
            return;
        }
        int n = hand.size();
        LinkedHashSet<Integer> unique = new LinkedHashSet<>(indices);
        for (int i : unique) {
            if (i < 0 || i >= n) {
                throw new IllegalArgumentException("Invalid hand index for mulligan: " + i);
            }
        }
        List<Integer> slots = new ArrayList<>(unique);
        List<Card> returning = new ArrayList<>();
        for (int idx : slots) {
            returning.add(hand.get(idx));
        }
        deck.addAll(returning);
        if (shuffle) {
            shuffleDeck();
        }
        for (int idx : slots) {
            if (!deck.isEmpty()) {
                hand.set(idx, deck.remove(0));
            }
        }
    }

    public int getTemporaryEnergyAdjustment(Element element) {
        if (element == null) {
            return 0;
        }
        return temporaryEnergyAdjustments.getOrDefault(element, 0);
    }

    public void adjustTemporaryEnergy(Element element, int delta) {
        if (element == null || delta == 0) {
            return;
        }
        int next = temporaryEnergyAdjustments.getOrDefault(element, 0) + delta;
        if (next == 0) {
            temporaryEnergyAdjustments.remove(element);
        } else {
            temporaryEnergyAdjustments.put(element, next);
        }
    }

    public void clearTemporaryEnergyAdjustments() {
        temporaryEnergyAdjustments.clear();
        clearSpentCombos();
    }

    /** Spent combos come back at the same time solid spell spends restore: the owner's next Draw. */
    public void clearSpentCombos() {
        spentComboKeys.clear();
    }

    /** Turns on an active energy buff. It counts from right now. */
    public void addOverchargeEnergy(Element element, int amount) {
        if (element == null || amount <= 0) {
            return;
        }
        overchargeEnergy.merge(element, amount, Integer::sum);
    }

    /**
     * Spends from a live overcharge first. Returns how much of {@code amount} came out of the
     * surge so callers can avoid booking that portion as claim-style temporary debt — otherwise
     * the debt would outlive {@link #clearOverchargeEnergy()} and steal board energy at Battle.
     */
    public int consumeOverchargeEnergy(Element element, int amount) {
        if (element == null || amount <= 0) {
            return 0;
        }
        int available = overchargeEnergy.getOrDefault(element, 0);
        int used = Math.min(available, amount);
        if (used <= 0) {
            return 0;
        }
        int remaining = available - used;
        if (remaining == 0) {
            overchargeEnergy.remove(element);
        } else {
            overchargeEnergy.put(element, remaining);
        }
        return used;
    }

    /** The Battle phase opening is where an overcharge always ends. */
    public void clearOverchargeEnergy() {
        overchargeEnergy.clear();
    }

    public int getOverchargeEnergy(Element element) {
        if (element == null) {
            return 0;
        }
        return overchargeEnergy.getOrDefault(element, 0);
    }

    public Map<Element, Integer> getOverchargeEnergyTotals() {
        return Collections.unmodifiableMap(overchargeEnergy);
    }

    /** True while an active energy buff is riding on this side's pool. */
    public boolean isOvercharged() {
        return overchargeEnergy.values().stream().anyMatch(amount -> amount != null && amount > 0);
    }

    /** Solid pools plus one for each unspent combo (used for the setup placement budget and Neutral costs). */
    public int sumPooledEnergy() {
        return fireEnergy + earthEnergy + windEnergy + waterEnergy + iceEnergy + shadowEnergy
                + electricEnergy + metalEnergy + undeadEnergy + psychicEnergy + poisonEnergy + lightEnergy
                + spendableCombos.size();
    }

    public void setSpendableCombos(List<List<Element>> combos) {
        refillSpendableCombos(null, combos);
    }

    /**
     * Rebuilds unspent combos from the live board. A lattice point spent this phase
     * stays spent even if energy is recalculated after a placement, claim, or state poll.
     */
    public void refillSpendableCombos(List<String> keys, List<List<Element>> combos) {
        spendableCombos.clear();
        spendableComboKeys.clear();
        if (combos == null) {
            spentComboKeys.clear();
            return;
        }
        LinkedHashSet<String> liveKeys = new LinkedHashSet<>();
        for (int i = 0; i < combos.size(); i++) {
            List<Element> combo = combos.get(i);
            if (combo == null || combo.isEmpty()) {
                continue;
            }
            String key = (keys != null && i < keys.size() && keys.get(i) != null && !keys.get(i).isBlank())
                    ? keys.get(i)
                    : "anon:" + i;
            liveKeys.add(key);
            if (spentComboKeys.contains(key)) {
                continue;
            }
            spendableComboKeys.add(key);
            spendableCombos.add(List.copyOf(combo));
        }
        spentComboKeys.retainAll(liveKeys);
    }

    public List<List<Element>> getSpendableCombos() {
        return Collections.unmodifiableList(spendableCombos);
    }

    /** How many unspent combos can pay {@code element}. Neutral accepts any combo. */
    public int comboCredit(Element element) {
        if (element == null) {
            return 0;
        }
        if (element == Element.NEUTRAL) {
            return spendableCombos.size();
        }
        int credit = 0;
        for (List<Element> combo : spendableCombos) {
            if (combo.contains(element)) {
                credit++;
            }
        }
        return credit;
    }

    /**
     * Spends one combo that can pay {@code element}. Prefers the combo with the
     * fewest elements so a three-way point stays available when a narrower one can pay.
     */
    public boolean consumeCombo(Element element) {
        if (element == null || spendableCombos.isEmpty()) {
            return false;
        }
        int best = -1;
        for (int i = 0; i < spendableCombos.size(); i++) {
            List<Element> combo = spendableCombos.get(i);
            if (element != Element.NEUTRAL && !combo.contains(element)) {
                continue;
            }
            if (best < 0 || combo.size() < spendableCombos.get(best).size()) {
                best = i;
            }
        }
        if (best < 0) {
            return false;
        }
        if (best < spendableComboKeys.size()) {
            spentComboKeys.add(spendableComboKeys.remove(best));
        }
        spendableCombos.remove(best);
        return true;
    }

    public int getSpellsCastThisMatch() {
        return spellsCastThisMatch;
    }

    public int getTrapsSprungThisMatch() {
        return trapsSprungThisMatch;
    }

    public int getOpponentSieglingsDefeatedThisMatch() {
        return opponentSieglingsDefeatedThisMatch;
    }

    public void incrementSpellsCastThisMatch() {
        spellsCastThisMatch++;
    }

    public void incrementTrapsSprungThisMatch() {
        trapsSprungThisMatch++;
    }

    public void addOpponentSieglingsDefeatedThisMatch(int delta) {
        if (delta > 0) {
            opponentSieglingsDefeatedThisMatch += delta;
        }
    }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public boolean isHuman() { return isHuman; }
    public List<Card> getDeck() { return deck; }
    public void setDeck(List<Card> deck) { this.deck = deck; }
    public List<Card> getHand() { return hand; }
    public List<Card> getDiscard() { return discard; }
    public TrainerCard getActiveTrainer() { return activeTrainer; }
    public void setActiveTrainer(TrainerCard activeTrainer) { this.activeTrainer = activeTrainer; }
    public int getFireEnergy() { return fireEnergy; }
    public void setFireEnergy(int fireEnergy) { this.fireEnergy = fireEnergy; }
    public int getEarthEnergy() { return earthEnergy; }
    public void setEarthEnergy(int earthEnergy) { this.earthEnergy = earthEnergy; }
    public int getWindEnergy() { return windEnergy; }
    public void setWindEnergy(int windEnergy) { this.windEnergy = windEnergy; }
    public int getWaterEnergy() { return waterEnergy; }
    public void setWaterEnergy(int waterEnergy) { this.waterEnergy = waterEnergy; }
    public int getIceEnergy() { return iceEnergy; }
    public void setIceEnergy(int iceEnergy) { this.iceEnergy = iceEnergy; }
    public int getShadowEnergy() { return shadowEnergy; }
    public void setShadowEnergy(int shadowEnergy) { this.shadowEnergy = shadowEnergy; }
    public int getElectricEnergy() { return electricEnergy; }
    public void setElectricEnergy(int electricEnergy) { this.electricEnergy = electricEnergy; }
    public int getMetalEnergy() { return metalEnergy; }
    public void setMetalEnergy(int metalEnergy) { this.metalEnergy = metalEnergy; }
    public int getUndeadEnergy() { return undeadEnergy; }
    public void setUndeadEnergy(int undeadEnergy) { this.undeadEnergy = undeadEnergy; }
    public int getPsychicEnergy() { return psychicEnergy; }
    public void setPsychicEnergy(int psychicEnergy) { this.psychicEnergy = psychicEnergy; }
    public int getPoisonEnergy() { return poisonEnergy; }
    public void setPoisonEnergy(int poisonEnergy) { this.poisonEnergy = poisonEnergy; }
    public int getLightEnergy() { return lightEnergy; }
    public void setLightEnergy(int lightEnergy) { this.lightEnergy = lightEnergy; }
    public boolean isMistActive() { return mistActive; }
    public void setMistActive(boolean mistActive) { this.mistActive = mistActive; }
    public int getHealth() { return health; }
    public void setHealth(int health) { this.health = Math.max(0, Math.min(maxHealth, health)); }
    public int getMaxHealth() { return maxHealth; }
    /** Sets the ceiling and refills to it; only called while a match is being built. */
    public void setMaxHealthAndRefill(int maxHealth) {
        this.maxHealth = Math.max(1, maxHealth);
        this.health = this.maxHealth;
    }
    public String getAccountUserId() { return accountUserId; }

    /**
     * The owner's card finishes (lower-cased card id -> SP / HOLO / GOLD), read once
     * per match so a state poll never goes back to Firestore. Null = not loaded yet.
     * A finish bought mid-match shows from the next match.
     */
    private transient java.util.Map<String, String> cardFinishes;
    public java.util.Map<String, String> getCardFinishes() { return cardFinishes; }
    public void setCardFinishes(java.util.Map<String, String> cardFinishes) { this.cardFinishes = cardFinishes; }
    public void setAccountUserId(String accountUserId) { this.accountUserId = accountUserId; }
    public String getBattlefieldSkinId() { return battlefieldSkinId; }
    public void setBattlefieldSkinId(String battlefieldSkinId) {
        this.battlefieldSkinId = battlefieldSkinId == null || battlefieldSkinId.isBlank()
                ? "elemental-confluence" : battlefieldSkinId;
    }
    public String getLoadoutLabel() { return loadoutLabel; }
    public void setLoadoutLabel(String loadoutLabel) { this.loadoutLabel = loadoutLabel; }
}
