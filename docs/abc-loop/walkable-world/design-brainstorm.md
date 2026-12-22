# Walkable world: style guide and design brainstorm (Agent B)

**One line:** the paper map, walked. Every place is card you could cut out and fold, and each realm has one idea you can say in a breath.

## World style guide
1. **Sheets on sheets.** Ground is big cut sheets: base land, a lighter sheet on it, the road on top. Every cut shows a cream edge and drops a soft shadow. No ruled edges except laid paving, planks and boards.
2. **Quiet floor, clear people.** Bob and townsfolk are small pixel art. Ground keeps to two or three close tones; strong colour goes to roofs, doors, trees and signs, and never sits as a busy pattern under a face.
3. **Colours come from the map.** `STOCK` in the paper map art gives each realm its ground, light and shade. The land by a gate must be nearer that realm's stock than any other's.
4. **One emblem per element**, drawn from the card notches (`campaign-emblems.js`): floor seal, arena crest, rugs, banners. Sanctuary keeps its compass.
5. **Light has a job.** Outdoors it leans to the realm. Indoors one warm pool at the counter, daylight from one shaped window, corners a step darker. Glow is card, not extra lights.
6. **Nothing is black.** What lies past a room is the realm's own yard. Dusk is the darkest the world gets.
7. **Movement is small and stops** when the player asks for reduced motion.
8. **Never** pick a picture over a path: doors, people, quests and collision come first.

## Identity sheets

| Realm | In a breath | City | Room (window, floor, signature thing) | Road |
|---|---|---|---|---|
| Sanctuary | Home, a honey castle | Cream, blue and red, compass crest (unchanged) | Square panes; honey boards; blue pennant line | Honey road, orchards |
| Emberfall | The town in the oven | Orange card, brick, autumn trees | Arched oven window; brick; coal brazier | Cinder road on orange land |
| Rootwild | A town inside a tree | Deep green, timber | Round window; end-grain rounds; potted sapling and root | Brown track, big green woods |
| Frostveil | Lanterns in the snow | Snow and blue stone | Tall split window with snow sill; pale boards; ice lantern | Packed snow, firs |
| Zephyr Reach | The town that might fly off | Pale grass, sails | Wide shutters; woven mat floor; pinwheel | Pale road, spring leaves |
| Tideglass | Living in a shell | Sand, teal roofs | Porthole; blue-green glass tiles; big shell | (by Caravan) |
| Ironhold | One great machine | Grey-green plate, copper | Factory grid; steel plates; standing gear | |
| Stormspire | A second before thunder | Dusk blue, yellow points | Tall slit; checkered tile; coil with rings | |
| Venomfen | A greenhouse in a swamp | Olive, plum caps | Pointed glasshouse window; damp planks; giant toadstool | |
| Dawnhaven | Always sunrise | Ivory and gold, sunrise trees | Half-round fan; pale squares; sun disc | |
| Gloamwood | A town under the leaves | Violet dusk, amber lamps | Crescent; dark plum boards; hanging lantern | |
| Dreamfold | Rooms that fold wrong | Pink and lilac, two-tone trees | Diamond; two-tone triangles; floating diamonds | |
| Hollow March | A quiet, kind village | Misty slate, bare silver trees | Narrow pointed pair; worn slate; candle row | |

## The four rooms (same for every realm, told apart in a glance)
- **Shop:** striped awning over a wide counter in the middle, full shelves both sides, tilted bins of goods in front.
- **Trader:** counter pushed left with scales, a wall of stacked crates and a hand cart on the right.
- **Broker:** a corner desk, a wall of pigeonholes, a huge map with pinned routes, a globe.
- **Home:** small table and stools, hearth, bed with a quilt, a dresser. No counter.
- **Sanctuary's own three:** Provisions stays the greengrocer, the Forge is hearth, anvil and tool rack, the Lodge is a map table, skis and hides.

## Ideas, ranked
| # | Idea | Slice | Risk |
|---|---|---|---|
| 1 | Land changes colour, trees and light as you near a realm | 1 | low |
| 2 | Rooms as gift boxes with the front cut away, realm kits | 2 | low |
| 3 | Notch emblems on everything | 1-3 | low |
| 4 | Elder cities get colour, crest, centrepiece, trees | 3 | low |
| 5 | Elder cities get their own streets | 3b | medium |
| 6 | Each arena becomes the map's landmark | 4 | medium |
| 7 | A small wonder every 12 tiles of road | 5 | low |
| 8 | One paper thing per city that notices Bob | 4 | low |
| 9 | A sign goes up when a realm is won | 4 | low |

## Assets
All drawn in code; nothing downloaded.
- `campaign-emblems.js`: 12 emblems.
- `campaign-world-ground.js`: soft ground, regions, light.
- `campaign-rooms-kit.js`: 13 room kits, furniture, windows, signature things.
- Later: 12 landmark models, roadside wonders, hamlet trade props, won-realm sign.

## Art prompts (if the owner wants painted reference; none was generated)
Shared start: *"Handmade paper diorama photographed from above at 50 degrees, thick layered cardstock, cream cut edges, soft morning shadows, visible folds, simple large shapes, no text, no characters."*
- **Room, any realm:** "...a small shop like an opened gift box, front wall cut away, one warm lamp over the counter, daylight from a [window shape] window, [ground] and [shade] card."
- **Elder light:** "...ivory terraces and half-round gables at sunrise, honey and pale sky blue."
- **Elder shadow:** "...plum timber houses under flat layered leaf crowns, amber paper lanterns, violet dusk, still readable."
- **Elder psychic:** "...lilac and shell-pink houses with nested arches and mirrored pairs."
- **Elder undead:** "...a kind, misty village of slate and old parchment, patched roofs, small bells, no gore."
- **Road:** "...a cream-edged road winding from green meadow card to white snow card, firs replacing round trees."
