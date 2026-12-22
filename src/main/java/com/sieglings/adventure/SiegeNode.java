package com.sieglings.adventure;

import java.util.ArrayList;
import java.util.List;

/**
 * A single node on the Siege expedition map. The map is a branching DAG laid
 * out in rows (row 0 = expedition start, last row = the Siegelord boss); each
 * node links forward to one or more nodes on the following row.
 */
class SiegeNode {
    private final int id;
    private final int row;
    private final int col;
    private final NodeType type;
    private final String label;
    private boolean cleared;
    /**
     * Face-up on the board. Defaults to true so a one-stop map (campaign fights) and
     * every map saved before cards could be face-down keep showing their stops; only
     * the generator turns cards over.
     */
    private boolean revealed = true;
    /** The Land's boss has closed this stop: it is an ambush now, whatever it was. */
    private boolean sealed;
    /** What stood here before the seal, for the line that announces it. */
    private String sealedOver;
    /** Walked onto unlit and it was a fight: the extra spoil is owed on the win. */
    private boolean darkSpoils;
    /** Turned over by the lantern, so a fight here starts with the warband braced for it. */
    private boolean lit;
    /** Ids of the nodes on the next row this node connects to. */
    private final List<Integer> next = new ArrayList<>();

    SiegeNode(int id, int row, int col, NodeType type, String label) {
        this.id = id;
        this.row = row;
        this.col = col;
        this.type = type;
        this.label = label;
    }

    int getId() { return id; }
    int getRow() { return row; }
    int getCol() { return col; }
    NodeType getType() { return type; }
    String getLabel() { return label; }
    boolean isCleared() { return cleared; }
    void setCleared(boolean cleared) { this.cleared = cleared; }
    List<Integer> getNext() { return next; }
    boolean isRevealed() { return revealed; }
    void setRevealed(boolean revealed) { this.revealed = revealed; }
    boolean isSealed() { return sealed; }
    void setSealed(boolean sealed) { this.sealed = sealed; }
    String getSealedOver() { return sealedOver; }
    void setSealedOver(String sealedOver) { this.sealedOver = sealedOver; }
    boolean isDarkSpoils() { return darkSpoils; }
    void setDarkSpoils(boolean darkSpoils) { this.darkSpoils = darkSpoils; }
    boolean isLit() { return lit; }
    void setLit(boolean lit) { this.lit = lit; }

    /**
     * This stop as another type. Type and label are final, so re-theming and sealing
     * swap the node; everything else about it has to come along.
     */
    SiegeNode retyped(NodeType newType, String newLabel) {
        SiegeNode copy = new SiegeNode(id, row, col, newType, newLabel);
        copy.cleared = cleared;
        copy.revealed = revealed;
        copy.sealed = sealed;
        copy.sealedOver = sealedOver;
        copy.darkSpoils = darkSpoils;
        copy.lit = lit;
        copy.next.addAll(next);
        return copy;
    }

    boolean isBattle() {
        return type == NodeType.BATTLE || type == NodeType.ELITE || type == NodeType.BOSS;
    }
}
