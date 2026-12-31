/*
 * The homes on a town's blocks: how the houses stand in a row, who lives behind each front door, and how it is furnished.
 * Pure data and arithmetic (no DOM, no three.js): the 3D street, the flat map, the rooms and the dialogue all read it here,
 * so a door drawn is a door that opens. A home is a number in its town; the same number is always the same household.
 * Godot: a Resource table and one PackedScene per furniture plan.
 */
(function (root) {
  'use strict';
  // ---- the row ------------------------------------------------------------------------------------------------------
  var WIDTH = [1.6, 1.9, 1.5, 2.1];   // tiles: the four house cards of campaign-city-scape.js
  function doorAt(k) { return (k % 2 ? 0.22 : -0.22) * WIDTH[k]; }
  /** Houses shoulder to shoulder from x0 to x1: which card (k), its middle, its door, and how far it stands back. */
  function terrace(x0, x1, seed) {
    for (var x = x0, n = seed, out = []; ; n++) {
      var k = (n * 3 + seed) % 4, w = WIDTH[k];
      if (x + w > x1 + 0.2) return out;
      out.push({ k: k, x: x + w / 2, door: x + w / 2 + doorAt(k), back: (n % 2) * 0.2 });
      x += w + 0.12;
    }
  }

  // ---- the furniture: x the middle, y the front edge, w and d the footprint (map px), as in campaign-rooms.js ------------
  // The rug, the door and the way between them stay clear in every plan. who: where the person stands, and where Bob does.
  function spot(x, y, w, d, art) { return { x: x, y: y, w: w, d: d, art: art }; }
  var PLANS = {
    cook: { who: [320, 236], props: [spot(190, 187, 145, 78, 'hearth'), spot(446, 173, 140, 54, 'shelf'), spot(320, 306, 120, 46, 'counter'), spot(146, 420, 84, 50, 'bin'),
      spot(500, 330, 56, 46, 'sack'), spot(118, 560, 34, 34, 'barrel'), spot(520, 470, 58, 50, 'crate')] },
    bed: { who: [300, 270], props: [spot(490, 424, 88, 142, 'bed'), spot(430, 170, 120, 46, 'dresser'), spot(177, 187, 145, 78, 'hearth'), spot(146, 370, 54, 50, 'chair'), spot(106, 572, 34, 34, 'plant')] },
    study: { who: [420, 210], props: [spot(190, 166, 150, 42, 'pigeon'), spot(420, 290, 200, 46, 'desk'), spot(146, 316, 50, 46, 'globe'), spot(150, 480, 50, 50, 'chair'), spot(340, 160, 110, 42, 'chest'), spot(520, 470, 58, 50, 'crate')] },
    work: { who: [320, 262], props: [spot(440, 172, 134, 44, 'tools'), spot(177, 187, 145, 78, 'hearth'), spot(146, 400, 88, 52, 'anvil'), spot(500, 330, 84, 50, 'stack'), spot(520, 480, 40, 40, 'barrel'), spot(118, 560, 48, 40, 'sack')] },
    bunk: { who: [320, 262], props: [spot(146, 330, 88, 142, 'bed'), spot(494, 330, 88, 142, 'bed'), spot(320, 170, 120, 46, 'dresser'), spot(520, 470, 60, 50, 'pack'), spot(118, 470, 48, 50, 'chair')] },
    parlor: { who: [230, 290], props: [spot(320, 187, 145, 78, 'hearth'), spot(150, 173, 100, 54, 'shelf'), spot(446, 316, 92, 50, 'teaTable'), spot(376, 308, 26, 26, 'stool'), spot(516, 308, 26, 26, 'stool'),
      spot(478, 172, 60, 46, 'signature'), spot(146, 470, 54, 50, 'chair'), spot(530, 560, 34, 34, 'plant')] },
    garden: { who: [320, 250], props: [spot(150, 180, 84, 50, 'bin'), spot(250, 180, 84, 50, 'bin'), spot(440, 170, 34, 34, 'plant'), spot(486, 176, 34, 34, 'plant'), spot(530, 250, 34, 34, 'plant'), spot(120, 300, 34, 34, 'plant'),
      spot(150, 400, 84, 50, 'bin'), spot(500, 400, 34, 34, 'barrel'), spot(520, 540, 48, 40, 'sack'), spot(112, 560, 34, 34, 'plant')] },
    store: { who: [330, 262], props: [spot(170, 200, 134, 84, 'stack'), spot(440, 170, 130, 42, 'chest'), spot(494, 330, 112, 60, 'cart'), spot(136, 330, 34, 34, 'barrel'), spot(136, 380, 34, 34, 'barrel'),
      spot(146, 490, 56, 46, 'sack'), spot(520, 480, 58, 50, 'crate')] }
  };

  // ---- the households: [furniture, what they say, what Bob asks, what they answer] ------------------------------------------
  var REALM = {
    sanctuary: [
      ['parlor', 'A squire! Sit, sit. You can hear the Arena from that chair when the crowd gets going.', 'Do you go to the matches?', 'Every one. I have shouted for nine champions from that chair. My neighbour says I should buy a ticket. I say the window is free.'],
      ['cook', 'Mind the pot. Half of Homes Lane eats from it on Arena days.', 'What do you make?', 'Fountain stew. You start at one end of the market, buy one thing from every stall, and by the fountain you have supper.'],
      ['study', 'I keep the gate ledger. Everyone who leaves for the Wildlands, and everyone who comes home.', 'Am I in it?', 'Squire Bob, out by the south gate, back by supper. I write the second half in pencil until it is true.'],
      ['garden', 'These go round the fountain in spring. The Knights pretend not to notice who plants them.', 'Do the Knights like flowers?', 'Glacia stops at the blue ones every single morning. If anyone asks, she is inspecting the paving.'],
      ['store', 'Spare banners, for the Arena. One for every realm, and one nobody has asked for yet.', 'Whose is the spare one?', 'Yours, perhaps. It is still plain. They say a squire’s colours are not chosen so much as found out.']],
    fire: [
      ['work', 'Careful, that tongs rack is hotter than it looks. Everything here is.', 'Do you work at the smelter?', 'Third shift. We mend the ladles. A ladle that leaks molten bronze is a very short story, so we mend them well.'],
      ['cook', 'Pull up a stool! The street oven is out, so I am baking for eleven houses.', 'All eleven?', 'We take turns. When mine went out last winter I ate eleven different suppers. I nearly broke it again on purpose.'],
      ['bed', 'Shh, night shift is asleep next door. The walls here are thin and the furnaces are loud.', 'How does anyone sleep?', 'You learn the hum. It is when the hum stops that the whole street sits up.'],
      ['parlor', 'You came past the temple, did you? My gran swept those steps for forty years.', 'What is it like inside?', 'She said the lava leans toward you when you walk by, like it is listening. She always told it good morning.'],
      ['garden', 'Ash peppers! The only thing in Emberfall that thinks the soil is too cool.', 'Are they spicy?', 'They set off the fire bell once. Not the smoke. The peppers. Take the long way round that pot.']],
    ice: [
      ['parlor', 'Come in, come in, and shut it behind you. We are keeping one good patch of warm.', 'Just one patch?', 'It moves about. The cat finds it first, and we all follow the cat.'],
      ['store', 'Mind the sledges. I wax the runners for the whole north side.', 'What is the best wax?', 'Pine, with a little honey. The children know about the honey. I go through a great deal of wax.'],
      ['bed', 'Seven blankets. People laugh, and then they stay the night.', 'Is seven enough?', 'Seven is enough if you put your socks under the third one before supper. That is the whole secret of the north.'],
      ['study', 'I write down the snow. A hundred and eleven kinds so far.', 'Is there a new one today?', 'Number forty, the sort that squeaks. A good snow for walking, a poor one for sneaking.'],
      ['work', 'I carve the window ice. Glacia’s own window is one of mine.', 'What did you carve?', 'A summer meadow. Nobody asked for it. Glacia stood in front of it a long time, and then ordered a second.']],
    wind: [
      ['work', 'Hold this string a moment. No, the other end. There! Now it is a kite.', 'Who flies them all?', 'Everyone, on the first windy day of the month. The red ones carry messages. The rest are showing off.'],
      ['bed', 'If the bed swings a little, that is normal. We hang them on ropes up here.', 'Does it make you dizzy?', 'Only when I sleep down in the Wildlands and nothing moves. Terrible. Like lying on a table.'],
      ['store', 'Everything on a hook or under a stone. That is housekeeping in Zephyr Reach.', 'What if you forget?', 'Then it belongs to Windrow. We send them a list each spring. They are very good about hats.'],
      ['parlor', 'Was that Ser Airek you were talking to? Did you get a forecast?', 'It was “probably”.', 'It always is! We painted it on the weather post. It has been right for nineteen years.'],
      ['study', 'I tune the chimes on the ridge. Each street has its own note, so you can walk home in fog.', 'What note is this street?', 'The low one. If you hear something high and pretty, stop. That one is the cliff.']],
    earth: [
      ['garden', 'You are standing on my cousin’s ceiling. Tread kindly.', 'There are houses underneath?', 'Where do you think the good cellars are? Knock twice with your heel. There, see? Knocked back.'],
      ['cook', 'Root stew. Before you ask: yes, all of it is roots.', 'What kinds?', 'Sweet ones, sharp ones, and one that hums. We leave the humming one till last so it can enjoy itself.'],
      ['store', 'Seeds in the left jars, buttons in the right. Never the other way. We grew a coat once.', 'You grew a coat?', 'Well. Something with sleeves. Tweeg wears it on feast days and nobody says a word.'],
      ['parlor', 'That stump is not furniture, it is still growing. The house was built politely round it.', 'What happens when it gets bigger?', 'We move the wall. My grandparents did it twice. You get to know your neighbours that way.'],
      ['bed', 'I sleep with the window open so the moss can get in. It asked nicely.', 'The moss asked?', 'It grew the shape of a door on the outside wall. I call that asking.']],
    water: [
      ['store', 'Nets on the left, nets on the right. If you are tangled, stand still and I will come to you.', 'Do you mend them all?', 'Every rest day. A net is only holes with good manners, my mother said. I keep the manners up.'],
      ['cook', 'High tide soup. You let the bay in at the back door and see what stays.', 'Is that a joke?', 'Look at the back door. Look at the little hook for the pot. I never joke about soup.'],
      ['bed', 'The floor is damp on purpose. Dry boards squeak, and the little ones wake.', 'Do you ever miss dry land?', 'I went once. It just sat there. I kept waiting for it to come in again.'],
      ['study', 'I draw the tide tables. The sea has only been late once.', 'What happened?', 'I wrote it a stern note, folded it into a boat, and it was on time the next day. We have not spoken of it.'],
      ['parlor', 'Hear that? The bells under the bay. One for morning, two for boats, three for pie.', 'Three for pie?', 'My aunt rang them for thirty years. Nobody ever told the harbour council.']],
    metal: [
      ['work', 'Hand me the small spanner. No, the small small one. Thank you. This is a clock, or it will be.', 'How many clocks do you have?', 'Nine, and they all disagree. I take the middle one. That is what we call Ironhold time.'],
      ['store', 'Bolts by size, nuts by mood. Don’t touch the third drawer.', 'What is in the third drawer?', 'The one bolt left over when we built the great gate. The gate has been fine. I think about it every night.'],
      ['bunk', 'Three of us share two beds and one pair of good boots.', 'How does that work?', 'We are on different shifts. I have met my own cousin twice this year. He left me a very nice note.'],
      ['parlor', 'Sit anywhere that isn’t moving. My brother made the furniture, and he likes gears.', 'What does this lever do?', 'Tea. The other one also does tea, but to the ceiling.'],
      ['cook', 'Pan bread! Best pan in the street. It was a shield once.', 'Whose shield?', 'Mine. I put it down after my last battle and asked what else it could do. It has never looked happier.']],
    electric: [
      ['work', 'Rubber mat, please. Both feet. Good. Now you may touch things.', 'What are you building?', 'A lamp that knows when you are sad. So far it only knows when I am clumsy. It flickers a lot.'],
      ['study', 'I read the storm like a newspaper. Today’s front page is all rumble.', 'What does it say?', 'Rain by supper, two cousins arguing, and somebody out east has found a very tall tree.'],
      ['bed', 'My hair does this by itself. Don’t offer me a comb, I have lost four.', 'Does it hurt?', 'Only at the metal doorknob. I say good morning to it with my elbow.'],
      ['cook', 'Toast is ready! It was ready before I put it in, honestly. This town.', 'Is everything that fast here?', 'Everything but the queue at the coil shop. We have had scientists look at that queue.'],
      ['parlor', 'We dance on this rug at the first thunder. Shuffle, shuffle, spark!', 'Who wins?', 'Whoever lights the lamp with one finger. My grandmother held the title at eighty-one.']],
    poison: [
      ['garden', 'Pretty, aren’t they? Don’t sniff that one. Or that one. That one is a teapot, sniff away.', 'Which is the most dangerous?', 'The daisy by the door. It is only a daisy, but everyone relaxes, and then they trip on the pot.'],
      ['cook', 'It bubbles, but it’s soup. The one that doesn’t bubble is for the drains.', 'How do you tell them apart?', 'I label them now. There was an evening, before labels. The drains were delicious, apparently.'],
      ['study', 'Antidotes, alphabetically. A to F is mostly for things people were told not to lick.', 'Do many people lick things?', 'You would be amazed. There is a frog here with its own ledger.'],
      ['store', 'Jars, corks, wax. If it hisses, put it back. If it hums, it likes you.', 'This one is humming.', 'Then it’s yours in spirit. In practice it’s my rent, so back on the shelf it goes.'],
      ['bed', 'The green mist comes in at dusk. It’s good for the skin and bad for the curtains.', 'Do you get used to it?', 'I visited Dawnhaven once and the air had nothing in it. I kept checking whether I was breathing.']],
    shadow: [
      ['parlor', 'Sit. The chair on the left is a chair. The one on the right only looks like one.', 'What is it, then?', 'My uncle’s shadow. He went travelling, and it said it would wait here. It is very good company.'],
      ['study', 'I keep the lost and found. Mostly shadows. Some umbrellas.', 'People lose their shadows?', 'At noon, usually. They put them down for a moment. Yours is fine. A little scuffed about the boots.'],
      ['bed', 'We draw the curtains to let the dark in. Yes, in. It’s shy.', 'Is it friendly?', 'If you ask it about itself. Nobody ever does. They always bring a lamp.'],
      ['cook', 'Black bread, black tea, blackberry jam. And one lemon, for daring.', 'Do you ever eat the lemon?', 'It has been in the family for years. We take it out on birthdays and look at it.'],
      ['store', 'Lantern oil, wicks, and a box I am not allowed to open.', 'Who said you couldn’t?', 'The box. Very politely, through the keyhole. So I dust it on Mondays.']],
    undead: [
      ['parlor', 'Tea? There are nine cups. We always lay for the ones who might come.', 'Do they ever?', 'Now and then a cup is empty when I turn round. I say you’re welcome, and fill it again.'],
      ['garden', 'Marigolds, all of them. They like it here. So do the bees, oddly.', 'Why marigolds?', 'They’re easy to find by scent, if you have been away a long time. You’d be surprised who follows it home.'],
      ['study', 'I write down everybody’s stories. Nobody is quite gone while there’s ink.', 'May I tell you mine?', 'I started your page when you came through the gate. You’re doing well. The spelling is mine.'],
      ['bed', 'If you hear bells tonight, don’t get up. It’s only the old watch doing its round.', 'The old watch?', 'They retired a hundred years ago. Nobody had the heart to tell them, and the street has never been safer.'],
      ['cook', 'Bone broth. It’s a figure of speech. Mostly it’s leeks.', 'Mostly?', 'Leeks, barley, and a good long simmer. What did you think I was going to say?']],
    psychic: [
      ['bed', 'You’re in the dream part of the house. The rest is through there, when you wake up.', 'Am I asleep?', 'No, but the chair is. Speak softly, it’s having the one about the sea.'],
      ['parlor', 'Don’t tell me your name. Bob. There, I had it. Biscuit?', 'What am I thinking now?', 'That you’d like the round one with the jam. It’s behind you. I put it there this morning.'],
      ['study', 'I sort ideas. That heap is good ones. That heap is three in the morning ones.', 'Which heap is bigger?', 'The second, by far. But the best thing I ever had was in it: put wheels on the ladder.'],
      ['cook', 'This cake tastes of whatever you miss most. Careful, it can be a bit much.', 'What does it taste of to you?', 'Rain on my father’s coat. Not a flavour most people would order. I make it every week.'],
      ['store', 'Boxes of things I’ve forgotten. I label them so I know what they were.', 'This label says “Tuesday”.', 'Yes! I lost a whole one. It’s in there somewhere, and I’m in no hurry. It was raining.']],
    light: [
      ['garden', 'They all lean the same way, see? Even the turnips. Dawnhaven gets the first of the sun.', 'And at night?', 'They lean on each other. I have gone out with a lantern to check. It’s the nicest thing I know.'],
      ['study', 'I’m mending a prayer book. Someone has drawn a duck in every margin.', 'Who would do that?', 'The date says three hundred years ago. The ducks get better as you go. I’m keeping them.'],
      ['work', 'Lens grinding. Slow work. You rub away everything that isn’t light.', 'How long does one take?', 'A month. Then you hold it up, and there’s the far hill in your hand, sheep and all.'],
      ['parlor', 'Come and stand in the bright patch. It’s only here till the bell.', 'What happens at the bell?', 'It goes next door. They have it until supper. We’ve never once argued about it, and we argue about everything.'],
      ['bed', 'Nobody sleeps late in Dawnhaven. The sun comes in and sits on your feet.', 'Have you tried curtains?', 'Once. The sun waited outside all morning, looking hurt. I took them down.']]
  };
  // The hamlets on the Wildlands road share these: country households, the same sort of people in every village.
  var COUNTRY = [
    ['cook', 'In or out, squire, the soup does not mind. Wipe your boots, though. The soup minds that.', 'What’s in the soup?', 'Whatever the road brought. Today a carter paid in onions. Tomorrow, who knows. That is why it is good.'],
    ['garden', 'Careful of the seedlings. They only came up this morning and they are shy.', 'What are they?', 'No idea. A Siegeling buried something here last autumn and I have been watering it ever since out of politeness.'],
    ['work', 'Hold this end. No, the other end. There. You have mended a wagon wheel, near enough.', 'Do many wagons break here?', 'Every one that takes the corner too fast. I have asked for a sign. They gave me a hammer instead.'],
    ['parlor', 'You have the look of someone walking a long way. Sit a minute. The road will still be there.', 'How far is the next town?', 'A morning, if you walk. A day, if you stop to look at things. I always tell squires to take the day.'],
    ['bed', 'Shh. The baby is asleep, the dog is asleep, and I intend to be next.', 'Sorry, I’ll be quiet.', 'Bless you. Take an apple from the bowl on your way out. Quietly. The dog knows the sound of that bowl.'],
    ['store', 'Winter stores. I count them every evening. It is the nearest thing I have to a hobby.', 'Is there enough?', 'There is always enough, because I count. The year I stopped counting, we ate turnips until spring.'],
    ['study', 'I keep the hamlet’s book. Births, harvests, and who owes whom a goose.', 'Who owes whom a goose?', 'Everyone owes the miller. It has been the same goose for eleven years. Nobody remembers who started it.'],
    ['bunk', 'Travellers’ beds. Two coppers, or a story I have not heard. I have heard most of them.', 'I met a Siegeling that follows me everywhere.', 'Ha! That one I have heard from every squire on this road. Still the best one. Pick a bunk.']],
    country = {};
  /** True for a hamlet on the Wildlands road (campaign-rooms.js lists them). */
  function hamlet(area) { if (country[area] == null) country[area] = !!(root.CampaignRooms && root.CampaignRooms.villages.some(function (v) { return v.id === area; })); return country[area]; }
  var ANYWHERE = [
    ['cook', 'Oh! I thought you were the bread. The bread is late.', 'Can I help?', 'If you see a baker running, point them this way. If you see one walking, look disappointed.'],
    ['cook', 'Taste this. Too much salt?', 'It’s a bit salty.', 'Ha! That’s sugar. You are exactly as useful as my husband. Sit down, both of you are getting pudding.'],
    ['bed', 'Don’t mind the mess. I am looking for one sock. I have been looking since spring.', 'Is it a red one?', 'It is a red one! ...You are wearing two red ones. All right. I believe you. For now.'],
    ['study', 'Good, a fresh pair of ears. Does “moon” rhyme with “spoon” or have I been up too long?', 'It does rhyme.', 'Then the poem is finished! It is about a spoon. It was meant to be about my wife. She’ll understand.'],
    ['work', 'I fix hinges. Did the door creak when you came in?', 'Not at all.', 'Blast. I left it creaky on purpose, so I’d hear customers. I am too good at this.'],
    ['parlor', 'Sit down, squire, you’re just in time to settle something. Cards on the table: is a tomato a fruit?', 'I think it is.', 'THANK you. Eleven years we have been having that argument. Somebody go and wake my sister.'],
    ['garden', 'These are my seedlings. That’s Gerald, that’s Gerald, and that’s Little Gerald.', 'Why are they all Gerald?', 'So that none of them feels left out. And because I only had the one label.'],
    ['store', 'I’m not a shop, everyone thinks I’m a shop. I just never throw anything away.', 'What’s the oldest thing here?', 'This half of a walking stick. The other half is walking about somewhere, and I like to be ready.'],
    ['bunk', 'Two beds, four children, no idea where any of them are.', 'I think I heard giggling.', 'Under the left bed? It’s always the left bed. I’m going to count to a hundred and drink my tea while it’s hot.'],
    ['parlor', 'A squire, in my house! I was nearly a squire. I had the hat.', 'What happened?', 'I met a gardener on the first day of training. Forty years ago. I still have the hat. She keeps bulbs in it.'],
    ['cook', 'Wipe your feet! ...Oh, you did. Well. Now I like you.', 'Something smells good.', 'Onions. Everything that smells good is only onions waiting to become something. Remember that on your travels.'],
    ['bed', 'I’ve a cold, so stand back there. Tell me something nice from outside.', 'The square is full of people.', 'And is the little fountain running? Good. I listen for it in the morning, but I’m too stuffed up to hear.'],
    ['study', 'I’m teaching myself to read maps. This one is upside down, it turns out.', 'Where were you trying to go?', 'The market. I ended up at the pond. Lovely pond. I’ve been back three times on purpose.'],
    ['work', 'Hold still. No, not you, the chair leg. There. Glued.', 'Do you make chairs?', 'I make three legs very well. The fourth one always has opinions. That’s why I sell so many stools.'],
    ['garden', 'I grow herbs for half the street. The other half says they don’t like herbs, and then asks for “the green bits”.', 'Which is your favourite?', 'Mint. It comes back whatever you do to it. I’d like to be more like mint.'],
    ['store', 'Mind the boxes, we’ve just moved in. From across the road.', 'Why did you move?', 'Better view. From here you can see our old house, and it was always the prettiest one in the street.'],
    ['bunk', 'My brother snores and I talk in my sleep. We’re a sort of band.', 'Is it a good band?', 'The neighbours moved out. Then new ones moved in who liked it. There’s somebody for everyone.'],
    ['parlor', 'Did you see a Siegeling out there with my scarf on?', 'What colour is the scarf?', 'Green. It’s not stolen, it was a present. I only want to know if it’s warm enough.'],
    ['cook', 'Three plates, one squire, one of me. You’re staying for a bite.', 'Who is the third plate for?', 'Whoever knocks next. There is always somebody. That’s how I met everyone I know.'],
    ['study', 'I’m writing to my son. He’s an apprentice at the Sanctuary Arena. What do people say in letters?', 'Say you miss him.', '“I. Miss. You.” Oh. That’s the whole letter, isn’t it? And here I’d written two pages about the drains.'],
    ['work', 'I paint shop signs. Guess which one is mine.', 'The nice one on the corner?', 'You’re kind. Mine’s the one that says “Shooes”. They kept it. Business has never been better.'],
    ['bed', 'I was a night guard for twenty years. Now I can’t sleep unless somebody is walking past.', 'Shall I walk past?', 'Would you? Just up and down the once. ...There. Lovely. Heavy boots. A proper job.'],
    ['garden', 'I talk to the plants. The doctor says it’s good for one of us.', 'What do you tell them?', 'Gossip, mostly. The fern knows everything about this street, and I’ve never known it repeat a word.'],
    ['store', 'Everything’s in jars. Beans, buttons, marbles, beans.', 'Beans twice?', 'Good beans and suspicious beans. I know what you’re going to ask, and no, I haven’t planted one. Yet.'],
    ['parlor', 'I’m knitting. It was a sock. Then I didn’t stop.', 'How long is it now?', 'It goes out of that window and round the chimney. Come winter, this will be the warmest house in the row.'],
    ['bunk', 'We take in travellers, when the inn is full. Which bed squeaks less?', 'The one on the right.', 'Then that’s yours, if you ever need it. No charge for squires. Leave your boots by the door and your stories at the table.'],
    ['cook', 'I have been stirring this for an hour, and I’ve forgotten what it is.', 'It looks like jam.', 'Jam! Of course! That explains the forty jars. I thought I had just become very organised.'],
    ['study', 'I count things for the town. Doors, today. Yours is the first one I’ve seen used all morning.', 'How many doors are there?', 'More than there are people. I find that hopeful. It means someone is expected.'],
    ['work', 'Is it raining? I made a barometer, and it says “perhaps”.', 'It’s dry out.', 'Then it works! It has never said anything but “perhaps”, and it has never once been wrong.'],
    ['bed', 'You’ve caught me making the bed. I only do it when somebody knocks.', 'I didn’t knock.', 'No. You didn’t, did you? Well, the bed’s made now. Come again next week, and I’ll do the windows.'],
    ['parlor', 'That’s my grandmother on the wall. She battled three Knights in one afternoon.', 'Did she win?', 'She lost all three, came home, had a big supper, and went back the next day. We put THAT on the wall.'],
    ['garden', 'My roof leaks, so I put flowerpots under it. Now I have a garden and no leak.', 'Very clever.', 'My neighbour mended the roof for me in the spring. I had to ask for the hole back.'],
    ['store', 'I’m packing for a long journey. Do you think I need two lanterns?', 'Where are you going?', 'To my sister’s. It’s the blue door, four along. But it gets dark at supper time, and she does talk.'],
    ['bunk', 'Room for six in here, if they’re friends. Room for two if they’re not.', 'Who lives here?', 'Me and five friends. We started with a pack of cards on a wet night, and nobody has gone home yet.'],
    ['work', 'Sharpening day. Knives, shears, one ice skate. Don’t ask me where the other is.', 'Where is the other one?', 'I told you not to ask! It’s in the pond. With the first knife I ever sharpened. We’ve all been young.'],
    ['cook', 'Have you eaten? You have the look of somebody who has had an apple since yesterday.', 'It was a big apple.', 'It’s always a big apple. Sit. There’s soup, and there’s more soup, and nobody ever won anything hungry.']
  ];
  /** Nobody in: what is left lying out for a visitor to read. */
  var EMPTY = [
    ['parlor', 'Gone to the market. Kettle is warm. Help yourself, and please feed the cat. (We do not have a cat. One comes anyway.)'],
    ['cook', 'Do NOT eat the pie on the sill. — M.   Under it, in different ink: It was very good. — also M.'],
    ['bed', 'If you are reading this, you have found the spare key, or we have left the door open again. It is always the door.'],
    ['study', 'To do: 1. Fix the latch. 2. Write a list. 3. Cross out number two. The first line has been waiting for some time.'],
    ['work', 'Closed today for my birthday. Closed tomorrow for the day after my birthday.'],
    ['garden', 'Please water the tall one. Please do not water the short one. Please tell the tall one it is doing well.'],
    ['store', 'An inventory: ropes, 6. Lamps, 4. Ropes that are actually snakes, 1. Lamps, 3. Corrected twice, in a shaky hand.'],
    ['bunk', 'Bed rota. Monday, Ana. Tuesday, Ana. Wednesday, Ana. Signed: Ana.'],
    ['parlor', 'A half-finished game of cards, face up. Whoever was winning has written “I was winning” beside it. So has the other.'],
    ['study', 'A letter with no name on it: “I never said thank you for the day at the pond. So, thank you. You will know who you are.”'],
    ['cook', 'A recipe for soup. Every step is “add more butter” except the last, which is “invite someone”.'],
    ['bed', 'A child’s drawing of a squire in a yellow hat, fighting something with a great many legs. The squire is winning.']
  ];
  var AGAIN = ['Oh, it’s you again! Wipe your feet, sit down, you know where everything is.', 'Back already? Good. It is quieter without you, and I don’t care for it.', 'There you are, squire. I told the neighbours about you. They’ll want a visit as well, now.',
    'In you come. Same chair as last time?', 'You again! I was just thinking this house needed somebody in it.', 'Hello, squire. Nothing new since you were here, and I’m rather proud of that.'];
  var NAMES = ['Abel', 'Ansa', 'Bertil', 'Bina', 'Calla', 'Corin', 'Dagny', 'Dov', 'Elke', 'Emrys', 'Fenna', 'Floris', 'Greta', 'Gwil', 'Hanne', 'Hob', 'Ilse', 'Ivo', 'Jory', 'Juna', 'Kaspar', 'Kerra', 'Leif', 'Lotte', 'Magda', 'Mattis',
    'Nessa', 'Niko', 'Odile', 'Osk', 'Petra', 'Piers', 'Quill', 'Runa', 'Rolf', 'Senna', 'Silas', 'Tamsin', 'Tobin', 'Ulla', 'Una', 'Viggo', 'Vesna', 'Wilf', 'Willa', 'Yara', 'Yorick', 'Zelda', 'Zeno', 'Aune', 'Brannoc', 'Cleo', 'Ditte', 'Ewan', 'Frida', 'Gus', 'Hetty', 'Ingo', 'Jessa', 'Knut'];
  var SPRITES = ['road-courier', 'hill-shepherd', 'orchard-keeper', 'trail-scout', 'retired-ferryman', 'lantern-squire', 'ferry-captain'];

  /** A town's households in the order of its doors: every one of its own, everyone else once, before anybody comes round again. */
  var order = {};
  function households(area) {
    if (order[area]) return order[area];
    var list = [], h = 7, i;
    if (hamlet(area)) COUNTRY.forEach(function (l, n) { list.push({ key: 'country' + (n + 1), l: l }); });   // six doors: somebody is in at every one
    else {
      (REALM[area] || []).forEach(function (l, n) { list.push({ key: area + (n + 1), l: l }); });
      ANYWHERE.forEach(function (l, n) { list.push({ key: 'any' + (n + 1), l: l }); });
      EMPTY.forEach(function (l, n) { list.push({ key: 'note' + (n + 1), l: l, empty: true }); });
    }
    for (i = 0; i < area.length; i++) h = (h * 31 + area.charCodeAt(i)) >>> 0;
    for (i = list.length - 1; i > 0; i--) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; var j = Math.floor(h / 4294967296 * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
    list.shift0 = h % NAMES.length;
    return (order[area] = list);
  }
  /** Home number n (from 1) of a town. */
  function home(area, n) {
    var all = households(area), one = all[(n - 1) % all.length], name = NAMES[(all.shift0 + (n - 1) * 7) % NAMES.length];
    return { plan: one.l[0], tree: one.key + '-home', empty: !!one.empty, name: name, door: one.empty ? 'the open house' : name + '’s home', sprite: SPRITES[(all.shift0 + n * 3) % SPRITES.length], tint: (n * 5 + all.shift0) % 4 };
  }
  /** 'fire-house-12' → { area, n }, or null for any other room. */
  function parse(roomId) { var m = /^([a-z]+)-house-(\d+)$/.exec(roomId || ''); return m && (REALM[m[1]] || hamlet(m[1])) ? { area: m[1], n: +m[2] } : null; }

  /** Everybody's lines, as trees for campaign-dialogue.js. */
  function trees() {
    var out = {}, n = 0;
    function add(key, l) {
      out[key + '-home'] = { again: [{ if: 'told-story', say: AGAIN[n++ % AGAIN.length] }], nodes: {
        start: { say: l[1], choices: [{ text: l[2], next: 'story', if: '!told-story' }, { text: 'Just saying hello!', act: 'end' }] },
        story: { say: l[3], choices: [{ text: 'Thanks for having me.', act: 'end' }] } } };
    }
    Object.keys(REALM).forEach(function (area) { REALM[area].forEach(function (l, i) { add(area + (i + 1), l); }); });
    ANYWHERE.forEach(function (l, i) { add('any' + (i + 1), l); });
    COUNTRY.forEach(function (l, i) { add('country' + (i + 1), l); });
    EMPTY.forEach(function (l, i) { out['note' + (i + 1) + '-home'] = { speaker: 'A note on the side', role: 'Nobody is in', again: ['The note is where you left it. Still nobody in.'], nodes: { start: { say: l[1], choices: [{ text: 'Put it back.', act: 'end' }] } } }; });
    return out;
  }

  root.CampaignHomes = { WIDTH: WIDTH, doorAt: doorAt, terrace: terrace, PLANS: PLANS, home: home, parse: parse, trees: trees, households: households };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CampaignHomes;
})(typeof window !== 'undefined' ? window : globalThis);
