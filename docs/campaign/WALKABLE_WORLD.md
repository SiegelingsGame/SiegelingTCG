# The walkable world's paper look

One rule holds it together: a thing is described once, and both views (the 3D world and the flat view at `?hd=0`) draw it and ask what is solid from that one description. Change the description, not one view.

| Module (`static/js/`) | Holds |
| --- | --- |
| `campaign-world-ground.js` | The soft ground and each region's colour, light and fog |
| `campaign-emblems.js` | The twelve notch emblems. Seals, gates, flags, rugs and the paper map's Sigil stamps all use it. Sanctuary keeps its own crest |
| `campaign-world-city.js` | Per realm (`STYLE`): materials, landmark, houses, plaza, temple, gate, Knight, won sign |
| `campaign-wayside.js` | Roadside things (`WONDERS`), the twelve hamlets, realm gates, cave mouths, the Caravan's camp |
| `campaign-caves.js` | The five caves: `field()` measures the distance into the rock, `blocked()` stops Bob in both views |
| `campaign-rooms.js`, `campaign-rooms-kit.js` | Room plans and collision, and their 3D furniture |

- **Landmark:** stands on the arena lot and is the arena. Its name, door and interaction are the arena's. On a phone the camera eases toward it while Bob stands near the seal.
- **Won sign:** one small sign by the seal, shown when the realm is in the run's `ralliedLandIds`. No other city art depends on progress.
- **Elder cities** (`ELDER_ATLAS` in `campaign-adventure-map.js`): grids and district names are from draft #1412. Its puzzles, skills and rewards are not built.
- **Caves:** each cave has its own rooms and look. Two side passages in each lead to chests that could not be reached before.
- **Budget** (phone, main draws / all draws / main triangles / texture MB): cities 170 / 340 / 50k / 50, Wildlands 80 / 170 / 50k / 33 (goal 32), rooms 70 / 100 / 7k / 12, hamlets and caves 90 / 160 / 60k / 16.

Checks: `tests/campaign-world-look-check.cjs` (look, landmarks, emblems, roads, names, budget), `tests/campaign-caves-check.cjs`, the core and outer city walks (`campaign-outer-cities-check.cjs elder` for the Elder four).
