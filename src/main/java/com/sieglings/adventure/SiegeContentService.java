package com.sieglings.adventure;

import com.sieglings.model.AbilityEffectKeys;
import com.sieglings.model.Card;
import com.sieglings.model.ElementalAfflictionCatalog;
import com.sieglings.model.ElementalAfflictionDef;
import com.sieglings.model.Move;
import com.sieglings.model.SieglingCard;
import com.sieglings.model.TrainerCard;
import com.sieglings.model.enums.Element;
import com.sieglings.model.enums.Rarity;
import com.sieglings.model.enums.TargetType;
import com.sieglings.service.CardDefinitionService;
import com.sieglings.service.MovesPoolService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Collections;
import java.util.TreeMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;

/**
 * Builds all Siege content from the existing card catalog: the selectable
 * Siegeling / SiegeKnight roster, the combat cards derived from each Siegeling's
 * moves, procedural enemies, and the run map. Elements carry no strengths or
 * weaknesses — they only provide status effects (see {@link #statusFor}).
 */
@Service
public class SiegeContentService {

    static final int COPIES_PER_MOVE = 2;
    /** A run starts as the SiegeKnight plus one Siegeling; more join along the way. */
    private static final int PARTY_SIZE = 1;
    private static final int PARTY_MAX = 3;

    /** Admin-assigned roguelike classes per knight (dashboard); overrides the hash default. */
    private final java.util.concurrent.ConcurrentHashMap<String, KnightPassive> classOverrides =
            new java.util.concurrent.ConcurrentHashMap<>();

    /** Built-in carryable items plus any created from the dashboard (in-memory). */
    private final java.util.LinkedHashMap<String, SiegeItem> items = new java.util.LinkedHashMap<>();
    { seedDefaultItems(); }

    private void seedDefaultItems() {
        putItem(new SiegeItem("iron-charm", "Iron Charm", "\uD83D\uDEE1\uFE0F", "VITALITY", 12, "A sturdy charm."));
        putItem(new SiegeItem("vigor-band", "Vigor Band", "\u2764\uFE0F", "VITALITY", 20, "Bursting with life."));
        putItem(new SiegeItem("war-fang", "War Fang", "\u2694\uFE0F", "ATTACK", 3, "Hungry for battle."));
        putItem(new SiegeItem("razor-sigil", "Razor Sigil", "\uD83D\uDD2A", "ATTACK", 5, "Cuts deep."));
        putItem(new SiegeItem("swift-boots", "Swift Boots", "\uD83D\uDC5F", "SPEED", 3, "Fleet of foot."));
        putItem(new SiegeItem("gale-plume", "Gale Plume", "\uD83C\uDF2C\uFE0F", "SPEED", 5, "Rides the wind."));
        putItem(new SiegeItem("aegis-crest", "Aegis Crest", "\uD83D\uDEE1\uFE0F", "SHIELD", 8, "Wards the first blow."));
        putItem(new SiegeItem("bulwark-totem", "Bulwark Totem", "\uD83E\uDDF1", "SHIELD", 14, "An immovable ward."));
        putItem(new SiegeItem("evolution-sigil", "Evolution Sigil", "\uD83C\uDF1F", "EVOLUTION", 1,
                "Evolves to the next stage when battle begins."));
        putItem(new SiegeItem("evolution-2-sigil", "Evolution 2 Sigil", "\u2728", "EVOLUTION2", 1,
                "Begins battle at stage 3 — only for Siegelings with a 3-stage evolution line."));
        putItem(new SiegeItem("revive-card", "Revive Card", "\uD83D\uDCDC", "REVIVE", 50,
                "Raises a knocked Siegeling to half strength."));
        putItem(new SiegeItem("healing-potion", "Healing Potion", "\uD83E\uDDEA", "HEAL", 50,
                "Restores half of an ally's health."));
    }

    void putItem(SiegeItem item) {
        if (item != null && item.id() != null) items.put(item.id(), item);
    }

    java.util.List<SiegeItem> allItems() { return new java.util.ArrayList<>(items.values()); }

    SiegeItem findItem(String id) { return id == null ? null : items.get(id); }

    /** {@code count} distinct random items for rewards / shops. */
    java.util.List<SiegeItem> randomItems(int count, Random rng) {
        java.util.List<SiegeItem> pool = new java.util.ArrayList<>(
                items.values().stream().filter(i -> !i.consumable()).toList());
        java.util.List<SiegeItem> out = new java.util.ArrayList<>();
        while (out.size() < count && !pool.isEmpty()) out.add(pool.remove(rng.nextInt(pool.size())));
        return out;
    }

    /** Dashboard item creation: kind must be a supported carryable or consumable kind. */
    SiegeItem createItem(String name, String icon, String kind, int value) {
        String k = kind == null ? "" : kind.trim().toUpperCase(java.util.Locale.ROOT);
        if (!java.util.Set.of("VITALITY", "ATTACK", "SPEED", "SHIELD", "EVOLUTION", "EVOLUTION2",
                "REVIVE", "HEAL").contains(k)) {
            throw new IllegalArgumentException(
                    "Item kind must be VITALITY, ATTACK, SPEED, SHIELD, EVOLUTION, EVOLUTION2, REVIVE or HEAL.");
        }
        if (name == null || name.isBlank()) throw new IllegalArgumentException("Item name is required.");
        String id = name.trim().toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        if (id.isBlank()) id = "item-" + Integer.toHexString(name.hashCode());
        SiegeItem item = new SiegeItem(id, name.trim(),
                icon == null || icon.isBlank() ? "\uD83D\uDCE6" : icon.trim(), k, Math.max(1, value),
                java.beans.Introspector.decapitalize(name.trim()));
        putItem(item);
        return item;
    }

    @Autowired
    private CardDefinitionService cardDefs;

    @Autowired
    private MovesPoolService movesPool;

    /**
     * Live per-effect settings from the dashboard. Optional so tests and any
     * caller building this service directly keep the shipped defaults.
     */
    @Autowired(required = false)
    private SiegeEffectTuningService effectTuning;

    // ---- Roster ---------------------------------------------------------

