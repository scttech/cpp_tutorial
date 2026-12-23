# Authoring notes

## Lessons with several tasks: steps

A lesson that asks for several independent things (five functions, say) is cut into **steps**. The student works through
one step at a time: its text is shown under a row of step buttons, Run Tests reports on its tests first, and each step is
marked done when all of its tests pass. Steps can be opened in any order.

It stays **one lesson**: one id, one `starter/` and `solution/`, one hidden test file, one saved solution, and tiers
(works, robust, fast, clean) that are earned by the whole lesson. Steps only change how the lesson is presented and how
progress inside it is shown. `core.foundations.functions` is the model to copy.

Use steps when a lesson has about four or more independent tasks. A lesson whose tasks build on one another (a class that
grows method by method) or that has one task needs no steps.

### What to write

**1. `lesson.yaml`** lists the steps, in the order they are taught:

```yaml
steps:
  - { id: mean, title: "mean: const&", tests: "mean:" }
  - { id: median, title: "median: a sorted copy", tests: "median:" }
```

| Field | Meaning |
|---|---|
| `id` | kebab-case, unique in the lesson. Used for the marker in `lesson.md` and in saved progress, so do not rename it later. |
| `title` | The step button's label (keep it short: it sits in a row of buttons). |
| `tests` | A prefix. The step's tests are the hidden tests whose name starts with it. No prefix may be the start of another. |
| `files` | Optional. The files the editor shows on this step (see below). |

**2. `lesson.md`**: put `<!-- step: id -->` on a line of its own where each step's text begins, in the same order as
`lesson.yaml`. What comes before the first marker is the **introduction**, shown above the steps for every step. Under each
marker write the teaching for that step, then a `### Your task` with that step's table. Markers inside a code fence are
ignored. The lesson's tiny "how this works" paragraph belongs in the introduction.

**3. One file per task (`files`)**. When each task is its own function, give it its own file, so the student sees only
the code of the step they are on. Split `starter/` into one file per task, list them all under `files.editable` in
`lesson.yaml`, and give every step `files`:

```yaml
files:
  editable: [mean.cpp, median.cpp]
  readonly: [stats.hpp, main.cpp]   # shared declarations and a demo main()
steps:
  - { id: mean, title: "mean: const&", tests: "mean:", files: [mean.cpp, stats.hpp] }
  - { id: median, title: "median: a sorted copy", tests: "median:", files: [median.cpp] }
```

A step's files are the only tabs in the editor; **Whole lesson** shows all of them. Hidden files are still part of the
project and still compiled, so the starter must compile with every step unfinished: give each function a placeholder
body, and keep `main.cpp` calling only what exists. The checker makes sure that every file named exists in `starter/`, that
every step has an editable file, and that no editable file is left out of all steps. `solution/` and `mutants.json`
(`"file": "median.cpp"` on an edit) use the same file names. A saved project restores only the editable files.

**4. `tests/test.cpp`**: start each test name with its step's prefix: `ZTH_TEST("robust", "median: a single element is that element")`.
Inside a step the student sees the name without the prefix. A test that checks two functions must be split, so that every
test belongs to exactly one step. Tests with no matching prefix (for example a `fast` or `clean` check of the whole
program) are allowed; they are shown under "Checks for the whole lesson".

**5. `hints.yaml`**: the hint ladder is for the whole lesson. Say "this step" instead of "this function" where it helps.

### What the page does

- Run Tests still runs **every** test, so tiers, completion, badges and the saved solution work exactly as before. Only
  the display leads with the step on show.
- A step is *done* when all of its tests passed in one run (a run that did not compile, or hit the time limit, proves
  nothing). Done steps are remembered, like earned tiers: breaking a step later does not undo it.
- A visit opens on the first step not done yet.
- The starter has every function as a placeholder that compiles, so a step the student has not reached yet never breaks the
  build. Make each placeholder return something harmless (the starter must still fail its tests).

### Checks

- `npm run steps` (in `tools/validate-content`; also in CI) checks, without Docker, that the markers, the step list and the
  test-name prefixes agree, that every step has tests, and that every step has at least one `works` test.
- `npm run validate` still checks that the solution passes everything and that every mutant is caught.
- `node steps.mjs` in `tools/e2e` drives the real page on the pilot lesson.

A mutant should be caught by at least one test, and ideally by a test of the step where the mistake was made.
