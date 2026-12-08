# Agent guide (Codex, Cursor, Claude and others)

This repo's full agent memory is in [`CLAUDE.md`](CLAUDE.md). Read it first, whatever tool you are.
It covers what the game is, where files live, how to build and test, and the workflow rules
(cache-bust every changed asset, add a `progress.md` entry, mobile-first).

## The campaign story

[`docs/STORYBOARD.md`](docs/STORYBOARD.md) is the story's single source of truth: the acts, the beats,
the cast (Bob, the four SiegeKnights, the rival squires, the Outer and Elder Knights, Iternity, Cosmosis),
the status of each beat, open questions and a story dev log.

- Before story work (cutscenes, dialogue, quests, characters, bosses), find the beat it belongs to and build to it.
- After it ships, set that beat's status and add a row to the storyboard's Dev log (date, beat, PR, change).
- Don't settle an open question on your own. Ask the owner, then record the answer in the storyboard.
- Rival concept art is in `docs/story/rivals/`.

## Every change
- Add a dated `progress.md` entry (newest first) saying what changed and how it was checked.
- PRs: describe what changed, why, and how to check it.
