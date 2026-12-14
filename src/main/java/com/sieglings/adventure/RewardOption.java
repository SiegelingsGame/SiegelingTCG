package com.sieglings.adventure;

import com.sieglings.model.enums.Element;

/**
 * One selectable post-battle reward. Exactly one payload group is populated
 * depending on {@link #kind}:
 * <ul>
 *   <li>{@code CARD}    — {@link #cardSpec} + {@link #ownerId} (add a new card to the deck)</li>
 *   <li>{@code UPGRADE} — {@link #templateIndex} (strengthen an existing deck card), plus
 *       {@link #upgradeKind} when the upgrade is a named {@link CardMod} rather than +power</li>
 *   <li>{@code RECRUIT} — {@link #sieglingId} (a new Siegeling joins the warband)</li>
 *   <li>{@code ITEM}    — {@link #itemId} (a carryable item goes to the inventory)</li>
 * </ul>
 */
record RewardOption(
        String id,
        String kind,
        String title,
        String desc,
        Element element,
        String artUrl,
        AbilitySpec cardSpec,
        String ownerId,
        int templateIndex,
        String sieglingId,
        String itemId,
        String upgradeKind
) {
    static RewardOption card(String id, String title, String desc, Element element, AbilitySpec spec, String ownerId) {
        return new RewardOption(id, "CARD", title, desc, element, null, spec, ownerId, -1, null, null, null);
    }

    static RewardOption upgrade(String id, String title, String desc, Element element, int templateIndex) {
        return upgrade(id, title, desc, element, templateIndex, null);
    }

    static RewardOption upgrade(String id, String title, String desc, Element element, int templateIndex,
                                String upgradeKind) {
        return new RewardOption(id, "UPGRADE", title, desc, element, null, null, null, templateIndex, null, null,
                upgradeKind);
    }

    static RewardOption recruit(String id, String title, String desc, Element element, String artUrl, String sieglingId) {
        return new RewardOption(id, "RECRUIT", title, desc, element, artUrl, null, null, -1, sieglingId, null, null);
    }

    static RewardOption item(String id, String title, String desc, String itemId) {
        return new RewardOption(id, "ITEM", title, desc, null, null, null, null, -1, null, itemId, null);
    }
}
