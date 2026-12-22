package com.sieglings.adventure;

import com.sieglings.model.enums.Element;

/**
 * One interaction available at a Rest Camp stop — resting is always free;
 * a wandering trader or Siegeling broker may have set up by the fire and
 * offers goods for gold. Each option can be used once per camp.
 */
class CampOption {
    /** REST, SHOP_CARD, SHOP_HEAL, SHOP_UPGRADE, BROKER, BROKER_SWAP, MERC. */
    final String id;
    final String kind;
    final String title;
    final String desc;
    final int cost;
    final Element element;
    final String artUrl;

    final AbilitySpec cardSpec;   // SHOP_CARD: the move on offer
    final String ownerId;         // SHOP_CARD: Siegeling that learns it
    final int templateIndex;      // SHOP_UPGRADE: deck template to strengthen
    final String sieglingId;      // BROKER: recruit id

    boolean used;

    private CampOption(String id, String kind, String title, String desc, int cost, Element element,
                       String artUrl, AbilitySpec cardSpec, String ownerId, int templateIndex, String sieglingId) {
        this.id = id;
        this.kind = kind;
        this.title = title;
        this.desc = desc;
        this.cost = cost;
        this.element = element;
        this.artUrl = artUrl;
        this.cardSpec = cardSpec;
        this.ownerId = ownerId;
        this.templateIndex = templateIndex;
        this.sieglingId = sieglingId;
    }

    static CampOption rest(String id) {
        return new CampOption(id, "REST", "Rest by the fire", "The party recovers 40% HP.", 0,
                null, null, null, null, -1, null);
    }

    /**
     * A move for sale. Element moves are bound to the Siegeling whose pool they
     * came from; a NEUTRAL (universal) move has no owner yet — the buyer names
     * the learner when paying, see {@link #choosesLearner()}.
     */
    static CampOption shopCard(String id, AbilitySpec spec, String ownerId, String ownerName, int cost) {
        String base = spec.description() == null || spec.description().isBlank() ? "A new move" : spec.description();
        if (isUniversal(spec)) {
            return new CampOption(id, "SHOP_CARD", spec.name(), base + " · choose who learns it",
                    cost, spec.element(), null, spec, null, -1, null);
        }
        return new CampOption(id, "SHOP_CARD", spec.name(), base + " · learned by " + ownerName,
                cost, spec.element(), null, spec, ownerId, -1, null);
    }

    static boolean isUniversal(AbilitySpec spec) {
        return spec != null && (spec.element() == null || spec.element() == Element.NEUTRAL);
    }

    /** True for a universal move whose learner is picked at purchase time. */
    boolean choosesLearner() {
        return "SHOP_CARD".equals(kind) && cardSpec != null && ownerId == null;
    }

    static CampOption shopHeal(String id, int cost) {
        return new CampOption(id, "SHOP_HEAL", "Hot stew", "Everyone eats well: the party recovers 25% HP.",
                cost, null, null, null, null, -1, null);
    }

    /** Fill the lantern instead of resting: the camp's one free hour goes to either. */
    static CampOption trimLamp(String id, int oil) {
        return new CampOption(id, "TRIM_LAMP", "Trim the lamp", "+" + oil + " lantern oil, but nobody rests tonight.",
                0, null, null, null, null, -1, null);
    }

    static CampOption shopOil(String id, int cost) {
        return new CampOption(id, "SHOP_OIL", "Lamp oil", "+1 oil for the lantern.", cost,
                null, null, null, null, -1, null);
    }

    static CampOption shopUpgrade(String id, String cardName, Element element, int templateIndex, int cost) {
        return new CampOption(id, "SHOP_UPGRADE", "Sharpen " + cardName,
                "The trader hones this card: it grows stronger (or cheaper).", cost, element, null, null, null,
                templateIndex, null);
    }

    static CampOption broker(String id, String name, Element element, String artUrl, String sieglingId, int cost) {
        return new CampOption(id, "BROKER", name + " joins for hire",
                "The broker's " + name + " (" + element.name() + ") joins the warband with its moves.",
                cost, element, artUrl, null, null, -1, sieglingId);
    }

    /**
     * A full warband's broker offer: the recruit only joins in exchange for a
     * current member, who the buyer names when paying (see {@link #choosesLeaver()}).
     */
    static CampOption brokerSwap(String id, String name, Element element, String artUrl, String sieglingId, int cost) {
        return new CampOption(id, "BROKER_SWAP", name + " — swap in",
                "The warband is full: " + name + " (" + element.name() + ") takes the place of a member you send away.",
                cost, element, artUrl, null, null, -1, sieglingId);
    }

    /** True for a swap offer whose departing member is picked at purchase time. */
    boolean choosesLeaver() {
        return "BROKER_SWAP".equals(kind);
    }

    /** Revive a fallen Siegeling at camp — ownerId carries the fallen member's id. */
    static CampOption revive(String id, String memberId, String memberName, int pct, int cost) {
        return new CampOption(id, pct >= 100 ? "REVIVE100" : "REVIVE50",
                "Revive " + memberName + " (" + pct + "%)",
                memberName + " returns to the warband at " + pct + "% HP.",
                cost, null, null, null, memberId, -1, null);
    }

    /** Rent a mercenary Siegeling for the NEXT battle only (broker stall). */
    static CampOption merc(String id, String name, Element element, String artUrl, String sieglingId, int cost) {
        return new CampOption(id, "MERC", name + " — mercenary",
                "A battle-hardened " + name + " (" + element.name() + ") fights your NEXT battle with boon cards, then departs.",
                cost, element, artUrl, null, null, -1, sieglingId);
    }

    /** A generic cache mini-game option (chest pick, wheel spin, …). */
    static CampOption cache(String id, String kind, String title, String desc, int cost) {
        return new CampOption(id, kind, title, desc, cost, null, null, null, null, -1, null);
    }

    /** An item on offer at a shop/caravan — sieglingId carries the item id. */
    static CampOption shopItem(String id, SiegeItem item, int cost) {
        return new CampOption(id, "SHOP_ITEM", item.name() + " " + item.icon(),
                item.effectText(), cost, null, null, null, null, -1, item.id());
    }

    /** A Smith option: chisel (upgrade) or scrap (destroy) a deck template. */
    static CampOption smith(String id, String kind, String title, String desc, Element element, int templateIndex, int cost) {
        return new CampOption(id, kind, title, desc, cost, element, null, null, null, templateIndex, null);
    }

    /** A generic event choice; outcome is decoded by SiegeService.eventChoose. */
    static CampOption event(String id, String outcome, String title, String desc, int cost, int value) {
        // Reuse templateIndex to carry the outcome value.
        return new CampOption(id, "EV_" + outcome, title, desc, cost, null, null, null, null, value, null);
    }
}
