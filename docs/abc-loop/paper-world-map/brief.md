# Brief: a paper world map and navigation for Siegelings Adventure

## Owner's request (2026-12-22, verbatim)
> run the abc loop on these 5 paper based video game worlds, what is great about them why people love them and run
> the loop for the siegelings adventure world map and navigation, brainstorm assets and designs from these inspirations

## Seed links
1. Paper Cut Mansion: https://store.steampowered.com/app/1004370/Paper_Cut_Mansion/
2. Paper Mario: The Thousand-Year Door (Switch): https://www.nintendo.com/us/store/products/paper-mario-the-thousand-year-door-switch/
3. Lumino City: https://store.steampowered.com/app/205020/Lumino_City/
4. Papetura: https://store.steampowered.com/app/593640/Papetura/
5. Phonopolis: https://store.steampowered.com/app/1206070/Phonopolis/

## Deliverables
1. **Why they work** (A, `a-notes.md`): per game, what is great, why players love it (real player and critic evidence,
   with links), and what it teaches about maps and getting around.
2. **Brainstorm** (B, `design-brainstorm.md`): many map, navigation and asset ideas, each tied to its inspiration and to
   Siegelings; ranked, with a pick. Includes an asset list (what, size, format, made in code or as art) and art prompts
   written in Siegelings' own terms.
3. **Build** (B): a working world map in `/campaign` that replaces the tile-grid overlay, reachable while walking.

## Where the game stands
- "Adventure" is `/campaign` (`campaign.html`), not Siege (`/siege`). It is already papercraft: a three.js HD-2D world
  (`campaign-world3d.js`), a flat 2D renderer (`campaign-adventure-map.js`), and a paper stage for cutscenes (`campaign-intro.js`).
- The current "world map" is `#cmWorldOverlay`, filled by `fillRealmOverlay()` in `js/campaign.js` (~line 507): a grid of land
  buttons on dark navy that filters out ice, wind and fire. Travel is `travelToLand()` → `POST /api/campaign/enter-land`.
  Walking between areas is `walkToArea()` → `/api/campaign/area`. A 96px minimap exists.
- Places: Sanctuary City (hub), the Wildlands around it, then twelve realms.
  Core: Emberfall/fire, Rootwild/earth, Frostveil/ice, Zephyr Reach/wind (Wildlands roads: ice north, wind west, fire east,
  earth southeast; coordinates in `ROADS`). Outer: Tideglass/water, Ironhold/metal, Stormspire/electric, Venomfen/poison.
  Elder: Dawnhaven/light, Gloamwood/shadow, Dreamfold/psychic, Hollow March/undead.
- Region design reference (draft PR 1412, unshipped): `git show FETCH_HEAD:docs/campaign/REGION_ATLAS.md` or
  `gh api repos/SiegelingsGame/SiegelingTCG/contents/docs/campaign/REGION_ATLAS.md?ref=<pr head>`.
- Fixtures: `campaign-area-fixture.html?area=wildlands`; mocked-API pattern in `tests/campaign-core-cities-check.cjs`.
  Playwright and Chromium work in this container (`require('playwright')`, `chromium.launch()`).

## Constraints
- **Inspiration, not imitation.** Borrow principles (light, folds, scale, tactility). No names, characters, art, music, layouts or
  signature looks from the five games. Do not download or commit their assets.
- **Server decides travel.** Show locked, open and rallied states from the run view. Add no route the server would refuse, and do not
  loosen story gates.
- Read `docs/STORYBOARD.md` first. Do not settle its open questions; mark anything that needs the owner.
- `CLAUDE.md` applies: phone first (390x844, no page scroll, no zoom), element palette from `:root`, `?v=` bumps on every
  including page, `progress.md` entry, image rules (WebP, sized to 3x).
- Open PRs 1419 and 1432 touch the same campaign files. Prefer a new module and stylesheet over wide edits.
- Accessibility: keyboard and screen reader use, 44px targets, reduced motion.

## Pass bar
C scores above 95/100. Safety stop at 5 rounds.

## Owner addition (2026-12-22, during round 2, verbatim)
> In new iterations make sure to incorporate the FAB navigation system

What that means here: the world map must belong to the shield FAB dock, like every other Adventure screen.
- The FAB dock (left flank | shield | right flank) stays visible and usable with the map open. The map fits above it.
- Flanks carry the map's actions, as they do for SiegelinQ trays: left is Close, or Back when a place is selected or the map was
  opened from a tray; right is the selected place's action (Travel, Show the road, Skip, Try again), with a clear idle state.
- The map is a button in the SiegelinQ fan the FAB opens, and Back returns there.
- No duplicate buttons: an action on a flank does not also appear on the slip or as a separate X.
- Reuse the shipped dock classes, look and behaviour (`sn-dock`, `sn-flank`, `cm-walk-dock`, `shield-navigation.js`). No second nav system.
- Applies to every later round and is part of C's "faithful to the brief" score.
