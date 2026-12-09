# Elder Knight paper-popout regions

**Art direction and build reference.** The third set after the [core](CORE_REGION_PAPER_POPOUT.md) and [Outer Knight](OUTER_REGION_PAPER_POPOUT.md) plates. Keep the same book, southern gameplay camera, layered cardstock, cream cut edges and walkable corridors. This is concept art, not collision or shipped terrain. Follow the [emoji atlas](REGION_ATLAS.md) and [tile data](region-layouts.json) for exact movement and the [storyboard](../STORYBOARD.md) for existing Elder trials.

- Model solid floor and test the path before hanging scenery over it. Art can suggest a location; the grid decides where its approach, locking object and exit stand.
- Keep the four Elder trials and their legendary encounters distinct from optional return caches. Lock and shortcut positions persist independently. No ranked timing requirements for the story path or minigame practice; give animated folds a readable still pose in reduced motion.
- Start the cross-region playtest with Dawnhaven ↔ Gloamwood, then Dreamfold ↔ Hollow March. Clear each first-visit route without a borrowed skill, then return with the indicated skill and verify both the cache route and the shortcut after reloading.

## Dawnhaven (Light)

![Full Dawnhaven paper-popout concept](paper-popout/dawnhaven.png)

**Elder trial:** `trainer35` and Patience; unchanged.

**Paper layers:** Ivory, honey gold and pale sky blue; sunburst arches and three thin sunrise terraces.

**Traversal:** Build the prism pivot with stamped receiver shapes. Mark temporary bridge plates by outline and pose, not glow alone. Reset the lesson locally. Veil crosses the dark seam beside the temple into Moonless Cloister. Inside, unfold a separate stair back toward Dawnhaven.

**Side quest:** Repair a prism window and point its light toward the infirmary so the pilgrim can reopen it.

**Leisure:** Solve postcard-size prism mosaics without a timer. First Light Circuit rearranges receiver order and scores moves over speed.

**Replay reward:** Rare healing gear or Light evolution crafting material. Keep this separate from one-time story Sigils.

| ID | Marker | Row, col |
| --- | --- | --- |
| `LIT-D` | Temple of the First Lantern | 3,3 |
| `LIT-C` | Dawnhaven | 6,3 |
| `LIT-G` | Road or regional gate | 10,5 |
| `LIT-X` | Moonless Cloister | 3,1 |
| `LIT-T` | Sunstep | 8,5 |
| `LIT-U` | Bell Terrace | 8,8 |
| `LIT-COMB` | Gleam Quarry | 1,7 |
| `LIT-M` | Prism Mosaics | 3,9 |
| `LIT-Q` | A Light Through the Window | 6,9 |
| `LIT-R` | First Light Circuit | 6,6 |
| `LIT-P` | Teach Prism | 7,5 |
| `LIT-N` | Suggested local dialogue | 8,6 |
| `LIT-V` | Suggested optional challenger | 3,4 |
| `LIT-K` | Return gate: Veil (from Gloamwood) | 3,2 |
| `LIT-S` | Persistent return shortcut | 6,2 |

## Gloamwood (Shadow)

![Full Gloamwood paper-popout concept](paper-popout/gloamwood.png)

**Elder trial:** `trainer07` and Penitence; unchanged.

**Paper layers:** Ink blue and plum with amber lanterns; overlapping flat tree crowns and raised timber gables.

**Traversal:** Teach Veil with two contrasting lantern pools and a labeled safe landing. Exiting cover returns Bob to the last safe pool. Prism powers the receiver into Sunshaft Archives. From the cache, fold down a stair toward Nightmarket; saving that shortcut does not auto-claim the cache.

**Side quest:** Use silhouette clues to reunite three wandering lantern carriers without confusing their overlapping routes.

**Leisure:** Find hidden siblings by pattern and sound in an untimed practice mode. Moving Cover rotates lantern routes and rewards an encounter lead.

**Replay reward:** Rare stealth gear or a rare nocturnal Siegeling encounter. Keep this separate from one-time story Sigils.

