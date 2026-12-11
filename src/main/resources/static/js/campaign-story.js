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
    { when: 'start', text: 'First Siege? Easy. Your team lines up across the front, up to three side by side once you have them, and you get AP every turn. Drag an attack card onto one of my Siegelings to play it.' },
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

  /* Quest 2 and the end of Act 1 (docs/STORYBOARD.md 1.6-1.8), directed for js/campaign-cutscene.js: each line
   * may carry a camera `shot`, an `fx`, a `pose`, a `mood` and a `hold` (ms, then it goes on by itself).
   * {outer} Bob's Outer Knight, {outerEl} their element, {knight} Bob's affinity Knight, {foil} the foil (now a Knight),
   * {starter} Bob's partner, {caves} caves cleared, {need} caves needed, {trialKnight} / {trialEl} / {trialN} the
   * Outer trial at hand, {rival} another newly knighted rival. */
  var QUEST2 = {
    // 1.6 By the Sanctuary fountain: the Outer Knight takes Bob as personal squire.
    meet: [
      { who: 'scene', card: { kicker: 'Quest 2', title: 'The Outer Knight', sub: 'Act 1 · The Squire’s Road' }, hold: 3000, mood: 'dawn', shot: 'wide' },
      { who: 'scene', shot: 'pan-right', say: 'Dawn in Sanctuary. {outer} is waiting at the fountain, the way they said, watching the water as if it owes them something.' },
      { who: 'outer', shot: 'close', say: '“So. The squire {knight} could not keep.” A long look. “Good. I have no use for a squire anyone else wanted.”' },
      { who: 'bob', shot: 'close', say: 'Bob grips the four Sigils. {starter} peers out from behind his boots.' },
      { who: 'outer', shot: 'two', say: '“The realm Knights teach you to win. I teach you to lose well, and get up faster than the thing that beat you.”' },
      { who: 'outer', say: '“Your {starterEl} partner is weak to {outerEl}. That is why {knight} sent you to me. Every lesson starts where you are weakest.”' },
      { who: 'outer', shot: 'low', fx: 'glow', say: '“Kneel, if you mean it. Personal squires do not get a ceremony. They get a hand on the shoulder and a long walk.”' },
      { who: 'bob', pose: 'kneel', shot: 'push', say: 'Bob kneels on the wet stone. The fountain keeps talking to itself.' },
      { who: 'outer', fx: 'unglow', say: '“Then you are mine to train. First lesson: the caves. Raiders squat in the Wildlands holes. Drive them out of {need}.”' },
      { who: 'bob', pose: 'rise', shot: 'wide', say: 'Bob stands. Somewhere behind the stalls, a rooster gets the day started.' },
      { who: 'outer', say: '“After that, four trials, one with each of us Outer Knights: Water, Metal, Electric, Poison. Pass them, and I will knight you myself.”' }
    ],
    // Talking to the Outer Knight during training, by how many caves are clear.
    training: '“{caves} of {need} caves cleared. The raiders hole up in the Wildlands caves. Clear them out. Bring back bruises, not excuses.”',
    trialReady: '“Outer trial {trialN} of 4. {trialKnight} is waiting, and {trialEl} does not care how tired you are. Say when.”',
    trainingDone: '“Two caves clean. You fight like someone who expects to lose and refuses to. Good. The trials are ready.”',
    // Before each Outer trial: the trial's Knight steps up. kind SIEGE or ARENA.
    trialIntro: [
      { who: 'scene', card: { kicker: 'Outer trial {trialN} of 4', title: 'The {trialEl} Trial' }, hold: 2400, shot: 'wide' },
      { who: 'trial', shot: 'low', fx: 'flash', say: '“{trialKnight}. I hear {outer} has finally taken a squire. Let us see whether that was wisdom or loneliness.”' },
      { who: 'outer', shot: 'close', say: '“Do not watch their hands, Bob. Watch their {trialEl}.”' }
    ],
    // After a trial is passed (played when Bob is back on the map).
    trialPassed: [
      { who: 'trial', shot: 'two', act: 'idle', say: '“...Passed. Tell {outer} their squire bites.”' },
      { who: 'outer', shot: 'close', say: '“{left}”' }
    ],
    trialLeft: ['Three to go. Do not let it go to your head; there is not much room in there.', 'Halfway. Eat something. Then we go again.',
      'One left. The Poison trial is the one that fails squires. Sleep before it.', 'Four of four. ...Go and wash. You are being knighted tomorrow.'],
    // The Outer Knight once all four trials are passed, and after the cataclysm.
    ready: '“All four trials. The Arena is being dressed for you as we speak. Go on, Squire. Last time anyone calls you that.”',
    after: '“Up. The sky is still bleeding, and the old orders are awake. Whatever you are now, Bob, you are not finished.”',
    // 1.8 The interrupted knighting at the Sanctuary Arena: the end of Act 1.
    knighting: [
      { who: 'scene', card: { kicker: 'Act 1 · The Squire’s Road', title: 'The Knighting' }, hold: 3200, mood: 'festival', shot: 'wide' },
      { who: 'scene', shot: 'pan-right', say: 'All of Sanctuary turned out for it. Lanterns on every rail of the Arena, petals on the wind, and one whisper running round the stands: the squire nobody picked is being knighted today.' },
      { who: 'foil', act: 'cheer', shot: 'close', say: '“Front row, Bob! I told you I would be here. Do not trip on the steps!”' },
      { who: 'rival', shot: 'close', say: '“Two knightings in one year, and one of them is Bob. The Arena has gone soft.” But {rival} is clapping too.' },
      { who: 'pyla', shot: 'two', say: '“Get on with it, before I cry in front of four realms.”' },
      { who: 'outer', shot: 'low', exit: 'pyla', say: '“Squire Bob. You came to this city with one Siegeling and no Knight willing to take you. You leave it with four Sigils, four Outer trials, and my name behind yours.”' },
      { who: 'outer', say: '“Kneel.”' },
      { who: 'bob', pose: 'kneel', shot: 'push', mood: 'dusk', say: 'The Arena goes quiet. Even the wind holds its breath. {starter} sits very straight at his side.' },
      { who: 'outer', fx: 'glow', say: '“By the four Sigils and the four trials, by every realm that stood with you on the road...”' },
      { who: 'outer', shot: 'close', say: '“...I name you, Sir...”' },
      { who: 'scene', fx: ['flash', 'shake'], hold: 900 },
      { who: 'scene', shot: 'sky', mood: 'storm', say: 'A sound like the sky being torn in half. Every head in the Arena turns up.' },
      { who: 'scene', fx: ['tear', 'quake'], mood: 'void', hold: 2600 },
      { who: 'scene', fx: 'flash', enter: 'cosmosis', target: 'cosmosis', say: 'Through the tear, something vast looks down at them. Rings of stars turn slowly around an eye that has never needed to blink.' },
      { who: 'glacia', shot: 'close', say: '“That is no Legendary of ours.”' },
      { who: 'scene', shot: 'sky', exit: 'glacia', say: 'Cosmosis does not speak. It hums, and one by one every Sigil in the Arena goes dark.' },
      { who: 'ser-airek', shot: 'two', act: 'idle', fx: 'shake', say: '“Shields up! Get the people out of the stands! Tweeg, the east gate!”' },
      { who: 'foil', shot: 'close', exit: 'ser-airek', say: 'Everyone runs. {foil} does not. {foil} is staring up at the tear, very still. “...It is beautiful.”' },
      { who: 'tweeg', fx: 'quake', shot: 'wide', say: '“Bob! Down!”' },
      { who: 'scene', pose: 'recoil', target: 'bob', exit: 'tweeg', say: 'The ground lurches. Towers fold like pop-up pages snapping shut. Far below the realms, things that have slept for an age open their eyes.' },
      { who: 'outer', shot: 'close', fx: 'glow', say: 'Through the dust, {outer}’s blade still finds his shoulder. “...Sir Bob. Knight of nothing yet. Up. We are leaving.”' },
      { who: 'scene', fx: ['blackout', 'unglow'], hold: 1800 },
      { who: 'scene', say: 'That was how Bob was knighted: on his knees in a breaking Arena, with the sky torn open over him. He is a Knight in name. Everyone still calls him Squire.' }
    ],
    end: { kicker: 'Act 1 complete', title: 'The Squire’s Road',
      sub: 'Cosmosis has broken the sky and the old orders are waking. Act 2, Cosmosis, is still to come. Until then the realms are yours.',
      button: 'Back to the ruins' }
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
    SPAR_TIPS: SPAR_TIPS, REVEAL: REVEAL, QUEST2: QUEST2,
    squireOf: squireOf, foilFor: foilFor, rivalByName: rivalByName, sparTip: sparTip
  };
  root.CampaignStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
