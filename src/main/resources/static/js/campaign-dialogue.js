/*
 * Campaign dialogue trees: pure data plus a tiny state machine (no DOM, no network), so the same tables can be
 * exported to JSON for other clients. A tree is { speaker, nodes: { start: { say, choices, speaker?, role? } } }. An empty node speaker is narration.
 * A choice is { text, next?, act?, if? }: `next` jumps to a node, `act` asks the page to do something
 * ('battle', 'shop', 'end'), `if` gates it on the context ('rallied', '!rallied', 'gold>=30').
 * Text may use {name} (speaker), {city}, {gold}. Context comes from the run: { rallied, gold }; ctx.speaker and
 * ctx.role, when set, name a shared tree's speaker (the 'new-knight' tree).
 *
 * Nobody says a thing twice in one talk. A tree whose answers lead back to `start` is a conversation: coming back does not
 * say the greeting again but asks for the next question (`more`), an answered question leaves the list, and once nothing is
 * left they say so (`done`). Between talks they remember, in a plain book the page keeps (start()'s `book`):
 *   again  greetings for someone they know, taken in turn        notes  [{ id, if, say }] said once, when something has changed
 *   cut    after Bob walked off mid-sentence                      asks   extra questions, e.g. about what somebody else told him
 * Those live in campaign-dialogue-voices.js. Any of their lines may be { if, say }. A start choice may also carry
 *   then: { text, next }  offered once `next` has been told        keep: true  asked afresh on every visit (it changes)
 * Conditions may be joined with '&', and besides context flags know told-<node> (this person said it), met-<tree> and
 * heard-<person>:<node> (somebody else did).
 */