| ID | Marker | Row, col |
| --- | --- | --- |
| `SHA-D` | The Unlit Archive | 3,7 |
| `SHA-U` | Nightmarket | 6,7 |
| `SHA-G` | Road or regional gate | 10,5 |
| `SHA-X` | Sunshaft Archives | 3,9 |
| `SHA-C` | Gloamwood | 9,5 |
| `SHA-T` | Wickshade | 9,2 |
| `SHA-COMB` | Veilbreak Woods | 1,7 |
| `SHA-M` | Lantern Hide and Seek | 3,1 |
| `SHA-Q` | Three Familiar Shadows | 6,1 |
| `SHA-R` | Moving Cover | 7,3 |
| `SHA-P` | Teach Veil | 7,5 |
| `SHA-N` | Suggested local dialogue | 8,5 |
| `SHA-V` | Suggested optional challenger | 3,6 |
| `SHA-K` | Return gate: Prism (from Dawnhaven) | 3,8 |
| `SHA-S` | Persistent return shortcut | 6,8 |

## Dreamfold (Psychic)

![Full Dreamfold paper-popout concept](paper-popout/dreamfold.png)

**Elder trial:** `trainer29` and Gos; unchanged.

**Paper layers:** Periwinkle and lilac with shell-pink card; stepped mirror panels and shallow nested archways.

**Traversal:** Use identical door faces for the puzzle pair, but make the fixed return arch visibly unique. Echo previews the real partner before committing. Spirit opens the memory annex beside the observatory. The inside latch lowers a separate shortcut to Glasswake.

**Side quest:** Use the letter's physical clues to match a resident, then show what changes after they remember; no random guessing required.

**Leisure:** Mark pairs on a board that the player can relaunch freely. False Paths generates new door pairings from a small validated set.

**Replay reward:** Rare focus gear or Psychic evolution crafting material. Keep this separate from one-time story Sigils.

| ID | Marker | Row, col |
| --- | --- | --- |
| `PSY-D` | The Folded Observatory | 3,3 |
| `PSY-T` | Glasswake | 6,3 |
| `PSY-G` | Road or regional gate | 10,5 |
| `PSY-X` | Locked Memory Annex | 3,1 |
| `PSY-C` | Dreamfold | 8,5 |
| `PSY-U` | Pillowcross | 8,9 |
| `PSY-COMB` | Fractured Gallery | 2,8 |
| `PSY-M` | Dream Tile Match | 4,8 |
| `PSY-Q` | The Letter With No Address | 9,8 |
| `PSY-R` | False Paths | 7,7 |
| `PSY-P` | Teach Echo | 7,5 |
| `PSY-N` | Suggested local dialogue | 8,6 |
| `PSY-V` | Suggested optional challenger | 3,4 |
| `PSY-K` | Return gate: Spirit (from Hollow March) | 3,2 |
| `PSY-S` | Persistent return shortcut | 6,2 |

## Hollow March (Undead)

![Full Hollow March paper-popout concept](paper-popout/hollow-march.png)

**Elder trial:** `trainer26` and Mors; unchanged.

**Paper layers:** Slate, old parchment and sage; ringed cairns, cut-paper spirits and tall bell silhouettes.

**Traversal:** Teach Spirit through call-and-response bells, with visual patterns and readable inscriptions independent of audio. Echo reveals the memorial gate's linked anchor. From Names Beneath the Bell, fold the footbridge down toward Bellrest; retain its state across reloads.

**Side quest:** Find who the Last Watch was waiting for. Deliver their message, then help the watch stand down on their own terms.

**Leisure:** Play short call-and-response bell patterns with a visual beat guide. Only the optional ranked replay uses a timer; practice teaches each phrase.

**Replay reward:** Rare ward gear or Undead evolution crafting material. Keep this separate from one-time story Sigils.

| ID | Marker | Row, col |
| --- | --- | --- |
| `UND-U` | Lantern Barrow | 3,7 |
| `UND-T` | Bellrest | 6,7 |
| `UND-G` | Road or regional gate | 10,5 |
| `UND-X` | Names Beneath the Bell | 3,9 |
| `UND-C` | Hollow March | 8,5 |
| `UND-COMB` | March of Mounds | 8,2 |
| `UND-D` | Crypt of the Last Watch | 1,1 |
| `UND-M` | Grave Bell Ensemble | 6,1 |
| `UND-Q` | The Watch That Never Ended | 3,3 |
| `UND-R` | Chimes of the Watch | 6,3 |
| `UND-P` | Teach Spirit | 7,5 |
| `UND-N` | Suggested local dialogue | 8,4 |
| `UND-V` | Suggested optional challenger | 3,6 |
| `UND-K` | Return gate: Echo (from Dreamfold) | 3,8 |
| `UND-S` | Persistent return shortcut | 6,8 |