    /**
     * Stage-1 Siegelings only — evolutions cannot be picked directly; they
     * arrive automatically mid-run once their base form earns enough wins.
     */
    List<SieglingCard> selectableSieglings() {
        List<SieglingCard> out = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && !s.isEvolutionCard() && !playableMoves(s).isEmpty()) {
                out.add(s);
            }
        }
        return out;
    }

    /** True when any catalog Siegeling has an explicit expedition-starter flag in overrides. */
    boolean expeditionStartersConfigured() {
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && s.getExpeditionStarter() != null) {
                return true;
            }
        }
        return false;
    }

    /**
     * Pickable at warband assembly. When no card has been configured yet, every
     * stage-1 Siegeling remains available so existing catalogs keep working.
     */
    boolean isExpeditionStarter(SieglingCard s) {
        return isExpeditionStarter(s, expeditionStartersConfigured());
    }

    boolean isExpeditionStarter(SieglingCard s, boolean startersConfigured) {
        if (s == null) {
            return false;
        }
        if (!startersConfigured) {
            return true;
        }
        return Boolean.TRUE.equals(s.getExpeditionStarter());
    }

    /** Stage-1 ids that have a playable evolution in the catalog. */
    java.util.Set<String> idsWithEvolutionAvailable() {
        java.util.Set<String> out = new java.util.LinkedHashSet<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && s.getEvolvesFromId() != null && !s.getEvolvesFromId().isBlank()
                    && !playableMoves(s).isEmpty()) {
                out.add(s.getEvolvesFromId());
            }
        }
        return out;
    }

    /** The next evolution stage of a catalog card, if any (with usable moves). */
    Optional<SieglingCard> evolutionOf(String cardId) {
        if (cardId == null) return Optional.empty();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && cardId.equals(s.getEvolvesFromId())
                    && !playableMoves(s).isEmpty()) {
                return Optional.of(s);
            }
        }
        return Optional.empty();
    }

    /** The furthest evolution reachable from a catalog card (walking the chain). */
    Optional<SieglingCard> finalEvolutionOf(String cardId) {
        Optional<SieglingCard> current = findAnySiegling(cardId);
        Optional<SieglingCard> last = Optional.empty();
        int guard = 0;
        while (current.isPresent() && guard++ < 6) {
            last = current;
            Optional<SieglingCard> next = evolutionOf(current.get().getId());
            if (next.isEmpty()) break;
            current = next;
        }
        return last;
    }

    /** True when the catalog card can evolve along a chain that reaches stage 3. */
    boolean hasStage3EvolutionChain(String cardId) {
        return finalEvolutionOf(cardId).map(s -> stageOf(s) >= 3).orElse(false);
    }

    /** Full-catalog lookup that, unlike {@link #findSiegling}, includes evolution stages. */
    Optional<SieglingCard> findAnySiegling(String id) {
        if (id == null) return Optional.empty();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && id.equals(s.getId())) {
                return Optional.of(s);
            }
        }
        return Optional.empty();
    }

    /**
     * The evolution card itself: playing it evolves the owner into {@code evo}
     * for the remainder of the battle. Stage 2 costs 2 AP, stage 3 costs 3 AP
     * (per the battle rules); the spec id carries the target catalog card id.
     */
    AbilitySpec evolveCardSpec(String ownerName, SieglingCard evo, int stage) {
        int cost = stage >= 3 ? 3 : 2;
        return new AbilitySpec("evo:" + evo.getId(), "Evolve: " + evo.getName(), evo.getElement(),
                Effect.EVOLVE, 0, TargetKind.SELF, cost,
                ownerName + " evolves into " + evo.getName() + " for the rest of the battle. Unlocks after "
                        + ownerName + " spends " + SiegeBattle.EVOLVE_GAUGE + " AP of its own moves.");
    }

    /** Spec-id prefix that marks a Signature Ultimate card. */
    static final String SIGNATURE_PREFIX = "sig:";

    static boolean isSignature(AbilitySpec spec) {
        return spec != null && spec.id() != null && spec.id().startsWith(SIGNATURE_PREFIX);
    }

    /**
     * The Signature Ultimate a fully evolved Siegeling carries in place of an
     * Evolution card: its type's ultimate, named after the individual, with any
     * dashboard edits for the type and for that Siegeling layered on top.
     */
    AbilitySpec signatureCardSpec(SieglingCard card) {
        SiegeEffectTuningService.SignatureSpec sig = effectTuning != null
                ? effectTuning.signatureFor(card.getElement(), card.getId(), card.getName())
                : signatureFallback(card);
        String description = "ULTIMATE · once per battle, after " + card.getName() + " spends "
                + SiegeBattle.EVOLVE_GAUGE + " AP of its own moves. " + sig.description();
        return new AbilitySpec(SIGNATURE_PREFIX + card.getId(), sig.name(), card.getElement(), sig.effect(),
                sig.value(), sig.target(), sig.actionCost(), description.trim(),
                sig.status(), sig.status() == null ? 0 : sig.statusChance());
    }

    private static SiegeEffectTuningService.SignatureSpec signatureFallback(SieglingCard card) {
        SiegeEffectTuningService.SignatureSpec type = SiegeEffectTuningService.builtInSignature(card.getElement());
        return new SiegeEffectTuningService.SignatureSpec(
                SiegeEffectTuningService.defaultIndividualName(card.getName(), type.name()), type.effect(),
                type.value(), type.target(), type.actionCost(), type.status(), type.statusChance(),
                type.description());
    }

    /** One fully evolved Siegeling as the Signature editor lists it. */
    public record SignatureRow(String cardId, String name, String element, int stage, String artUrl) {}

    /** Every Siegeling that sits at the end of its line — the ones a Signature applies to. */
    List<SignatureRow> listSignatureSiegelings() {
        List<SignatureRow> out = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (!(card instanceof SieglingCard s) || playableMoves(s).isEmpty()) continue;
            if (evolutionOf(s.getId()).isPresent()) continue;
            out.add(new SignatureRow(s.getId(), s.getName(),
                    s.getElement() == null ? "NEUTRAL" : s.getElement().name(), stageOf(s), s.getCardArtUrl()));
        }
        out.sort(java.util.Comparator.comparing(SignatureRow::element).thenComparing(SignatureRow::name));
        return out;
    }

    /**
     * Evolves a party member in place: same combatant id (so its deck cards
     * stay owned), new name/element/art, bigger HP pool, an evolution surge
     * of healing. Positions carry over.
     */
    Combatant evolve(Combatant member, SieglingCard evo) {
        int maxHp = Math.max(member.getMaxHp() + 6, 18 + evo.getHealth() * 4);
        Combatant e = new Combatant(member.getId(), evo.getName(), evo.getElement(), Side.PLAYER,
                maxHp, Math.max(4, evo.getSpeed()) + member.getGrowth().speed(), evo.getCardArtUrl());
        e.setSourceCardId(evo.getId());
        e.setPosition(member.getPosition());
        // Carry the base form's level/XP so its moves keep their scaling while
        // evolved. Max HP above already folds in the base form's leveled HP, so
        // we copy identity only — no second HP scaling pass.
        e.copyLevelingFrom(member);
        e.setHp(Math.min(maxHp, member.getHp() + (int) Math.round(maxHp * 0.3)));
        return e;
    }

    AbilitySpec specialCardFor(Combatant ally) {
        return evolutionOf(ally.getSourceCardId())
                .map(next -> evolveCardSpec(ally.getName(), next, stageOf(next)))
                .orElseGet(() -> findAnySiegling(ally.getSourceCardId())
                        .map(this::signatureCardSpec).orElse(null));
    }

    /** Adds the new stage's moves (ones the owner doesn't already know) to the deck. */
    int addNewStageCards(SieglingCard evo, String ownerId, SieglingGrowth growth, List<SiegeCard> deck) {
        int added = 0;
        for (AbilitySpec spec : grownSpecs(evo, growth)) {
            boolean known = deck.stream().anyMatch(c ->
                    c.getOwnerId().equals(ownerId) && c.getSpec().id().equals(spec.id()));
            if (!known) {
                deck.add(new SiegeCard(ownerId + "-evo-" + spec.id(), ownerId, spec));
                added++;
            }
        }
        return added;
    }

    List<TrainerCard> selectableKnights() {
        return cardDefs.getTrainerOptions();
    }

    Optional<SieglingCard> findSiegling(String id) {
        return selectableSieglings().stream().filter(s -> s.getId().equals(id)).findFirst();
    }

    Optional<TrainerCard> findKnight(String id) {
        return selectableKnights().stream().filter(k -> k.getId().equals(id)).findFirst();
    }

    private static final String DEFAULT_EXPEDITION_KNIGHT_ID = "squire-bob";

    boolean expeditionKnightStartersConfigured() {
        return selectableKnights().stream().anyMatch(k -> k.getExpeditionStarter() != null);
    }

    /** Free at warband assembly — Squire Bob by default until the dashboard configures starters. */
    boolean isExpeditionKnightStarter(TrainerCard knight) {
        if (knight == null) {
            return false;
        }
        if (!expeditionKnightStartersConfigured()) {
            return DEFAULT_EXPEDITION_KNIGHT_ID.equalsIgnoreCase(knight.getId());
        }
        return Boolean.TRUE.equals(knight.getExpeditionStarter());
    }

    /**
     * Elements the expedition sells rather than gives away. Their Siegelings are
     * never free starters: a guest cannot take them at all, and a signed-in
     * player must own the card in their collection (a premade deck, a pack, the
     * shop) and then buy the expedition unlock with Siegecoins.
     */
    private static final java.util.Set<Element> SIEGE_PURCHASE_ELEMENTS =
            java.util.EnumSet.of(Element.WATER, Element.ELECTRIC);

    /** True when this Siegeling's element is sold rather than handed out at warband assembly. */
    boolean isSiegePurchaseSiegling(SieglingCard s) {
        return s != null && s.getElement() != null && SIEGE_PURCHASE_ELEMENTS.contains(s.getElement());
    }

    /** Siegecoin price of a purchase-element Siegeling; 0 for the free roster. */
    int siegeUnlockCost(SieglingCard s) {
        if (!isSiegePurchaseSiegling(s)) {
            return 0;
        }
        return defaultSiegeUnlockCost(s.getRarity());
    }

    int siegeUnlockCost(TrainerCard knight) {
        if (knight == null) {
            return 0;
        }
        if (knight.getSiegeUnlockCost() != null && knight.getSiegeUnlockCost() > 0) {
            return knight.getSiegeUnlockCost();
        }
        return defaultSiegeUnlockCost(knight.getRarity());
    }

    private static int defaultSiegeUnlockCost(Rarity rarity) {
        if (rarity == null) {
            return 300;
        }
        return switch (rarity) {
            case COMMON -> 200;
            case UNCOMMON -> 300;
            case RARE -> 450;
            case EPIC -> 650;
            case LEGENDARY -> 900;
        };
    }

    /** Non-passive, targetable moves for a Siegeling, resolved to combat specs. */
    private List<Move> playableMoves(SieglingCard s) {
        List<Move> out = new ArrayList<>();
        for (String moveId : s.getMoveIds()) {
            Move move = movesPool.getMove(moveId);
            if (move == null || move.isPassive() || move.targetType() == TargetType.PASSIVE) {
                continue;
            }
            out.add(move);
        }
        return out;
    }

    int moveCount(SieglingCard s) {
        return playableMoves(s).size();
    }

    /** Combat specs for a Siegeling's moves — powers the "view cards" detail modal. */
    List<AbilitySpec> moveSpecs(SieglingCard s) {
        List<AbilitySpec> out = new ArrayList<>();
        for (Move move : playableMoves(s)) {
            out.add(toSpec(move));
        }
        return out;
    }

    /** {@link #moveSpecs} with a campaign level's extra power and lower costs. */
    private List<AbilitySpec> grownSpecs(SieglingCard s, SieglingGrowth growth) {
        List<AbilitySpec> specs = moveSpecs(s);
        List<Integer> costs = specs.stream().map(AbilitySpec::actionCost).toList();
        for (int i = 0; i < specs.size(); i++) {
            AbilitySpec spec = specs.get(i);
            boolean powered = spec.effect() == Effect.DAMAGE || spec.effect() == Effect.HEAL || spec.effect() == Effect.SHIELD;
            specs.set(i, spec.with(spec.name(), spec.value() + (powered ? growth.power() : 0),
                    spec.actionCost() - growth.cutFor(i, costs)));
        }
        return specs;
    }

    // ---- Party + deck construction -------------------------------------

    Combatant toPartyCombatant(SieglingCard s, int slot) {
        return toPartyCombatant(s, slot, SieglingGrowth.NONE);
    }

    Combatant toPartyCombatant(SieglingCard s, int slot, SieglingGrowth growth) {
        // Give Siegelings a chunkier HP pool so battles last a few turns.
        int hp = 18 + (s.getHealth() + growth.health()) * 4;
        String id = "ally-" + slot + "-" + s.getId();
        Combatant c = new Combatant(id, s.getName(), s.getElement(), Side.PLAYER, hp, Math.max(4, s.getSpeed()) + growth.speed(), s.getCardArtUrl());
        c.setSourceCardId(s.getId());
        c.setGrowth(growth);
        return c;
    }

    /** The SiegeKnight as a battlefield unit: stands behind the line, no notch. */
    Combatant toKnightCombatant(TrainerCard knight) {
        return new Combatant("knight-unit", knight.getName(), knight.getElement(),
                Side.PLAYER, 40, 5, knight.getCardArtUrl(), true);
    }

    /**
     * Element → status mapping from the shared
     * {@link ElementalAfflictionCatalog}. Elements do NOT have rock-paper-scissors
     * strengths or weaknesses here — only these status riders on damage cards.
     */
    static StatusKind statusFor(Element element) {
        if (element == null) return null;
        ElementalAfflictionDef def = ElementalAfflictionCatalog.forElement(element).orElse(null);
        if (def == null || !def.hasSiegeMapping()) return null;
        try {
            return StatusKind.valueOf(def.siegeStatusKind());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    /** Status application chance written on a damage card, by its AP cost. */
    static int statusChanceFor(StatusKind status, int actionCost) {
        if (status == null) return 0;
        return switch (actionCost) {
            case 0 -> 20;
            case 1 -> 25;
            case 2 -> 30;
            default -> 40;
        };
    }

    List<SiegeCard> deckCardsFor(SieglingCard s, String ownerId) {
        return deckCardsFor(s, ownerId, SieglingGrowth.NONE);
    }

    List<SiegeCard> deckCardsFor(SieglingCard s, String ownerId, SieglingGrowth growth) {
        List<SiegeCard> cards = new ArrayList<>();
        int n = 0;
        for (AbilitySpec spec : grownSpecs(s, growth)) {
            for (int copy = 0; copy < COPIES_PER_MOVE; copy++) {
                cards.add(new SiegeCard(ownerId + "-m" + (n++), ownerId, spec));
            }
        }
        return cards;
    }

    /**
     * The knight's unique deck card, built from its dashboard active ability —
     * effect, value, and target all come from the dashboard definition, and a
     * damaging ability carries the knight element's status rider.
     */
    AbilitySpec knightActiveSpec(TrainerCard knight) {
        String kid = "knight-" + knight.getId();
        if (knight.getActiveAbility() != null) {
            var a = knight.getActiveAbility();
            Effect effect = effectFor(a.getEffectType());
            TargetKind target = targetFor(a.getTargetType(), effect, a.getEffectType());
            int value = effect == Effect.DRAW
                    ? Math.min(MAX_DRAW_CARDS, Math.max(1, a.getEffectValue()))
                    : Math.max(3, a.getEffectValue() + 2);
            StatusKind status = effect == Effect.DAMAGE ? statusFor(knight.getElement()) : null;
            return new AbilitySpec(kid, knight.getName() + ": " + a.getName(), knight.getElement(),
                    effect, value, target, 2, a.getDescription() == null ? "" : a.getDescription(),
                    status, status == null ? 0 : 30, AmpRider.NONE, 0, buffRounds(effect));
        }
        // Fallback knight card: a rallying strike.
        int rallyRounds = buffRounds(Effect.BUFF_ATK);
        return new AbilitySpec(kid, knight.getName() + ": Rally", knight.getElement(),
                Effect.BUFF_ATK, 2, TargetKind.ALLY_ALL, 2,
                "All Siegelings gain +2 attack for " + rallyRounds + " rounds.",
                null, 0, AmpRider.NONE, 0, rallyRounds);
    }

    /**
     * Each knight leads with a different passive, chosen deterministically from
     * a stable hash of its id so the roster spreads across all five kinds.
     */
    KnightPassive knightPassiveKind(TrainerCard knight) {
        String id = knight.getId() == null ? knight.getName() : knight.getId();
        KnightPassive assigned = classOverrides.get(id.trim().toLowerCase(java.util.Locale.ROOT));
        if (assigned != null) return assigned;
        int h = 0;
        for (int i = 0; i < id.length(); i++) h = h * 31 + id.charAt(i);
        KnightPassive[] all = KnightPassive.values();
        return all[Math.floorMod(h, all.length)];
    }

    /**
     * The passive magnitude a knight actually leads with: its base value scaled by
     * the level the account has raised that SiegeKnight card to and by its rarity.
     * MARSHAL is a headcount, not a magnitude, so it never scales — a bigger
     * warband would blow past the party cap.
     */
    int knightPassiveValue(KnightPassive kind, int accountLevel, Rarity rarity) {
        int base = knightPassiveValue(kind);
        if (kind == KnightPassive.MARSHAL) return base;
        return SiegeTuning.scalePower(base, accountLevel, rarity, 1);
    }

    int knightPassiveValue(KnightPassive kind) {
        return switch (kind) {
            case SHIELD -> 4;   // +4 shield to each Siegeling at battle start
            case ATTACK -> 2;   // +2 attack to the party at battle start
            case SPEED -> 2;    // +2 speed to each Siegeling at battle start
            case HEALTH -> 8;   // +8 max HP to each Siegeling all expedition
            case LOOT -> 40;    // +40% gold from spoils and caches
            case MARSHAL -> 1;  // picks 1 extra Siegeling at warband assembly
        };
    }

    /**
     * How many Siegelings the player picks before the run starts. A MARSHAL knight
     * musters its extra Siegeling up front — the player chooses it at warband
     * assembly rather than waiting on a mid-run join.
     */
    int startingPartySize(TrainerCard knight) {
        int extra = knight != null && knightPassiveKind(knight) == KnightPassive.MARSHAL
                ? knightPassiveValue(KnightPassive.MARSHAL)
                : 0;
        return Math.min(PARTY_MAX, PARTY_SIZE + extra);
    }

    String knightPassiveName(KnightPassive kind) {
        return switch (kind) {
            case SHIELD -> "Bulwark";
            case ATTACK -> "Warlord";
            case SPEED -> "Vanguard";
            case HEALTH -> "Warden";
            case LOOT -> "Quartermaster";
            case MARSHAL -> "Marshal";
        };
    }

    String knightPassiveDescription(TrainerCard knight) {
        return knightPassiveDescription(knight, 1);
    }

    String knightPassiveDescription(TrainerCard knight, int accountLevel) {
        KnightPassive kind = knightPassiveKind(knight);
        int v = knightPassiveValue(kind, accountLevel, knight == null ? null : knight.getRarity());
        return switch (kind) {
            case SHIELD -> "The party begins each battle with +" + v + " shield.";
            case ATTACK -> "The party begins each battle with +" + v + " attack.";
            case SPEED -> "The party begins each battle with +" + v + " speed.";
            case HEALTH -> "Every Siegeling has +" + v + " max HP all expedition.";
            case LOOT -> "+" + v + "% gold from spoils and caches.";
            case MARSHAL -> "Musters an extra Siegeling: choose " + Math.min(PARTY_MAX, PARTY_SIZE + v)
                    + " starting Siegelings instead of " + PARTY_SIZE + ".";
        };
    }

    // ---- Knight Ultimates (one per leadership class) --------------------
    // Each class unleashes its own Ultimate instead of the shared elemental
    // sweep, so the class a player picks shapes the whole battle plan and not
    // just the opening buff. Every magnitude below is a BASE value: the fired
    // Ultimate scales it by account level, rarity and in-run knight level
    // through {@link SiegeTuning#scalePower}.

    /** HP the Warden Ultimate restores to every ally and the Knight. */
    static final int ULT_WARDEN_HEAL = 12;
    /** Shield the Bulwark Ultimate grants every ally and the Knight. */
    static final int ULT_BULWARK_SHIELD = 14;
    /** Percent of each enemy's max HP the Warlord Ultimate tears off. */
    static final int ULT_WARLORD_PCT = 25;
    /** Floor on Warlord Ultimate damage, so it still bites low-HP foes. */
    static final int ULT_WARLORD_MIN = 8;
    /** Speed the Vanguard Ultimate grants every ally for the rest of the battle. */
    static final int ULT_VANGUARD_SPEED = 4;
    /** Allies the Marshal Ultimate evolves for free (no AP gauge, no card). */
    static final int ULT_MARSHAL_EVOLVES = 2;
    /** Items the Quartermaster Ultimate pulls out of the baggage train. */
    static final int ULT_QUARTERMASTER_ITEMS = 1;

    String knightUltimateName(KnightPassive kind) {
        if (kind == null) return "Knight Ultimate";
        return switch (kind) {
            case HEALTH -> "Warden's Vigil";
            case MARSHAL -> "Muster the Line";
            case ATTACK -> "Warlord's Reckoning";
            case SPEED -> "Vanguard Charge";
            case SHIELD -> "Bulwark Aegis";
            case LOOT -> "Baggage Train";
        };
    }

    /** Ultimate magnitude at the given knight standing (base value for kind, scaled). */
    int knightUltimateValue(KnightPassive kind, int accountLevel, Rarity rarity, int runLevel) {
        int base = switch (kind == null ? KnightPassive.SHIELD : kind) {
            case HEALTH -> ULT_WARDEN_HEAL;
            case SHIELD -> ULT_BULWARK_SHIELD;
            case ATTACK -> ULT_WARLORD_PCT;
            case SPEED -> ULT_VANGUARD_SPEED;
            case MARSHAL -> ULT_MARSHAL_EVOLVES;
            case LOOT -> ULT_QUARTERMASTER_ITEMS;
        };
        // Headcount Ultimates (allies evolved, items found) grow a step at a
        // time rather than by percentage — a 15% bigger "1 item" is still 1.
        if (kind == KnightPassive.MARSHAL || kind == KnightPassive.LOOT) {
            return base + (SiegeTuning.clampAccountLevel(accountLevel) - 1) / 2
                    + SiegeTuning.rarityStep(rarity) / 3;
        }
        return SiegeTuning.scalePower(base, accountLevel, rarity, runLevel);
    }

    String knightUltimateDescription(KnightPassive kind, int accountLevel, Rarity rarity, int runLevel) {
        KnightPassive k = kind == null ? KnightPassive.SHIELD : kind;
        int v = knightUltimateValue(k, accountLevel, rarity, runLevel);
        return switch (k) {
            case HEALTH -> "Restores " + v + " HP to the whole warband and the Knight.";
            case SHIELD -> "Grants the whole warband and the Knight a " + v + " shield.";
            case ATTACK -> "Tears " + v + "% of max HP (at least " + ULT_WARLORD_MIN
                    + ") off every enemy.";
            case SPEED -> "Stuns every enemy — their next action is cancelled — and grants the warband +"
                    + v + " speed for the battle.";
            case MARSHAL -> "Evolves up to " + v + " Siegeling" + (v == 1 ? "" : "s")
                    + " on the spot — no AP gauge, no card.";
            case LOOT -> "Pulls " + v + " random item" + (v == 1 ? "" : "s") + " from the baggage train.";
        };
    }

    // ---- Move tuning listing (dashboard) --------------------------------

    /**
     * One move as the Siege move-tuning screen shows it: what the board card
     * prints, what Siege derives from it, and what a designer has pinned.
     *
     * @param derivedValue      magnitude the derivation produces, ignoring any pin
     * @param derivedActionCost AP the derivation produces, ignoring any pin
     * @param value             what Siege actually uses right now
     * @param usedBy            Siegelings that can play this move, for context
     */
    public record MoveTuningRow(
            String moveId,
            String name,
            String element,
            String category,
            String effect,
            String effectType,
            boolean editsValue,
            int boardValue,
            int boardEnergyCost,
            int derivedValue,
            int derivedActionCost,
            Integer overrideValue,
            Integer overrideActionCost,
            int value,
            int actionCost,
            boolean isOverride,
            List<String> usedBy
    ) {}

    /**
     * Every move a Siegeling can actually play in Siege, with its derived and
     * pinned numbers. Passive moves are left out: Siege never turns one into a
     * card, so offering its cost and damage would be an edit that does nothing.
     */
    public List<MoveTuningRow> listMoveTuning() {
        Map<String, List<String>> usage = moveUsage();
        Map<String, SiegeEffectTuningService.MoveOverride> overrides =
                effectTuning == null ? Map.of() : effectTuning.moveOverrides();
        Map<String, SiegeEffectTuningService.MoveOverride> byLowerId = new LinkedHashMap<>();
        overrides.forEach((id, row) -> byLowerId.put(id.toLowerCase(Locale.ROOT), row));

        List<MoveTuningRow> rows = new ArrayList<>();
        for (Move move : movesPool.allMovesSorted()) {
            if (move.isPassive() || move.targetType() == TargetType.PASSIVE) continue;
            Effect effect = effectFor(move.effectType());
            int derivedValue = combatValue(move, effect);
            int derivedCost = actionCostFor(move.energyCost(), effect);
            SiegeEffectTuningService.MoveOverride o = byLowerId.get(move.id().toLowerCase(Locale.ROOT));
            Integer oValue = o == null ? null : o.value();
            Integer oCost = o == null ? null : o.actionCost();
            boolean editsValue = usesValue(effect);
            rows.add(new MoveTuningRow(
                    move.id(), move.name(),
                    move.element() == null ? null : move.element().name(),
                    move.category() == null ? null : move.category().name(),
                    effect.name(), move.effectType(), editsValue,
                    move.effectValue(), move.energyCost(),
                    derivedValue, derivedCost,
                    editsValue ? oValue : null, oCost,
                    (editsValue && oValue != null) ? oValue : derivedValue,
                    oCost != null ? oCost : derivedCost,
                    (editsValue && oValue != null) || oCost != null,
                    usage.getOrDefault(move.id().toLowerCase(Locale.ROOT), List.of())));
        }
        return rows;
    }

    /** Which Siegelings can play each move, so a rebalance shows its blast radius. */
    private Map<String, List<String>> moveUsage() {
        Map<String, List<String>> out = new LinkedHashMap<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (!(card instanceof SieglingCard s) || s.getMoveIds() == null) continue;
            for (String moveId : s.getMoveIds()) {
                if (moveId == null || moveId.isBlank()) continue;
                out.computeIfAbsent(moveId.trim().toLowerCase(Locale.ROOT), k -> new ArrayList<>())
                        .add(s.getName());
            }
        }
        return out;
    }

    // ---- Move -> combat spec -------------------------------------------

    private AbilitySpec toSpec(Move move) {
        Effect effect = effectFor(move.effectType());
        TargetKind target = targetFor(move.targetType(), effect, move.effectType());
        int value = combatValue(move, effect);
        int actionCost = actionCostFor(move.energyCost(), effect);
        // A per-move override is the designer naming this move's Siege numbers
        // outright, so it wins over both the printed board value and the shared
        // per-effect tuning that would otherwise derive them.
        Integer pinnedValue = effectTuning == null ? null : effectTuning.moveValue(move.id());
        if (pinnedValue != null && usesValue(effect)) value = pinnedValue;
        Integer pinnedCost = effectTuning == null ? null : effectTuning.moveActionCost(move.id());
        if (pinnedCost != null) actionCost = pinnedCost;
        StatusKind status = effect == Effect.DAMAGE ? statusFor(move.element()) : null;
        return new AbilitySpec(move.id(), move.name(), move.element(), effect, value, target, actionCost,
                move.description() == null ? "" : move.description(),
                status, statusChanceFor(status, actionCost), AmpRider.NONE, 0,
                buffRounds(effect));
    }

    /**
     * Scales a raw board value into a Siege magnitude. The per-effect bonus and
     * ceiling are shared by every card using that effect and are editable in the
     * dashboard ("Siege Mode → Ability Effects"); the values below are only the
     * fallback when no live tuning is available.
     */
    private int combatValue(Move move, Effect effect) {
        int base = Math.max(1, move.effectValue());
        return switch (effect) {
            // Effects with no magnitude of their own: they do what they do.
            case STUN, EXECUTE, SWAP, EVOLVE -> 0;
            // A draw card's value is a card count and AP is scarce, so both are
            // capped: "draw 2" must not become "draw 5", nor 2 energy 5 AP.
            case DRAW -> Math.min(valueCap(effect, MAX_DRAW_CARDS), base + valueBonus(effect, 0));
            case GAIN_AP -> Math.min(valueCap(effect, MAX_AP_GAIN), base + valueBonus(effect, 0));
            // Everything else is the board value plus its effect's bonus, scaled
            // up so combat numbers feel meaningful against Siege's larger HP pools.
            case DAMAGE -> Math.max(1, base + valueBonus(effect, 2));
            case HEAL, SHIELD, MAX_HP_BOOST -> Math.max(1, base + valueBonus(effect, 3));
            case BUFF_ATK, BUFF_SPD, SLOW -> Math.max(1, base + valueBonus(effect, 0));
        };
    }

    /**
     * Whether an effect has a magnitude at all. STUN, EXECUTE, SWAP and EVOLVE do
     * what they do regardless of any number, so neither the derivation nor the
     * dashboard offers them a value to pin.
     */
    static boolean usesValue(Effect effect) {
        return switch (effect) {
            case STUN, EXECUTE, SWAP, EVOLVE -> false;
            default -> true;
        };
    }

    /** Live per-effect value bonus, or the shipped default when tuning is absent. */
    private int valueBonus(Effect effect, int fallback) {
        return effectTuning != null ? effectTuning.valueBonus(effect) : fallback;
    }

    /** Live per-effect value ceiling, or the shipped default when tuning is absent. */
    private int valueCap(Effect effect, int fallback) {
        int cap = effectTuning != null ? effectTuning.valueCap(effect) : fallback;
        return cap > 0 ? cap : fallback;
    }

    /** Live per-effect buff window, or the shipped default when tuning is absent. */
    int buffRounds(Effect effect) {
        return effectTuning != null ? effectTuning.durationRounds(effect)
                : SiegeTuning.defaultBuffRounds(effect);
    }

    /** Ceiling on cards a single draw card may pull; the hand is only 8 wide. */
    static final int MAX_DRAW_CARDS = 3;
    /** Ceiling on AP a single energy card may add; a turn only starts with 3. */
    static final int MAX_AP_GAIN = 2;
    /** Floor on what an instant-defeat card costs, however cheap its board version is. */
    static final int EXECUTE_MIN_AP = 3;

    private int actionCostFor(int energyCost, Effect effect) {
        int cost = actionCostFor(energyCost);
        // A destroy card that happened to be printed at 0 energy would otherwise
        // be a free kill every turn; the floor is per-effect and dashboard-tuned.
        int floor = effectTuning != null ? effectTuning.minActionCost(effect)
                : (effect == Effect.EXECUTE ? EXECUTE_MIN_AP : 0);
        return Math.max(floor, cost);
    }

    private int actionCostFor(int energyCost) {
        if (energyCost <= 0) return 0;
        if (energyCost == 1) return 1;
        if (energyCost <= 3) return 2;
        return 3;
    }

    /**
     * Translates a battle-table effect key into its Siege equivalent. Registered
     * keys ({@link AbilityEffectKeys}) match exactly; the substring fallbacks below
     * catch keys authored in the live dashboard that the registry hasn't caught up
     * with yet, so a support card never silently degrades into an attack.
     */
    Effect effectFor(String effectType) {
        String key = effectType == null ? "" : effectType.trim().toLowerCase(Locale.ROOT);
        Effect exact = switch (key) {
            case AbilityEffectKeys.DAMAGE, AbilityEffectKeys.CHAIN_DAMAGE, AbilityEffectKeys.PLAYER_DAMAGE,
                 AbilityEffectKeys.DRAIN -> Effect.DAMAGE;
            case AbilityEffectKeys.DRAW -> Effect.DRAW;
            // Siege has no elemental pools; AP is the resource a card would be paying for.
            case AbilityEffectKeys.ENERGY_BOOST -> Effect.GAIN_AP;
            case AbilityEffectKeys.HEAL, AbilityEffectKeys.CONNECTED_ALLIES_HEAL, AbilityEffectKeys.OVERHEAL -> Effect.HEAL;
            case AbilityEffectKeys.SHIELD, AbilityEffectKeys.CONNECTED_ALLIES_SHIELD -> Effect.SHIELD;
            case AbilityEffectKeys.HEALTH_BOOST, AbilityEffectKeys.CONNECTED_ALLIES_HEALTH_BOOST -> Effect.MAX_HP_BOOST;
            case AbilityEffectKeys.DAMAGE_BOOST, AbilityEffectKeys.CONNECTED_ALLIES_DAMAGE_BOOST -> Effect.BUFF_ATK;
            case AbilityEffectKeys.SPEED_BOOST, AbilityEffectKeys.CONNECTED_ALLIES_SPEED_BOOST -> Effect.BUFF_SPD;
            // Freeze skips a turn on the board, so it stuns here; speed_zero/slow
            // only take Speed away, which is what the Slow status does.
            case AbilityEffectKeys.FREEZE -> Effect.STUN;
            case AbilityEffectKeys.SPEED_ZERO, AbilityEffectKeys.SLOW, AbilityEffectKeys.CONNECTED_ALLIES_SLOW -> Effect.SLOW;
            case AbilityEffectKeys.DESTROY -> Effect.EXECUTE;
            case AbilityEffectKeys.MOVE_LINK -> Effect.SWAP;
            default -> null;
        };
        if (exact != null) return exact;

        // Fallbacks, longest/most specific first — "damage_boost" must not read as "damage".
        if (key.contains("damage_boost") || key.contains("attack_boost")) return Effect.BUFF_ATK;
        if (key.contains("health_boost") || key.contains("max_hp")) return Effect.MAX_HP_BOOST;
        if (key.contains("speed_boost")) return Effect.BUFF_SPD;
        if (key.contains("draw")) return Effect.DRAW;
        if (key.contains("energy")) return Effect.GAIN_AP;
        if (key.contains("heal")) return Effect.HEAL;
        if (key.contains("shield")) return Effect.SHIELD;
        if (key.contains("destroy") || key.contains("execute")) return Effect.EXECUTE;
        if (key.contains("freeze") || key.contains("stun")) return Effect.STUN;
        if (key.contains("slow") || key.contains("speed_zero")) return Effect.SLOW;
        if (key.contains("move_link") || key.contains("notch") || key.contains("swap")) return Effect.SWAP;
        return Effect.DAMAGE;
    }

    /** Effects that help whoever they land on. */
    private static boolean isSupportive(Effect effect) {
        return switch (effect) {
            case HEAL, SHIELD, MAX_HP_BOOST, BUFF_ATK, BUFF_SPD, DRAW, GAIN_AP, EVOLVE -> true;
            default -> false;
        };
    }

    /** Effects that hurt whoever they land on. */
    private static boolean isHostile(Effect effect) {
        return effect == Effect.DAMAGE || effect == Effect.EXECUTE || effect == Effect.STUN;
    }

    TargetKind targetFor(TargetType t, Effect effect, String effectType) {
        TargetKind base = switch (t) {
            case SINGLE_ENEMY -> TargetKind.ENEMY_SINGLE;
            case RANDOM_ENEMY -> TargetKind.ENEMY_SINGLE;
            case ALL_ENEMIES, ROW_ENEMIES, SPREAD_ROW, SPREAD_ALL, ROW_SELECT_ENEMIES, ENEMY_PLAYER -> TargetKind.ALL_ENEMIES;
            case SINGLE_ALLY -> TargetKind.ALLY_SINGLE;
            case ALL_ALLIES, ROW_ALLIES, ROW_SELECT_ALLIES -> TargetKind.ALLY_ALL;
            case SELF, PASSIVE -> TargetKind.SELF;
        };
        // A connected-allies card is written as SELF on the board because it walks
        // the source's notch links. Siege has no board links, so the warband IS the
        // linked network and the card reaches all of it.
        String key = effectType == null ? "" : effectType.trim().toLowerCase(Locale.ROOT);
        if (key.contains("connected_allies")) base = TargetKind.ALLY_ALL;
        return alignTarget(effect, base);
    }

    /**
     * Keeps a card pointed at the side its effect belongs to. Board target types
     * carry board meanings ({@code ENEMY_PLAYER} is the opposing player, {@code SELF}
     * is the card doing the walking) that don't survive the trip intact, and an
     * unregistered effect key falls back to DAMAGE — without this, a self-targeted
     * draw card resolves as the caster hitting itself.
     */
    private static TargetKind alignTarget(Effect effect, TargetKind target) {
        // Drawing, evolving, and topping up AP all act on the caster's own side.
        if (effect == Effect.DRAW || effect == Effect.EVOLVE || effect == Effect.GAIN_AP) return TargetKind.SELF;
        // A notch-move card targets the ally it trades places with.
        if (effect == Effect.SWAP) return TargetKind.ALLY_SINGLE;
        // Wiping a whole enemy line at once is not a thing Siege can survive.
        if (effect == Effect.EXECUTE) return TargetKind.ENEMY_SINGLE;
        if (isHostile(effect)) {
            return switch (target) {
                case ALLY_ALL -> TargetKind.ALL_ENEMIES;
                case ALLY_SINGLE, SELF -> TargetKind.ENEMY_SINGLE;
                default -> target;
            };
        }
        if (isSupportive(effect)) {
            return switch (target) {
                case ALL_ENEMIES -> TargetKind.ALLY_ALL;
                case ENEMY_SINGLE -> TargetKind.ALLY_SINGLE;
                default -> target;
            };
        }
        // SLOW stays where the card aimed it: freeze/speed_zero point at enemies,
        // connected_allies_slow deliberately points at your own line.
        return target;
    }

    // ---- Enemies --------------------------------------------------------

    /** Enemy names themed to their element so the silhouette matches the label. */
    private static final Map<Element, String[]> ENEMY_NAMES_BY_ELEMENT = Map.ofEntries(
            Map.entry(Element.FIRE, new String[] { "Cinder Husk", "Ash Revenant", "Ember Fiend" }),
            Map.entry(Element.WATER, new String[] { "Bog Lurker", "Mire Beast", "Tide Creeper" }),
            Map.entry(Element.EARTH, new String[] { "Iron Golem", "Stone Shambler", "Crag Brute" }),
            Map.entry(Element.WIND, new String[] { "Gale Shrike", "Squall Wisp", "Zephyr Fiend" }),
            Map.entry(Element.ICE, new String[] { "Frost Shade", "Rime Stalker", "Glacier Maw" }),
            Map.entry(Element.ELECTRIC, new String[] { "Static Wisp", "Volt Fiend", "Storm Crawler" }),
            Map.entry(Element.SHADOW, new String[] { "Gloom Maw", "Umbral Stalker", "Dusk Wraith" }),
            Map.entry(Element.METAL, new String[] { "Scrap Golem", "Gear Fiend", "Rust Hulk" }),
            Map.entry(Element.UNDEAD, new String[] { "Grave Husk", "Bone Revenant", "Crypt Shade" }),
            Map.entry(Element.PSYCHIC, new String[] { "Mind Leech", "Dream Wisp", "Rift Crawler" }),
            Map.entry(Element.POISON, new String[] { "Venom Creeper", "Blight Fiend", "Spore Beast" }),
            Map.entry(Element.LIGHT, new String[] { "Radiant Shade", "Gleam Wisp", "Halo Fiend" }));
    private static final String[] ENEMY_NAMES_FALLBACK = { "Rift Crawler", "Gloom Maw", "Mire Beast" };

    /**
     * @param floor     effective depth (compressed across segments / endless loops)
     * @param partySize living warband size — smaller parties face gentler odds
     * @param segment   which boss region (0 Squire, 1 SiegeKnight, 2+ Siegelord)
     */
    List<Combatant> generateEnemies(NodeType type, int floor, int partySize, int segment, Random rng, List<Element> palette) {
        return generateEnemies(type, floor, partySize, segment, rng, palette, 1.0, 1.0);
    }

    /**
     * As {@link #generateEnemies(NodeType, int, int, int, Random, List)} but scales
     * enemy max HP and damage by extra multipliers on top of the usual tuning —
     * the Battlegrounds difficulty seam ({@code bgHpScalar}/{@code bgDmgScalar}).
     * Both are {@code 1.0} for STANDARD/ENDLESS, so those modes are unaffected.
     */
    List<Combatant> generateEnemies(NodeType type, int floor, int partySize, int segment, Random rng,
                                    List<Element> palette, double bgHpScalar, double bgDmgScalar) {
        return generateEnemies(type, floor, partySize, segment, rng, palette, bgHpScalar, bgDmgScalar, 0);
    }

    /**
     * @param squadSize a fixed number of foes (the campaign's raider Siege is always three a side); 0 lets the
     *                  encounter pick its usual 2–3. Strength still scales with {@code partySize}.
     */
    List<Combatant> generateEnemies(NodeType type, int floor, int partySize, int segment, Random rng,
                                    List<Element> palette, double bgHpScalar, double bgDmgScalar, int squadSize) {
        return generateEnemies(type, floor, partySize, segment, rng, palette, bgHpScalar, bgDmgScalar, squadSize, null);
    }

    /** @param namedBoss the boss who has been watching this Land, so the fight is with the same one; null rolls a name. */
    List<Combatant> generateEnemies(NodeType type, int floor, int partySize, int segment, Random rng,
                                    List<Element> palette, double bgHpScalar, double bgDmgScalar, int squadSize,
                                    String namedBoss) {
        List<Combatant> enemies = new ArrayList<>();
        // Every encounter is a squad of 2–3. A lone foe telegraphs the same one or
        // two moves every round, so bosses and elites field an escort of minions
        // instead of standing alone and the incoming pattern stays varied. A
        // warband down to its last Siegeling still faces only the smaller squad.
        boolean escorted = type == NodeType.BOSS || type == NodeType.ELITE;
        int count;
        if (partySize <= 1) count = 2;
        else if (escorted) count = 3;
        else count = floor >= 3 ? 2 + rng.nextInt(2) : 2;
        if (squadSize > 0) count = squadSize;

        int tier = Math.min(segment, 2);
        double bossHp = switch (tier) { case 0 -> 1.9; case 1 -> 2.2; default -> 2.6; };
        double bossDmg = switch (tier) { case 0 -> 1.15; case 1 -> 1.25; default -> 1.35; };
        // Difficulty tracks warband size: a lone Siegeling faces ~2/3-strength foes.
        double partyMul = 0.48 + 0.175 * Math.max(1, partySize);
        double partyDmgMul = Math.min(1.0, 0.62 + 0.13 * partySize);

        // Per-foe share of the encounter's budget, relative to what a single
        // rank-and-file foe used to be worth (1.0 hp / 1.0 dmg). Splitting a budget
        // across more bodies makes an encounter *easier* at equal totals — focus
        // fire removes attackers as the fight runs, which costs a squad of n roughly
        // (n+1)/2n of the damage it would otherwise land — so these shares sum to
        // more than the old one/two-foe totals while landing within ~15% of the old
        // encounters once that decay is folded in. Rank-and-file are ~⅔ of the old
        // solo foe, an elite keeps its old stat block, and a boss keeps ~85% of its
        // own with two chip-damage escorts alongside.
        double leaderHp;
        double leaderDmg;
        double minionHp;
        double minionDmg;
        switch (type) {
            case BOSS -> { leaderHp = bossHp * 0.85; leaderDmg = bossDmg * 0.90; minionHp = 0.38; minionDmg = 0.35; }
            case ELITE -> { leaderHp = 1.5; leaderDmg = 1.15; minionHp = 0.85; minionDmg = 0.70; }
            default -> { leaderHp = 0.62; leaderDmg = 0.62; minionHp = 0.62; minionDmg = 0.62; }
        }
        int abilityCount = switch (type) {
            case BOSS -> 3;
            case ELITE -> 2 + (floor >= 5 ? 1 : 0);
            default -> floor >= 4 ? 2 : 1;
        };
        abilityCount = Math.min(3, abilityCount);

        // Deeper foes are drawn from later evolution stages, so the silhouette
        // escalates with the encounter even though the numbers come from the
        // scaling above rather than from the card. Escorts take the rank-and-file
        // stage rather than their leader's, so a boss still towers over its minions
        // — the authored size band is the only thing that sets sprite height.
        int rankShadeStage = floor >= 5 ? 2 : 1;
        int leaderShadeStage = switch (type) { case BOSS -> 3; case ELITE -> 2; default -> rankShadeStage; };
        // Shades draw from their OWN stream, seeded once from the encounter's. Picking
        // a shade consumes a roll only when the catalog has art to offer, so drawing it
        // from the shared stream let the first foe's shade shift the second foe's HP,
        // speed and damage — appearance silently changing the fight, which is exactly
        // what this change must not do. The seed draw happens either way, so the
        // encounter rolls are identical whatever the catalog holds.
        Random shadeRng = new Random(rng.nextLong());

        // Spread the squad across the palette so the telegraphs on screen are
        // different elements — and so different statuses — wherever possible.
        List<Element> unused = new ArrayList<>(palette);
        Set<String> takenNames = new HashSet<>();
        boolean sweepTaken = false;
        for (int i = 0; i < count; i++) {
            boolean leader = escorted && i == 0;
            if (unused.isEmpty()) unused.addAll(palette);
            Element element = unused.remove(rng.nextInt(unused.size()));
            double hpMul = (leader ? leaderHp : minionHp) * partyMul * Math.max(1.0, bgHpScalar);
            double dmgMul = (leader ? leaderDmg : minionDmg) * partyDmgMul * Math.max(1.0, bgDmgScalar);
            // Tuned up for the fresh-hand-per-turn economy (a full 6 cards every
            // turn hits much harder than the old draw-1 flow).
            int hp = (int) Math.round((30 + floor * 9 + rng.nextInt(10)) * hpMul);
            int speed = 6 + rng.nextInt(8) + (leader && type == NodeType.BOSS ? 2 : 0);
            // Rolled even when a shade will replace it, so the roll stream — and with
            // it every number below — is identical whether or not the catalog has art.
            // Deduped within the squad so two escorts never share a label; the dedupe
            // reads only this stream, never the catalog.
            String fallbackName = squadName(element, takenNames, rng);
            takenNames.add(fallbackName);
            // Bosses keep their own title: they are named antagonists (a Squire, a
            // rogue SiegeKnight, the Siegelord), not corrupted Siegelings. Only the
            // boss itself — its escorts are ordinary shades.
            // The roll is always spent, so a named boss leaves the numbers below unchanged.
            String rolledTitle = leader && type == NodeType.BOSS ? bossName(tier, rng) : null;
            String bossTitle = rolledTitle != null && namedBoss != null ? namedBoss : rolledTitle;
            // Escorts run a shorter kit than the unit they guard, and at most one foe
            // per squad gets the party-wide Sweep: three sweepers would multiply
            // line damage by the squad size.
            int kitSize = leader || !escorted ? abilityCount : Math.max(1, abilityCount - 1);
            List<AbilitySpec> abilities = enemyAbilities(element, floor, kitSize, dmgMul, !sweepTaken, rng);
            if (abilities.stream().anyMatch(a -> "ea-sweep".equals(a.id()))) sweepTaken = true;
            Optional<SieglingCard> shade = shadeCard(element,
                    leader ? leaderShadeStage : rankShadeStage, shadeRng);
            String id = "foe-" + floor + "-" + i;
            // A boss still gets the cutout — otherwise it is the one fight in the run
            // rendered as a bare element glyph.
            Combatant foe = new Combatant(id,
                    bossTitle != null ? bossTitle : shade.map(SiegeContentService::shadeName).orElse(fallbackName),
                    element, Side.ENEMY, hp, speed,
                    shade.map(SieglingCard::getCardArtUrl).orElse(null));
            foe.setLeader(leader);
            if (bossTitle == null) shade.map(SieglingCard::getName).ifPresent(foe::setShadeOf);
            // Sizing only (Combatant#artCardId): the shade stage above already escalates
            // the silhouette with the encounter, and this is what carries that stage to
            // the client. Bosses need it most and are the one case with no shadeOf to
            // fall back on, so it is set regardless of bossTitle.
            shade.map(SieglingCard::getId).ifPresent(foe::setArtCardId);
            foe.getAbilities().addAll(abilities);
            enemies.add(foe);
        }
        return enemies;
    }

    /** An element-themed name, avoiding duplicates within the same squad. */
    private String squadName(Element element, Set<String> taken, Random rng) {
        String[] names = ENEMY_NAMES_BY_ELEMENT.getOrDefault(element, ENEMY_NAMES_FALLBACK);
        int start = rng.nextInt(names.length);
        for (int i = 0; i < names.length; i++) {
            String candidate = names[(start + i) % names.length];
            if (!taken.contains(candidate)) return candidate;
        }
        return names[start];
    }

    // ---- Enemy appearance: corrupted Siegelings from the real catalog ------

    /**
     * Enemies are corrupted Siegelings pulled from the live card catalog, the same
     * treatment Akhar's Front gives its raiders in the Keep
     * ({@code KeepService#akharsFrontRaiderPool}) — real card art, named
     * {@code Shade of X}, recoloured to a violet-black cutout client-side. This is
     * appearance only: HP, speed and the ability set still come from the encounter
     * scaling in {@link #generateEnemies}, so a shade hits exactly as hard as the
     * generic foe it replaced and the difficulty curve is untouched.
     *
     * <p>Only cards with uploaded art qualify — art is the whole point, and a card
     * without it would render as the element glyph this replaced. A catalog with no
     * art at all falls back to the themed synthetic names, so nothing regresses.
     *
     * <p>The element stays the one the run's palette rolled (it decides the status
     * the foe inflicts); the card is only searched for within it. When the catalog
     * has no art-bearing card of that element the search widens to any element, so
     * a sparse catalog shows a mismatched creature rather than no creature.
     */
    private Optional<SieglingCard> shadeCard(Element element, int stage, Random rng) {
        // Deliberately not sieglingsAtStage() per stage/element pass: that walks the
        // whole catalog and calls stageOf (itself several catalog scans) for every
        // card, and this runs on every battle entry. Filter on art FIRST — the cheap
        // test that rejects nearly everything — then pay for stageOf only on what
        // survives. A catalog with no uploaded art costs exactly one walk and no
        // stageOf at all.
        List<SieglingCard> withArt = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s
                    && s.getCardArtUrl() != null && !s.getCardArtUrl().isBlank()
                    && !playableMoves(s).isEmpty()
                    && s.getElement() != Element.NEUTRAL) {
                // Neutral legendaries such as Iternity are not elemental shades.
                withArt.add(s);
            }
        }
        if (withArt.isEmpty()) return Optional.empty();

        Map<Integer, List<SieglingCard>> byStage = new LinkedHashMap<>();
        for (SieglingCard s : withArt) {
            byStage.computeIfAbsent(stageOf(s), ignored -> new ArrayList<>()).add(s);
        }
        for (int s = Math.max(1, stage); s >= 1; s--) {
            Optional<SieglingCard> match = pick(byStage.get(s), element, rng);
            if (match.isPresent()) return match;
        }
        for (int s = Math.max(1, stage); s >= 1; s--) {
            Optional<SieglingCard> any = pick(byStage.get(s), null, rng);
            if (any.isPresent()) return any;
        }
        return Optional.empty();
    }

    private static Optional<SieglingCard> pick(List<SieglingCard> candidates, Element element, Random rng) {
        if (candidates == null || candidates.isEmpty()) return Optional.empty();
        List<SieglingCard> pool = new ArrayList<>();
        for (SieglingCard cand : candidates) {
            if (element == null || cand.getElement() == element) pool.add(cand);
        }
        return pool.isEmpty() ? Optional.empty() : Optional.of(pool.get(rng.nextInt(pool.size())));
    }

    /** Matches the Keep's vocabulary for a corrupted Siegeling. */
    private static String shadeName(SieglingCard card) {
        return "Shade of " + card.getName();
    }

    /**
     * The run's opening fight — a fixed yardstick, not a scaled encounter. Element
     * and name still vary so the fight looks different each run, but every number
     * that decides how hard it is (foe count, HP, damage, speed, one ability) is
     * pinned in {@link SiegeTuning}, so a lone Siegeling and a Marshal's pair face
     * exactly the same opener. From the second fight on, encounters run through
     * {@link #generateEnemies} and scale off warband size and depth as before.
     */
    List<Combatant> generateOpeningEnemies(Random rng, List<Element> palette) {
        List<Combatant> enemies = new ArrayList<>();
        // Its own stream, for the same reason as generateEnemies: what the catalog
        // holds must not reach the rolls (see there).
        Random shadeRng = new Random(rng.nextLong());
        // Distinct elements and names across the pair, as for any other squad.
        List<Element> unused = new ArrayList<>(palette);
        Set<String> takenNames = new HashSet<>();
        for (int i = 0; i < SiegeTuning.OPENING_FIGHT_FOES; i++) {
            if (unused.isEmpty()) unused.addAll(palette);
            Element element = unused.remove(rng.nextInt(unused.size()));
            String fallbackName = squadName(element, takenNames, rng);
            takenNames.add(fallbackName);
            // Which shade shows up varies like the element and name always have; none
            // of the pinned numbers below depend on it.
            Optional<SieglingCard> shade = shadeCard(element, 1, shadeRng);
            Combatant foe = new Combatant("foe-1-" + i,
                    shade.map(SiegeContentService::shadeName).orElse(fallbackName),
                    element, Side.ENEMY,
                    SiegeTuning.OPENING_FIGHT_HP, SiegeTuning.OPENING_FIGHT_SPEED,
                    shade.map(SieglingCard::getCardArtUrl).orElse(null));
            shade.map(SieglingCard::getName).ifPresent(foe::setShadeOf);
            shade.map(SieglingCard::getId).ifPresent(foe::setArtCardId);
            int dmg = SiegeTuning.OPENING_FIGHT_DAMAGE;
            foe.getAbilities().add(new AbilitySpec("ea-strike", "Strike", element, Effect.DAMAGE, dmg,
                    TargetKind.ENEMY_SINGLE, 0, "Deals " + dmg + " damage to one Siegeling."));
            enemies.add(foe);
        }
        return enemies;
    }

    private List<AbilitySpec> enemyAbilities(Element element, int floor, int count, double dmgMul,
                                             boolean allowSweep, Random rng) {
        List<AbilitySpec> abilities = new ArrayList<>();
        int dmg = (int) Math.round((5 + (int) (floor * 0.9) + rng.nextInt(3)) * dmgMul);
        abilities.add(new AbilitySpec("ea-strike", "Strike", element, Effect.DAMAGE, dmg,
                TargetKind.ENEMY_SINGLE, 0, "Deals " + dmg + " damage to one Siegeling."));
        if (count >= 2) {
            if (allowSweep && rng.nextBoolean()) {
                int sweep = Math.max(2, dmg - 2);
                abilities.add(new AbilitySpec("ea-sweep", "Sweep", element, Effect.DAMAGE, sweep,
                        TargetKind.ALL_ENEMIES, 0, "Deals " + sweep + " damage to the whole party."));
            } else {
                int heal = 6 + floor;
                abilities.add(new AbilitySpec("ea-mend", "Mend", element, Effect.HEAL, heal,
                        TargetKind.SELF, 0, "Recovers " + heal + " HP."));
            }
        }
        if (count >= 3) {
            abilities.add(new AbilitySpec("ea-crush", "Crushing Blow", element, Effect.DAMAGE, dmg + 3,
                    TargetKind.ENEMY_SINGLE, 0, "Deals " + (dmg + 3) + " heavy damage to one Siegeling."));
        }
        return abilities;
    }

    // ---- Map ------------------------------------------------------------

    static final int SEGMENT_ROWS = 8;
    static final int SEGMENTS = 3;
    static final int MAP_ROWS = SEGMENT_ROWS * SEGMENTS;

    /** Boss tier names per segment: a Squire, a rogue SiegeKnight, the Siegelord. */
    private static final String[][] SEGMENT_BOSS_NAMES = {
            { "Squire Bram", "Squire Vex", "Squire Odo" },
            { "Ser Malachar", "Dame Cressida", "The Fallen Knight" },
            { "Siegelord Vareth", "The Hollow Warden", "Umbral Titan" }
    };
    private static final String[] SEGMENT_BOSS_LABELS = { "Squire", "SiegeKnight", "Siegelord" };

    static int segmentOf(int row) { return Math.min(SEGMENTS - 1, row / SEGMENT_ROWS); }

    String bossName(int segment, Random rng) {
        String[] names = SEGMENT_BOSS_NAMES[Math.min(segment, SEGMENT_BOSS_NAMES.length - 1)];
        return names[rng.nextInt(names.length)];
    }

    /**
     * Generates the expedition's roads: {@value #SEGMENTS} Lands of {@value #SEGMENT_ROWS}
     * rows, each ending in camps and a boss every road leads to. {@link SiegeRoads} draws
     * the shape; the three Lands lean three different ways, so no two in a run look alike.
     * Rows 1 to 5 of each Land are dealt face-down, except the landmarks a pass leads to.
     */
    List<SiegeNode> generateMap(Random rng) {
        return generateMap(rng, false);
    }

    /**
     * As {@link #generateMap(Random)} but, for {@code battlegrounds}, biases node
     * generation toward ELITE nodes (+50% density) — the Battlegrounds difficulty
     * knob. STANDARD/ENDLESS pass {@code false} and are unaffected.
     */
    List<SiegeNode> generateMap(Random rng, boolean battlegrounds) {
        List<SiegeRoads.Lean> leans = new ArrayList<>(List.of(SiegeRoads.Lean.values()));
        Collections.shuffle(leans, rng);
        List<SiegeNode> map = new ArrayList<>();
        List<int[]> seen = new ArrayList<>();
        for (int land = 0; land < SEGMENTS; land++) {
            SiegeNode boss = map.isEmpty() ? null : map.get(map.size() - 1);
            List<SiegeNode> next = dealLand(land * SEGMENT_ROWS, map.size(), leans.get(land % leans.size()), seen, rng, battlegrounds);
            seen.add(SiegeRoads.widthsOf(next));
            if (boss != null) next.stream().filter(n -> SiegeWatch.rowInLand(n) == 0).forEach(n -> boss.getNext().add(n.getId()));
            map.addAll(next);
        }
        return map;
    }

    /** One more Land for Endless mode, leaning another way than the one {@code before} it. */
    List<SiegeNode> generateEndlessSegment(int startRow, int startId, List<SiegeNode> before, Random rng) {
        List<SiegeRoads.Lean> leans = new ArrayList<>(List.of(SiegeRoads.Lean.values()));
        leans.remove(SiegeRoads.leanOf(before));
        return dealLand(startRow, startId, leans.get(rng.nextInt(leans.size())), List.of(SiegeRoads.widthsOf(before)), rng, false);
    }

    private List<SiegeNode> dealLand(int startRow, int startId, SiegeRoads.Lean lean, List<int[]> seen, Random rng, boolean battlegrounds) {
        SiegeRoads roads = SiegeRoads.drawUnlike(lean, seen, rng);
        // The Elite, the broker and the rest have a usual end of their row. Which end is a
        // coin flip, or a regular player could read a face-down card by its place.
        boolean flipped = rng.nextBoolean();
        Map<SiegeRoads.Spot, SiegeNode> at = new TreeMap<>();
        int id = startId;
        for (SiegeRoads.Spot spot : roads.spots()) {
            int across = roads.widths[spot.row()], place = flipped ? across - 1 - spot.col() : spot.col();
            NodeType type = nodeTypeFor(spot.row(), place, across, rng, battlegrounds);
            String label = type == NodeType.BOSS
                    ? SEGMENT_BOSS_LABELS[Math.min(segmentOf(startRow), SEGMENT_BOSS_LABELS.length - 1)]
                    : labelFor(type);
            SiegeNode node = new SiegeNode(id++, startRow + spot.row(), spot.col(), type, label);
            node.setRevealed(!SiegeWatch.dealtFaceDown(spot.row()));
            at.put(spot, node);
        }
        roads.exits.forEach((from, on) -> on.forEach(to -> {
            at.get(from).getNext().add(at.get(to).getId());
            // A pass leads somewhere the party can see, or taking it would be a guess, not a plan.
            if (to.row() == from.row() + 2) at.get(to).setRevealed(true);
        }));
        List<SiegeNode> land = new ArrayList<>(at.values());
        partNeighbours(land, startRow, rng);
        return land;
    }

    private static final SiegeWatch.Sign[] SIGNS = { SiegeWatch.Sign.BLADES, SiegeWatch.Sign.HEARTH, SiegeWatch.Sign.STRANGE };

    /**
     * Retypes as few mid-Land cards as it takes for neighbours never to show the same sign
     * and for every row to hold a fight and something that is not one. Forks are between
     * neighbours, so a fork is then a choice between two different things. Runs again after
     * a Land themes the map, since theming turns fights into its own stops. Cards the party
     * has already dealt with or seen are never changed under it.
     */
    static void partNeighbours(List<SiegeNode> map, int startRow, Random rng) {
        boolean fresh = map.stream().noneMatch(n -> SiegeWatch.landStart(n) == startRow && n.isCleared());
        for (int row = 1; row <= SiegeWatch.LAST_DARK_ROW; row++) {
            int globalRow = startRow + row;
            List<SiegeNode> here = map.stream().filter(n -> n.getRow() == globalRow).toList();
            SiegeWatch.Sign[] want = signsFor(here, fresh, rng);
            for (int i = 0; i < here.size(); i++) {
                SiegeNode node = here.get(i);
                if (node.getType() == NodeType.TABLE) continue;
                NodeType type = want[i] == SiegeWatch.Sign.of(node.getType()) ? node.getType() : stopFor(want[i], row, rng);
                // What waits at the end of a pass is on show; an Elite there would close it.
                if (fresh && node.isRevealed() && type == NodeType.ELITE) type = NodeType.BATTLE;
                if (type != node.getType()) map.set(map.indexOf(node), node.retyped(type, labelFor(type)));
            }
        }
    }

    /** The signs this row should show: of all the ways to keep the rules, one that changes least. */
    private static SiegeWatch.Sign[] signsFor(List<SiegeNode> row, boolean fresh, Random rng) {
        int n = row.size(), combos = (int) Math.pow(SIGNS.length, n), best = Integer.MAX_VALUE, ties = 0;
        SiegeWatch.Sign[] want = new SiegeWatch.Sign[n];
        for (int combo = 0; combo < combos; combo++) {
            SiegeWatch.Sign[] pick = new SiegeWatch.Sign[n];
            int cost = 0, fights = 0;
            for (int i = 0, rest = combo; i < n; i++, rest /= SIGNS.length) {
                pick[i] = SIGNS[rest % SIGNS.length];
                if (pick[i] == SiegeWatch.Sign.BLADES) fights++;
                if (i > 0 && pick[i] == pick[i - 1]) cost += 100;
                if (pick[i] == SiegeWatch.Sign.of(row.get(i).getType())) continue;
                SiegeNode node = row.get(i);
                boolean settled = node.isCleared() || node.isSealed() || (node.isRevealed() && !fresh);
                // The ends of a row hold its anchors (the Elite, the broker, the Land's own stop).
                cost += settled ? 10_000 : i == 0 || i == n - 1 ? 3 : 2;
            }
            if (fights == 0 || fights == n) cost += 100;
            if (cost > best) continue;
            ties = cost < best ? 1 : ties + 1;
            best = cost;
            if (rng.nextInt(ties) == 0) want = pick;
        }
        return want;
    }

    private static NodeType stopFor(SiegeWatch.Sign sign, int row, Random rng) {
        return switch (sign) {
            case HEARTH -> {
                List<NodeType> warm = row < 2 ? List.of(NodeType.BROKER, NodeType.REST)
                        : List.of(NodeType.BROKER, NodeType.SMITH, NodeType.CARAVAN, NodeType.REST);
                yield warm.get(rng.nextInt(warm.size()));
            }
            case STRANGE -> rng.nextBoolean() ? NodeType.TREASURE : NodeType.EVENT;
            default -> rng.nextInt(100) < SiegeTuning.eliteShare(row) ? NodeType.ELITE : NodeType.BATTLE;
        };
    }

    /** {@code row} here is the row within its segment (0..SEGMENT_ROWS-1). */
    private NodeType nodeTypeFor(int row, int col, int rowCount, Random rng, boolean battlegrounds) {
        if (row == 0) return NodeType.BATTLE;
        if (row == SEGMENT_ROWS - 1) return NodeType.BOSS;
        if (row == SEGMENT_ROWS - 2) return NodeType.REST;
        // Guaranteed variety anchors: a cache early, a broker and an elite mid-run.
        if (row == 2 && col == rowCount - 1) return NodeType.TREASURE;
        // Rare Rift beside the cache when the row has room — players choose one lane.
        if (row == 2 && col == 0 && rowCount >= 2 && rng.nextInt(100) < 22) return NodeType.RIFT;
        if (row == 3 && col == 0) return NodeType.BROKER;
        if (row == 4 && col == 0) return NodeType.ELITE;
        // Guaranteed variety anchors for the new stops.
        if (row == 3 && col == rowCount - 1) return NodeType.SMITH;
        if (row == 4 && col == rowCount - 1) return NodeType.EVENT;
        int roll = rng.nextInt(100);
        // Battlegrounds packs in more elites (+50% density).
        int eliteThreshold = battlegrounds ? (int) Math.round(14 * SiegeTuning.BG_ELITE_DENSITY_MULT) : 14;
        // Sparse mid-map Rifts: a single-digit chance so they stay rare.
        if (row >= 2 && roll < 5) return NodeType.RIFT;
        if (row >= 3 && roll < eliteThreshold) return NodeType.ELITE;
        if (roll < 24) return NodeType.EVENT;
        if (roll < 36) return NodeType.TREASURE;
        if (roll < 46) return NodeType.REST;
        if (row >= 1 && roll < 56) return NodeType.BROKER;
        if (row >= 2 && roll < 66) return NodeType.SMITH;
        if (row >= 2 && roll < 74) return NodeType.CARAVAN;
        // A face-down fight has to be able to be an Elite, or the blades sign tells all.
        return rng.nextInt(100) < SiegeTuning.eliteShare(row) ? NodeType.ELITE : NodeType.BATTLE;
    }

    static String labelFor(NodeType type) {
        return switch (type) {
            case BATTLE -> "Skirmish";
            case ELITE -> "Elite Siege";
            case REST -> "Rest Camp";
            case TREASURE -> "Cache";
            case BROKER -> "Broker";
            case SMITH -> "Smith";
            case CARAVAN -> "Caravan";
            case EVENT -> "Event";
            case RIFT -> "Rift";
            case TABLE -> SiegeTable.LABEL;
            case BOSS -> "Boss";
        };
    }

    List<Element> defaultPalette() {
        List<Element> palette = new ArrayList<>();
        for (String name : cardDefs.getActiveLiveElementNames()) {
            try {
                palette.add(Element.valueOf(name.toUpperCase()));
            } catch (IllegalArgumentException ignored) {
                // skip unknown element name
            }
        }
        if (palette.isEmpty()) {
            palette.addAll(List.of(Element.FIRE, Element.WATER, Element.EARTH, Element.WIND));
        }
        return palette;
    }

    int partySize() { return PARTY_SIZE; }

    int partyMax() { return PARTY_MAX; }

    // ---- Evolution stages + staged recruits -------------------------------

    /** 1 = base form, 2/3 = evolution depth via the evolvesFrom chain. */
    int stageOf(SieglingCard s) {
        int stage = 1;
        String from = s.getEvolvesFromId();
        int guard = 0;
        while (from != null && !from.isBlank() && guard++ < 6) {
            stage++;
            from = findAnySiegling(from).map(SieglingCard::getEvolvesFromId).orElse(null);
        }
        return stage;
    }

    /**
     * Walks an evolution chain down to its stage-1 root. Finding a Siegeling at
     * any stage earns its whole line, and warband select only ever lists stage-1
     * cards, so the root is the id that actually becomes pickable. Returns the
     * id unchanged when it is already a root or is not in the catalog.
     */
    String baseFormId(String cardId) {
        String id = cardId;
        int guard = 0;
        while (id != null && guard++ < 6) {
            String from = findAnySiegling(id).map(SieglingCard::getEvolvesFromId).orElse(null);
            if (from == null || from.isBlank()) {
                return id;
            }
            id = from;
        }
        return id;
    }

    private List<SieglingCard> sieglingsAtStage(int stage) {
        List<SieglingCard> out = new ArrayList<>();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (card instanceof SieglingCard s && !playableMoves(s).isEmpty() && stageOf(s) == stage) {
                out.add(s);
            }
        }
        return out;
    }

    /**
     * A post-battle joiner: 1% chance of a stage-3, 5% of a stage-2, otherwise a
     * stage-1 Siegeling (falling back down a stage when a tier has no entries).
     */
    Optional<SieglingCard> randomStagedRecruit(List<String> excludedNames, Random rng) { return randomStagedRecruit(excludedNames, rng, null); }

    Optional<SieglingCard> randomStagedRecruit(List<String> excludedNames, Random rng, SiegeLand land) {
        int roll = rng.nextInt(100);
        int stage = roll < 1 ? 3 : roll < 6 ? 2 : 1;
        for (int s = stage; s >= 1; s--) {
            List<SieglingCard> pool = new ArrayList<>();
            for (SieglingCard cand : sieglingsAtStage(s)) {
                if (!excludedNames.contains(cand.getName())) pool.add(cand);
            }
            if (!pool.isEmpty()) return Optional.of(pool.get(weightedCardIndex(pool, land, rng)));
        }
        return Optional.empty();
    }

    /**
     * A guaranteed reveal at or above {@code minStage} (Battlegrounds boss reward):
     * prefers a stage-3 half the time when available, else the highest stage on hand,
     * falling back down a stage when a tier has no entries. Excludes names already in play.
     */
    Optional<SieglingCard> randomRevealAtLeastStage(int minStage, List<String> excludedNames, Random rng) { return randomRevealAtLeastStage(minStage, excludedNames, rng, null); }

    Optional<SieglingCard> randomRevealAtLeastStage(int minStage, List<String> excludedNames, Random rng, SiegeLand land) {
        int floor = Math.max(1, minStage);
        // Bias toward the top stage: a coin-flip try at stage 3 first when asking for >=2.
        if (floor <= 2 && rng.nextBoolean()) {
            Optional<SieglingCard> three = pickAtStage(3, excludedNames, rng, land);
            if (three.isPresent()) return three;
        }
        for (int s = 3; s >= floor; s--) {
            Optional<SieglingCard> pick = pickAtStage(s, excludedNames, rng, land);
            if (pick.isPresent()) return pick;
        }
        // Nothing at/above the floor: settle for the best available below it.
        for (int s = floor - 1; s >= 1; s--) {
            Optional<SieglingCard> pick = pickAtStage(s, excludedNames, rng, land);
            if (pick.isPresent()) return pick;
        }
        return Optional.empty();
    }

    private Optional<SieglingCard> pickAtStage(int stage, List<String> excludedNames, Random rng, SiegeLand land) {
        List<SieglingCard> pool = new ArrayList<>();
        for (SieglingCard cand : sieglingsAtStage(stage)) {
            if (excludedNames == null || !excludedNames.contains(cand.getName())) pool.add(cand);
        }
        return pool.isEmpty() ? Optional.empty() : Optional.of(pool.get(weightedCardIndex(pool, land, rng)));
    }

    // ---- Mercenaries (broker rentals) --------------------------------------

    /** Broker stall stock: prefer evolved forms — mercenaries are elite muscle. */
    List<SieglingCard> mercOffers(int count, Random rng) { return mercOffers(count, rng, null); }

    List<SieglingCard> mercOffers(int count, Random rng, SiegeLand land) {
        List<SieglingCard> pool = sieglingsAtStage(3);
        if (pool.size() < count) pool.addAll(sieglingsAtStage(2));
        if (pool.size() < count) pool.addAll(sieglingsAtStage(1));
        List<SieglingCard> out = new ArrayList<>();
        List<SieglingCard> work = new ArrayList<>(pool);
        while (out.size() < count && !work.isEmpty()) {
            out.add(work.remove(weightedCardIndex(work, land, rng)));
        }
        return out;
    }

    /** A rented mercenary: beefier than a normal recruit; fights one battle then leaves. */
    Combatant toMercCombatant(SieglingCard s) {
        int hp = (int) Math.round((18 + s.getHealth() * 4) * 1.35);
        Combatant merc = new Combatant("merc-" + s.getId(), s.getName() + " (Merc)", s.getElement(),
                Side.PLAYER, hp, Math.max(4, s.getSpeed()) + 3, s.getCardArtUrl());
        // No sourceCardId: mercs don't get evolution cards; they're already elite.
        // artCardId still points at the card, so a merc hired off a stage-2/3 Siegeling
        // stands as tall as one — sizing reads it, evolution lookups don't.
        merc.setArtCardId(s.getId());
        return merc;
    }

    /** The merc's own moves (upgraded once) plus two signature boon cards. */
    List<SiegeCard> mercBoonCards(Combatant merc, SieglingCard s) {
        List<SiegeCard> cards = new ArrayList<>();
        int n = 0;
        for (Move move : playableMoves(s)) {
            cards.add(new SiegeCard(merc.getId() + "-m" + (n++), merc.getId(), upgradeSpec(toSpec(move))));
        }
        cards.add(new SiegeCard(merc.getId() + "-boon-war", merc.getId(),
                new AbilitySpec("boon-warcry", "Boon: Warcry", s.getElement(), Effect.BUFF_ATK, 3,
                        TargetKind.ALLY_ALL, 1,
                        merc.getName() + " rallies the warband: +3 attack for "
                                + boonRounds() + " rounds.",
                        null, 0, AmpRider.NONE, 0, boonRounds())));
        cards.add(new SiegeCard(merc.getId() + "-boon-wall", merc.getId(),
                new AbilitySpec("boon-bulwark", "Boon: Bulwark", s.getElement(), Effect.SHIELD, 8,
                        TargetKind.ALLY_ALL, 1, merc.getName() + " shields the whole warband for 8.")));
        return cards;
    }

    // ---- Knight class assignment (dashboard) --------------------------------

    /** A random card from the full collection catalog — the end-of-run card prize. */
    Optional<Card> randomCollectionCard(Random rng) { return randomCollectionCard(rng, null); }

    Optional<Card> randomCollectionCard(Random rng, SiegeLand land) {
        List<Card> catalog = cardDefs.getDeckBuilderCatalog();
        if (catalog.isEmpty()) return Optional.empty();
        return Optional.of(catalog.get(weightedCardIndex(catalog, land, rng)));
    }

    /** Looks up a collection card by id so a failed end-reward claim can retry the same prize. */
    Optional<Card> findCollectionCard(String cardId) {
        if (cardId == null || cardId.isBlank()) return Optional.empty();
        for (Card card : cardDefs.getDeckBuilderCatalog()) {
            if (cardId.equals(card.getId())) return Optional.of(card);
        }
        return Optional.empty();
    }

    Map<String, KnightPassive> classOverrides() { return classOverrides; }

    // ---- Event nodes (data-driven) ----------------------------------------

    /** One event choice: outcome code + value, decoded by the service. */
    record EventChoice(String label, String outcome, int value, String flavor) {}
    /** An event definition: title/prompt/icon + 2-3 choices. */
    record EventDef(String id, String title, String icon, String prompt, List<EventChoice> choices) {}

    private final List<EventDef> events = new ArrayList<>(buildEvents());

    List<EventDef> allEvents() { return List.copyOf(events); }

    static final java.util.Set<String> VALID_EVENT_OUTCOMES = java.util.Set.of(
            "GOLD", "PAY_GOLD", "SNEAK", "HEAL", "AMBUSH", "AMBUSH_ELITE",
            "ITEM_HEALTHCOST", "BLEED_ITEM", "RECRUIT_CHANCE", "SEARCH",
            "DIG_MAP", "BLESS_SPEED", "NOTHING");

    /** Dashboard event creation: 2–3 choices with validated outcome codes. */
    EventDef createEvent(String title, String icon, String prompt, List<EventChoice> choices) {
        if (title == null || title.isBlank()) throw new IllegalArgumentException("Event title is required.");
        if (prompt == null || prompt.isBlank()) throw new IllegalArgumentException("Event prompt is required.");
        if (choices == null || choices.size() < 2 || choices.size() > 3) {
            throw new IllegalArgumentException("Events need 2–3 choices.");
        }
        String id = title.trim().toLowerCase(java.util.Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        if (id.isBlank()) id = "event-" + Integer.toHexString(title.hashCode());
        String finalId = id;
        if (events.stream().anyMatch(e -> e.id().equals(finalId))) {
            id = id + "-" + (events.size() + 1);
        }
        List<EventChoice> normalized = new ArrayList<>();
        for (EventChoice ch : choices) {
            if (ch.label() == null || ch.label().isBlank()) {
                throw new IllegalArgumentException("Each choice needs a label.");
            }
            String outcome = ch.outcome() == null ? "NOTHING"
                    : ch.outcome().trim().toUpperCase(java.util.Locale.ROOT);
            if (!VALID_EVENT_OUTCOMES.contains(outcome)) {
                throw new IllegalArgumentException("Unknown outcome: " + outcome);
            }
            normalized.add(new EventChoice(ch.label().trim(), outcome, Math.max(0, ch.value()),
                    ch.flavor() == null ? "" : ch.flavor().trim()));
        }
        EventDef def = new EventDef(id, title.trim(),
                icon == null || icon.isBlank() ? "❓" : icon.trim(), prompt.trim(), normalized);
        events.add(def);
        return def;
    }

    /** Any event but the ones already met, while there is still one left. */
    EventDef randomEvent(Random rng, java.util.Set<String> met) {
        List<EventDef> fresh = events.stream().filter(e -> !met.contains(e.id())).toList();
        List<EventDef> from = fresh.isEmpty() ? events : fresh;
        return from.get(rng.nextInt(from.size()));
    }

    private List<EventDef> buildEvents() {
        List<EventDef> out = new ArrayList<>();
        out.add(new EventDef("traveler", "A Weary Traveler", "\uD83E\uDDD1", // 🧑
                "A traveler shares your road. \u201CSpare a moment for a fellow wanderer?\u201D", List.of(
                new EventChoice("Trade stories", "GOLD", 18, "The traveler tips you off to a hidden cache."),
                new EventChoice("Share your rations", "ITEM_HEALTHCOST", 8, "Grateful, they press a trinket into your hand."),
                new EventChoice("Walk on by", "NOTHING", 0, "You keep your own counsel."))));
        out.add(new EventDef("bandit-toll", "Bandit Toll", "\uD83E\uDD77", // 🥷
                "Bandits block the pass. \u201CPay the toll \u2014 or bleed for it.\u201D", List.of(
                new EventChoice("Pay 30 gold", "PAY_GOLD", 30, "They step aside, grinning."),
                new EventChoice("Draw steel", "AMBUSH", 0, "Steel rings out \u2014 they strike first!"),
                new EventChoice("Try to sneak past", "SNEAK", 12, "You slip into the brush\u2026"))));
        out.add(new EventDef("stranger", "Mysterious Stranger", "\uD83E\uDDD9", // 🧙
                "A cloaked figure offers a bargain. \u201CYour blood for my treasure.\u201D", List.of(
                new EventChoice("Accept the bargain", "BLEED_ITEM", 15, "The pain is worth it."),
                new EventChoice("Decline", "NOTHING", 0, "The figure fades into mist."))));
        out.add(new EventDef("lost-child", "Lost Siegeling", "\uD83D\uDC23", // 🐣
                "A frightened wild Siegeling watches from the ferns.", List.of(
                new EventChoice("Coax it along", "RECRUIT_CHANCE", 0, "It follows, warily\u2026"),
                new EventChoice("Leave a treat & go", "HEAL", 12, "It chirps thankfully as you leave."))));
        out.add(new EventDef("abandoned-camp", "Abandoned Camp", "\u26FA", // ⛺
                "Cold ashes and a half-packed pack. Something feels off.", List.of(
                new EventChoice("Search carefully", "SEARCH", 0, "You sift the wreckage\u2026"),
                new EventChoice("Rest here", "HEAL", 18, "You risk a short rest."),
                new EventChoice("Move on", "NOTHING", 0, "Best not linger."))));
        out.add(new EventDef("monster-tracks", "Monster Tracks", "\uD83D\uDC3E", // 🐾
                "Huge tracks lead off the path \u2014 fresh, and deep.", List.of(
                new EventChoice("Follow the tracks", "AMBUSH_ELITE", 0, "You corner the beast \u2014 it lunges!"),
                new EventChoice("Avoid them", "GOLD", 10, "You skirt danger and pocket some scrap."))));
        out.add(new EventDef("treasure-map", "Treasure Map", "\uD83D\uDDFA\uFE0F", // 🗺️
                "A tattered map marks an X not far off.", List.of(
                new EventChoice("Dig at the X", "DIG_MAP", 0, "You dig, dirt flying\u2026"),
                new EventChoice("Sell the map", "GOLD", 35, "A passing trader pays well."))));
        out.add(new EventDef("oracle", "Wandering Oracle", "\uD83D\uDD2E", // 🔮
                "An oracle reads the threads of fate for a fee.", List.of(
                new EventChoice("Pay the oracle's fee (15 gold)", "BLESS_SPEED", 15, "Foresight quickens your warband."),
                new EventChoice("Ask nothing", "NOTHING", 0, "You trust your own path."))));
        return out;
    }

    void assignClass(String trainerId, KnightPassive passive) {
        if (trainerId == null || trainerId.isBlank()) return;
        String key = trainerId.trim().toLowerCase(java.util.Locale.ROOT);
        if (passive == null) classOverrides.remove(key);
        else classOverrides.put(key, passive);
    }

    // ---- Rewards ---------------------------------------------------------

    private static final String[] NEUTRAL_MOVE_NAMES = {
            "Steady Strike", "Guard Pulse", "Rally Breath", "Focus Tap", "Broad Sweep",
            "Measured Blow", "Keen Guard", "Second Wind", "Tactical Push", "Calm Center"
    };

    /**
     * One reward move for a Siegeling: same-element pool moves, or a procedural
     * neutral technique any Siegeling can equip (~30% neutral).
     */
    AbilitySpec randomCardRewardFor(Element element, Random rng) {
        Element el = element == null ? Element.NEUTRAL : element;
        if (el != Element.NEUTRAL && rng.nextInt(100) < 30) {
            return toSpec(generateNeutralMove(rng));
        }
        List<Move> pool = elementMovePool(el);
        if (pool.isEmpty()) {
            return toSpec(generateNeutralMove(rng));
        }
        return toSpec(pool.get(rng.nextInt(pool.size())));
    }

    /** Fresh offers have no mods or riders. Equal stats also count as a redundant choice. */
    static boolean coversReward(AbilitySpec better, AbilitySpec other) {
        if (better.effect() != other.effect() || better.actionCost() > other.actionCost()
                || better.value() < other.value() || better.durationRounds() < other.durationRounds()) return false;
        boolean coversTarget = better.target() == other.target()
                || (better.target() == TargetKind.ALL_ENEMIES && other.target() == TargetKind.ENEMY_SINGLE)
                || (better.target() == TargetKind.ALLY_ALL
                    && (other.target() == TargetKind.SELF || other.target() == TargetKind.ALLY_SINGLE));
        return coversTarget && (other.status() == null || other.statusChance() == 0
                || (better.status() == other.status() && better.statusChance() >= other.statusChance()));
    }

    /** Keep the stronger card in its slot and reroll only the redundant offer. */
    List<AbilitySpec> balanceRewards(Element element, AbilitySpec first, AbilitySpec second, Random rng) {
        for (int attempt = 0; attempt <= 8; attempt++) {
            boolean replaceFirst = coversReward(second, first);
            if (!replaceFirst && !coversReward(first, second)) break;
            AbilitySpec kept = replaceFirst ? second : first;
            // If the pool keeps repeating, guarantee a different role (heal or attack).
            AbilitySpec replacement = attempt < 8 ? randomCardRewardFor(element, rng)
                    : toSpec(generateNeutralMove(rng, kept.effect() == Effect.HEAL ? 0 : 40));
            if (replaceFirst) first = replacement;
            else second = replacement;
        }
        return List.of(first, second);
    }

    /**
     * Rewrites the evolved unit's move cards that are already in hand into moves of its new
     * stage, and returns previews of what each became. The client's morph FX flips those cards
     * to the new art, so the underlying cards have to change with them — otherwise the next
     * render pulls the untouched precursor cards straight back.
     *
     * <p>Evolution and Signature cards are left alone: the next stage's unlock is dealt from the deck.
     * Instance ids are preserved so the morph animation keeps the same DOM nodes.</p>
     */
    List<Map<String, Object>> upgradeHandCards(SieglingCard evo, String ownerId,
                                               List<SiegeCard> hand, Random rng) {
        List<Move> moves = playableMoves(evo);
        if (moves.isEmpty()) return List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < hand.size(); i++) {
            SiegeCard card = hand.get(i);
            if (!ownerId.equals(card.getOwnerId()) || card.getSpec().effect() == Effect.EVOLVE
                    || isSignature(card.getSpec())) continue;
            // A move won at the boss's table was promised for good, so it stays itself.
            AbilitySpec spec = card.getSpec().name().contains(SiegeTable.MARK) ? card.getSpec()
                    : toSpec(moves.get(rng.nextInt(moves.size())));
            hand.set(i, new SiegeCard(card.getInstanceId(), ownerId, spec));
            out.add(specToPreviewMap(spec));
        }
        return out;
    }

    private List<Move> elementMovePool(Element element) {
        List<Move> pool = new ArrayList<>();
        for (Move move : movesPool.allMovesSorted()) {
            if (move == null || move.isPassive() || move.targetType() == TargetType.PASSIVE) continue;
            if (move.element() == element) pool.add(move);
        }
        return pool;
    }

    /** Procedural neutral move — equippable by any Siegeling element. */
    Move generateNeutralMove(Random rng) {
        return generateNeutralMove(rng, rng.nextInt(100));
    }

    private Move generateNeutralMove(Random rng, int roll) {
        String effectType;
        TargetType target;
        int value;
        int energy;
        if (roll < 40) {
            effectType = "damage";
            target = rng.nextBoolean() ? TargetType.SINGLE_ENEMY : TargetType.ALL_ENEMIES;
            value = 3 + rng.nextInt(4);
            // The lightest sweep trades power and elemental status for a cheaper turn.
            energy = target == TargetType.ALL_ENEMIES ? (value == 3 ? 1 : 3) : (1 + rng.nextInt(2));
        } else if (roll < 65) {
            effectType = "heal";
            target = rng.nextBoolean() ? TargetType.SELF : TargetType.SINGLE_ALLY;
            value = 4 + rng.nextInt(4);
            energy = 1 + rng.nextInt(2);
        } else if (roll < 80) {
            effectType = "shield";
            target = rng.nextBoolean() ? TargetType.SELF : TargetType.ALL_ALLIES;
            value = 4 + rng.nextInt(3);
            energy = 2;
        } else if (roll < 92) {
            effectType = "damage_boost";
            target = TargetType.ALL_ALLIES;
            value = 1 + rng.nextInt(2);
            energy = 2;
        } else {
            effectType = "speed_boost";
            target = TargetType.ALL_ALLIES;
            value = 1 + rng.nextInt(2);
            energy = 2;
        }
        String name = NEUTRAL_MOVE_NAMES[rng.nextInt(NEUTRAL_MOVE_NAMES.length)];
        String id = "neutral-gen-" + Integer.toHexString(rng.nextInt(0xFFFFFF));
        return new Move(id, name, Element.NEUTRAL, com.sieglings.model.MoveCategory.UTILITY, target,
                null, null, 0, effectType, value, energy,
                "A universal technique any Siegeling can learn.", false, null, null);
    }

    private Map<String, Object> specToPreviewMap(AbilitySpec spec) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", spec.name());
        m.put("element", spec.element() == null ? "NEUTRAL" : spec.element().name());
        m.put("effect", spec.effect().name());
        m.put("value", spec.value());
        m.put("actionCost", spec.actionCost());
        m.put("target", spec.target().name());
        m.put("description", spec.description());
        if (spec.status() != null && spec.statusChance() > 0) {
            m.put("status", spec.status().name());
            m.put("statusChance", spec.statusChance());
        }
        return m;
    }

    /** A strengthened copy of a card spec: +2 power, or cheaper for utility cards. */
    AbilitySpec upgradeSpec(AbilitySpec spec) {
        boolean scaling = spec.effect() == Effect.DAMAGE || spec.effect() == Effect.HEAL
                || spec.effect() == Effect.SHIELD || spec.effect() == Effect.MAX_HP_BOOST;
        int value = scaling ? spec.value() + 2 : spec.value() + 1;
        if (spec.effect() == Effect.DRAW) value = Math.min(MAX_DRAW_CARDS, value);
        int cost = scaling ? spec.actionCost() : Math.max(0, spec.actionCost() - 1);
        if (spec.effect() == Effect.EXECUTE) cost = Math.max(EXECUTE_MIN_AP, cost);
        // An upgrade raises the magnitude, never the window (a buff card that also
        // bought more rounds is how the old permanent buffs compounded), and keeps
        // every named upgrade the card already carries.
        return spec.with(spec.name() + " +", value, cost);
    }

    /** Live mercenary Boon window, or the shipped default when tuning is absent. */
    private int boonRounds() {
        return effectTuning != null
                ? Math.max(1, effectTuning.globalValue("boonBuffRounds"))
                : SiegeTuning.BOON_BUFF_ROUNDS;
    }

    static int weightedCardIndex(List<? extends Card> cards, SiegeLand land, Random rng) {
        if (land == null) return rng.nextInt(cards.size());
        int total = cards.stream().mapToInt(c -> land.weight(c.getElement())).sum();
        int ticket = rng.nextInt(total);
        for (int i = 0; i < cards.size(); i++) {
            ticket -= land.weight(cards.get(i).getElement());
            if (ticket < 0) return i;
        }
        return cards.size() - 1;
    }

    /** A random selectable Siegeling not already in the warband, if any. */
    Optional<SieglingCard> randomRecruit(List<String> excludedNames, Random rng) { return randomRecruit(excludedNames, rng, null); }

    Optional<SieglingCard> randomRecruit(List<String> excludedNames, Random rng, SiegeLand land) {
        List<SieglingCard> pool = new ArrayList<>();
        for (SieglingCard s : selectableSieglings()) {
            if (!excludedNames.contains(s.getName())) pool.add(s);
        }
        if (pool.isEmpty()) return Optional.empty();
        return Optional.of(pool.get(weightedCardIndex(pool, land, rng)));
    }

    /** Up to {@code count} distinct recruits for a broker stall. */
    List<SieglingCard> randomRecruits(int count, List<String> excludedNames, Random rng) { return randomRecruits(count, excludedNames, rng, null); }

    List<SieglingCard> randomRecruits(int count, List<String> excludedNames, Random rng, SiegeLand land) {
        List<SieglingCard> pool = new ArrayList<>();
        for (SieglingCard s : selectableSieglings()) {
            if (!excludedNames.contains(s.getName())) pool.add(s);
        }
        List<SieglingCard> out = new ArrayList<>();
        while (out.size() < count && !pool.isEmpty()) {
            out.add(pool.remove(weightedCardIndex(pool, land, rng)));
        }
        return out;
    }

}
