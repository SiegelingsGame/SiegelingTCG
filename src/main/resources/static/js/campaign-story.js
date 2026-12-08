/* Campaign story tables (docs/STORYBOARD.md): the rival squires, who squires and who knights whom,
 * and which Outer Knight takes Bob. Pure data plus lookups: no DOM, safe to require() from Node.
 * Godot: a StoryTables Resource with the same keys. */
(function (root) {
  'use strict';

  // The four Knights of the opening, by element (in-game ids).
  var KNIGHT_OF = { FIRE: 'pyla', EARTH: 'tweeg', ICE: 'glacia', WIND: 'ser-airek' };

  // The rival squires. `element` is the Knight they ride with on the Old South Road.
  // Art: img/sprites/<id>/ (atlas.webp, stage.webp, actions.webp; tools/sprites/build-rival-actions.py).
  var RIVALS = {
    tessa: { id: 'tessa', name: 'Tessa', title: 'the duelist', element: 'FIRE', knight: 'pyla',
      look: 'copper bob, red vest, wooden practice sword', move: 'a quick sword lunge' },
    kellan: { id: 'kellan', name: 'Kellan', title: 'the defender', element: 'EARTH', knight: 'tweeg',
      look: 'plum hoodie, round buckler', move: 'a shield shove' },
    milo: { id: 'milo', name: 'Milo', title: 'the trickster', element: 'ICE', knight: 'glacia',
      look: 'silver hair, amber goggles, teal windbreaker', move: 'a sidestep, then a dart in' },
    nia: { id: 'nia', name: 'Nia', title: 'the tactician', element: 'WIND', knight: 'ser-airek',
      look: 'twin puffs, white headband, green scarf', move: 'a wind feint' }
  };
  var RIVAL_ORDER = ['tessa', 'kellan', 'milo', 'nia'];

  /* Who each Knight knights at the end of Quest 1, by Bob's starter element. Bob's affinity Knight takes
   * the rival whose element beats Bob's starter (the foil who takes Bob's place, and who later bonds with
   * Cosmosis). That rival's own Knight takes the squire the affinity Knight passed over. The other two keep
   * their own squires. Core cycle: Fire > Ice > Wind > Earth > Fire. */
  var KNIGHTED_BY = {
    FIRE: { pyla: 'kellan', tweeg: 'tessa', glacia: 'milo', 'ser-airek': 'nia' },
    EARTH: { pyla: 'tessa', tweeg: 'nia', glacia: 'milo', 'ser-airek': 'kellan' },
    ICE: { pyla: 'milo', tweeg: 'kellan', glacia: 'tessa', 'ser-airek': 'nia' },
    WIND: { pyla: 'tessa', tweeg: 'kellan', glacia: 'nia', 'ser-airek': 'milo' }
  };

  /* The Outer Knight who takes Bob as personal squire: an element that beats the starter. */
  var OUTER_KNIGHT_BY_STARTER = {
    FIRE: { element: 'WATER', trainer: 'trainer04' },
    ICE: { element: 'POISON', trainer: 'trainer32' },
    EARTH: { element: 'METAL', trainer: 'trainer23' },
    WIND: { element: 'ELECTRIC', trainer: 'trainer08' }
  };

  function el(e) { return String(e || '').toUpperCase(); }
  /** The rival who rides with this Knight on the road (and waits beside them in Sanctuary City). */
  function squireOf(knightId) {
    for (var i = 0; i < RIVAL_ORDER.length; i++) if (RIVALS[RIVAL_ORDER[i]].knight === knightId) return RIVALS[RIVAL_ORDER[i]];
    return null;
  }
  /** The rival who takes Bob's place with his affinity Knight: the foil, and Act 2's betrayer. */
  function foilFor(starterElement) {
    var e = el(starterElement), table = KNIGHTED_BY[e];
    return table ? RIVALS[table[KNIGHT_OF[e]]] : null;
  }

  var api = {
    KNIGHT_OF: KNIGHT_OF, RIVALS: RIVALS, RIVAL_ORDER: RIVAL_ORDER,
    KNIGHTED_BY: KNIGHTED_BY, OUTER_KNIGHT_BY_STARTER: OUTER_KNIGHT_BY_STARTER,
    squireOf: squireOf, foilFor: foilFor
  };
  root.CampaignStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
