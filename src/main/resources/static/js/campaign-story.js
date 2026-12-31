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

  /* Act 2: Cosmosis (docs/STORYBOARD.md 2.1-2.4), directed for js/campaign-cutscene.js like QUEST2.
   * {outer} Bob's Outer Knight, {iternity} the legendary only a Lord can bond with, {foil} the foil (now a Knight, and
   * Act 2's betrayer), {friendA} / {friendB} Bob's friends, {starter} Bob's partner, {elderKnight} / {elderEl} /
   * {elderLegend} / {elderN} the Elder Trial at hand, {left} what the Outer Knight says is left.
   *
   * iternity: the name of the Iternity card (the Neutral Legendary in the game's data, art /img/siegelings/iternity.webp).
   *   The server's copy is CampaignContent.ITERNITY_NAME.
   * PLACEHOLDER: the owner's decision is open (docs/STORYBOARD.md, Open questions). Change it here once decided.
   *   friends: who convinces Bob in 2.3 (question 6). For now: the two rival squires who are not the foil, plus the
   *            Outer Knight. campaign.js act2Scene() picks them.
   */
  var ACT2 = {
    iternity: 'Iternity',          // the Iternity card's name
    friends: 'other-rivals',       // PLACEHOLDER (open question 6): the two rivals who are not the foil
    // The Outer Knight by the fountain, by what Act 2 waits on (story.act2.next).
    guide: {
      WATCH: '“The bonding is at the Arena. Go and watch, Bob. Only watch. I mean it.”',
      KNIGHT: '“Elder Trial {elderN} of 4: {elderKnight}, of the order of {elderEl}. They are waiting at the Arena.”',
      LEGENDARY: '“You beat {elderKnight}. Now {elderLegend}. It does not care that you are tired. Neither do I.”',
      LORD: '“The Trial of Lords. {lordRound}, Lord {lordN} of 12: {lord}. Four in a row, Sir Bob. Lose one and the round starts over.”',
      ITERNITY: '“Twelve Lords on their knees, and they are not the hard part. {iternity} is waiting at the Arena.”',
      COSMOSIS: '“The thread ends at the Arena. Whatever is waiting on the sand tonight, we meet it together, Iternal Lord.”',
      DONE: '“No seam in the sky this morning. I keep looking up anyway. So does everyone.”'
    },
    // 2.1 By the Sanctuary fountain, days after the cataclysm: the old orders' notice.
    notice: [
      { who: 'scene', card: { kicker: 'Act 2', title: 'Cosmosis', sub: 'The worldwide notice' }, hold: 3000, mood: 'scarred', shot: 'wide' },
      { who: 'scene', shot: 'sky', say: 'Three days after the knighting, the sky still has a seam in it: a pale scar from the Arena to the sea. Nobody in Sanctuary looks up for long.' },
      { who: 'outer', shot: 'close', say: '“Up, Sir Bob.” A pause. “...No. Nobody is calling you that, are they. Up, Squire.”' },
      { who: 'scene', enter: 'herald', shot: 'pan-right', say: 'A rider in white and gold comes through the south gate, holding a scroll sealed in four colours: white, black, violet and bone.' },
      { who: 'herald', shot: 'low', say: '“Hear the old orders, woken by the thing in the sky: Light, Shadow, Psychic and Undead.”' },
      { who: 'herald', say: '“No order can stand against Cosmosis. Only {iternity} can, and no Knight, no Lord, has bonded with it in centuries.”' },
      { who: 'herald', fx: 'flash', say: '“So the call goes out to the whole world. Any Knight or Lord may try. It will be a great battle. Many will be hurt. Some will not come home.”' },
      { who: 'herald', say: '“The bonding is held at the Sanctuary Arena. Let those who would try come forward.”' },
      { who: 'bob', shot: 'close', say: 'Bob’s hand goes to his shoulder, where the blade touched it. {starter} looks up at him.' },
      { who: 'outer', shot: 'two', say: '“Do not even think it. You are a Knight of nothing yet. Watch first. Learn what it costs.”' }
    ],
    // 2.2 At the Sanctuary Arena: challenger after challenger fails to bond with Iternity. Rivals are among them.
    watch: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'The Bonding' }, hold: 2600, mood: 'storm', shot: 'wide' },
      { who: 'scene', shot: 'pan-left', say: 'The Arena is half rebuilt, and the stands are full anyway: Knights, Lords, squires, anyone with a reason to hope.' },
      { who: 'scene', shot: 'sky', enter: 'iternity', target: 'iternity', fx: 'glow', say: 'Above the sand, {iternity} turns in a ring of light too bright to look at for long.' },
      { who: 'scene', fx: 'shake', say: 'A Lord of the deep tides steps up first. {iternity} looks at him once, and he is on his back across the sand.' },
      { who: 'friendA', act: 'cheer', shot: 'close', say: '“My turn! I am a Knight now, I can...”' },
      { who: 'scene', fx: ['flash', 'shake'], target: 'friendA', pose: 'fall', say: '{friendA} is thrown into the stands before the sentence ends.' },
      { who: 'scene', shot: 'wide', mood: 'void', say: 'Another, and another. A Knight of Ironhold. Two sisters from the fens. A Lord nobody had ever seen lose. By sunset the healers have run out of cots.' },
      { who: 'foil', shot: 'close', say: '{foil} watches from the top row, very still, and does not try.' },
      { who: 'bob', shot: 'close', say: '“Nobody can do it.”' },
      { who: 'outer', shot: 'two', fx: 'unglow', say: '“Nobody has. That is a different thing.”' }
    ],
    // 2.3 By the fountain: Bob's friends convince him to finish his trials. PLACEHOLDER cast (open question 6).
    friendsTalk: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'Squire Bob' }, hold: 2400, mood: 'dusk', shot: 'wide' },
      { who: 'friendA', act: 'idle', shot: 'close', say: '“You saw it, right? When it threw everyone else, it looked at you. Twice.”' },
      { who: 'friendB', shot: 'close', say: '“Your knighting was never finished. So finish it. The Elder Trials are open to anyone the old orders will test.”' },
      { who: 'bob', shot: 'close', say: '“I am a squire with one partner and a sword that has touched exactly one shoulder. Mine.”' },
      { who: 'outer', shot: 'low', say: '“And four Sigils, and four Outer trials. Stop counting what you lack, Squire. Count what you carry.”' },
      { who: 'friendA', act: 'cheer', shot: 'two', say: '“We will be in the stands. Front row. Somebody has to cheer louder than {foil} did.”' },
      { who: 'bob', pose: 'step', shot: 'push', say: '“...All right. The Elder Trials. Then {iternity}.”' },
      { who: 'outer', say: '“The four Elder Knights hold their trials at the Arena. Each Knight first, then the Legendary they serve. Light goes first.”' }
    ],
    // 2.4 Before an Elder Knight's duel, and before their Legendary.
    elderKnight: [
      { who: 'scene', card: { kicker: 'Elder Trial {elderN} of 4', title: 'The {elderEl} Trial' }, hold: 2400, mood: 'scarred', shot: 'wide' },
      { who: 'elder', shot: 'low', fx: 'flash', say: '“{elderKnight}, of the old order of {elderEl}. I slept for an age, Squire. Wake me properly.”' },
      { who: 'outer', shot: 'close', say: '“Their Legendary is {elderLegend}. Beat the Knight first, or you will never see it.”' }
    ],
    elderLegend: [
      { who: 'scene', shot: 'sky', mood: 'void', enter: 'legend', target: 'legend', say: 'The sand goes quiet. {elderLegend} rises behind {elderKnight}.' },
      { who: 'elder', shot: 'two', say: '“You beat me. Now beat what I serve.”' }
    ],
    // After an Elder Legendary falls (played when Bob is back on the map).
    elderPassed: [
      { who: 'elder', shot: 'two', act: 'idle', say: '“The order of {elderEl} stands with Squire Bob.”' },
      { who: 'outer', shot: 'close', say: '“{left}”' }
    ],
    elderLeft: ['One of four. The Light did not burn you. Good.', 'Two. Shadow is behind you now. Do not look back at it.',
      'Three. The dead are next, and they are patient. Be more patient.', 'Four.'],
    // After the fourth Elder Legendary: the knighting that counts.
    trueKnighting: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'The Knighting That Counts' }, hold: 3000, mood: 'dawn', shot: 'wide' },
      { who: 'scene', say: 'No lanterns this time and no crowd. Four Elder Knights in a half ring on the broken sand, and {outer} at Bob’s side.' },
      { who: 'elder', shot: 'low', say: '“Kneel, Squire.”' },
      { who: 'bob', pose: 'kneel', shot: 'push', say: 'Bob kneels. {starter} sits very straight beside him, the way he did the last time.' },
      { who: 'elder', fx: 'glow', say: '“By Light, Shadow, Psychic and Undead, by the orders that woke to a broken sky: rise, Sir Bob.”' },
      { who: 'bob', pose: 'rise', shot: 'close', say: 'This time, nothing interrupts.' },
      { who: 'outer', shot: 'two', fx: 'unglow', say: '“Sir Bob. ...It suits you. Do not let it go to your head.”' },
      { who: 'scene', shot: 'sky', enter: 'iternity', target: 'iternity', fx: 'glow', say: 'Far above, {iternity} turns in its ring of light, and for a moment it seems to turn toward him.' }
    ],
    end: { kicker: 'Elder Trials complete', title: 'Sir Bob',
      sub: 'Next comes the Trial of Lords: twelve Siegelords, then {iternity}. Talk to {outer} when you are ready.',
      button: 'Keep exploring' },
    // 2.5 The Trial of Lords. Round names are PLACEHOLDERS (CampaignContent.LORD_ROUND_NAMES); "Siegelord" may be renamed
    // (open question 2). The first time only: the twelve gather.
    lordsGather: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'The Trial of Lords', sub: 'Twelve Siegelords, then {iternity}' }, hold: 3000, mood: 'void', shot: 'wide' },
      { who: 'scene', shot: 'pan-left', say: 'Twelve banners hang over the broken Arena, one for every element. Under each stands a Siegelord, and none of them has lost in living memory.' },
      { who: 'scene', shot: 'sky', enter: 'iternity', target: 'iternity', fx: 'glow', say: 'High above the sand, {iternity} turns in its ring of light and waits.' },
      { who: 'outer', shot: 'close', fx: 'unglow', say: '“Three rounds of four: {roundA}, {roundB}, {roundC}. Each round back to back, no rest between. Lose once and that round starts over.”' },
      { who: 'bob', shot: 'close', say: '“And after the twelfth?”' },
      { who: 'outer', shot: 'two', say: '“After the twelfth, the Lords stand aside, and you find out why nobody has done this in centuries.”' }
    ],
    // Before each Siegelord's duel.
    lordStep: [
      { who: 'scene', card: { kicker: 'Trial of Lords · {lordRound}', title: 'Lord {lordN} of 12', sub: '{lord}, Lord of {lordEl}' }, hold: 2200, mood: 'scarred', shot: 'wide' },
      { who: 'lord', shot: 'low', fx: 'flash', say: '{lordLine}' }
    ],
    lordLines: [
      '“So you are the squire the old orders knighted twice. Let us see if either one stuck.”',
      '“I have watched a hundred Knights stand where you stand. I remember none of them.”',
      '“You are tired already. Good. Tired is honest.”',
      '“The last of my round. Beat me and you have earned the next.”'
    ],
    // After the fourth Lord of a round (played when Bob is back on the map).
    lordRoundPassed: [
      { who: 'scene', card: { kicker: 'Trial of Lords', title: '{lordRoundDone} yield', sub: '{lordsBeaten} of 12 Lords' }, hold: 2400, mood: 'dusk', shot: 'wide' },
      { who: 'outer', shot: 'close', say: '“{roundLeft}”' }
    ],
    roundLeft: ['Four down. Breathe. The next four have been watching you.', 'Eight. The Elder Lords are next, and they slept through the last war on purpose.'],
    // After the twelfth Lord: Iternity comes down.
    iternityIntro: [
      { who: 'scene', card: { kicker: 'Trial of Lords', title: '{iternity}' }, hold: 2600, mood: 'storm', shot: 'wide' },
      { who: 'scene', shot: 'sky', enter: 'iternity', target: 'iternity', fx: 'glow', say: 'The twelve Lords lower their banners. The ring of light comes down to the sand for the first time in centuries.' },
      { who: 'scene', fx: 'shake', say: 'Nobody in the stands says a word. {friendA} and {friendB} are on their feet in the front row.' },
      { who: 'bob', pose: 'step', shot: 'push', say: '“I am not here to own you. I am here to ask.”' },
      { who: 'outer', shot: 'two', say: '“Then ask loudly, Sir Bob. It has been ignoring people for a very long time.”' }
    ],
    // After Iternity falls: the bonding, and Bob becomes the Iternal Lord.
    iternityBond: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'The {iternalLord}' }, hold: 3000, mood: 'dawn', shot: 'wide' },
      { who: 'scene', shot: 'sky', target: 'iternity', fx: 'glow', say: 'The light does not throw him. It settles over Bob like a cloak, and {starter} sits up very straight inside it.' },
      { who: 'scene', shot: 'pan-right', say: 'One by one, the twelve Siegelords go to one knee on the broken sand.' },
      { who: 'outer', shot: 'close', say: '“Iternal Lord.” A pause. “You are still going to clean the Arena steps tomorrow. Do not look at me like that.”' },
      { who: 'friendA', act: 'cheer', shot: 'two', say: '“Front row! I told you! Did anyone see? Everyone saw!”' },
      { who: 'scene', shot: 'wide', mood: 'dusk', fx: 'unglow', say: 'Bob looks for {foil} in the stands, to share it. Their seat in the front row is empty.' },
      { who: 'scene', shot: 'sky', mood: 'void', say: 'Far off, the pale seam in the sky gives one slow pulse, as if something on the other side has felt the bond too.' }
    ],
    lordsEnd: { kicker: 'Trial of Lords complete', title: 'The {iternalLord}',
      sub: '{iternity} has bonded with Bob. Next: Cosmosis. Talk to {outer} when you are ready to go after it.',
      button: 'Keep exploring' },
    // 2.6 Cosmosis and the rival. How the hunt plays, where it ends and the foil's ritual are PLACEHOLDERS (the storyboard
    // says only that the foil bonded with Cosmosis in secret and that the bond is how it tracked the party).
    // By the fountain: Bob and his Outer Knight work out that something has been leading Cosmosis to them.
    hunt: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'The Hunt' }, hold: 2600, mood: 'night', shot: 'wide' },
      { who: 'outer', shot: 'close', say: '“Every time we went looking for Cosmosis, it was already gone. Every time we stopped, it was already watching.”' },
      { who: 'scene', shot: 'sky', enter: 'iternity', target: 'iternity', fx: 'glow', say: '{iternity} turns slowly over the fountain. The pale seam in the sky pulses, once, as if it heard its name.' },
      { who: 'bob', shot: 'close', say: '“It pulsed in the Arena when I bonded. It pulsed on the road. It knows where we are.”' },
      { who: 'outer', shot: 'two', say: '“Then something is telling it. Or someone. A bond runs both ways, Sir Bob. Follow the thread back.”' },
      { who: 'scene', shot: 'push', target: 'iternity', say: '{iternity}’s light bends, thin as a hair, away from the sky and down into the city. Toward the Arena.' },
      { who: 'bob', pose: 'step', shot: 'close', say: '“Tonight, then. Before it moves again.”' }
    ],
    huntEnd: { kicker: 'Act 2 · Cosmosis', title: 'The Thread',
      sub: 'Something has been leading Cosmosis to Bob. The thread ends at the Sanctuary Arena. Go when you are ready.',
      button: 'Keep exploring' },
    // At the Arena, at night: the foil's reveal, just before the final fight.
    reveal: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'Cosmosis and the Rival' }, hold: 2800, mood: 'night', shot: 'wide' },
      { who: 'scene', shot: 'pan-left', say: 'The Arena is empty. On the broken sand, someone has drawn a ring of marks that glow the same pale colour as the seam.' },
      { who: 'foil', enter: 'foil', shot: 'close', say: '{foil} stands in the middle of the ring. They do not look surprised.' },
      { who: 'foil', shot: 'two', say: '“It looked at you. Every time. The Knights, the old orders, {iternity}. Nobody ever looked at me.”' },
      { who: 'scene', shot: 'sky', enter: 'cosmosis', target: 'cosmosis', fx: ['tear', 'shake'], mood: 'void', say: 'The seam opens above them. Cosmosis looks down, and this time it is not looking at Bob.' },
      { who: 'foil', shot: 'close', say: '“So I found something that looks at me. The ritual took a night. It has been with me ever since. Every road you took, it knew, because I knew.”' },
      { who: 'bob', shot: 'close', say: '“The empty seat in the front row.”' },
      { who: 'bob', shot: 'push', say: '“Of course... I was starting to trust you.”' },
      { who: 'outer', shot: 'two', say: '“Enough talk. {foil}, step out of that ring.”' },
      { who: 'foil', shot: 'low', fx: 'flash', say: '“Make me.”' }
    ],
    // After the final fight: Iternity and Cosmosis are both gone. What happens to the foil is a PLACEHOLDER.
    finale: [
      { who: 'scene', card: { kicker: 'Act 2 · Cosmosis', title: 'The Seam Closes' }, hold: 3000, mood: 'void', shot: 'wide' },
      { who: 'scene', shot: 'sky', enter: ['cosmosis', 'iternity'], target: 'cosmosis', fx: ['flash', 'quake'], say: 'Cosmosis rises to tear the sky wider, and {iternity} goes up to meet it.' },
      { who: 'scene', shot: 'sky', target: 'iternity', fx: 'glow', say: 'The two lights meet above the Arena and fold into each other, smaller and smaller, until there is only one bright point.' },
      { who: 'scene', fx: ['blackout', 'mend'], say: 'Then there is nothing. No Cosmosis. No {iternity}. Only a night sky with no seam in it.' },
      { who: 'bob', shot: 'close', mood: 'dawn', say: 'Bob is still holding his hand up, where the light used to settle. {starter} presses against his leg.' },
      { who: 'foil', shot: 'two', pose: 'kneel', say: '{foil} sits in the broken ring with their head down, and says nothing at all.' },
      { who: 'outer', shot: 'close', say: '“It is gone, Sir Bob. Both of them. Whatever you were bonded to, it spent itself so the sky could close.”' },
      { who: 'bob', shot: 'push', say: '“Then I will still be here tomorrow. Someone has to clean the Arena steps.”' }
    ],
    act2End: { kicker: 'Act 2 complete', title: 'Cosmosis',
      sub: '{iternity} and Cosmosis are gone, and the sky is whole again. Act 3 is still to come. Until then the realms are yours.',
      button: 'Keep exploring' }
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
    SPAR_TIPS: SPAR_TIPS, REVEAL: REVEAL, QUEST2: QUEST2, ACT2: ACT2,
    squireOf: squireOf, foilFor: foilFor, rivalByName: rivalByName, sparTip: sparTip
  };
  root.CampaignStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
