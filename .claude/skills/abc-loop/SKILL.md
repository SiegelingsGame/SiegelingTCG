---
name: abc-loop
description: The owner's three-agent research → build → grade workflow (Agent A studies a topic from seed links and writes context notes, Agent B re-researches those concepts, compares, and builds, Agent C grades against the notes and loops until the score is above 95). Use when the user says "run the A/B/C loop", "abc workflow", "my sub agent workflow", or gives a topic plus links and asks for agents to study, build and grade it.
---

# A/B/C sub-agent workflow (research → build → grade loop)

The owner's standing workflow. Inputs: a **topic** and **~5 seed links**.
Everything each agent learns or decides is written to disk, so every loop
starts with more context than the last one.

## Workspace

Create `docs/abc-loop/<topic-slug>/` and keep all artifacts there:

| File | Written by | Contents |
|---|---|---|
| `brief.md` | orchestrator | topic, seed links, what the user wants built, success bar (>95) |
| `a-notes.md` | A | sources, concepts, context, "what will wow the owner" |
| `b-research.md` | B | B's own search results compared to A's notes (agree / contradict / new) |
| `b-build.md` | B | what was built, where, decisions, how it was verified |
| `c-grades.md` | C | per-round rubric scores, total /100, gaps, concrete fix list |
| `loop-log.md` | orchestrator | one line per round: round N, score, verdict, what changes next |

## Roles (agent definitions in `.claude/agents/`)

- **abc-a-researcher** — studies the topic. Starts from the 5 seed links and
  **ramps up to 10–15 sources** (docs, examples, repos, talks, critiques).
  Writes `a-notes.md`: per source (link, one-line summary, key takeaways),
  then the concept map, the context needed to build it, varied note types
  (definitions, code snippets, diagrams-in-text, pitfalls, comparisons,
  open questions), and a **"What will wow you"** section with A's picks.
  Then writes a **"Teach B"** section: a self-contained lesson of everything
  learned, ordered so B can build from it.
- **abc-b-builder** — reads A's notes (especially "Teach B"), then **runs its
  own searches against those concepts** and records in `b-research.md` where
  they agree, contradict, or add something new. Then **builds it** (in this
  repo, following CLAUDE.md conventions: cache-busting, mobile-first, tests,
  progress.md entry) and logs it in `b-build.md`.
- **abc-c-grader** — reads `brief.md`, `a-notes.md`, `b-research.md`,
  `b-build.md`, and the actual build. Runs/inspects it (tests, headless
  Chromium at 390x844 + 1920x1080 for UI). Grades out of 100 against the
  rubric below and appends to `c-grades.md` with a numbered fix list that
  says which agent owns each fix (A = missing/wrong context, B = build gap).

## Rubric (C, out of 100)

| Area | Pts |
|---|---|
| Faithful to A's notes and the brief | 25 |
| Correctness / works when run (tests pass, no console errors) | 25 |
| "Wow" — delivers the standout ideas A flagged | 20 |
| Quality / polish (mobile + desktop, code style, repo conventions) | 15 |
| Research depth (10–15 solid sources, B's cross-check, contradictions resolved) | 15 |

## The loop

1. Orchestrator writes `brief.md` (topic, links, goal).
2. Spawn **A** → `a-notes.md` (incl. "What will wow you" + "Teach B").
3. Spawn **B** with A's notes → `b-research.md`, the build, `b-build.md`.
4. Spawn **C** → append round to `c-grades.md`; log to `loop-log.md`.
5. **If score ≤ 95**: send C's fix list back to **A** first — A goes back
   out with more context (new sources aimed at the gaps, deeper notes),
   appends a "Round N additions" section and updates "Teach B". Then **B**
   re-checks and rebuilds, then **C** re-grades. Repeat.
6. **If score > 95**: stop. Report the final score, the round history, and
   what A thought would wow the owner vs. what landed.

Safety valve: after 5 rounds without passing, stop and report the remaining
gaps instead of looping forever.

## Orchestration notes

- Use the `Agent` tool with `subagent_type` = `abc-a-researcher`,
  `abc-b-builder`, `abc-c-grader`. Prefer `SendMessage` to resume the same A/B/C
  on later rounds so they keep their context; pass the path of the notes files
  every time anyway (files are the source of truth, not chat).
- Run them sequentially — each step depends on the previous file.
- Relay to the user after each round: score, top gaps, what's changing.
- Commit the `docs/abc-loop/<topic>/` folder with the build so the notes persist.