(function (root) {
  'use strict';

  function knight(name, city, realm, element, lines) {
    return {
      speaker: name, role: 'SiegeKnight of ' + city, city: city,
      nodes: {
        start: {
          say: lines.hello,
          choices: [
            { text: 'Who are you?', next: 'who' },
            { text: 'Tell me about ' + city + '.', next: 'city' },
            { text: 'How do I earn your support?', next: 'earn', if: '!rallied' },
            { text: 'I am ready. Let us duel!', act: 'battle', if: '!rallied' },
            { text: 'Anything I should know about ' + realm + '?', next: 'tips', if: 'rallied' },
            { text: 'Tell me about the Legendary Temple.', next: 'temple', if: 'rallied', then: { text: 'What waits inside the temple?', next: 'temple2' } },
            { text: 'Farewell.', act: 'end' }
          ]
        },
        who: { say: lines.who, choices: [{ text: 'And your realm?', next: 'city' }, { text: 'Back.', next: 'start' }] },
        city: { say: lines.city, choices: [{ text: 'Back.', next: 'start' }] },
        earn: {
          say: 'Beat me with a squad of your own and the whole city will rally to the Charter. Bring three Siegelings you trust. ' + lines.earn,
          choices: [{ text: 'Challenge accepted!', act: 'battle' }, { text: 'Not yet.', next: 'start' }]
        },
        tips: { say: lines.tips, choices: [{ text: 'Thank you.', next: 'start' }] },
        temple: { say: lines.temple, choices: [{ text: 'What waits inside?', next: 'temple2' }, { text: 'Back.', next: 'start' }] },
        temple2: { say: lines.temple2, choices: [{ text: 'I will be ready.', next: 'start' }] }
      }
    };
  }

  function keeper(name, shop, wares, news) {
    return {
      speaker: name, role: shop,
      nodes: {
        start: {
          say: 'Welcome to ' + shop + '! ' + wares,
          choices: [
            { text: 'Show me what you have.', act: 'shop' },
            { text: 'Any work going?', next: 'work', keep: true },
            { text: 'Heard any news?', next: 'news' },
            { text: 'I have {gold} gold. Is that enough?', next: 'gold', if: 'gold>=1', keep: true },
            { text: 'Just looking, thanks.', act: 'end' }
          ]
        },
        news: { say: news, choices: [{ text: 'Interesting.', next: 'start' }] },
        // Side quests (CampaignPlaces quests) are taken from the keeper's board in the room menu.
        work: { say: 'Always. The jobs are pinned to my board: take one, find the thing out in the Wildlands, then come back here and I will pay you.',
          choices: [{ text: 'Show me the board.', act: 'shop' }, { text: 'Maybe later.', next: 'start' }] },
        gold: { say: 'Every coin counts out in the wilds. Spend it where it helps your squad most.', choices: [{ text: 'Fair point.', next: 'start' }] }
      }
    };
  }


  /**
   * A road-and-hamlet villager: a greeting, two lore blips and two bits of gameplay help, all in their own voice.
   * lines: { hello, place, lore, lore2, help, help2 }
   */
  function villager(name, role, place, lines) {
    return {
      speaker: name, role: role, city: place,
      nodes: {
        start: {
          say: lines.hello,
          choices: [
            { text: 'Show me your goods and local jobs.', act: 'shop', if: 'village' },
            { text: 'Any stories from around here?', next: 'lore', then: { text: 'Got another story?', next: 'lore2' } },
            { text: 'Any advice for the road?', next: 'help', then: { text: 'Any more advice?', next: 'help2' } },
            { text: 'What is this place?', next: 'place' },
            { text: 'Farewell.', act: 'end' }
          ]
        },
        place: { say: lines.place, choices: [{ text: 'Back.', next: 'start' }] },
        lore: { say: lines.lore, choices: [{ text: 'Tell me more.', next: 'lore2' }, { text: 'Back.', next: 'start' }] },
        lore2: { say: lines.lore2, choices: [{ text: 'Back.', next: 'start' }] },
        help: { say: lines.help, choices: [{ text: 'Anything else?', next: 'help2' }, { text: 'Back.', next: 'start' }] },
        help2: { say: lines.help2, choices: [{ text: 'Thanks, that helps.', next: 'start' }] }
      }
    };
  }

  var TREES = {
    pyla: knight('Lady Pyla', 'Emberfall', 'fire', 'fire', {
      hello: 'Lady Pyla grins. “Emberfall answers to fire, Squire. You walk like someone who wants a fight.”',
      who: '“Pyla. I keep the forges of Emberfall lit and its gate shut to anyone who has not earned it.”',
      city: '“Our streets glow all autumn. The foundry bells mark every hour, and nobody here goes hungry while the ovens burn.”',
      earn: '“Fire does not like cowards.”',
      tips: '“Fire burns bright against ice and wood, but water will put you out. Pack a spare.”',
      temple: '“You earned this. The Cinder Temple burns at the heart of Emberfall: the stepped pyramid by the plaza. Nobody walks in without proving themselves.”',
      temple2: '“Four trials. Its guardians swarm you in the open, then its Wardens duel you at the table, twice each. Survive that and Pylord rises from the embers.”'
    }),
    'ser-airek': knight('Ser Airek', 'Zephyr Reach', 'wind', 'wind', {
      hello: 'Ser Airek nods. “The winds of Zephyr Reach keep watch. State your business, traveller.”',
      who: '“Airek, sworn to the keep. I read the weather and the people who walk through it.”',
      city: '“Zephyr Reach stands on the high ridge. Every roof has a weathervane, and every child can tell a storm from a breeze.”',
      earn: '“Wind favours those who stay moving.”',
      tips: '“Quick Siegelings strike first. Put your fastest at the front and the gale does the rest.”',
      temple: '“The Skyspire Temple stands where the gales meet over Zephyr Reach. You have seen the pyramid by the square; now its doors will open for you.”',
      temple2: '“Guardians in the open, Wardens at the table, twice each. Clear them all and Aerovane takes the sky against you. Keep moving.”'
    }),
    glacia: knight('Glacia', 'Frostveil', 'ice', 'ice', {
      hello: 'Glacia looks up from the frost. “A visitor. Mind the ice; it remembers every footstep.”',
      who: '“Glacia. I hold Frostveil and everything beneath its snow.”',
      city: '“Frostveil sleeps half the year and sings the other half. The lantern markets are worth the cold.”',
      earn: '“Patience is a weapon. Bring plenty.”',
      tips: '“Ice slows the over-eager. Keep a flame in your party for the frozen ones.”',
      temple: '“Beneath Frostveil’s snow sleeps the Glacier Temple, the old pyramid by the plaza. It has been waiting for someone patient.”',
      temple2: '“Four trials: guardians in the open, then Wardens at the table, twice over. At the end, Glaciemperor. Do not let the cold make you slow.”'
    }),
    tweeg: knight('Tweeg', 'Rootwild', 'earth', 'earth', {
      hello: 'Tweeg tips his goggles up with a grin. “Rootwild grows on those who dig in, Squire. Ready to test your roots?”',
      who: '“Tweeg, SiegeKnight of Rootwild. I look after the old groves, the moss walls and anyone brave enough to get muddy.”',
      city: '“Rootwild is all green lanes and stone-and-moss walls. Everything here grows slowly and holds on tight, just like our Siegelings.”',
      earn: '“Earth does not rush. Stand firm and you will do fine.”',
      tips: '“Earth Siegelings are tough and mend well. Keep a Wind one nearby, though; gales scatter the roots.”',
      temple: '“The Rootheart Temple grows under the oldest grove in Rootwild: that mossy pyramid off the plaza. Its roots go deeper than the city.”',
      temple2: '“Guardians first, then Wardens, then guardians and Wardens again. Last of all, Gymstone. Dig in, Squire. Dig in deep.”'
    }),
    'squire-bob': {
      speaker: 'Squire Bob', role: 'Rival',
      nodes: {
        start: {
          say: 'Squire Bob folds his arms. “So you are the new Squire. I have been practising all week!”',
          choices: [
            { text: 'Show me what you have!', act: 'battle' },
            { text: 'Maybe later.', act: 'end' }
          ]
        }
      }
    },

    // ---- Wildlands villagers: lore blips and road help, one voice each
    'v-dewmoor': villager('Old Marrow', 'Dewmoor farmer', 'Dewmoor', {
      hello: 'Old Marrow leans on a hoe. “Mind the turnips, Squire. And mind your boots, they track mud like a Siegeling.”',
      place: '“Dewmoor. Seven roofs, one well, and soil so rich the radishes argue. We feed half the road.”',
      lore: '“My grandmother swore the Rootwild moss walls grew a hand taller each time a SiegeKnight won a duel. Never measured it myself.”',
      lore2: '“Tweeg visits at harvest. Eats everything, pays in jokes. Best neighbour a farmer could ask for.”',
      help: '“Stay on the dirt road when you can. Wild Siegelings pounce on folk who cut through the tall grass, and a rushed fight is a lost fight.”',
      help2: '“Earth Siegelings are tough and mend themselves. Put one at the front and let the others do the clever work behind it.”'
    }),
    'v-fernhollow': villager('Pip Fernwhistle', 'Messenger', 'Fernhollow', {
      hello: 'Pip skids to a halt. “Whoa! Sorry, Squire, I only stop for three things: lunch, rain, and gossip!”',
      place: '“Fernhollow! Half the letters in the Charter pass through here. If you hear a whistle, that is me running late.”',
      lore: '“Zephyr Reach is so windy their mail arrives before it is sent. I once caught a letter that had not been written yet.”',
      lore2: '“Airek reads the sky for a living. I asked him if it would rain; he said ‘probably’. Best answer ever.”',
      help: '“Fast Siegelings act first. A Wind one up front can end a fight before the other side lifts a claw.”',
      help2: '“Always bring three Siegelings. A knight only counts you worthy with a full squad, and I have seen a lot of knights.”'
    }),
    'v-crossgate': villager('Warden Hobb', 'Crossgate keeper', 'Crossgate Stop', {
      hello: 'Warden Hobb straightens his hat. “Crossgate Stop. Halt, rest, and keep to the right of the road. Standard rules.”',
      place: '“Every road in the Wildlands meets near here. North for Frostveil, west for Zephyr Reach, east for Emberfall, south-east to Rootwild.”',
      lore: '“Before the Charter, the road forked ten different ways and nobody agreed on where it went. Then someone painted arrows.”',
      lore2: '“Sanctuary City is straight south. If you ever lose your way, follow the road downhill and you will find the gate.”',
      help: '“Each road keeps a rival squire. Beat them and that road is yours. Skulk past, and they will stew about it.”',
      help2: '“Your minimap shows what you have found. It fills in as you wander, so walk the edges now and then.”'
    }),
    'v-windrow': villager('Linnet Gale', 'Kite-maker', 'Windrow', {
      hello: 'Linnet Gale tugs a string without looking up. “Quiet, quiet! The wind is thinking.”',
      place: '“Windrow. We make kites, flags and the occasional very small windmill. Do not ask about the large one.”',
      lore: '“They say Wind Siegelings were born from the first breeze that lifted a lost feather. I like that story. It is probably true.”',
      lore2: '“The caves up north hum when the wind blows through them. Hollow Gaze sings its own little tune.”',
      help: '“Wind is quick but light. Do not let a heavy Earth Siegeling lean on it. Put it out of reach and let it dart.”',
      help2: '“When a fight drags on, switch your lead. Fresh paws beat tired ones every time.”'
    }),
    'v-pinecrest': villager('Brother Aldous', 'Pinecrest hermit', 'Pinecrest', {
      hello: 'Brother Aldous nods slowly. “The snow is kind to those who listen. Sit. Or do not. The pines will not mind.”',
      place: '“Pinecrest. A few huts, a great deal of quiet. Glacia sends me a lantern each winter so I do not forget the sun.”',
      lore: '“Frostveil’s lantern markets began with one candle in a window. A lost traveller saw it. That is all a city ever is.”',
      lore2: '“There is a cave nearby that never thaws. The Frozen Gullet. I have not been in. I like my toes.”',
      help: '“Ice slows the over-eager. A Fire Siegeling in your squad will thaw the frozen ones.”',
      help2: '“Patience is also a move. If a fight turns against you, step back. A calm squire is a dangerous squire.”'
    }),
    'v-ashgrove': villager('Cinder Pell', 'Ashgrove charcoal-burner', 'Ashgrove', {
      hello: 'Cinder Pell wipes a sooty brow. “Careful, Squire, I am mostly ash. Do not shake my hand or you will be mostly ash too.”',
      place: '“Ashgrove. We burn wood so Emberfall can burn metal. Dirty work, warm hands.”',
      lore: '“Emberfall’s foundry bells ring hourly. When they stop, we all know something is wrong. In forty years they have only stopped once.”',
      lore2: '“Cinder Maw, the cave to the north-east, glows orange at night. Some say a dragon dozes in there. Some say lanterns. I say both.”',
      help: '“Fire hits hard against ice and wood, but water douses it. Keep a spare for when the rain comes.”',
      help2: '“Lady Pyla respects a good fight, not a quick one. Bring your full squad and your best plan.”'
    }),
    'v-tinker': villager('Tilda Tinker', 'Wagon trader', 'Tinker Wagons', {
      hello: 'Tilda Tinker bangs a pot against a wheel. “Pots, pans, maps, miracles! Two of those are real!”',
      place: '“Tinker Wagons. We roll wherever the road is dullest. That is where folk need a good pan the most.”',
      lore: '“The Caravan post sends word of every realm. Traders hear everything; we just do not repeat half of it.”',
      lore2: '“There is a hidden pool west of here where the water is so still you can see tomorrow in it. I tried. Mostly I saw my nose.”',
      help: '“Gold is for the road. Sunleaf Provisions in Sanctuary stocks supplies, and Ember & Anvil hammers out kit. Spend before the long walk.”',
      help2: '“Open your quest list now and then. Crates and beacons out here only matter if a quest points at them.”'
    }),
    'v-harrow': villager('Maud Harrow', 'Innkeeper', 'Harrow Rest', {
      hello: 'Maud Harrow slides a mug across the counter. “Sit, sit. You look like a Squire who has been losing arguments with hills.”',
      place: '“Harrow Rest. A bed, a bowl and a fireplace. The beds are lumpy; the bowl is not.”',
      lore: '“Rootwild and Emberfall once fought over a single apple tree. They share it now. Charter rules: the apples belong to whoever is hungriest.”',
      lore2: '“A rival squire passed through, muttering about how Bob’s rival will crush him. He ate three bowls. Does not seem crushed.”',
      help: '“Wild Siegelings can be battled, and some can be caught. The meadows are where they gather. Take a full squad.”',
      help2: '“If a fight is going badly, retreat to Sanctuary and regroup. There is no shame in a shopping trip.”'
    }),
    'v-mossbank': villager('Fenwick Moss', 'Mossbank gardener', 'Mossbank', {
      hello: 'Fenwick Moss waters a fern with great ceremony. “Shh. She is shy. Say hello quietly.”',
      place: '“Mossbank. We grow things that like to be left alone, which is harder than it sounds.”',
      lore: '“Tweeg’s Moss Mantle is knitted from this very bank. Smells of rain and old coins. He swears it heals.”',
      lore2: '“Mossroot Cavern has roots that glow when the moon is out. I have never gone to check. The ferns told me not to.”',
      help: '“A Siegeling that mends itself can outlast a bigger one. Do not overlook the patient types.”',
      help2: '“Rootwild’s knight is tough but slow. Hit first if you can, and keep hitting.”'
    }),
    'v-galemoor': villager('Aster Quill', 'Galemoor scribe', 'Galemoor', {
      hello: 'Aster Quill looks up from a scroll. “Ah! A reader! Or at least a person standing near my desk. Hello.”',
      place: '“Galemoor. We write down everything the wind knocks over. The archives are mostly accidents.”',
      lore: '“The Charter was written on forty scrolls, one for each founder. Thirty-nine survive. The fortieth blew into the sea. We have made peace with it.”',
      lore2: '“Whisper Hollow, the cave west of here, echoes back things you have not said yet. Possibly just good acoustics.”',
      help: '“Read the label on each Siegeling card. Its element tells you what it is good against. I wrote it down so you do not have to.”',
      help2: '“Beat a SiegeKnight with a squad of three and their entire city rallies. It is in the footnotes of Chapter Nine.”'
    }),
    'v-cinderrest': villager('Bram Cinderrest', 'Waystation cook', 'Cinder Rest', {
      hello: 'Bram Cinderrest stirs a huge pot. “Hungry? Do not answer. Everybody is hungry. Here, take this, it is mostly soup.”',
      place: '“Cinder Rest. We feed the folk walking between Emberfall and the wild. Hot soup is the oldest diplomacy.”',
      lore: '“Pyla once ate nine bowls here and challenged my ladle to a duel. The ladle won.”',
      lore2: '“The Mirror Lake to the north looks calm, but locals swear it hums on quiet nights. Probably a frog choir.”',
      help: '“Keep an eye on the corner minimap. If you want to find caves, meadows and villages, wander. It marks them as you find them.”',
      help2: '“Rest before big fights. A hungry squire rushes. A fed one plans.”'
    }),
    'v-frostpine': villager('Nilla Frostpine', 'Frostpine lamplighter', 'Frostpine', {
      hello: 'Nilla Frostpine lifts her lantern. “Evening! It is always evening here. That is why I have a job.”',
      place: '“Frostpine. We light the road north so travellers do not wander into the snow. Every lamp is a small promise.”',
      lore: '“Frostveil’s snow glows blue on clear nights. The first lamp I ever lit, I thought it was a ghost. It was just me, reflected in the ice.”',
      lore2: '“Glacia never raises her voice. She does not have to. The snow listens.”',
      help: '“A Siegeling’s element matters more than its size. Do not underestimate a small Ice Siegeling in the right fight.”',
      help2: '“Before you challenge a knight, check your squad. If it is full and healthy, go. If not, rest first.”'
    }),
    'town-talk': {
      speaker: 'Townsfolk', role: 'Resident',
      nodes: {
        start: {
          say: '{name}: “You have our city’s support, Squire. The Charter has not seen a day like this in years.”',
          choices: [
            { text: 'How is the city?', next: 'city' },
            { text: 'Thank you.', act: 'end' }
          ]
        },
        city: { say: 'The streets are calm, the markets are busy, and the wild lands are a little less wild since you arrived.', choices: [{ text: 'Glad to hear it.', act: 'end' }] }
      }
    },
    mira: keeper('Mira', 'Sunleaf Provisions', 'Fresh stock for the road, just in.', 'Scouts say a wild pack is gathering near the western trees. Travel with a full squad.'),
    'smith-rowan': keeper('Smith Rowan', 'Ember & Anvil', 'Everything on these walls was hammered by my own hands.', 'A rival squire came by yesterday. Cocky, but good with a blade.'),
    'scout-iona': keeper('Scout Iona', 'Scout Lodge', 'Maps, rumours and a warm fire; take your pick.', 'The trail beacons are lit again. If a quest points to the wilds, it will be worth the walk.')
  };


  // Meadow watchers and road wanderers share their lines; each gets their own name.
  var MEADOW_LINES = {
    hello: 'crouches in the grass, whispering. “Shh! They are shy. Look, there. And there. Do not stomp.”',
    place: '“This is a Siegeling meadow. The wild ones graze, play and nap here. Every meadow has its own bunch.”',
    lore: '“Siegelings do not belong to anyone, you know. The ones that follow a Squire do so because they want to.”',
    lore2: '“I have counted fourteen kinds out here alone. Some only appear at dusk. Some only show up if you stay very still.”',
    help: '“Walk up to a wild Siegeling and challenge it to battle. Win, and you might make a friend.”',
    help2: '“Rarer Siegelings are tougher. If a fight looks too hard, back off. They will still be here tomorrow.”'
  };
  ['Wren the Watcher', 'Sorrel Dapple', 'Pebble Hush'].forEach(function (nm, i) {
    var L = Object.assign({}, MEADOW_LINES, { hello: nm.split(' ')[0] + ' ' + MEADOW_LINES.hello });
    TREES['v-meadow-' + i] = villager(nm, 'Siegeling friend', 'the meadow', L);
  });
  var ROAD_LINES = {
    place: '“The Wildlands road. It runs from the Sanctuary gate to every realm. Nobody built it; it just grew where people kept walking.”',
    lore: '“Caves dot the hills. Most are empty. A few are not. I never learned which.”',
    lore2: '“Hamlets rest every long stretch, spaced so a tired traveller never walks more than a morning without a roof.”',
    help: '“Wild Siegelings ambush anyone who strays off the road. Stay on the dirt if you are low on strength.”',
    help2: '“Rival squires stand on each road. Beat them to clear the way. They hold grudges, so do it right.”'
  };
  ['Drover Quill', 'Hessa Wayfare', 'Tobin Pike', 'Marla Brook', 'Jory Flint'].forEach(function (nm, i) {
    TREES['v-road-' + i] = villager(nm, 'Road wanderer', 'the road', Object.assign({}, ROAD_LINES, {
      hello: nm.split(' ')[0] + ' tips a hat. “Fine day for walking. Better day for talking. You pick.”'
    }));
  });

  // Someone on a realm city's high street: one line about living with the element (campaign.js picks which).
  TREES['passer-by'] = { speaker: 'Passer-by', role: '', nodes: { start: { say: '{line}', choices: [{ text: 'Good day to you.', act: 'end' }] } } };
  var FOLK = {
    fire: ['“Mind the cracks. If they glow, step over them.”', '“We never light a stove here. We just open the floor.”', '“The embers drift up all night. You stop needing a lamp.”'],
    ice: ['“The flakes fall upward some mornings. That is when you stay in.”', '“Tap the ice and listen. If it rings, it is safe to cross.”', '“Cold? You get used to it. Then you go home and everywhere else is an oven.”'],
    wind: ['“Tie down your hat. Tie down your lunch, too.”', '“When the gusts come, just lean. Everybody leans.”', '“You can post a letter by letting go of it. It usually arrives.”'],
    earth: ['“The roots move the paving every spring. We move it back.”', '“Stand still long enough and something will grow on you.”', '“Feel that? That slow hum underfoot? That is the ground thinking.”'],
    water: ['“The bubbles come up through the paving. Nobody has ever found out from where.”', '“High tide is at the door by noon. We keep the chairs on hooks.”', '“Follow the channel if you are lost. It always ends at the square.”'],
    metal: ['“Sparks on the wind mean the forges are awake. They are always awake.”', '“Every nail in this street was hammered twice.”', '“Put your ear to the rail. You can hear the whole town working.”'],
    electric: ['“Do not shake hands on a dry day. Wave.”', '“If your hair stands up, walk a little faster.”', '“We do not have clocks. The street ticks.”'],
    poison: ['“The green ones are fine. The very green ones are not.”', '“Hold your breath by the grates and you will do well here.”', '“Everything in my garden bites. I love my garden.”'],
    light: ['“It does get dark. We just do not notice.”', '“Shade is worth good money here.”', '“If you see the paving shine, somebody walked there kindly. So they say.”'],
    shadow: ['“Your shadow will catch up. They dawdle here.”', '“The stars come down to the street at dusk. Do not chase them.”', '“We leave one lamp out, on purpose. It is polite.”'],
    psychic: ['“You were about to ask me the way. It is left.”', '“If you hear a song nobody is singing, hum along.”', '“I dreamed this conversation. You were taller.”'],
    undead: ['“The mist is friendly. Mostly it is just curious.”', '“We say good evening to everyone here. Everyone.”', '“Lost something? Wait a while. Things come back.”']
  };

  /**
   * A SiegeKnight in Sanctuary City after the opening: a short chat at their errand, then they leave for their realm
   * (campaign.js sends them out of the gate whichever way the talk ends). Context: partner (the freed Siegeling that
   * went with this Knight, '' for the Knight who shares the starter's affinity) and starter (Bob's partner).
   * lines: { hello, errand, partner, yours, advice, bye }
   */
  function cityKnight(name, place, lines) {
    return {
      speaker: name, role: 'SiegeKnight · ' + place,
      nodes: {
        start: {
          say: lines.hello,
          choices: [
            { text: 'What brings you here?', next: 'errand' },
            { text: 'How is {partner} settling in?', next: 'partner', if: 'partner' },
            { text: 'What do you think of {starter}?', next: 'yours', if: '!partner' },
            { text: 'Any advice before I head out?', next: 'advice' },
            { text: 'Safe travels!', next: 'bye' }
          ]
        },
        errand: { say: lines.errand, choices: [{ text: 'Back.', next: 'start' }] },
        partner: { say: lines.partner, choices: [{ text: 'Back.', next: 'start' }] },
        yours: { say: lines.yours, choices: [{ text: 'Back.', next: 'start' }] },
        advice: { say: lines.advice, choices: [{ text: 'Thanks.', next: 'start' }] },
        bye: { say: lines.bye, choices: [{ text: 'See you there.', act: 'end' }] }
      }
    };
  }
  TREES['city-ser-airek'] = cityKnight('Ser Airek', 'Arena steps', {
    hello: 'Ser Airek looks up from the Arena ledger. “Squire. The clerk wants every Siegeling’s name, element and favourite snack. I am on page three.”',
    errand: '“Every Knight registers their team at the Sanctuary Arena before going home, so the realms know who travels under the Charter. You will register yours at the Arena gate too.”',
    partner: '“{partner} has not stopped circling my head since we left the road. The wind chose well, I think.”',
    yours: '“{starter} flew straight to you on the road. I have seen Knights wait years for a bond like that. Keep it close.”',
    advice: '“Zephyr Reach is west along the Wildlands road. Beat the rival squire who guards the road first; they stand there for a reason.”',
    bye: '“There. The team is registered. The winds are turning west, and so am I. Come find me in Zephyr Reach, Squire.”'
  });
  TREES['city-pyla'] = cityKnight('Lady Pyla', 'Ember & Anvil', {
    hello: 'Pyla twirls a freshly sharpened blade by Rowan’s anvil. “Squire! Rowan finally fixed the nick I put in this on a raider’s helmet.”',
    errand: '“Team registered, blade sharpened, and Rowan paid back in gossip. That is a good morning in Sanctuary City.”',
    partner: '“{partner} tried to eat a hot coal off the forge floor. I like this one already.”',
    yours: '“{starter} has a spark, Squire. Feed it, train it, and never let anyone tell you it is too small.”',
    advice: '“Emberfall is east along the Cinderwood Road. Pack something that can stand up to water. Trust me.”',
    bye: '“Right! The forges of Emberfall will not light themselves. Do not keep me waiting too long, Squire.”'
  });
  TREES['city-tweeg'] = cityKnight('Tweeg', 'Sunleaf Provisions', {
    hello: 'Tweeg is juggling three seed pouches by Mira’s shelves. “Squire! Mira has the good moss-bread in today.”',
    errand: '“Registered my team at the Arena, and now I am stocking up for the long walk to Rootwild. Seeds, snacks, more snacks.”',
    partner: '“{partner} has already buried two of my snacks for later. A true Rootwild spirit.”',
    yours: '“{starter} dug its heels in and picked you. Roots like that do not let go, Squire.”',
    advice: '“Rootwild lies south-east past the Wildlands crossroads. Earth holds firm, but watch for anything that flies.”',
    bye: '“Pack is full and the roots are calling. Come visit Rootwild, Squire. Bring your boots, it gets muddy.”'
  });
  TREES['city-glacia'] = cityKnight('Glacia', 'Scout Lodge', {
    hello: 'Glacia is bent over the lodge’s map table, tracing the Frostpine Trail. “This city is far too warm, Squire. At least Iona keeps the hearth low.”',
    errand: '“Our teams are registered at the Arena. I came to check Iona’s maps of the long road north before I set out.”',
    partner: '“{partner} keeps breathing frost on Iona’s maps to draw little snowflakes. Frostveil will suit it.”',
    yours: '“{starter} did not even shiver when it chose you. That is rare. Be patient with it, and it will be patient with you.”',
    advice: '“Frostveil is north along the Frostpine Trail. Patience wins in the cold. Do not rush the ice.”',
    bye: '“Rested enough. The north is waiting. I will see you in Frostveil, Squire, when you are ready.”'
  });

  /* The rival squires (docs/STORYBOARD.md). Bob first meets them on the Wildlands road after Sanctuary City: each Knight
   * sent their squire ahead to guard the road to their realm and test anyone heading that way. ctx.foil is true for the
   * rival who will later take Bob's place with his affinity Knight (CampaignStory.foilFor). That one is friendly, so the
   * Act 2 betrayal lands as "of course... I was starting to trust you". */
  function roadRival(name, role, lines) {
    return {
      speaker: name, role: role,
      nodes: {
        start: {
          say: lines.hello,
          choices: [
            { text: 'Who are you?', next: 'who' },
            { text: 'Why are you guarding this road?', next: 'why' },
            { text: 'What do you make of {starter}?', next: 'warm', if: 'foil' },
            { text: 'What do you make of {starter}?', next: 'cold', if: '!foil' },
            { text: '{foilName} and I had a Siege by the gate. One of those?', next: 'arena', if: 'sparred' },
            { text: 'Let’s battle!', act: 'battle' }
          ]
        },
        who: { say: lines.who, choices: [{ text: 'Back.', next: 'start' }] },
        why: { say: lines.why, choices: [{ text: 'Back.', next: 'start' }] },
        warm: { say: lines.warm, choices: [{ text: 'Thanks. Really.', next: 'start' }] },
        cold: { say: lines.cold, choices: [{ text: 'We will see.', next: 'start' }] },
        // The clue: squires duel in the Arena. The foil's Siege at the gate was not how squires fight.
        arena: { say: lines.arena, choices: [{ text: 'Huh. The Arena it is.', act: 'battle' }, { text: 'Back.', next: 'start' }] }
      }
    };
  }

  /* The foil waiting just outside the Sanctuary gate (CampaignService.startSpar): friendly from the first word, and
   * the one who offers Bob his first battle, a Siege, which is the Siege tutorial. lines: { hello, who, siege, ready }.
   * None of the squires can be put off: their fight is on the way (owner, 2026-12-30). */
  function sparRival(name, role, lines) {
    return {
      speaker: name, role: role,
      nodes: {
        start: {
          say: lines.hello,
          choices: [
            { text: 'Who are you?', next: 'who' },
            { text: 'A friendly battle?', next: 'siege' },
            { text: 'Let’s battle!', next: 'ready' }
          ]
        },
        who: { say: lines.who, choices: [{ text: 'Back.', next: 'start' }] },
        siege: { say: lines.siege, choices: [{ text: 'Show me.', next: 'ready' }, { text: 'Back.', next: 'start' }] },
        ready: { say: lines.ready, choices: [{ text: 'Ready!', act: 'battle' }] }
      }
    };
  }
  var SIEGE_HOW = 'In a Siege your Siegelings stand side by side, up to three of them. Each turn you get AP to play cards: ' +
    'drag one onto a foe to hit it. When your AP is spent, End Turn and my team answers. I will talk you through it.';
  // Raider ambushes (caves and the open Wildlands). Each raider prefers one way to fight, and says so: a Siege raider
  // wants to battle it out the old way (three against three), an Arena raider wants a strategic challenge on a board.
  // Bob answers in his own voice; either way the talk ends in the fight its raider asked for.
  var BOB = 'Squire Bob';
  TREES['raider-siege'] = {
    speaker: 'Raider', role: 'Wants a Siege',
    nodes: {
      start: {
        say: '“Hold it right there, squire!” A hooded raider drops from the rocks, knife flashing. “Nice warband. Shame to waste it on fancy board games. We settle this the old way: three of yours against three of mine, toe to toe, until one side drops.”',
        choices: [
          { text: 'The old way it is!', next: 'agree' },
          { text: 'Not a duel on a board?', next: 'board' },
          { text: 'Can I just walk on by?', next: 'pass' }
        ]
      },
      board: { speaker: BOB, role: '', say: '“An Arena duel is a real test, though. Notches, links, planning ahead…”', choices: [{ text: '…', next: 'scoff' }] },
      scoff: { say: '“Planning is for folk with time to spare.” The raider cracks their knuckles. “Out here you hit first and you hit hard. Squad up!”', choices: [{ text: 'Fine. Let’s battle!', act: 'battle' }] },
      pass: { say: '“Walk on by?” The raider laughs and whistles; three shapes slink out of the dark behind them. “Not with a purse like yours. Fight or pay, and I see no coin.”', choices: [{ text: 'Then we fight!', act: 'battle' }] },
      agree: { speaker: BOB, role: '', say: '“Three on three? {starter}, you heard them. Let’s show this raider how the old way is done!”', choices: [{ text: 'Battle!', act: 'battle' }] }
    }
  };
  TREES['raider-arena'] = {
    speaker: 'Raider', role: 'Wants an Arena duel',
    nodes: {
      start: {
        say: '“Easy now. I’m not one of those road thugs who swing first.” The raider flicks a card between two fingers. “I want a real challenge: an Arena duel. A board, your notches against mine, every link a choice. Outthink me and you walk on with my purse.”',
        choices: [
          { text: 'A strategic challenge? You’re on!', next: 'agree' },
          { text: 'Why not just brawl?', next: 'brawl' }
        ]
      },
      brawl: { speaker: BOB, role: '', say: '“Wouldn’t a straight Siege be quicker?”', choices: [{ text: '…', next: 'think' }] },
      think: { say: '“Quicker, sure. Brawlers win on luck and muscle.” The raider taps their temple. “I want to see if you can think. Set your ArenaTeam, squire.”', choices: [{ text: 'A duel, then!', act: 'battle' }] },
      agree: { speaker: BOB, role: '', say: '“A duel of wits? {starter} loves those. Set up the board!”', choices: [{ text: 'To the Arena!', act: 'battle' }] }
    }
  };

  TREES['spar-tessa'] = sparRival('Tessa', 'Squire · Lady Pyla', {
    hello: '“Hey! You! The one {starter} picked!” A girl with a copper bob jogs up to the gate. “You are heading out? Perfect. Nobody should walk into the Wildlands without warming up first.”',
    who: '“Tessa, Lady Pyla’s squire. I was supposed to be guarding the Cinderwood Road, but this is more fun. Pyla will never know.”',
    siege: '“Not one of those stiff Arena duels. A Siege! ' + SIEGE_HOW + '”',
    ready: '“Wooden swords out! I go easy on nobody, but I explain everything. Deal?”'
  });
  TREES['spar-kellan'] = sparRival('Kellan', 'Squire · Tweeg', {
    hello: 'A boy in a plum hoodie is leaning on the gate post, buckler on his arm. “There you are. I waited. You are the squire {starter} chose, right? First time out?”',
    who: '“Kellan. Tweeg’s squire. I am meant to be on the Rootwild road, but you looked like you could use a friend more than the road needs a guard.”',
    siege: '“A Siege, the way the old garrisons trained. ' + SIEGE_HOW + '”',
    ready: '“Shield up. I will tell you what I am doing as I do it. That is how Tweeg taught me.”'
  });
  TREES['spar-milo'] = sparRival('Milo', 'Squire · Glacia', {
    hello: 'A boy with silver hair and amber goggles drops down from the gate arch. “Gotcha! You are Bob. {starter}’s Bob. I have been waiting ages. Want to see a trick?”',
    who: '“Milo, Glacia’s squire. Officially I guard the Frostpine Trail. Unofficially, I wanted to meet you first.”',
    siege: '“A Siege! Way better than a duel. ' + SIEGE_HOW + '”',
    ready: '“I will call every move before I make it. Mostly. Okay, always. Today.”'
  });
  TREES['spar-nia'] = sparRival('Nia', 'Squire · Ser Airek', {
    hello: 'A girl with a white headband closes her notebook at the gate. “Squire Bob. I hoped you would come this way. You have not had a real battle yet, have you?”',
    who: '“Nia, Ser Airek’s squire. I am supposed to be on the road to Zephyr Reach, testing travellers. I would rather test you here, where it is safe.”',
    siege: '“A Siege. It teaches more than any duel. ' + SIEGE_HOW + '”',
    ready: '“I will explain each turn as we go. Take notes if you like. I always do.”'
  });
  // Back from the friendly Siege (Return to Adventure): the foil picks the talk up where it left off. The speaker,
  // role and {line} come from the caller (the server's own words for how the Siege went).
  TREES['spar-after'] = {
    speaker: 'Squire', role: 'Squire',
    nodes: {
      start: {
        say: '{line}',
        choices: [
          { text: 'Rematch!', act: 'battle', if: 'lost' },
          { text: 'See you on the road!', act: 'end', if: 'won' },
          { text: 'Back inside first.', act: 'end', if: 'lost' }
        ]
      }
    }
  };
  // A squire Bob has met but not beaten: they know each other by now, so one line and straight to it. ctx: speaker, role.
  TREES['squire-again'] = {
    speaker: 'Squire', role: 'Squire',
    nodes: { start: { say: '“There you are, Bob. You know how this goes: nobody gets past me without a fight.”', choices: [{ text: 'Let’s battle!', act: 'battle' }] } }
  };

  /* A rival knighted ahead of Bob, standing beside their new Knight after the reveal. ctx: knight. */
  TREES['new-knight'] = {
    speaker: 'New Knight', role: 'New Knight',
    nodes: {
      start: {
        say: '“Knighted! Me! I still cannot believe it. {knight} says I start patrols next week.”',
        choices: [
          { text: 'You earned it.', next: 'earned' },
          { text: 'Good luck out there.', act: 'end' }
        ]
      },
      earned: { say: '“So did you, Bob. Only two of us a year... it is not fair, and I know it. Your Knight will see it, I am sure.”',
        choices: [{ text: 'Thanks.', act: 'end' }] }
    }
  };
  TREES['road-tessa'] = roadRival('Tessa', 'Squire · Lady Pyla', {
    hello: 'A girl with a copper bob is practising lunges in the middle of the road. “Halt! Nobody walks to Emberfall without crossing swords with me first. Well, wooden swords.”',
    who: '“Tessa, Lady Pyla’s squire. Best blade on the Cinderwood Road, give or take a Knight.”',
    why: '“Pyla says a squire who cannot pass me is not ready for Emberfall. I say I just like a good fight. We are both right.”',
    warm: '“{starter}? It looks at you like you hung the sun. Honestly, I am a little jealous. Someone has to keep up with me, though, so I am glad it is you.”',
    cold: '“{starter}, huh. A Siegeling does not make the squire, you know. Show me you can fight with it.”',
    arena: '“A Siege? With {foilName}? Ha! Squires do not battle like that. We settle it in the Arena, face to face, the way the Charter says. Whatever {foilName} was playing at, that was not a squire’s duel.”'
  });
  TREES['road-kellan'] = roadRival('Kellan', 'Squire · Tweeg', {
    hello: 'A boy in a plum hoodie is sitting on a crate in the road, buckler on his arm. “Hey. Rootwild is that way. You have to get past me first. Sorry. Tweeg’s rules.”',
    who: '“Kellan. Tweeg’s squire. I carry the shield and, apparently, all the snacks.”',
    why: '“Tweeg says the mud in Rootwild eats squires who are not ready. Better I stop you here than the mud does.”',
    warm: '“{starter} trusts you, I can tell. That does not happen to people who grab. Stick close to people like that. People like you, I mean.”',
    cold: '“Nice partner. Luck runs out, though. Steady work does not.”',
    arena: '“A Siege. Huh. We do not battle like that, Bob. Squires meet in the Arena. {foilName} knows that as well as I do. Strange.”'
  });
  TREES['road-milo'] = roadRival('Milo', 'Squire · Glacia', {
    hello: 'A boy with silver hair and amber goggles steps out from behind a pine. “Gotcha! Okay, not really. But I could have. The road to Frostveil is closed until you beat me.”',
    who: '“Milo. Glacia’s squire, the brains of the operation, and the reason you did not see me coming.”',
    why: '“Glacia says patience wins in the cold. I say a good sidestep wins faster. She sent me to find out which one you are.”',
    warm: '“{starter} picked you because you were the only one not showing off. I noticed. I notice everything. We are going to get along, Bob.”',
    cold: '“{starter}? Cute. I would have picked something flashier. Then again, nobody asked me. Yet.”',
    arena: '“{foilName} took you for a Siege? Sneaky. Squires duel in the Arena, everyone knows that. Wonder what {foilName} wanted to see.”'
  });
  TREES['road-nia'] = roadRival('Nia', 'Squire · Ser Airek', {
    hello: 'A girl with a white headband looks up from a notebook. “Squire Bob. Good. You are next on my list. Nobody reaches Zephyr Reach without a test.”',
    who: '“Nia, Ser Airek’s squire. I study everyone I might fight. So, everyone.”',
    why: '“Ser Airek says the wind tests you before he does. I am the wind today. Metaphorically.”',
    warm: '“For what it is worth, I wrote down that you were the calmest one I have met. That is a compliment. I do not give many.”',
    cold: '“{starter}: one bond, no training, no team. You are on page two. You will have to earn page one.”',
    arena: '“A Siege. Noted. Squires do not battle like that: we duel in the Arena, by the Charter. {foilName} broke form. I am writing that down.”'
  });

  /*
   * Bob's Outer Knight during Quest 2 (docs/STORYBOARD.md 1.6-1.8). ctx: speaker, role, line (what they say now),
   * outer, need, caves; flags training, trialReady, ceremony. 'battle' starts the next Outer trial.
   */
  TREES['outer-knight'] = {
    speaker: 'Outer Knight', role: 'Outer Knight',
    nodes: {
      start: {
        say: '{line}',
        choices: [
          { text: 'I am ready. Begin the trial.', act: 'battle', if: 'trialReady' },
          { text: 'Where are the caves?', next: 'caves', if: 'training', keep: true },
          { text: 'Tell me about the trials.', next: 'trials', then: { text: 'Why those four trials?', next: 'why' } },
          { text: 'Take me to the Arena.', act: 'battle', if: 'ceremony' },
          { text: 'What happens at the knighting?', next: 'knighting', if: 'ceremony' },
          { text: 'Later.', act: 'end' }
        ]
      },
      caves: { say: '“Out past the gate, in the Wildlands. The raiders jump anyone who walks in. Beat them, and they stay out. {caves} of {need} so far.”',
        choices: [{ text: 'On my way.', act: 'end' }, { text: 'Back.', next: 'start' }] },
      trials: { say: '“Four of us Outer Knights, four trials: Water, then Metal, then Electric, then Poison. Sieges and Arena duels, turn about. Each one tests the thing you are worst at.”',
        choices: [{ text: 'Why those four?', next: 'why' }, { text: 'Back.', next: 'start' }] },
      why: { say: '“The realm Knights guard what people love. We guard what people forget: the tides, the mines, the storms, the fens. Somebody has to.”',
        choices: [{ text: 'Back.', next: 'start' }] },
      knighting: { say: '“You kneel, I speak, the blade touches your shoulder, the crowd cheers. Simple. Nothing ever goes wrong at a knighting.”',
        choices: [{ text: 'Famous last words.', act: 'end' }, { text: 'Back.', next: 'start' }] }
    }
  };

  /*
   * Bob's Outer Knight in Act 2 (docs/STORYBOARD.md 2.2-2.5). ctx: speaker, role, line, iternity; flags watch,
   * trialReady, lordReady, iternityReady, lords, bonded. 'battle' goes to the Arena (the bonding to watch, the next
   * Elder Trial, the next Siegelord or Iternity).
   */
  TREES['act2-guide'] = {
    speaker: 'Outer Knight', role: 'Outer Knight',
    nodes: {
      start: {
        say: '{line}',
        choices: [
          { text: 'Take me to the Arena.', act: 'battle', if: 'watch' },
          { text: 'I am ready. Begin the trial.', act: 'battle', if: 'trialReady' },
          { text: 'Bring on the next Lord.', act: 'battle', if: 'lordReady' },
          { text: 'I am ready for {iternity}.', act: 'battle', if: 'iternityReady' },
          { text: 'To the Arena. Now.', act: 'battle', if: 'cosmosisReady' },
          { text: 'Tell me about the Trial of Lords.', next: 'lords', if: 'lords', then: { text: 'Why would {iternity} fight me?', next: 'why-iternity' } },
          { text: 'Tell me about the Elder Trials.', next: 'elders', if: '!watch', then: { text: 'And after the four Elder Trials?', next: 'after' } },
          { text: 'What is {iternity}?', next: 'iternity', if: '!bonded' },
          { text: 'Who is tracking us?', next: 'tracker', if: 'cosmosisReady' },
          { text: 'Later.', act: 'end' }
        ]
      },
      elders: { say: '“Light, Shadow, Psychic, Undead. The old orders slept through every war we remember. Each Elder Knight tests you, then the Legendary they serve does.”',
        choices: [{ text: 'And after the four?', next: 'after' }, { text: 'Back.', next: 'start' }] },
      after: { say: '“A real knighting. Then the Trial of Lords. Then, if you are still standing, {iternity}.”',
        choices: [{ text: 'Back.', next: 'start' }] },
      lords: { say: '“Twelve Siegelords, one for every element, in three rounds of four. Each round back to back: lose once and that round starts over. Beat all twelve and {iternity} comes down to the sand.”',
        choices: [{ text: 'Why would it fight me?', next: 'why-iternity' }, { text: 'Back.', next: 'start' }] },
      'why-iternity': { say: '“It does not bond with whoever asks nicely. It bonds with whoever is still standing. That is the whole test.”',
        choices: [{ text: 'Back.', next: 'start' }] },
      tracker: { say: '“Someone close enough to know every road we took. I have a guess, and I hope I am wrong. Bring your best team.”',
        choices: [{ text: 'Back.', next: 'start' }] },
      iternity: { say: '“The one thing Cosmosis is afraid of, if the old orders are right. It bonds with a Knight or a Lord, or with nobody. So far, nobody.”',
        choices: [{ text: 'Back.', next: 'start' }] }
    }
  };

  TREES['optional-challenger'] = {
    speaker: 'Challenger', role: 'Friendly duel',
    nodes: {
      start: { say: '{opening}', choices: [
        { text: 'Hear their partner', next: 'partner', if: 'duo' },
        { text: 'Let’s battle!', act: 'battle', if: 'firstSolo' },
        { text: 'Rematch', act: 'battle', if: 'repeatSolo' },
        { text: 'Not now', act: 'end' }
      ] },
      partner: { speaker: '{partner}', role: 'Duo duel', say: '{followup}', choices: [
        { text: 'Battle the duo!', act: 'battle', if: '!cleared' },
        { text: 'Rematch the duo', act: 'battle', if: 'cleared' },
        { text: 'Not now', act: 'end' }
      ] }
    }
  };

  // House visits are optional. Keep these stories true on both sides of the knighting.
  var households = {
    sanctuary: ['Mind the wet ink. I draw the Arena posters. See that little fellow in the front row?', 'The one in the big hat?', 'That’s my dad. He never got to see a match, so I put him in every crowd. Best seat in the house.'],
    fire: ['If you smell burnt sugar, the Lower Smelter just changed shifts.', 'How can you tell?', 'I bake a tray of buns on the flue. The first whistle means turn them. The second means hide a few for me.'],
    ice: ['Would you tie a knot in that blue cord before you go?', 'What’s it for?', 'It runs all the way to the next house. In a whiteout we count knots with our mittens on. Three means you’ve reached my kitchen.'],
    wind: ['That kite on the wall flew all the way here from Windrow. No string, just a note.', 'What did it say?', '“Please send back my kite.” So I did. We’ve been writing to each other for nine years.'],
    earth: ['Shh. Hear that tapping under the floor?', 'Is something trapped?', 'It’s the orchard crew. These roots run under half of Rootwild. Two knocks means lunch. Three means they need another shovel.'],
    water: ['The bells in Mirror Bay are early today. Better bring the washing in.', 'Bells out on the water?', 'Under it. The tide swings them. My brother dives down to mend the ropes and comes back with pockets full of shells.'],
    metal: ['Leave your boots by the door, please. The filings scratch the boards.', 'Is that a train on your table?', 'A model of the old mine line. See the tiny dent in the last car? I put that there on my first shift. On the big one, too.'],
    electric: ['My little sister thinks she can talk to the relay tower.', 'Does it answer?', 'Every night she flashes her lamp twice. Every night the keeper flashes twice back. He’s our grandad.'],
    poison: ['Don’t blow out the green lights. I’ve only just got them growing.', 'Are those mushrooms?', 'Glassroot cuttings. They glow brighter when their feet get wet. I keep one under the sink to catch leaks.'],
    shadow: ['Oh good, you found the door. The trees have been moving the shadows again.', 'How do you find your way?', 'I hum. The hollow trunk outside sings the last note back. Try it on your way out.'],
    undead: ['One more lantern to mend before dusk. Pass me that spool?', 'Who are they all for?', 'We hang one for every traveler still out on the March. When someone comes home, they take theirs down and bring it here for tea.'],
    psychic: ['I dreamed you’d knock today. In the dream you brought a pie.', 'Sorry about the pie.', 'Quite all right. I dreamed I ate the whole thing, too. Shall we call it even?'],
    light: ['Can you step a little to the left? There. A rainbow on the ceiling.', 'Did you make that?', 'The old windows did. Each family saved one piece of colored glass from the ruins. At noon they all meet over this table.']
  };
  Object.keys(households).forEach(function (area) {
    var lines = households[area];
    TREES[area + '-home'] = { nodes: {
      start: { say: lines[0], choices: [{ text: lines[1], next: 'story', if: '!told-story' }, { text: 'Just saying hello!', act: 'end' }] },
      story: { say: lines[2], choices: [{ text: 'Thanks for having me.', act: 'end' }] }
    } };
  });
  // The homes on a town's blocks, a household to each front door (campaign-homes.js).
  var Homes = root.CampaignHomes || (typeof require === 'function' ? require('./campaign-homes.js') : null);
  if (Homes) Object.assign(TREES, Homes.trees());
  function counter(greeting, choice, question, answer) {
    return { nodes: {
      start: { say: greeting, choices: [{ text: choice, act: 'shop' }, { text: question, next: 'help' }, { text: 'Maybe later.', act: 'end' }] },
      help: { say: answer, choices: [{ text: choice, act: 'shop' }, { text: 'Back.', next: 'start' }] }
    } };
  }
  TREES['city-shop'] = counter('Come in, squire. I’ve laid out a few things for the road.', 'Browse supplies.',
    'How do I use them?', 'Open SiegelinQ and tap Items. Pick one, then tap the Siegeling who gets it. Each can hold one at a time for Arena battles.');
  TREES['city-broker'] = counter('Looking for a new traveling companion? These Siegelings are ready to set out.', 'Meet the Siegelings.',
    'What does the gold cover?', 'Food and lodging while they wait here. A new friend joins your roster and fills any open place on each team.');
  TREES['city-trader'] = counter('The caravan needs supplies. Got anything to spare? I know a few Siegelings looking for a team.', 'See the trades.',
    'What can I trade?', 'I’ll take matching items from your Bag. Anything your Siegelings are wearing stays with them.');

  var ROOM_KEEPERS = { provisions: 'mira', forge: 'smith-rowan', lodge: 'scout-iona' };

  // ---- Who remembers what ------------------------------------------------------------------------------------------

  /** Whose memory a talk uses: a Knight is one person in Sanctuary and at home; a shared tree belongs to whoever speaks it. */
  function personOf(treeId, ctx) {
    var t = TREES[treeId];
    return (ctx && ctx.who) || (t && t.person) || treeId.replace(/^(city|road|spar)-(?!shop|broker|trader)/, '');
  }
  function memory(book, id) { return book[id] || (book[id] = { n: 0, told: {}, met: {} }); }

  function fits(cond, ctx, me, book) {
    if (!cond) return true;
    ctx = ctx || {};
    return cond.split('&').every(function (c) {
      var m = /^gold>=(\d+)$/.exec(c);
      if (m) return (ctx.gold || 0) >= Number(m[1]);
      // Any other condition is a flag, optionally negated: 'rallied', '!partner', 'told-lore', 'heard-v-cinderrest:lore'.
      var neg = c.charAt(0) === '!', key = neg ? c.slice(1) : c, on;
      if (key.indexOf('told-') === 0) on = me && me.told[key.slice(5)];
      else if (key.indexOf('met-') === 0) on = me && me.met[key.slice(4)];
      else if (key.indexOf('heard-') === 0) { m = key.slice(6).split(':'); on = book && book[m[0]] && book[m[0]].told[m[1]]; }
      else on = ctx[key];
      return neg ? !on : !!on;
    });
  }

  function fill(text, tree, ctx) {
    return String(text).replace(/\{name\}/g, (ctx && ctx.speaker) || tree.speaker).replace(/\{city\}/g, tree.city || '').replace(/\{gold\}/g, String((ctx && ctx.gold) || 0))
      .replace(/\{(\w+)\}/g, function (all, key) { return ctx && typeof ctx[key] === 'string' ? ctx[key] : all; });
  }

  /** The n-th line that fits now, round and round, so the same one never comes twice running while there is another. */
  function turn(list, n, s) {
    var ok = (list || []).map(function (l) { return typeof l === 'string' ? { say: l } : l; }).filter(function (l) { return fits(l.if, s.ctx, s.me, s.book); });
    return ok.length ? ok[n % ok.length].say : '';
  }

  var MORE = ['“Anything else you want to ask?”', '“What else is on your mind?”', '“Go on, what else?”'];
  var DONE = ['“That is everything I know. Safe road, Squire.”'];
  var CUT = ['“You walked off in the middle of my sentence last time. Where were we?”'];
  var REMIND = 100, NEVER = 101, BYE = 102, ASK = 200;   // choices that are not in any node: indexes no node reaches

  function choicesOf(s, node) {
    var tree = TREES[s.tree], own = tree.nodes[node].choices || [];
    var list = own.map(function (c, i) { return { i: i, c: c }; });
    if (node === 'start') (tree.asks || []).forEach(function (c, k) { list.splice(Math.max(0, own.length - 1) + k, 0, { i: ASK + k, c: c }); });
    return list.filter(function (q) { return fits(q.c.if, s.ctx, s.me, s.book); });
  }
  /** Does this node lead back to the questions? Then it is an answer; anything else (a goodbye, a "Ready!") is a way out. */
  function answers(tree, id) { return !!tree.nodes[id] && (tree.nodes[id].choices || []).some(function (c) { return c.next === 'start'; }); }
  function talks(tree) { return Object.keys(tree.nodes).some(function (id) { return id !== 'start' && answers(tree, id); }); }

  /** The questions as they stand: still open, and told on an earlier visit. The rest of start's choices go straight through. */
  function questions(s) {
    var tree = TREES[s.tree], open = [], old = [], rest = [];
    choicesOf(s, 'start').forEach(function (q) {
      var c = q.c, next = c.next;
      if (!next || !answers(tree, next)) { rest.push({ i: q.i, text: c.text }); return; }
      if (s.asked[next]) {
        if (c.then && !s.asked[c.then.next] && !s.me.told[c.then.next]) open.push({ i: q.i, text: c.then.text });
      } else if (c.keep || !s.me.told[next]) open.push({ i: q.i, text: c.text });
      else {
        old.push({ i: q.i, text: c.text });
        if (c.then && !s.me.told[c.then.next]) open.push({ i: q.i + 1000, text: c.then.text });   // the part he never stayed for
      }
    });
    return { open: open, old: old, rest: rest };
  }

  /** What they say when Bob walks up. */
  function greeting(s) {
    var tree = TREES[s.tree], me = s.me, line, note;
    if (!me.n) return tree.nodes.start.say;
    if (me.cut && talks(tree)) return turn(tree.cut || CUT, me.n, s);
    note = (tree.notes || []).filter(function (n) { return !me.told['note-' + n.id] && fits(n.if, s.ctx, me, s.book); })[0];
    if (note) { me.told['note-' + note.id] = 1; return note.say; }
    if (s.ctx.line && s.ctx.line !== me.line) return tree.nodes.start.say;   // they have something new to say
    line = turn(tree.again, me.n - 1, s);
    return line || tree.nodes.start.say;
  }

  /**
   * Dialogue session: plain data. `book` is what everybody remembers, by person; it is written to as they talk and the page
   * saves it. Without one, everybody meets Bob for the first time.
   */
  function start(treeId, ctx, book) {
    var id = TREES[treeId] ? treeId : 'town-talk', s = { tree: id, node: 'start', ctx: ctx || {}, history: ['start'], asked: {}, turns: 0, book: book || {} };
    s.me = memory(s.book, personOf(id, s.ctx));
    s.say = greeting(s);
    s.me.n++; s.me.met[id] = 1; delete s.me.cut;
    if (s.ctx.line) s.me.line = s.ctx.line;
    return s;
  }

  /** What to show now: { speaker, role, text, choices: [{ i, text }] }. */
  function view(session) {
    var s = session, tree = TREES[s.tree], node = tree.nodes[s.node], q, list;
    if (s.node === 'start' && talks(tree)) {
      q = questions(s);
      if (s.remind) list = q.old.concat({ i: NEVER, text: 'Never mind.' });
      else {
        list = q.open.slice();
        if (q.old.length) list.push({ i: REMIND, text: q.open.length ? 'Remind me of something.' : 'Could you remind me of something?' });
        // Business (a duel, the shop) stays where the tree has it: before the questions if it came first there.
        var first = choicesOf(s, 'start')[0], lead = q.rest[0] && first && q.rest[0].i === first.i ? 1 : 0;
        list = q.rest.slice(0, lead).concat(list, q.rest.slice(lead));
      }
    } else {
      list = choicesOf(s, s.node).filter(function (c) { return !c.c.next || c.c.next === 'start' || !s.asked[c.c.next]; }).map(function (c) { return { i: c.i, text: c.c.text, back: c.c.next === 'start' }; });
      if (s.node !== 'start' && talks(tree)) {
        q = questions(s);
        list.forEach(function (c) { if (c.back && c.text === 'Back.') c.text = q.open.length ? 'Can I ask you something else?' : 'That is all I wanted to know.'; });
        var way = (tree.nodes.start.choices || []).some(function (c) { return c.act === 'end'; }), out = (node.choices || []).some(function (c) { return c.act === 'end'; });
        if (way && !out && q.open.length) list.push({ i: BYE, text: 'Farewell.' });
      }
    }
    return {
      speaker: node.speaker != null ? fill(node.speaker, tree, s.ctx) : (s.ctx.speaker || tree.speaker),
      role: node.role != null ? node.role : (node.speaker != null ? '' : (s.ctx.role || tree.role)),
      text: fill(s.say || node.say, tree, s.ctx),
      choices: list.map(function (c) { return { i: c.i, text: fill(c.text, tree, s.ctx) }; })
    };
  }

  /** Picks a choice by its index; returns { act } if it ends the talk or asks the page to act, else null. */
  function choose(session, i) {
    var s = session, tree = TREES[s.tree], node = tree.nodes[s.node], c, next, q;
    if (i === REMIND) { s.remind = true; s.say = turn(tree.remind || ['“Of course. Which part?”', '“Again? Go on, which bit?”'], s.me.n, s); return null; }
    if (i === NEVER) { s.remind = false; s.say = turn(tree.more || MORE, s.me.n + s.turns++, s); return null; }
    if (i === BYE) return { act: 'end' };
    var late = i >= 1000; if (late) i -= 1000;
    c = s.node === 'start' && i >= ASK ? (tree.asks || [])[i - ASK] : (node.choices || [])[i];
    if (!c || !fits(c.if, s.ctx, s.me, s.book)) return { act: 'end' };
    if (c.next && tree.nodes[c.next]) {
      next = c.then && (late || s.asked[c.next]) ? c.then.next : c.next;
      if (next === 'start' && talks(tree)) {
        s.node = 'start'; q = questions(s);
        s.say = turn(q.open.length ? tree.more || MORE : tree.done || DONE, s.me.n - 1 + s.turns++, s);
      } else {
        s.say = s.remind ? turn(tree.told || ['“As I said...” ', '“Once more, then.” '], s.me.n, s) + tree.nodes[next].say : '';
        s.node = next; s.asked[next] = true; s.me.told[next] = 1;
      }
      s.remind = false; s.history.push(next);
    }
    return c.act ? { act: c.act } : null;
  }

  /** Bob walked away before the line was out: they will mention it. */
  function cutOff(session) { session.me.cut = 1; }

  /** A street line this passer-by's city has not told Bob yet, then small talk for somebody they see every day. */
  function folkLine(area, book) {
    var me = memory(book, 'folk-' + area), lines = FOLK[area] || [], k = 0;
    while (k < lines.length && me.told[k]) k++;
    if (k < lines.length) { me.told[k] = 1; return lines[k]; }
    var known = TREES['passer-by'].again || lines;
    return known[(me.n++) % known.length];
  }

  var api = { folk: FOLK, trees: TREES, roomKeepers: ROOM_KEEPERS, start: start, view: view, choose: choose, fits: fits, personOf: personOf, cutOff: cutOff, folkLine: folkLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CampaignDialogue = api;
})(typeof window !== 'undefined' ? window : globalThis);
