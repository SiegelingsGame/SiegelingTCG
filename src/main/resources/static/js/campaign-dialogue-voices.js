/*
 * What people say to a Bob they already know: pure data laid over the trees of campaign-dialogue.js (the header there says
 * how `again`, `more`, `done`, `notes` and `asks` are used). Flags about the campaign come from talkFacts() in campaign.js:
 * been-<place>, beat-<cave>, road-<land>, rallied-<land>, knights1 / knights4 (how many Knights stand with him), wells,
 * lost / won (his last battle), sworn, act1.
 * Godot: the same tables as a Resource beside the dialogue trees.
 */
(function (root) {
  'use strict';
  var D = root.CampaignDialogue || (typeof require === 'function' ? require('./campaign-dialogue.js') : null), T = D && D.trees;
  if (!T) return;
  function voice(id, v) { if (!T[id]) return; Object.keys(v).forEach(function (k) { if (k === 'nodes') Object.assign(T[id].nodes, v.nodes); else T[id][k] = v[k]; }); }
  function reply(say) { return { say: say, choices: [{ text: 'Back.', next: 'start' }] }; }

  // ---- The four SiegeKnights, in Sanctuary City and at home (one memory) -------------------------------------------------
  voice('pyla', {
    again: ['Lady Pyla looks up from the coals. “You again! Good. The forge gets dull without company.”', '“Back in the heat, Squire? Pull up an anvil.”',
      { if: 'rallied', say: '“There is Emberfall’s favourite Squire. Try not to let it go to your head.”' }],
    more: ['“What else? I have until the next bell.”', '“Out with it. Fire does not wait.”', '“More questions? Fine. I like the curious ones.”'],
    done: ['“That is all of it, Squire. The rest you learn with a blade in your hand.”'],
    notes: [
      { id: 'rally', if: 'rallied', say: 'Pyla claps you on the shoulder hard enough to bruise. “You beat me fair, and Emberfall saw it. Ask me anything now.”' },
      { id: 'home', if: 'met-city-pyla', say: '“You came! I said not to keep me waiting, and you only kept me waiting a little. Welcome to Emberfall.”' },
      { id: 'lost', if: 'lost&!rallied', say: '“I heard the last one went badly. So? Iron gets hit a hundred times before it is a sword.”' }],
    asks: [{ text: 'Did Bram’s ladle really beat you?', next: 'ladle', if: 'heard-v-cinderrest:lore' }],
    nodes: { ladle: reply('Pyla goes red to the ears. “Bram TOLD you? It was a very large ladle. And I had eaten nine bowls. We do not speak of it.”') }
  });
  voice('ser-airek', {
    again: ['Ser Airek inclines his head. “Squire. The wind said you would be back. It says that about most people.”', '“You return. The weather holds, and so do we.”',
      { if: 'rallied', say: '“Zephyr Reach flies your colours today, Squire. Third roof from the left.”' }],
    more: ['“And what else would you know?”', '“Ask. The next gust is a while off.”', '“Something more, Squire?”'],
    done: ['“You have had all my weather, Squire. Go and make some of your own.”'],
    notes: [
      { id: 'rally', if: 'rallied', say: 'Ser Airek salutes, blade upright. “You read me better than I read the sky. The Reach stands with you.”' },
      { id: 'home', if: 'met-city-ser-airek', say: '“So you found the ridge. When we spoke in Sanctuary I gave it even odds.”' },
      { id: 'lost', if: 'lost&!rallied', say: '“A hard loss is on your shoulders. Set it down here a moment. The wind carries things off.”' }],
    asks: [{ text: 'Pip says your forecast is always “probably”.', next: 'probably', if: 'heard-v-fernhollow:lore2' }],
    nodes: { probably: reply('The corner of his mouth moves. “It is the only forecast that has never been wrong. Tell Pip it will rain on Thursday. Probably.”') }
  });
  voice('glacia', {
    again: ['Glacia does not look round. “I know those footsteps. Come in, and shut the cold out. Or in.”', '“You came back. The ice remembered you before I did.”',
      { if: 'rallied', say: '“Frostveil keeps a lantern lit for you now. I trim the wick myself.”' }],
    more: ['“You have another question. Take your time.”', '“Go on. I am patient.”', '“What else?”'],
    done: ['“There is nothing more to tell. Sit in the quiet a while, if you like. Then go.”'],
    notes: [
      { id: 'rally', if: 'rallied', say: 'Glacia offers you her hand. It is warmer than you expected. “You waited for the right moment. Few do. Frostveil is yours to call on.”' },
      { id: 'home', if: 'met-city-glacia', say: '“You made the climb. This is a proper temperature, is it not? Sanctuary was like standing in soup.”' },
      { id: 'lost', if: 'lost&!rallied', say: '“You lost, and you came back anyway. That is what patience looks like from the outside.”' }],
    asks: [{ text: 'Brother Aldous says you send him a lantern.', next: 'lantern', if: 'heard-v-pinecrest:place' }],
    nodes: { lantern: reply('“Every winter. He pretends it is for the light.” She looks almost embarrassed. “He lives alone up there. Somebody should remember him.”') }
  });
  voice('tweeg', {
    again: ['Tweeg waves a muddy glove. “Squire! Mind the seedlings. And the hole. And the other hole.”', '“Back again? You are growing on us. Like moss. Good moss.”',
      { if: 'rallied', say: '“There is our Squire! The grove hummed when you came through the gate, I swear it.”' }],
    more: ['“What else can I dig up for you?”', '“Go on, go on, I am listening. The shovel can wait.”', '“Another one? Ask away!”'],
    done: ['“That is me dug out, Squire! Not a single thing left down there.”'],
    notes: [
      { id: 'rally', if: 'rallied', say: 'Tweeg shakes your hand with both of his. “Pulled right up by the roots! Rootwild is with you, Squire, mud and all.”' },
      { id: 'home', if: 'met-city-tweeg', say: '“You came! And you brought boots! I told everyone you would bring boots.”' },
      { id: 'lost', if: 'lost&!rallied', say: '“Rough one, was it? Every tree here has been flat on its face in a storm. Look at them now.”' }],
    asks: [{ text: 'Old Marrow says you pay in jokes.', next: 'jokes', if: 'heard-v-dewmoor:lore2' }],
    nodes: { jokes: reply('“I do NOT. I pay in turnips.” He leans in. “What did the root say to the shovel? ...‘You dig me.’ Tell Marrow that settles the harvest.”') }
  });
  voice('city-pyla', { more: ['“What else? The blade is cooling anyway.”', '“Go on, one more before I ride.”'], done: ['“That is all I have, Squire. The road has the rest.”'],
    again: ['“Still here, Squire? So am I. Rowan talks.”'], nodes: {} });
  voice('city-ser-airek', { more: ['“And what else? The clerk can wait for page four.”', '“Ask, Squire. The ink is still wet.”'], done: ['“You know what I know, Squire. Now walk it.”'],
    again: ['“You walked off, and yet here we both are. Page three still.”'] });
  voice('city-tweeg', { more: ['“What else? I am only choosing between nine kinds of bread.”', '“Go on, ask me another!”'], done: ['“That is the bottom of the pack, Squire! Only crumbs left.”'],
    again: ['“Back! Here, try this one. No? More for me.”'] });
  voice('city-glacia', { more: ['“What else? The map is not going anywhere.”', '“Another question. Good.”'], done: ['“That is all. You listen well, Squire.”'],
    again: ['“You came back. I had only reached the second pass.”'] });

  // ---- The villages ---------------------------------------------------------------------------------------------------
  voice('v-dewmoor', {
    again: ['Old Marrow squints under his hat. “It is the Squire with the muddy boots. Still muddy, I see.”', '“Back for the radishes, are you? They have been asking after you.”'],
    more: ['“Anything else? The turnips are not going anywhere.”', '“Go on, then. My back could use the rest.”'], done: ['“That is all that grows in this head, Squire. Off you go.”'],
    notes: [{ id: 'moss', if: 'rallied-earth&told-lore', say: '“You beat Tweeg! I went and measured that moss wall. One hand taller. Grandmother was RIGHT.”' },
      { id: 'rally', if: 'rallied-earth', say: '“Word is you out-dug Tweeg himself. Half the road is talking about it. The slow half.”' }],
    asks: [{ text: 'Tweeg told me the one about the shovel.', next: 'shovel', if: 'heard-tweeg:jokes' }],
    nodes: { shovel: reply('Old Marrow closes his eyes. “‘You dig me.’ Aye. That is the third harvest he has paid for with that one.”') }
  });
  voice('v-fernhollow', {
    again: ['Pip skids past, stops, and runs back. “You! I know you! I was just telling someone about you!”', '“Squire! No time! All right, a little time!”'],
    more: ['“Next question, next question, I can feel lunch getting cold!”', '“What else? Quick, quick!”'], done: ['“That is the whole bag, Squire! Empty! See?”'],
    notes: [{ id: 'rally', if: 'rallied-wind', say: '“You beat AIREK? I carried that news to six villages and it was already there when I arrived!”' },
      { id: 'lost', if: 'lost', say: '“I heard about your last fight. Do not worry, I only told four people. Five. Six with you.”' }],
    asks: [{ text: 'Ser Airek says it will rain on Thursday. Probably.', next: 'rain', if: 'heard-ser-airek:probably' }],
    nodes: { rain: reply('Pip laughs so hard a letter falls out. “PROBABLY! I am having that painted on my satchel.”') }
  });
  voice('v-crossgate', {
    again: ['Warden Hobb checks a very short list. “You again. You are on the list. It is a list of one.”', '“Welcome back to Crossgate Stop. The rules have not changed.”'],
    more: ['“Any further enquiries?”', '“Next question. In an orderly fashion, please.”'], done: ['“Enquiries are closed, Squire. Everything I know, you now know.”'],
    notes: [{ id: 'all', if: 'road-fire&road-ice&road-wind&road-earth', say: '“All four roads clear! I have run out of things to warn people about. It is very unsettling.”' },
      { id: 'one', if: 'roads', say: '“A rival squire beaten, and the road open. I have updated the sign. Well, I have crossed something out.”' }]
  });
  voice('v-windrow', {
    again: ['Linnet Gale holds up one finger, waits for a gust to pass, then smiles. “There. Hello again.”', '“You are back. The red kite saw you first.”'],
    more: ['“What else? The string is steady, I can talk.”', '“Mm? Ask while the wind is resting.”'], done: ['“No more words up my sleeve. Only string.”'],
    notes: [{ id: 'cave', if: 'beat-hollow-gaze&told-lore2', say: '“Hollow Gaze has changed its tune since you went in. It used to hum in minor. Now it is practically whistling.”' },
      { id: 'cave2', if: 'beat-hollow-gaze', say: '“Somebody cleared the raiders out of Hollow Gaze. I can hear it from here: the cave is singing again. Was that you?”' }]
  });
  voice('v-pinecrest', {
    again: ['Brother Aldous shifts along the bench to make room. “You came back. The pines said nothing, but I think they noticed.”', '“Ah. The Squire. The quiet is better shared, now and then.”'],
    more: ['“You have another question. It will keep until you are ready.”', '“Speak, if you like. Or listen.”'], done: ['“I have no more words. The snow has plenty.”'],
    notes: [{ id: 'cave', if: 'beat-frozen-gullet', say: '“You went into the Frozen Gullet and came out with all your toes. I counted, just now. Well done.”' }],
    asks: [{ text: 'Glacia told me why she sends the lantern.', next: 'lantern', if: 'heard-glacia:lantern' }],
    nodes: { lantern: reply('He is quiet for a long time. “I always leave it in the window, so she can see it from Frostveil. We have never mentioned it to each other.”') }
  });
  voice('v-ashgrove', {
    again: ['Cinder Pell waves, and a small cloud comes with it. “Squire! Still no handshake. For your own good.”', '“Back among the ashes? You must like it here. Nobody likes it here.”'],
    more: ['“What else? The stack has to smoulder an hour yet.”', '“Ask on. I am not getting any cleaner.”'], done: ['“That is all, Squire. The rest is soot.”'],
    notes: [{ id: 'cave', if: 'beat-cinder-maw&told-lore2', say: '“You have been INSIDE Cinder Maw! So? Dragon or lanterns? ...Raiders? Oh. That is so much worse than both.”' },
      { id: 'cave2', if: 'beat-cinder-maw', say: '“Cinder Maw went dark last night, then lit up kinder. Folk say a Squire chased raiders out of it.”' },
      { id: 'rally', if: 'rallied-fire', say: '“The foundry bells rang twice when you beat Pyla. We all dropped our shovels.”' }]
  });
  voice('v-tinker', {
    again: ['Tilda Tinker bangs the same pot, louder. “A returning customer! My first! Do not tell the others!”', '“You again! Did the pan work? You did not buy a pan? Why not?”'],
    more: ['“What else can I not sell you?”', '“Questions are free. Answers too, today only.”'], done: ['“Out of answers! New stock on Tuesday.”'],
    notes: [{ id: 'rich', if: 'gold>=200', say: '“I could hear that purse from the last bend, Squire. Come and stand next to the expensive things.”' },
      { id: 'well', if: 'wells', say: '“Somebody has been waking the old wells. My kettle boiled by itself this morning. I am not complaining.”' }]
  });
  voice('v-harrow', {
    again: ['Maud Harrow has the mug poured before you sit down. “There you are. Same stool, same Squire.”', '“Back again! The hills are still winning, by the look of you.”'],
    more: ['“What else, love? Drink up while you think.”', '“Go on, the stew is on a slow boil.”'], done: ['“That is all my gossip, and I had been saving some of it.”'],
    notes: [{ id: 'lost', if: 'lost', say: '“Oh, that is the face of somebody who lost one. Sit. Eat. It is only a fight, and there is always another.”' },
      { id: 'squire', if: 'roads&told-lore2', say: '“That rival squire came back through. Said Bob got lucky. He ate FIVE bowls this time. He seemed crushed.”' }]
  });
  voice('v-mossbank', {
    again: ['Fenwick Moss lowers his watering can. “She remembers you. Look, that frond is waving. It is definitely not the wind.”', '“Softly, softly. Oh, it is you. You may be slightly louder.”'],
    more: ['“What else? Whisper it, if you can.”', '“Ask. The ferns are curious too.”'], done: ['“I have told you everything, and the ferns have told you more.”'],
    notes: [{ id: 'cave', if: 'beat-mossroot', say: '“You went into Mossroot Cavern! And do the roots glow? ...They DO? Do not tell the ferns I asked.”' },
      { id: 'rally', if: 'rallied-earth', say: '“You beat Tweeg. He came by for a fresh Mantle and told us all about it. He was delighted.”' }]
  });
  voice('v-galemoor', {
    again: ['Aster Quill flips back through a ledger. “The Squire, second visit. Or third. My handwriting is dreadful.”', '“Ah, it is you. You are on page forty. It is a flattering page.”'],
    more: ['“And your next question, for the record?”', '“Go on. I am writing this down.”'], done: ['“There. The Squire asked everything. I shall have to start a new scroll.”'],
    notes: [{ id: 'cave', if: 'beat-whisper-hollow', say: '“You cleared Whisper Hollow! Tell me, did it say anything about me? No? ...It would say that.”' },
      { id: 'four', if: 'knights4', say: '“Four Knights rallied by one Squire. I had to look that up. There was nothing to look up. You are the first.”' }]
  });
  voice('v-cinderrest', {
    again: ['Bram Cinderrest is already filling a bowl. “Sit. I saw you from the hill. You walk hungry.”', '“Back for seconds! That is the finest thing a person can say, and you did not even say it.”'],
    more: ['“What else? Talk between mouthfuls.”', '“Ask away. Stirring only takes the one arm.”'], done: ['“That is the bottom of the pot, Squire. Stories and all.”'],
    notes: [{ id: 'rally', if: 'rallied-fire', say: '“You beat Lady Pyla! So that is you and my ladle. A very exclusive club.”' }],
    asks: [{ text: 'Pyla says it was a very large ladle.', next: 'ladle', if: 'heard-pyla:ladle' }],
    nodes: { ladle: reply('Bram laughs until the soup shakes. “She ADMITTED it? Large! It is a perfectly ordinary ladle. Here, hold it. Feel that? Ordinary.”') }
  });
  voice('v-frostpine', {
    again: ['Nilla Frostpine lifts her lantern to your face. “Oh, it is you. Good evening. Again. It is always again here.”', '“You came back up the dark road. I left the third lamp burning, in case.”'],
    more: ['“What else? There are forty lamps yet, but they can wait.”', '“Ask. It is warmer with somebody talking.”'], done: ['“That is all I know, Squire. Mind the ice between the fourth and fifth lamp.”'],
    notes: [{ id: 'been', if: 'been-ice&told-lore', say: '“You have been to Frostveil! And did the snow glow blue? ...And did you think it was a ghost? Ha. Everyone does.”' },
      { id: 'been2', if: 'been-ice', say: '“You came down from Frostveil. You have that look, like somebody who has been listening to snow.”' }]
  });

  // Meadow watchers and road wanderers: shared lines, each with a memory of their own.
  ['v-meadow-0', 'v-meadow-1', 'v-meadow-2'].forEach(function (id) {
    voice(id, { again: ['“Shh! Oh, it is you. They like you, you know. That one did not even hide.”', '“You came back quietly this time. Much better.”'],
      more: ['“What else? Whisper.”', '“Go on, softly.”'], done: ['“That is all I know. The rest, they will show you.”'],
      notes: [{ id: 'won', if: 'won', say: '“I saw you battle. You were fair to them. They remember that sort of thing.”' }] });
  });
  ['v-road-0', 'v-road-1', 'v-road-2', 'v-road-3', 'v-road-4'].forEach(function (id, i) {
    voice(id, { again: [['“We meet again! The road is longer than it looks, and smaller.”', '“You again, Squire! Which of us is walking in circles?”'][i % 2], '“Still walking, I see. So am I. That makes it company.”'],
      more: ['“What else? I walk better when I talk.”', '“Anything more, before the road calls?”'], done: ['“That is all I picked up along the way, Squire.”'],
      notes: [{ id: 'road', if: 'roads&told-help2', say: '“So you did beat one of those rival squires! The road feels wider already.”' },
        { id: 'lost', if: 'lost', say: '“You are limping a little, Squire. Lost one? The road does not mind. It goes on either way.”' }] });
  });

  // ---- Keepers --------------------------------------------------------------------------------------------------------
  voice('mira', {
    again: ['“Squire, welcome back! I put a loaf aside for you, and then I ate it. Sorry. What do you need?”', '“You again! Lovely. The shelves are full, have a look.”'],
    more: ['“Anything else I can get you, or tell you?”', '“What else, dear?”'], done: ['“That is all the news on the shelf. The rest is provisions.”'],
    notes: [{ id: 'lost', if: 'lost', say: '“I heard about that last battle. Take a breath, take a look round, and take something useful this time.”' }],
    asks: [{ text: 'Was Tweeg in here for snacks?', next: 'snacks', if: 'heard-tweeg:errand' }],
    nodes: { snacks: reply('Mira points at a bare shelf. “That was the moss-bread. ALL of the moss-bread. He paid, to be fair. Mostly in turnips.”') }
  });
  voice('smith-rowan', {
    again: ['Smith Rowan nods over the hammer. “Squire. Anything I made you break yet? No? Then I made it right.”', '“Back, are you? Mind the sparks. Same as last time.”'],
    more: ['“What else? Iron is still hot.”', '“Go on. I can hammer and listen.”'], done: ['“That is all I have got. I work metal, not words.”'],
    notes: [{ id: 'rally', if: 'rallied-fire', say: '“Beat Lady Pyla, I hear. With MY blade in her hand. I am choosing to be proud of both of you.”' }],
    asks: [{ text: 'Lady Pyla says she paid you in gossip.', next: 'gossip', if: 'heard-pyla:errand' }],
    nodes: { gossip: reply('Rowan misses the anvil. “She was supposed to keep that quiet. That was the whole point of the gossip.”') }
  });
  voice('scout-iona', {
    again: ['Scout Iona looks up from the map table. “You are back in one piece. I had you down as ‘probably fine’.”', '“Welcome back, Squire. The fire is lit, and the map has a few new lines on it.”'],
    more: ['“What else do you need to know?”', '“Ask. It is better than finding out.”'], done: ['“That is every rumour I have. Bring me a new one next time.”'],
    notes: [{ id: 'cave', if: 'caves', say: '“You have been in one of the caves! Sit, sit. How deep? How dark? I need it for the map.”' }],
    asks: [{ text: 'Who drew snowflakes on your maps?', next: 'snow', if: 'heard-glacia:partner' }],
    nodes: { snow: reply('Iona sighs. “Glacia’s little one. Half the north is snowflakes now. ...I am not cleaning them off. They are quite good.”') }
  });
  var COUNTERS = {
    'city-shop': ['“Back again, squire? Something new came in since you were here.”', '“Good to see you. Same shelves, better price? No. Same price.”'],
    'city-broker': ['“You are back! A few of these have been watching the door for you.”', '“Hello again. Shall we see who is ready to travel today?”'],
    'city-trader': ['“Ah, the squire with the good bag. What have you got for me this time?”', '“Back to trade? The caravan has been asking after you.”']
  };
  Object.keys(COUNTERS).forEach(function (id) { voice(id, { again: COUNTERS[id], more: ['“Anything else I can do for you?”', '“What else?”'], done: ['“That is all there is to it.”'] }); });

  // ---- At home: what they say to a guest who has heard the story -----------------------------------------------------------
  var HOMES = {
    sanctuary: 'You’re back! I started a new poster. The little fellow in the front row got a friend: he’s holding a very big hat.',
    fire: 'You missed the second whistle, but I hid a bun for you. Quick, before the shift comes home.',
    ice: 'Your knot is still holding! I showed it to next door. They felt it with their mittens on and everything.',
    wind: 'Another letter came from Windrow. Nine years and a week now. I told them about you.',
    earth: 'Two knocks a minute ago. You’re just in time for the orchard crew’s lunch.',
    water: 'The bells were late today. My brother says that’s the tide sleeping in. Look, he brought you a shell.',
    metal: 'Boots by the door, good, you remembered. I found the dent’s twin on the big train yesterday. I waved at it.',
    electric: 'Grandad flashed three times last night! We think it means he’s heard about you.',
    poison: 'Mind the sink, the glassroot’s doubled. No more leaks, though. It drinks them.',
    shadow: 'You found the door again. Did you hum? I thought I heard the trunk answer somebody.',
    undead: 'Two lanterns came home since you were here. Two! I had to get out more cups.',
    psychic: 'You’re early. In the dream you came tomorrow. Never mind, sit, I dreamed there was cake.',
    light: 'There you are. I moved the chair, so now the rainbow lands on whoever sits in it. Go on.'
  };
  Object.keys(HOMES).forEach(function (area) { voice(area + '-home', { again: [{ if: 'told-story', say: HOMES[area] }] }); });

  // ---- Shared trees ---------------------------------------------------------------------------------------------------
  voice('passer-by', { again: ['“Morning, Squire. You are practically a local now.”', '“You again! The street is better for it.”', '“Still here? Good. So are we.”', '“I would tell you something new, but you have heard all of mine.”'] });
  voice('town-talk', { again: ['{name}: “Good to see you again, Squire. We still talk about that day.”', '{name}: “Welcome back! You know your way around by now.”'] });
  voice('new-knight', { again: ['“Bob! First patrol went fine. I only got lost twice.”', '“Still not used to people saluting. Do not start, please.”'] });
  voice('outer-knight', {
    again: ['“You are still standing here. The work is over there.”', '“Back? Then you have either finished or forgotten something.”', { if: 'training', say: '“{caves} of {need}. I can count, Squire. Can you?”' }],
    more: ['“Another question. Fine. Make it a useful one.”', '“What else?”'], done: ['“No more questions. You are stalling, Squire.”']
  });
  voice('act2-guide', {
    again: ['“You again, Sir Bob. Good. I sleep better knowing where you are.”', '“Still here. So is the sky. Mostly.”'],
    more: ['“What else is keeping you up?”', '“Ask. We may not get another quiet minute.”'], done: ['“That is all I know. I wish it were more.”']
  });
  voice('optional-challenger', { again: [{ if: 'cleared', say: '“You beat us once already. I have been thinking about it ever since. Again?”' }, { if: '!cleared', say: '“Changed your mind? I hoped you would. Shall we?”' },
    { if: 'cleared', say: '“Here for another round? I have a new idea. It is probably a bad one.”' }, { if: '!cleared', say: '“There you are. I kept my spot warm.”' }] });
  voice('squire-bob', { again: ['Squire Bob is already in his stance. “You are back. I practised that last bit.”', '“Again? Good. I was just getting warm.”'] });

  // Rival squires: while they talk before the fight, and each time they stop him after that.
  var ASK = { tessa: ['“What else? Quick, my arm is itching to swing.”', '“One more question, then swords.”'], kellan: ['“Anything else? I am in no hurry.”', '“Go ahead, ask. The road is not going anywhere.”'],
    milo: ['“What else? I love questions. I answer some of them.”', '“Another one? Guess first, then I will tell you.”'], nia: ['“Next question. I am numbering them.”', '“What else? This is all useful to me, you know.”'] };
  Object.keys(ASK).forEach(function (id) { ['spar-', 'road-'].forEach(function (k) { voice(k + id, { more: ASK[id], done: ['“That is enough talking. Ready?”'] }); }); });
  voice('squire-again', { again: [{ if: 'lost', say: '“Up again already? I like that about you, Bob. Come on, then.”' },
    { if: 'won', say: '“I heard you won your last one. Let us see if it follows you here.”' }, '“Bob! I was hoping it was you. Same rules as before.”', '“You did not think I had gone home, did you? Ready?”'] });
  // A raider at a place he has been stopped before, by how it went. And a new raider, once Bob knows the kind of speech.
  function lines(id, role, first, again) { T[id] = { speaker: 'Raider', role: role, nodes: { start: { say: first, choices: [{ text: 'Battle!', act: 'battle' }] } }, again: again }; }
  lines('raider-again-siege', 'Wants a Siege', '“You again? Good. Three on three, and this time I am ready for you.”',
    ['“Not you. Fine! Three on three. I have new friends.”', '“I told the others you would come back this way. They owe me a coin.”', '“Same spot, same squire. Let us see about the same ending.”']);
  lines('raider-again-arena', 'Wants an Arena duel', '“Back so soon? I have been studying your links. Set up the board.”',
    ['“I lay awake over that last board. I found my mistake. Sit down.”', '“You owe me a rematch, squire. Notches out.”', '“Ah, my favourite problem. Let us try you from the other side.”']);
  lines('raider-back-siege', 'Wants a Siege', '“Ha! Did not get enough last time? Three on three, squire. You know the way of it.”',
    ['“Still trying? You have got nerve, I will give you that. Line them up.”', '“I kept your place warm. Same as before: three of yours, three of mine.”']);
  lines('raider-back-arena', 'Wants an Arena duel', '“Back at my board? You nearly had it last time. Nearly. Sit.”',
    ['“I left the pieces where they fell. Shall we go again?”', '“Persistent. That is worth more than clever, sometimes. Not today.”']);
  lines('raider-new-siege', 'Wants a Siege', '“That hat. You are the squire they talk about round the fire. Three on three, then, and we will see.”',
    ['“Halt! You know what this is, so I will spare you the speech. Squad up!”', '“My cousin said you would come. My cousin has a black eye. Three on three!”', '“Purse or fight. ...Everyone always says fight. Fine!”']);
  lines('raider-new-arena', 'Wants an Arena duel', '“You are the one with the clever links. I have been hoping you would walk past my board.”',
    ['“No knives here. A board, two teams, and your purse on the corner of it.”', '“They say you think three moves ahead. I think four. Shall we check?”', '“Sit, sit. I have not had a proper duel since the rain.”']);
})(typeof window !== 'undefined' ? window : globalThis);
