// Fast copy gate for the tutorials: no browser, no server.
//   node tests/arena-tutorial-copy-check.cjs
const { readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'src', 'main');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

const arena = read('resources/static/js/arena-tutorial.js');
const siege = read('resources/static/js/siege-tutorial.js');
const coach = read('resources/static/js/coach.js');
const engine = read('java/com/sieglings/service/GameService.java');
const failures = [];
const need = (ok, what) => { if (!ok) failures.push(what); };

// The Advanced match still exists, and the coach can chain and pause scripts.
need(arena.includes('buildAdvancedSteps'), 'missing advanced steps builder');
need(coach.includes('continueWith') && coach.includes('tut-alt') && coach.includes('onAlt'), 'coach lost its second-chapter button');
need(coach.includes('askToLeave') && coach.includes('resume'), 'closing the coach must ask, and be reversible');
// What the server deals into the tutorial match for these lessons.
for (const id of ['tutorial_ashen_ward', 'spell_fire_09', 'spell_earth_02', 'TUTORIAL_SCRIPTED_MULLIGAN_INDEX', 'ensureTutorialLessonOpeningHand']) need(engine.includes(id), 'engine lost ' + id);
// One name per thing: the words the cards and buttons use, not the old ones.
const copy = (src) => src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
for (const [name, src] of [['arena', copy(arena)], ['siege', copy(siege)]]) {
  for (const word of [/<b>Deception/, /<b>Strategy/, /bounty/i, /face-down/]) need(!word.test(src), `${name} copy still says ${word}`);
}

if (failures.length) { console.error('CHECK FAILED', failures); process.exit(1); }
console.log('tutorial copy checks passed');
