# Tutorial loop: Sundile and Cacty

Owner's request, word for word:

> 2 agent loop first agent Sundile reviews the tutorials and proposes updates based on gameplay misunderstandings. The second agent cacty tries to play using the tutorial and give feedback to Aloha who then updates, Goodbye should approach as a new player, I want feedback from both it should be a 95 out of 100
> Make aloha Sundile and goodbye cacty

So: **Sundile** reviews, proposes and updates. **Cacty** plays as a brand-new player and gives feedback. Both score.
The loop ends when **both** scores are 95 or more. After 5 rounds without that, stop and report what is missing.

## Scope
- **Arena tutorial** (`/play`, Tutorial): `js/arena-tutorial.js`, `js/knight-tutorial.js`, `js/coach.js`.
- **Siege tutorial** (`/siege?tutorial=1`): `js/siege-tutorial.js`.
- **Ways in**: the landing page's Play tray, including the Adventure "First steps" card (`index.html`, `js/landing.js`).
- Out: Dominion's guide, the legacy Keep tour, game rules and balance. A rules problem goes in the notes for the owner.
- Phone first (390x844), and nothing may break at 320x568, landscape 844x390 or 1920x1080.

## Rounds
1. Sundile audits the copy and steps against the engine and proposes updates (no edits). Cacty plays the current version.
2. Sundile makes the updates from both lists. A **new** Cacty, who has seen none of this, plays and scores. Sundile scores too.
3. Repeat from 2.

Each Cacty is a new agent, because one who has played before is no longer a new player. They may not read the code, this
folder or the test scripts; they only see the screen.

## Score (out of 100, per person, evidence only)
| Area | Points | Cacty asks | Sundile asks |
|---|---|---|---|
| Knew what to do | 25 | Did I always know the next tap? | Does every step have one clear, reachable action? |
| Understood why | 25 | Can I explain the rules after? (quiz below) | Is every claim true in the engine, and is each common misunderstanding covered? |
| Nothing broke | 20 | Stuck, covered, wrong ring? | Same, across sizes, with tests |
| Pace and wording | 15 | Too long, jargon, too much at once? | Same |
| Could play alone | 15 | Would I start a real match now? | Is what the first real match needs taught? |

Nobody rounds up to finish the loop or holds back to prolong it. Mark each fix **needed** or **optional**.

## Cacty's quiz (answered from play alone, then marked by Sundile against the engine)
Arena: how do you win and lose; what makes a link; where energy comes from; does placing a Siegeling use energy up; what
do spells and traps cost; how many can you place a turn; who acts first; what happens when a Siegeling falls; how to evolve;
what the Knight does.
Siege: how do you win a fight; what is AP; what an intent is; what each map stop does; what the Ultimate needs; what
happens after a fight; what ends a run.

## Files here
`sundile-review.md`, `cacty-rN.md`, `loop-log.md`.
