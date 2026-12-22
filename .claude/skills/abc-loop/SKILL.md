---
name: abc-loop
description: The owner's three-agent research → build → grade workflow. Agent A studies a topic from seed links and writes notes, Agent B cross-checks them and builds, Agent C grades out of 100, and the loop repeats until the score is above 95. Use when the user says "run the abc loop", "A/B/C workflow", "my sub agent workflow", "perform the same test on ...", or gives a topic plus links and asks for agents to study, build and grade it.
---

# A/B/C workflow: research, build, grade, repeat

Input: a **topic**, what to build, and usually about 5 **seed links**. A follow-up run may reuse an earlier run's principles
instead of new links. Everything is written to disk, so each round starts with more context and a cut-off loses little.

You (the main session) are the orchestrator: you write the brief, pass work along, commit, and keep the owner informed.
You do not do A's, B's or C's job.

## The loop

1. **Baseline.** Look at what exists today: read the code, and photograph every place or screen the work covers. Check that the
   capture tool uses the product's real code path before trusting its pictures.
2. **Brief.** Write `brief.md` (contents below).
3. **A researches** → `a-notes.md`, ending in "What will wow you" and "Teach B".
4. **B cross-checks, brainstorms and builds** → `b-research.md`, `design-brainstorm.md`, the build, `b-build.md`.
5. **C grades** the build independently → `c-grades.md`, with a score out of 100 and a fix list tagged [A] or [B].
6. **95 or below:** log the round, send C's list to **A** for more context, then **B** fixes, then **C** grades again.
   A goes first even when every fix is B's: new, targeted research is what lifts the next round.
7. **Above 95:** stop. Report the score history, what landed, C's optional fixes, and the open questions.

After 5 rounds without a pass, stop and report what is still missing.

## Workspace: `docs/abc-loop/<topic>/`

| File | Written by | Contents |
|---|---|---|
| `brief.md` | orchestrator | owner's words verbatim, deliverables, today's state, constraints, tools, pass bar, later owner decisions |
| `a-notes.md` | A | sources, findings, concepts, wow ideas, Teach B; one added section per round |
| `b-research.md` | B | where B's own searches agree with A, contradict A, or add something |
| `design-brainstorm.md` | B | ranked ideas, the pick and why, asset list, art prompts (design topics) |
| `b-build.md` | B | what was built and where, decisions, evidence, known gaps |
| `c-grades.md` | C | scores, evidence and fix list per round |
| `loop-log.md` | orchestrator | one row per round: score, verdict, what changes next |
| `shots/` | A, B | compressed before and after pictures from the same cameras |

## The brief

- The owner's request **word for word**, then what you take it to mean.
- What today's version looks like, with file and function names.
- Constraints: what must not break, performance budget, story or design questions that belong to the owner.
- **Inspiration, not imitation:** borrow principles. No names, characters, art, layouts or signature looks from the
  references, and no downloaded assets.
- When the owner adds or decides something mid-loop, append it verbatim with the date and what it settles, then message the agent
  that is working. It applies to every later round and to C's grade.

## Rubric (C)

| Area | Points |
|---|---|
| Faithful to the brief, the owner's decisions and A's notes | 25 |
| Correct: works when used, tests pass, nothing else broke | 25 |
| Wow: the standout ideas landed | 20 |
| Quality: polish at every size, code style, project rules | 15 |
| Research: 10-15 sources really read, claims cross-checked | 15 |

Evidence only. C neither inflates the score to end the loop nor holds it down to prolong it, and marks each fix as needed to pass
or optional. Limits of the environment (no real phone, say) are noted, not deducted.

## Running it

- **Agents:** `abc-a-researcher`, `abc-b-builder`, `abc-c-grader` in `.claude/agents/`. If those types are missing, use
  `general-purpose` with the matching file's text. On later rounds and new topics, resume the same agent with `SendMessage` so it
  keeps its context; if it is gone, start a new one and point it at the workspace.
- **One at a time.** Each step needs the one before it. An owner's addition goes to the running agent at once.
- **Big builds go in stages.** Have B finish, check and log one slice before the next, get one benchmark example right before
  copying it across, and hand back between stages.
- **Agents do not commit; you do**, at every hand-back, to the session's branch and draft PR. Commit a WIP checkpoint if a long
  stage is at risk.
- **Usage limits happen.** If an agent is cut off: check the working tree, read the unreviewed changes for anything suspicious,
  commit a checkpoint, restart any local server, and resume the agent with what was left.
- **Do not take reports on trust.** Look at the pictures yourself and pass on specific criticism. B breaks its own code on purpose
  to prove each new test can fail. Failures blamed on older code are compared with the starting commit. C checks any test B loosened.
- **Heavy rendering:** one job at a time, small subsets.
- **Do not merge main in while C is grading.** Do it afterwards, then retest.

## Talking to the owner

After each step, in plain words: what happened, the score, the main gaps, what comes next, and pictures when there are any. Say what is
not live and not tested. Put choices that are the owner's in a short list with a safe default, and keep working on the default.
