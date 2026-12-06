/*
 * Campaign dialogue trees: pure data plus a tiny state machine (no DOM, no network), so the same tables can be
 * exported to JSON for other clients. A tree is { speaker, nodes: { start: { say, choices } } }.
 * A choice is { text, next?, act?, if? }: `next` jumps to a node, `act` asks the page to do something
 * ('battle', 'shop', 'end'), `if` gates it on the context ('rallied', '!rallied', 'gold>=30').
 * Text may use {name} (speaker), {city}, {gold}. Context comes from the run: { rallied, gold }.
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
            { text: 'Farewell.', act: 'end' }
          ]
        },
        who: { say: lines.who, choices: [{ text: 'And your realm?', next: 'city' }, { text: 'Back.', next: 'start' }] },
        city: { say: lines.city, choices: [{ text: 'Back.', next: 'start' }] },
        earn: {
          say: 'Beat me with a squad of your own and the whole city will rally to the Charter. Bring three Siegelings you trust. ' + lines.earn,
          choices: [{ text: 'Challenge accepted!', act: 'battle' }, { text: 'Not yet.', next: 'start' }]
        },
        tips: { say: lines.tips, choices: [{ text: 'Thank you.', next: 'start' }] }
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
            { text: 'Heard any news?', next: 'news' },
            { text: 'I have {gold} gold. Is that enough?', next: 'gold', if: 'gold>=1' },
            { text: 'Just looking, thanks.', act: 'end' }
          ]
        },
        news: { say: news, choices: [{ text: 'Interesting.', next: 'start' }] },
        gold: { say: 'Every coin counts out in the wilds. Spend it where it helps your squad most.', choices: [{ text: 'Fair point.', next: 'start' }] }
      }
    };
  }

  var TREES = {
    pyla: knight('Lady Pyla', 'Emberfall', 'fire', 'fire', {
      hello: 'Lady Pyla grins. “Emberfall answers to fire, Squire. You walk like someone who wants a fight.”',
      who: '“Pyla. I keep the forges of Emberfall lit and its gate shut to anyone who has not earned it.”',
      city: '“Our streets glow all autumn. The foundry bells mark every hour, and nobody here goes hungry while the ovens burn.”',
      earn: '“Fire does not like cowards.”',
      tips: '“Fire burns bright against ice and wood, but water will put you out. Pack a spare.”'
    }),
    'ser-airek': knight('Ser Airek', 'Zephyr Reach', 'wind', 'wind', {
      hello: 'Ser Airek nods. “The winds of Zephyr Reach keep watch. State your business, traveller.”',
      who: '“Airek, sworn to the keep. I read the weather and the people who walk through it.”',
      city: '“Zephyr Reach stands on the high ridge. Every roof has a weathervane, and every child can tell a storm from a breeze.”',
      earn: '“Wind favours those who stay moving.”',
      tips: '“Quick Siegelings strike first. Put your fastest at the front and the gale does the rest.”'
    }),
    glacia: knight('Glacia', 'Frostveil', 'ice', 'ice', {
      hello: 'Glacia looks up from the frost. “A visitor. Mind the ice; it remembers every footstep.”',
      who: '“Glacia. I hold Frostveil and everything beneath its snow.”',
      city: '“Frostveil sleeps half the year and sings the other half. The lantern markets are worth the cold.”',
      earn: '“Patience is a weapon. Bring plenty.”',
      tips: '“Ice slows the over-eager. Keep a flame in your party for the frozen ones.”'
    }),
    tweeg: knight('Tweeg', 'Rootwild', 'earth', 'earth', {
      hello: 'Tweeg tips his goggles up with a grin. “Rootwild grows on those who dig in, Squire. Ready to test your roots?”',
      who: '“Tweeg, SiegeKnight of Rootwild. I look after the old groves, the moss walls and anyone brave enough to get muddy.”',
      city: '“Rootwild is all green lanes and stone-and-moss walls. Everything here grows slowly and holds on tight, just like our Siegelings.”',
      earn: '“Earth does not rush. Stand firm and you will do fine.”',
      tips: '“Earth Siegelings are tough and mend well. Keep a Wind one nearby, though; gales scatter the roots.”'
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

  var ROOM_KEEPERS = { provisions: 'mira', forge: 'smith-rowan', lodge: 'scout-iona' };

  function fits(cond, ctx) {
    if (!cond) return true;
    ctx = ctx || {};
    if (cond === 'rallied') return !!ctx.rallied;
    if (cond === '!rallied') return !ctx.rallied;
    var m = /^gold>=(\d+)$/.exec(cond);
    return m ? (ctx.gold || 0) >= Number(m[1]) : true;
  }

  function fill(text, tree, ctx) {
    return String(text).replace(/\{name\}/g, tree.speaker).replace(/\{city\}/g, tree.city || '').replace(/\{gold\}/g, String((ctx && ctx.gold) || 0));
  }

  /** Dialogue session: plain data, safe to serialise. */
  function start(treeId, ctx) {
    var tree = TREES[treeId] || TREES['town-talk'];
    return { tree: TREES[treeId] ? treeId : 'town-talk', node: 'start', ctx: ctx || {}, history: ['start'] };
  }

  /** What to show now: { speaker, role, text, choices: [{ i, text }] }. */
  function view(session) {
    var tree = TREES[session.tree], node = tree.nodes[session.node];
    var choices = [];
    (node.choices || []).forEach(function (c, i) { if (fits(c.if, session.ctx)) choices.push({ i: i, text: fill(c.text, tree, session.ctx) }); });
    return { speaker: tree.speaker, role: tree.role, text: fill(node.say, tree, session.ctx), choices: choices };
  }

  /** Picks a choice by its original index; returns { act } if it ends the talk or asks the page to act, else null. */
  function choose(session, i) {
    var node = TREES[session.tree].nodes[session.node], c = (node.choices || [])[i];
    if (!c || !fits(c.if, session.ctx)) return { act: 'end' };
    if (c.next && TREES[session.tree].nodes[c.next]) { session.node = c.next; session.history.push(c.next); }
    return c.act ? { act: c.act } : null;
  }

  var api = { trees: TREES, roomKeepers: ROOM_KEEPERS, start: start, view: view, choose: choose, fits: fits };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CampaignDialogue = api;
})(typeof window !== 'undefined' ? window : globalThis);
