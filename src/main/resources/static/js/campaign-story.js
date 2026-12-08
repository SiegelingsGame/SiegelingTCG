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

  /* The foil's friendly Siege at the Sanctuary gate is Bob's first battle and the Siege tutorial: the foil coaches
   * it from the side. Shown by round on the Siege page (adventure.js renderSparCoach). `when`: 'start' (round 1,
   * nothing played yet), 'played' (round 1 after a card), a round number (that round and later until the next
   * tip), 'won'. {foil} is the rival's name. */
  var SPAR_TIPS = [
    { when: 'start', text: 'First Siege? Easy. Your Siegelings stand left, centre and right, and you get AP every turn. Drag an attack card onto one of my Siegelings to play it.' },
    { when: 'played', text: 'Nice hit! Spend what AP is worth spending, then tap End Turn. My team moves after that.' },
    { when: 2, text: 'See the marks over my Siegelings? That is their intent: what they do next and who they hit. Take down the one aiming at you first.' },
    { when: 3, text: 'Your Knight charges every turn, faster if you bank AP. When he glows, unleash his Ultimate!' },
    { when: 4, text: 'Attack, End Turn, repeat. Do not go easy on me!' },
    { when: 'won', text: 'Ha! You beat me fair and square. Tap Return to Adventure.' }
  ];

  /* The knighting reveals (Quest 1's end, docs/STORYBOARD.md 1.7-1.8). Bob shows each Knight their realm's Sigil.
   * The other three have already knighted a rival who got there first; Bob's affinity Knight is last, and is
   * knighting the foil as he arrives. Then Bob is recommended to an Outer Knight: the end of Quest 1, where the game ends for now.
   * {knight} Knight's name, {squire} the one they knighted, {realm} the Land, {starter} Bob's partner,
   * {outer} the Outer Knight, {outerEl} their element (lower case), {foil} the foil. */
  var REVEAL = {
    // A non-affinity Knight, the first time Bob brings their Sigil.
    other: [
      { who: 'squire', act: 'cheer', say: '“Bob! You made it to {realm}! Look, look: {knight} knighted me this morning!”' },
      { who: 'knight', say: '“The {realm} Sigil. Well earned, Squire. But {squire} brought me the Sigil first.”' },
      { who: 'knight', say: '“Only two squires are knighted each year. I could not wait, and I will not pretend I did.”' },
      { who: 'bob', say: 'Bob looks at the Sigil in his hand. “...Congratulations, {squire}. Knight {squire}.”' },
      { who: 'squire', act: 'idle', say: '“Your Knight has not knighted anyone yet, right? Go! There is still a place.”' }
    ],
    // Bob's affinity Knight before all four Sigils: no word of any knighting.
    early: '“The {realm} Sigil. Good. Bring me all four, Squire, and we will speak about your future.”',
    // The ceremony: all four Sigils, Bob arrives as his affinity Knight knights the foil.
    ceremony: [
      { who: 'scene', say: 'A crowd fills the square of {realm}. In its centre, {foil} kneels before {knight}.' },
      { who: 'knight', say: '“By the Charter of the realms, and by the Sigil you laid at my feet, rise, {foil}, Knight of {realm}.”' },
      { who: 'foil', act: 'cheer', say: '{foil} rises, beaming, then sees you in the crowd. “Bob! You came! I... I wanted to tell you myself.”' },
      { who: 'bob', say: 'The four Sigils feel heavy in Bob’s hands. {starter} presses close against his leg.' },
      { who: 'knight', say: '“Squire Bob. Four Sigils. No squire has brought me four in a single season.”' },
      { who: 'knight', say: '“But two knights a year is the Charter’s law, and my choice was made. I am sorry. It should have been you.”' },
      { who: 'foil', act: 'idle', say: '{foil} looks away. “That Siege at the gate... you were better than me even then.”' },
      { who: 'knight', say: '“So I will not let you go to waste. I have written to {outer}, an Outer Knight of {outerEl}. They take one squire, rarely, and only on a Knight’s word.”' },
      { who: 'outer', say: '{outer} steps out of the crowd. “Four Sigils, and a {starterEl} partner who would not leave your side. Yes. You will train under me, Squire Bob.”' },
      { who: 'scene', say: 'Squire Bob is assigned to {outer}. Quest 1 is complete.' }
    ]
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

  /** A rival by display name ('Kellan'), as the server names them. */
  function rivalByName(name) {
    var n = String(name || '').toLowerCase();
    return RIVALS[n] || null;
  }

  /** The foil's tip for a Siege battle state: { round, played, won }. */
  function sparTip(b) {
    var want = b.won ? 'won' : (b.round || 1) <= 1 ? (b.played ? 'played' : 'start') : null, best = null;
    for (var i = 0; i < SPAR_TIPS.length; i++) {
      var t = SPAR_TIPS[i];
      if (want) { if (t.when === want) return t; continue; }
      if (typeof t.when === 'number' && t.when <= b.round) best = t;
    }
    return best;
  }

  var api = {
    KNIGHT_OF: KNIGHT_OF, RIVALS: RIVALS, RIVAL_ORDER: RIVAL_ORDER,
    KNIGHTED_BY: KNIGHTED_BY, OUTER_KNIGHT_BY_STARTER: OUTER_KNIGHT_BY_STARTER,
    SPAR_TIPS: SPAR_TIPS, REVEAL: REVEAL,
    squireOf: squireOf, foilFor: foilFor, rivalByName: rivalByName, sparTip: sparTip
  };
  root.CampaignStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
