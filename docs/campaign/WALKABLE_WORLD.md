# The walkable world's paper look

One rule holds it together: a thing is described once, and both views (the 3D world and the flat view at `?hd=0`) draw it and ask what is solid from that one description. Change the description, not one view.

| Module (`static/js/`) | Holds |
| --- | --- |
| `campaign-world-ground.js` | The soft ground and each region's colour, light and fog |
| `campaign-ground-cover.js` | What lies on the ground: groups in open country (`openLand`), on town lawns (`lawns`), the land outside every gate (`apron`), feet under stones, pond shores. A picture only, never solid |
| `campaign-emblems.js` | The twelve notch emblems. Seals, gates, flags, rugs and the paper map's Sigil stamps all use it. Sanctuary keeps its own crest |
| `campaign-world-city.js` | Per realm (`STYLE`): materials, landmark, houses, plaza, temple, gate, Knight, won sign |
| `campaign-wayside.js` | Roadside things (`WONDERS`), the twelve hamlets, realm gates, cave mouths, the Caravan's camp |
| `campaign-caves.js` | The five caves: `field()` measures the distance into the rock, `blocked()` stops Bob in both views |
| `campaign-rooms.js`, `campaign-rooms-kit.js` | Room plans and collision, and their 3D furniture |

- **Landmark:** stands on the arena lot and is the arena. Its name, door and interaction are the arena's. On a phone the camera eases toward it while Bob stands near the seal.
- **Notices Bob:** three landmarks do (`notice` or `glow` in their `moves`): Hollow March's bell, Emberfall's hearth, Gloamwood's lanterns. Each needs him within 3 tiles of the door and rests 8 seconds. Under reduced motion only the lanterns change, at once.
- **Paving:** one wrapped 4x4-tile sheet per realm, cut by `PAVING` in `campaign-world3d.js` and laid by world position, so it has no seam.
- **Temples:** `OVER_DOOR` puts one thing of the realm's own over each door.
- **Ground cover:** groups, never an even sprinkle: 3 to 11 on a phone screen, at least two kinds, clear of roads, doors and people. Each region has its own set in `SETS`. New dressing goes there and must not touch `kinds`, `solid` or `circles`.
- **Saved spots:** `CampaignAdventureMap.freeBob` moves Bob out of anything solid when an area loads, to the nearest place he could have walked to from its entrance.
- **Quest crate:** anything a quest sends Bob to fetch is `parcel` in `campaign-wayside.js`, in both views. Its gold pennant means "yours to pick up" and is used for nothing else.
- **Flat towns:** one printed sheet per realm in the 3D view's ground colours (`ATLAS_GROUND`), one paler sheet where Bob can walk (`paintAtlasFloor`, its edge on the collision squares' edge), then the roads. All drawing: collision never asks it.
- **Loose things on a drawn road:** the road's edge is bent by the shader, so ask `CampaignWorldGround.roadAt` before laying anything flat on it. It repeats the shader's sum; change both together (a check compares them).
- **Leaving a place:** nothing that lives longer than a place may hold a mesh of it. Lists on the world are reset in `_newScene`, pictures drop their waiters when they load or fail, and `_disposeScene` frees shapes, instanced ones too. Counting `renderer.info` is not enough: it sees the card, not the page.
- **Won sign:** one small sign by the seal, shown when the realm is in the run's `ralliedLandIds`. No other city art depends on progress.
- **Elder cities** (`ELDER_ATLAS` in `campaign-adventure-map.js`): grids and district names are from draft #1412. Its puzzles, skills and rewards are not built.
- **Caves:** each cave has its own rooms and look. Two side passages in each lead to chests that could not be reached before.
- **Budget** (phone, main draws / all draws / main triangles / texture MB): cities 170 / 340 / 50k / 50, Wildlands 80 / 170 / 50k / 33 (goal 32), rooms 70 / 100 / 7k / 12, hamlets and caves 90 / 160 / 60k / 16.

Checks: `tests/campaign-world-detail-check.cjs` (paving, Gloamwood's layers, gates, open country, people clear, trees over Bob, noticing, leaks on the card and in the page, flat towns, hamlet gates, the quest crate, emblem colours), `tests/campaign-saved-spots-check.cjs`, `tests/campaign-world-look-check.cjs` (look, landmarks, emblems, roads, names, budget), `tests/campaign-caves-check.cjs`, the core and outer city walks (`campaign-outer-cities-check.cjs elder` for the Elder four).
