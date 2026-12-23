// ════════════════════════════════════════════════════════════════
// STEP 1 (hardened) — the branching player, robust to real generator output.
//
//   A. validateStory CATCHES planted-broken graphs (dangling next, missing
//      start, loop trap with no reachable ending) and the player DEGRADES
//      gracefully (a clear fallback, never a crash, never a kid in a wall).
//   B. The player plays ALL THREE real generated stories (1812, reconstruction,
//      suffrage) to BOTH endings — the "works on the generator's output" check,
//      not "works on one happy story" — and the two paths in each reach DIFFERENT
//      endings with DIFFERENT choice-histories (the graph-native payoff).
//
// Run with:  npm run test:branching-player
// ════════════════════════════════════════════════════════════════
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, act } from "@testing-library/react";
import BranchingPlayer, { recordedAttemptScore, finalRecordedScore, canPlayStory, COWBOY_DISPLAY_NAME } from "./BranchingPlayer";
import suffrage from "../generator/branching-narrative-suffrage.json";
import reconstruction from "../generator/branching-narrative-reconstruction.json";
import war1812 from "../generator/branching-narrative-1812.json";
import commitmentFixture from "../fixtures/branching-commitment.json";
import {
  validateStory,
  passageMap,
  tallyCommitmentLean,
  type BranchingStory,
  type PlayResult,
  type StoryValidation,
} from "../generator/branchingStory";

const commitmentStory = commitmentFixture as BranchingStory;

function cloneStory(story: BranchingStory): BranchingStory {
  return JSON.parse(JSON.stringify(story)) as BranchingStory;
}

const REAL_STORIES: Record<string, BranchingStory> = {
  "1812": war1812 as BranchingStory,
  reconstruction: reconstruction as BranchingStory,
  suffrage: suffrage as BranchingStory,
};

function shortestPathTo(story: BranchingStory, byId: Map<string, any>, endId: string): string[] {
  const seen = new Set([story.start]);
  const queue: string[][] = [[story.start]];
  while (queue.length) {
    const path = queue.shift()!;
    const id = path[path.length - 1];
    if (id === endId) return path;
    for (const c of byId.get(id)?.choices ?? []) {
      if (!seen.has(c.next)) { seen.add(c.next); queue.push([...path, c.next]); }
    }
  }
  throw new Error(`no path to "${endId}"`);
}

function play(story: BranchingStory, byId: Map<string, any>, path: string[]): { result: PlayResult | null; domShowsEnding: boolean } {
  let result: PlayResult | null = null;
  const { container, getAllByRole, unmount } = render(<BranchingPlayer story={story} onEnd={(r) => { result = r; }} />);
  for (let k = 0; k < path.length - 1; k++) {
    const cur = byId.get(path[k])!;
    const choice = cur.choices!.find((c: any) => c.next === path[k + 1])!;
    // Choice buttons render a decorative per-theme marker glyph BEFORE the
    // choice text, so match on the text suffix (anchored — no substring
    // collisions) rather than exact equality.
    const btn = getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith(choice.text.trim()));
    if (!btn) throw new Error(`no choice button "${choice.text}" at "${path[k]}"`);
    fireEvent.click(btn);
    // The player advances after a ~200ms "page turn" setTimeout; flush it so
    // the next passage (and, on the last step, the onEnd effect) is in the DOM.
    act(() => { vi.advanceTimersByTime(250); });
  }
  const endText = byId.get(path[path.length - 1])!.text.slice(0, 40);
  const domShowsEnding = (container.textContent ?? "").includes(endText);
  unmount();
  return { result, domShowsEnding };
}

// ── A. Planted-broken graphs: validator catches, player degrades ──
describe("branching player — robust to broken generator output", () => {
  const dangling: BranchingStory = {
    title: "Dangling", protagonist: "x", start: "p1",
    passages: [
      { id: "p1", text: "Go.", choices: [{ text: "onward", next: "ghost" }] }, // → nonexistent
      { id: "end", text: "Done.", ending: true },
    ],
  };
  const noStart: BranchingStory = {
    title: "No start", protagonist: "x", start: "nope",
    passages: [{ id: "p1", text: "Only.", ending: true }],
  };
  const loopTrap: BranchingStory = {
    title: "Trap", protagonist: "x", start: "a",
    passages: [
      { id: "a", text: "A.", choices: [{ text: "to b", next: "b" }] },
      { id: "b", text: "B.", choices: [{ text: "to a", next: "a" }] }, // a↔b forever
      { id: "end", text: "Unreachable end.", ending: true },
    ],
  };
  const benignUnreachable: BranchingStory = {
    ...commitmentStory,
    passages: [
      ...commitmentStory.passages,
      { id: "stray", text: "Nobody reaches me.", choices: [
        { text: "wander", next: "resolve" },
        { text: "wait", next: "resolve" },
      ] },
    ],
  };

  it("CATCHES a dangling choice.next", () => {
    const v = validateStory(dangling);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "dangling-next")).toBe(true);
  });

  it("CATCHES a start id that isn't a passage", () => {
    const v = validateStory(noStart);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "no-start")).toBe(true);
  });

  it("CATCHES a loop trap (reachable, no ending reachable)", () => {
    const v = validateStory(loopTrap);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "trap-no-ending")).toBe(true);
  });

  it("WARNS on an unreachable passage but stays playable", () => {
    const v = validateStory(benignUnreachable);
    expect(v.playable).toBe(true);
    expect(v.findings.some((f) => f.code === "unreachable" && f.level === "warn")).toBe(true);
  });

  it("the PLAYER degrades gracefully on each broken story (no crash, no wall)", () => {
    for (const broken of [dangling, noStart, loopTrap]) {
      let unplayable: StoryValidation | null = null;
      const { container, queryAllByRole, unmount } = render(
        <BranchingPlayer story={broken} onUnplayable={(v) => { unplayable = v; }} />,
      );
      // Fallback shown, NOT the broken graph, and no choice buttons to wall into.
      expect(container.textContent).toContain("isn’t ready to play");
      expect(queryAllByRole("button").length).toBe(0);
      expect(unplayable, "onUnplayable fired with the findings").not.toBeNull();
      unmount();
      cleanup();
    }
  });
});

// ── THE COWBOY — companion reaction to the SPECIFIC pick, on the next passage ──
describe("branching player — the cowboy companion voice", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  const story: BranchingStory = {
    title: "Cowboy", protagonist: "x", start: "p1",
    passages: [
      { id: "p1", text: "Tetzel preaches in the square.", choices: [
        { text: "confront him", next: "p2", cowboy: "Yellin' at one friar. Hundred more behind him." },
        { text: "walk away", next: "p2", cowboy: "Kept your head down. Most do." },
      ] },
      { id: "p2", text: "The square empties.", choices: [
        { text: "go home", next: "end", cowboy: "Home's still there. That's somethin'." },
      ] },
      { id: "end", text: "It is over.", ending: true, endingState: "indifferent", cowboyOutro: "Passed through without it stickin'. Well — hear that hum? Somewhere else needs walkin'." },
    ],
  };

  it("shows HIS reaction to the pick made (never the other option's), endings included", () => {
    const { container, getAllByRole } = render(<BranchingPlayer story={story} />);
    // Silent until the first pick — no companion box on the opening passage.
    expect(container.textContent).not.toContain(COWBOY_DISPLAY_NAME);

    const confront = getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith("confront him"))!;
    fireEvent.click(confront);
    act(() => { vi.advanceTimersByTime(250); });
    expect(container.textContent).toContain(COWBOY_DISPLAY_NAME);
    expect(container.textContent).toContain("Yellin' at one friar");
    expect(container.textContent).not.toContain("Kept your head down"); // the road not taken stays silent

    // The final pick's line still lands on the ENDING passage — and the OUTRO
    // (his closing word + portal hint) shows there too, but nowhere earlier.
    expect(container.textContent).not.toContain("Somewhere else needs walkin'");
    const home = getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith("go home"))!;
    fireEvent.click(home);
    act(() => { vi.advanceTimersByTime(250); });
    expect(container.textContent).toContain("Home's still there");
    expect(container.textContent).toContain("It is over.");
    expect(container.textContent).toContain("Somewhere else needs walkin'");
  });

  it("legacy stories without cowboy lines keep the old consequence hint (no empty companion box)", () => {
    const legacy: BranchingStory = {
      title: "Legacy", protagonist: "x", start: "p1",
      passages: [
        { id: "p1", text: "Start.", choices: [{ text: "onward", next: "mid" }] },
        { id: "mid", text: "Middle.", choices: [{ text: "finish", next: "end" }] },
        { id: "end", text: "Done.", ending: true, endingState: "triumphant" },
      ],
    };
    const { container, getAllByRole } = render(<BranchingPlayer story={legacy} />);
    const btn = getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith("onward"))!;
    fireEvent.click(btn);
    act(() => { vi.advanceTimersByTime(250); });
    expect(container.textContent).not.toContain(COWBOY_DISPLAY_NAME);
    expect(container.textContent).toContain("Because you chose this...");
  });
});

// ── FIGURE QUESTION — shown, but it does not gate the story choices ──
describe("branching player — a figure question does not gate the story", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  const gateStory: BranchingStory = {
    title: "Gate", protagonist: "x", start: "q1",
    passages: [
      {
        id: "q1", text: "The general turns to you.",
        question: { question: "Who commands here?", choices: ["Meade", "Lee", "Grant", "Davis"], correctIndex: 0, explanation: "Meade commanded." },
        choices: [{ text: "step forward", next: "end" }],
      },
      { id: "end", text: "It is done.", ending: true, endingState: "triumphant" },
    ],
  };

  it("an unanswered question still renders the story choices", () => {
    const { container, getAllByRole } = render(<BranchingPlayer story={gateStory} />);
    expect(container.textContent).toContain("Who commands here?");
    expect(container.textContent).not.toContain("Answer the question above to continue");

    const choiceBtn = getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith("step forward")) as HTMLButtonElement;
    expect(choiceBtn.disabled).toBe(false);
    fireEvent.click(choiceBtn);
    act(() => { vi.advanceTimersByTime(300); });
    expect(container.textContent).toContain("It is done.");
  });
});

// ── FINAL QUIZ — 2 attempts max, retake capped at 90, best-of recorded ──
// This project's happy-dom pin has NO window.localStorage (the component
// degrades gracefully without it); install a real in-memory Storage so the
// persistence behavior is exercised rather than silently skipped.
function installMemoryStorage(): void {
  if (window.localStorage) { window.localStorage.clear(); return; }
  const store = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
    },
  });
}

describe("branching player — final quiz attempt rules", () => {
  beforeEach(() => { vi.useFakeTimers(); installMemoryStorage(); });
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  it("best-of with the attempt-2 cap matches the spec examples", () => {
    // attempt1=80, attempt2=95→capped 90 → final 90
    expect(finalRecordedScore([80, recordedAttemptScore(2, 95)])).toBe(90);
    // attempt1=80, attempt2=60 → final 80
    expect(finalRecordedScore([80, recordedAttemptScore(2, 60)])).toBe(80);
    // attempt1=100 → final 100 (attempt 1 is never capped)
    expect(finalRecordedScore([recordedAttemptScore(1, 100)])).toBe(100);
    expect(recordedAttemptScore(1, 95)).toBe(95);
  });

  function quizStory(title: string): BranchingStory {
    return {
      title, protagonist: "x", start: "p1",
      passages: [
        { id: "p1", text: "Start here.", choices: [{ text: "finish", next: "end" }] },
        { id: "end", text: "The end.", ending: true, endingState: "triumphant" },
      ],
      finalQuiz: {
        title: "Final Check",
        instructions: "Answer the question.",
        questions: [
          { question: "Q one?", choices: ["Correcto", "Wrongo", "Nope", "Nah"], correctIndex: 0, explanation: "It is Correcto." },
        ],
      },
    };
  }

  function playToQuiz(utils: ReturnType<typeof render>) {
    const btn = utils.getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith("finish"))!;
    fireEvent.click(btn);
    act(() => { vi.advanceTimersByTime(300); });
  }
  function answerAndSubmit(utils: ReturnType<typeof render>, answerText: string) {
    const opt = utils.getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith(answerText))!;
    fireEvent.click(opt);
    const submit = utils.getAllByRole("button").find((b) => (b.textContent ?? "").includes("Submit Final Answers"))!;
    fireEvent.click(submit);
    act(() => { vi.advanceTimersByTime(400); });
  }

  it("caps the retake at 90, locks after 2 attempts, and shows the best score", () => {
    const utils = render(<BranchingPlayer story={quizStory("Cap Lock")} />);
    playToQuiz(utils);
    expect(utils.container.textContent).toContain("Attempt 1 of 2");

    // Attempt 1: wrong → 0%. A retake is offered (one only).
    answerAndSubmit(utils, "Wrongo");
    expect(utils.container.textContent).toContain("Attempt 1 of 2");
    expect(utils.container.textContent).toContain("0%");
    const retake = utils.getAllByRole("button").find((b) => (b.textContent ?? "").includes("Retake the Final Quiz"))!;
    expect(retake).toBeTruthy();

    // Attempt 2: perfect raw score → RECORDED as 90 (capped), quiz locks.
    fireEvent.click(retake);
    expect(utils.container.textContent).toContain("Attempt 2 of 2");
    expect(utils.container.textContent).toContain("Final attempt");
    answerAndSubmit(utils, "Correcto");
    expect(utils.container.textContent).toContain("90%");
    expect(utils.container.textContent).toContain("retake capped at 90%");
    expect(utils.container.textContent).toContain("Final recorded score: 90%");

    // A 3rd attempt is impossible: no retake button, lock notice shown.
    expect(utils.getAllByRole("button").some((b) => (b.textContent ?? "").includes("Retake the Final Quiz"))).toBe(false);
    expect(utils.container.textContent?.toLowerCase()).toContain("no attempts remaining");
  });

  it("a 90+ first attempt is NOT capped and gets no retake", () => {
    const utils = render(<BranchingPlayer story={quizStory("First Try")} />);
    playToQuiz(utils);
    answerAndSubmit(utils, "Correcto");
    expect(utils.container.textContent).toContain("100%");
    expect(utils.container.textContent).toContain("Final recorded score: 100%");
    expect(utils.getAllByRole("button").some((b) => (b.textContent ?? "").includes("Retake the Final Quiz"))).toBe(false);
  });

  it("the lock PERSISTS across a remount — a replay cannot grant attempt 3", () => {
    const first = render(<BranchingPlayer story={quizStory("Persist")} />);
    playToQuiz(first);
    answerAndSubmit(first, "Wrongo");
    fireEvent.click(first.getAllByRole("button").find((b) => (b.textContent ?? "").includes("Retake the Final Quiz"))!);
    answerAndSubmit(first, "Wrongo");
    expect(first.container.textContent?.toLowerCase()).toContain("no attempts remaining");
    first.unmount();
    cleanup();

    // Fresh mount, replay to the ending: the quiz is locked, no form, best shown.
    const second = render(<BranchingPlayer story={quizStory("Persist")} />);
    playToQuiz(second);
    expect(second.container.textContent).toContain("Quiz Locked");
    expect(second.container.textContent).toContain("final recorded score");
    expect(second.getAllByRole("button").some((b) => (b.textContent ?? "").includes("Submit Final Answers"))).toBe(false);
  });
});

// ── B. Every real generated story plays clean to BOTH endings ──
describe("branching player — plays all three real generated stories", () => {
  // play() drives the player through its 200ms page-turn setTimeout; fake
  // timers let us flush each transition synchronously between clicks.
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  for (const [name, story] of Object.entries(REAL_STORIES)) {
    it(`${name}: still plays to BOTH endings (legacy cartridge, new-graph rules do not block it)`, () => {
      const v = validateStory(story);
      expect(canPlayStory(story, v), `${name} should still play; findings: ${JSON.stringify(v.findings)}`).toBe(true);
      expect(v.findings.some((f) => f.level === "error" && (f.code === "dangling-next" || f.code === "trap-no-ending" || f.code === "no-start"))).toBe(false);

      const byId = passageMap(story);
      const endings = story.passages.filter((p) => p.ending).map((p) => p.id);
      expect(endings.length).toBe(2);
      const [endA, endB] = endings;

      const A = play(story, byId, shortestPathTo(story, byId, endA));
      cleanup();
      const B = play(story, byId, shortestPathTo(story, byId, endB));

      expect(A.domShowsEnding && B.domShowsEnding, `${name}: both endings render in the DOM`).toBe(true);
      expect(A.result?.endingId).toBe(endA);
      expect(B.result?.endingId).toBe(endB);
      expect(A.result?.endingId).not.toBe(B.result?.endingId);
      expect(JSON.stringify(A.result?.history)).not.toEqual(JSON.stringify(B.result?.history));
      // every recorded step lands on a real passage; the last lands on the ending
      for (const s of A.result!.history) expect(byId.has(s.next)).toBe(true);
      const lastA = A.result!.history[A.result!.history.length - 1];
      expect(lastA.next).toBe(endA);
      cleanup();
    });
  }
});

// ── Commitment graph: real forks, tally, echoes, ungated questions ──
describe("branching story — commitment graph", () => {
  it("sibling commitment choices that share next fail validation", () => {
    const story = cloneStory(commitmentStory);
    const gate = story.passages.find((p) => p.id === "gate")!;
    gate.choices![1].next = gate.choices![0].next;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "commitment" && /share next/.test(f.message))).toBe(true);
  });

  it("a branch that steps into its sibling's opening passage fails validation", () => {
    const story = cloneStory(commitmentStory);
    const b1 = story.passages.find((p) => p.id === "b1")!;
    for (const c of b1.choices ?? []) c.next = "a1";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge" && /a1/.test(f.message))).toBe(true);
  });

  it("branches that rejoin after their one different decision pass", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(v.findings.filter((f) => f.level === "error")).toEqual([]);
  });

  it("a non-ending passage with one choice fails validation", () => {
    const story = cloneStory(commitmentStory);
    const a1 = story.passages.find((p) => p.id === "a1")!;
    a1.choices = [a1.choices![0]];
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "choice-count" && f.message.includes("a1"))).toBe(true);
  });

  it("two broken and a later triumphant resolves to triumphant", () => {
    expect(tallyCommitmentLean(["broken", "broken", "triumphant"])).toBe("triumphant");
  });

  it("a tie with no later winner resolves to indifferent", () => {
    expect(tallyCommitmentLean([])).toBe("indifferent");
    expect(tallyCommitmentLean(["broken", "triumphant"])).toBe("triumphant");
  });

  it("a story whose only timed key has both timings passes", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    const letter = commitmentStory.passages.find((p) => p.id === "mid")!.choices!.map((c) => c.commitment?.timing);
    expect(letter).toContain("made-it");
    expect(letter).toContain("missed-it");
  });

  it("a timed key missing missed-it fails validation", () => {
    const story = cloneStory(commitmentStory);
    const mid = story.passages.find((p) => p.id === "mid")!;
    mid.choices!.find((c) => c.commitment?.timing === "missed-it")!.commitment!.timing = "made-it";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "timing" && /missed-it/.test(f.message))).toBe(true);
  });

  it("two different keys both using timing fail validation", () => {
    const story = cloneStory(commitmentStory);
    const gate = story.passages.find((p) => p.id === "gate")!;
    gate.choices![0].commitment!.timing = "made-it";
    gate.choices![1].commitment!.timing = "missed-it";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "timing" && /found 2/.test(f.message))).toBe(true);
  });

  it("a non-fuse commitment that sets timing fails validation", () => {
    const story = cloneStory(commitmentStory);
    const gate = story.passages.find((p) => p.id === "gate")!;
    gate.choices![0].commitment!.timing = "made-it";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "timing" && /must not set timing/.test(f.message))).toBe(true);
  });

  it("1812 still validates", () => {
    const story = REAL_STORIES["1812"];
    const v = validateStory(story);
    expect(v.findings.some((f) => f.code === "timing")).toBe(false);
    expect(v.findings.some((f) => f.code === "heed")).toBe(false);
    expect(v.findings.some((f) => f.code === "item")).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint")).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options")).toBe(false);
    expect(v.findings.some((f) => f.code === "texture")).toBe(false);
    expect(v.findings.some((f) => f.code === "length")).toBe(false);
    expect(v.findings.some((f) => f.code === "meters")).toBe(false);
    expect(canPlayStory(story, v)).toBe(true);
  });

  it("a story with one item, one take, one requiresItem, and a no-take path passes", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(commitmentStory.item).toEqual({ id: "pass", name: "pass" });
    const choices = commitmentStory.passages.flatMap((p) => p.choices ?? []);
    expect(choices.filter((c) => c.itemAction === "take")).toHaveLength(1);
    expect(choices.filter((c) => c.requiresItem === true)).toHaveLength(1);
  });

  it("requiresItem with no item fails validation", () => {
    const story = cloneStory(commitmentStory);
    delete story.item;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "item" && /no item/.test(f.message))).toBe(true);
  });

  it("a passage whose every choice requires the item fails validation", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    for (const c of climax.choices ?? []) c.requiresItem = true;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "item" && /every choice requires the item/.test(f.message))).toBe(true);
  });

  it("a requiresItem with no take anywhere fails validation", () => {
    const story = cloneStory(commitmentStory);
    for (const p of story.passages) {
      for (const c of p.choices ?? []) delete c.itemAction;
    }
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "item" && /take/.test(f.message))).toBe(true);
  });

  it("a story with one texWarning and both heed values passes", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    const warnings = commitmentStory.passages.filter((p) => p.texWarning?.trim());
    expect(warnings.map((p) => p.id)).toEqual(["climax"]);
    const heeds = commitmentStory.passages.find((p) => p.id === "climax")!.choices!.map((c) => c.commitment?.heed);
    expect(heeds).toContain("took");
    expect(heeds).toContain("ignored");
  });

  it("two warnings fail validation", () => {
    const story = cloneStory(commitmentStory);
    story.passages.find((p) => p.id === "mid")!.texWarning = "Don't stand in the door. We can hear it from the lane.";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "heed" && /texWarning/.test(f.message) && /found 2/.test(f.message))).toBe(true);
  });

  it("a heed key that is also the timing key fails validation", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    for (const c of climax.choices ?? []) delete c.commitment!.heed;
    const mid = story.passages.find((p) => p.id === "mid")!;
    mid.choices![0].commitment!.heed = "took";
    mid.choices![1].commitment!.heed = "ignored";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "heed" && /timing/.test(f.message))).toBe(true);
  });

  it("a heed key missing ignored fails validation", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    climax.choices!.find((c) => c.commitment?.heed === "ignored")!.commitment!.heed = "took";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "heed" && /ignored/.test(f.message))).toBe(true);
  });

  it("a story that hits every blueprint slot in order passes", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(v.findings.filter((f) => f.level === "error")).toEqual([]);
  });

  it("texWarning on a dedicated passage immediately before climax also passes", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    const warningText = climax.texWarning!;
    delete climax.texWarning;
    for (const id of ["c1", "d1"]) {
      for (const c of story.passages.find((p) => p.id === id)!.choices ?? []) c.next = "pre-climax";
    }
    story.passages.splice(
      story.passages.findIndex((p) => p.id === "climax"),
      0,
      {
        id: "pre-climax",
        text: "Crowds gather at the mouth of the square.",
        texWarning: warningText,
        choices: [
          { text: "Step onto the stones", next: "climax", cowboy: "Here it comes. Keep your eyes up." },
          { text: "Follow the wall in", next: "climax", cowboy: "Wall leads right into it. Here we go." },
        ],
      },
    );
    const v = validateStory(story);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(v.findings.filter((f) => f.level === "error")).toEqual([]);
  });

  it("fuse before the early commitment fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    const gate = story.passages.find((p) => p.id === "gate")!;
    const mid = story.passages.find((p) => p.id === "mid")!;
    gate.choices![0].commitment!.timing = "missed-it";
    gate.choices![1].commitment!.timing = "made-it";
    delete mid.choices![0].commitment!.timing;
    delete mid.choices![1].commitment!.timing;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /fuse/i.test(f.message))).toBe(true);
  });

  it("companion missing before the early commitment fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    delete story.passages.find((p) => p.id === "start")!.companion;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /companion/i.test(f.message))).toBe(true);
  });

  it("texWarning after the climax fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    const after = story.passages.find((p) => p.id === "e1")!;
    after.texWarning = climax.texWarning;
    delete climax.texWarning;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /texWarning.*after/i.test(f.message))).toBe(true);
  });

  it("texWarning earlier than the climax fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    const earlier = story.passages.find((p) => p.id === "spine")!;
    earlier.texWarning = climax.texWarning;
    delete climax.texWarning;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /texWarning.*not earlier/i.test(f.message))).toBe(true);
  });

  it("missing item fails blueprint validation even without requiresItem", () => {
    const story = cloneStory(commitmentStory);
    delete story.item;
    const climax = story.passages.find((p) => p.id === "climax")!;
    climax.choices = climax.choices!.filter((c) => c.requiresItem !== true);
    for (const c of climax.choices) delete c.requiresItem;
    for (const p of story.passages) {
      for (const c of p.choices ?? []) delete c.itemAction;
    }
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /item/i.test(f.message))).toBe(true);
  });

  it("item take only after the fuse fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    delete story.passages.find((p) => p.id === "spine")!.choices![1].itemAction;
    story.passages.find((p) => p.id === "c1")!.choices![0].itemAction = "take";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /before the fuse/i.test(f.message))).toBe(true);
  });

  it("missing resolveEnding fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    const resolve = story.passages.find((p) => p.id === "resolve")!;
    delete resolve.resolveEnding;
    resolve.ending = true;
    resolve.endingState = "indifferent";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /resolveEnding/.test(f.message))).toBe(true);
  });

  it("a commitment branch that cannot reach resolveEnding fails blueprint validation", () => {
    const story = cloneStory(commitmentStory);
    const g1 = story.passages.find((p) => p.id === "g1")!;
    for (const c of g1.choices ?? []) c.next = "end-indifferent";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "blueprint" && /cannot reach resolveEnding/.test(f.message))).toBe(true);
  });

  it("a story where each split's next choice point has a unique option passes", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(v.findings.some((f) => f.code === "diverge-options")).toBe(false);
  });

  it("a fuse whose two branches offer the same three button texts fails", () => {
    const story = cloneStory(commitmentStory);
    const c1 = story.passages.find((p) => p.id === "c1")!;
    const d1 = story.passages.find((p) => p.id === "d1")!;
    c1.choices = [
      { text: "Keep walking", next: "climax", cowboy: "On we go. Same boards under us." },
      { text: "Take the side street", next: "climax", cowboy: "Side street it is. Quiet enough." },
      { text: "Wait by the post", next: "climax", cowboy: "Post holds steady. So do we." },
    ];
    d1.choices = [
      { text: "Keep walking", next: "climax", cowboy: "On we go. Same dock under us." },
      { text: "Take the side street", next: "climax", cowboy: "Side street it is. Quiet enough." },
      { text: "Wait by the post", next: "climax", cowboy: "Post holds steady. So do we." },
    ];
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options" && /fuse/i.test(f.message))).toBe(true);
  });

  it("an item split whose empty path only loses a button and gains nothing fails", () => {
    const story = cloneStory(commitmentStory);
    const climax = story.passages.find((p) => p.id === "climax")!;
    delete climax.choices!.find((c) => c.text === "Stand at the edge")!.requiresItem;
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options" && /item/i.test(f.message))).toBe(true);
  });

  it("an early commitment whose two branches offer identical button texts fails", () => {
    const story = cloneStory(commitmentStory);
    const a1 = story.passages.find((p) => p.id === "a1")!;
    const b1 = story.passages.find((p) => p.id === "b1")!;
    b1.choices = a1.choices!.map((c) => ({ ...c, next: "spine" }));
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options" && /early/i.test(f.message))).toBe(true);
  });

  it("a climax commitment whose took and ignored branches offer identical button texts fails", () => {
    const story = cloneStory(commitmentStory);
    const e1 = story.passages.find((p) => p.id === "e1")!;
    const f1 = story.passages.find((p) => p.id === "f1")!;
    f1.choices = e1.choices!.map((c) => ({ ...c, next: "resolve" }));
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options" && /climax/i.test(f.message))).toBe(true);
  });

  it("a split whose two branch passages share the same first sentence fails", () => {
    const story = cloneStory(commitmentStory);
    story.passages.find((p) => p.id === "a1")!.text = "The lane ahead is quiet. Mara stayed behind the shut gate.";
    story.passages.find((p) => p.id === "b1")!.text = "The lane ahead is quiet. Mara walks beside you with the lamp.";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options" && /first sentence/i.test(f.message))).toBe(true);
  });

  it("an item take-or-not split that shares next or first sentence fails", () => {
    const story = cloneStory(commitmentStory);
    const spine = story.passages.find((p) => p.id === "spine")!;
    spine.choices![0].next = "took-pass";
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "diverge-options" && /item-take/i.test(f.message))).toBe(true);
  });

  it("a texture choice whose target is not reachable from its sibling within one hop fails", () => {
    const story = cloneStory(commitmentStory);
    const start = story.passages.find((p) => p.id === "start")!;
    start.choices![0].next = "detour-a";
    start.choices![1].next = "detour-b";
    story.passages.splice(1, 0,
      {
        id: "detour-a",
        text: "You rattle the cold iron latch.",
        choices: [
          { text: "Push harder", next: "gate", cowboy: "Still stuck. Let's look closer." },
          { text: "Step back", next: "gate", cowboy: "Iron holds. Let's check the gap." },
        ],
      },
      {
        id: "detour-b",
        text: "You peer between the iron bars.",
        choices: [
          { text: "Squint up the road", next: "gate", cowboy: "Watch is moving. Here's our shot." },
          { text: "Check the latch", next: "gate", cowboy: "Latch is loose. Let's try it." },
        ],
      },
    );
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "texture")).toBe(true);
  });

  it("a 20-passage blueprint story passes", () => {
    const story = cloneStory(commitmentStory);
    // commitmentStory is 18 passages; insert two spine encounters before mid -> 20 passages.
    for (const id of ["left-pass", "took-pass"]) {
      for (const c of story.passages.find((p) => p.id === id)!.choices ?? []) c.next = "spine-2";
    }
    story.passages.splice(
      story.passages.findIndex((p) => p.id === "mid"),
      0,
      {
        id: "spine-2",
        text: "Watchmen march past the market pump with lanterns.",
        choices: [
          { text: "Duck behind the pump", next: "spine-3", cowboy: "Lanterns swing past. We stay out of sight." },
          { text: "Wait under the awning", next: "spine-3", cowboy: "Boots echo off. Road's clear ahead." },
        ],
      },
      {
        id: "spine-3",
        text: "The river bell rings once from the ferry shed.",
        choices: [
          { text: "Run for the shed", next: "mid", cowboy: "Bell means the rope's coming off. Move." },
          { text: "Cut across the wharf", next: "mid", cowboy: "Boards are slick. Shed's right there." },
        ],
      },
    );
    expect(story.passages).toHaveLength(20);
    const v = validateStory(story);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(v.findings.filter((f) => f.level === "error")).toEqual([]);
  });

  it("a 30-passage story with commitments fails", () => {
    const story = cloneStory(commitmentStory);
    for (const id of ["left-pass", "took-pass"]) {
      for (const c of story.passages.find((p) => p.id === id)!.choices ?? []) c.next = "pad-1";
    }
    const extra = 30 - story.passages.length;
    for (let k = 1; k <= extra; k++) {
      const nextId = k < extra ? `pad-${k + 1}` : "mid";
      story.passages.push({
        id: `pad-${k}`,
        text: `Padding passage ${k}.`,
        choices: [
          { text: `Step ${k} left`, next: nextId, cowboy: "Still walkin'. Nothing new here." },
          { text: `Step ${k} right`, next: nextId, cowboy: "Same road. Just longer." },
        ],
      });
    }
    expect(story.passages).toHaveLength(30);
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "length")).toBe(true);
  });

  it("a depth-scoped story over 18 passages fails", () => {
    const story = cloneStory(commitmentStory);
    story.scope = "depth";
    for (const id of ["left-pass", "took-pass"]) {
      for (const c of story.passages.find((p) => p.id === id)!.choices ?? []) c.next = "pad-depth";
    }
    story.passages.push({
      id: "pad-depth",
      text: "One extra scene past the depth cap.",
      choices: [
        { text: "Step left", next: "mid", cowboy: "One step too many. Let's move." },
        { text: "Step right", next: "mid", cowboy: "Longer than it needs to be. Onward." },
      ],
    });
    expect(story.passages.length).toBeGreaterThan(18);
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "length" && /18/.test(f.message))).toBe(true);
  });

  it("a story with two meters, one cost, one requires, and a no-spend path passes", () => {
    const v = validateStory(commitmentStory);
    expect(v.playable, JSON.stringify(v.findings)).toBe(true);
    expect(commitmentStory.meters).toEqual({
      a: { id: "oil", name: "oil", start: 2 },
      b: { id: "nerve", name: "nerve", start: 2 },
    });
    const choices = commitmentStory.passages.flatMap((p) => p.choices ?? []);
    expect(choices.filter((c) => c.cost != null)).toHaveLength(1);
    expect(choices.filter((c) => c.requires != null)).toHaveLength(1);
  });

  it("a texture choice with a cost fails", () => {
    const story = cloneStory(commitmentStory);
    story.passages.find((p) => p.id === "start")!.choices![0].cost = { meter: "a", amount: 1 };
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "meters" && /texture/i.test(f.message))).toBe(true);
  });

  it("a texture choice with a requires fails", () => {
    const story = cloneStory(commitmentStory);
    story.passages.find((p) => p.id === "a1")!.choices![0].requires = { meter: "b", atLeast: 1 };
    const v = validateStory(story);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "meters" && /texture/i.test(f.message))).toBe(true);
  });

  it("a story with no meters field still validates, including 1812", () => {
    const withoutMeters = cloneStory(commitmentStory);
    delete withoutMeters.meters;
    for (const p of withoutMeters.passages) {
      for (const c of p.choices ?? []) {
        delete c.cost;
        delete c.requires;
      }
    }
    const v1 = validateStory(withoutMeters);
    expect(v1.playable, JSON.stringify(v1.findings)).toBe(true);
    expect(v1.findings.some((f) => f.code === "meters")).toBe(false);

    const v1812 = validateStory(REAL_STORIES["1812"]);
    expect(v1812.findings.some((f) => f.code === "meters")).toBe(false);
    expect(canPlayStory(REAL_STORIES["1812"], v1812)).toBe(true);
  });
});

describe("branching player — commitment tally, echoes, and choice labels", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  function clickChoice(utils: ReturnType<typeof render>, text: string) {
    const btn = utils.getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith(text));
    if (!btn) throw new Error(`no choice button "${text}"`);
    fireEvent.click(btn);
    act(() => { vi.advanceTimersByTime(250); });
  }

  it("choice button labels never contain broken, indifferent, or triumphant", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    const labels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => (el.textContent ?? "") + (el.getAttribute("title") ?? ""));
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(label.toLowerCase()).not.toMatch(/broken|indifferent|triumphant/);
  });

  it("choice button labels never contain made-it or missed-it", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");
    clickChoice(utils, "Go on toward the square");
    clickChoice(utils, "Keep to the dark wall");
    const labels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => (el.textContent ?? "") + (el.getAttribute("title") ?? ""));
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(label.toLowerCase()).not.toMatch(/made-it|missed-it/);
    for (const p of commitmentStory.passages) {
      for (const c of p.choices ?? []) expect(c.text.toLowerCase()).not.toMatch(/made-it|missed-it/);
    }
  });

  it("choice button labels never contain took or ignored", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");
    clickChoice(utils, "Go on toward the square");
    clickChoice(utils, "Keep to the dark wall");
    clickChoice(utils, "Duck in before the doors shut");
    clickChoice(utils, "Step off at the square landing");
    const warning = utils.container.querySelector("[data-slot='tex-warning']");
    const choice = utils.container.querySelector("[data-slot='choice']");
    expect(warning?.textContent).toContain("Don't stand in the middle when they call for the lamp.");
    expect(warning && choice && (warning.compareDocumentPosition(choice) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
    const labels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => (el.textContent ?? "") + (el.getAttribute("title") ?? ""));
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(label.toLowerCase()).not.toMatch(/\btook\b|\bignored\b/);
    for (const p of commitmentStory.passages) {
      for (const c of p.choices ?? []) expect(c.text.toLowerCase()).not.toMatch(/\btook\b|\bignored\b/);
    }
  });

  it("a playthrough that never takes the item never sees the requiresItem button", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");
    clickChoice(utils, "Go on toward the square");
    clickChoice(utils, "Keep to the dark wall");
    clickChoice(utils, "Duck in before the doors shut");
    clickChoice(utils, "Step off at the square landing");
    const labels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(labels.some((l) => l.includes("Stand at the edge"))).toBe(true);
    expect(labels.some((l) => l.includes("Step into the middle"))).toBe(true);
    expect(labels.some((l) => l.includes("Answer with the pass"))).toBe(false);
  });

  it("a playthrough that takes the item sees the requiresItem button and not the empty-handed fallback", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");
    clickChoice(utils, "Pick up the pass");
    clickChoice(utils, "Pat the folded pass");
    clickChoice(utils, "Duck in before the doors shut");
    clickChoice(utils, "Step off at the square landing");
    const labels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(labels.some((l) => l.includes("Answer with the pass"))).toBe(true);
    expect(labels.some((l) => l.includes("Step into the middle"))).toBe(true);
    expect(labels.some((l) => l.includes("Stand at the edge"))).toBe(false);
  });

  it("an unanswered question still renders its story choices", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");
    expect(utils.container.textContent).toContain("Who holds the lamp at the gate?");
    expect(utils.container.textContent).not.toContain("Answer the question above to continue");
    const choice = utils.getAllByRole("button").find((b) => (b.textContent ?? "").trim().endsWith("Go on toward the square")) as HTMLButtonElement;
    expect(choice.disabled).toBe(false);
  });

  it("two broken and a later triumphant jumps to the triumphant ending and lists the echoes", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");
    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");
    clickChoice(utils, "Go on toward the square");
    clickChoice(utils, "Keep to the dark wall");
    clickChoice(utils, "Duck in before the doors shut");
    clickChoice(utils, "Step off at the square landing");
    clickChoice(utils, "Stand at the edge");
    clickChoice(utils, "Stand in the square");

    const text = utils.container.textContent ?? "";
    const carry = text.indexOf("What you carry");
    const first = text.indexOf("You left Mara at the gate.");
    const second = text.indexOf("You caught the last boat.");
    const third = text.indexOf("You stayed off the middle.");
    const prose = text.indexOf("You cross the square with the lamp still yours.");
    expect(carry).toBeGreaterThanOrEqual(0);
    expect(first).toBeGreaterThan(carry);
    expect(second).toBeGreaterThan(first);
    expect(third).toBeGreaterThan(second);
    expect(prose).toBeGreaterThan(third);
    expect(text).toContain("Square's full. We came this way anyhow.");
  });

  it("a tie with no later winner jumps to the indifferent ending", () => {
    const story: BranchingStory = {
      title: "Resolve Only",
      protagonist: "Ned",
      companion: { name: "Mara", role: "sister" },
      start: "resolve",
      passages: commitmentStory.passages.filter((p) => p.resolveEnding === true || p.ending === true),
    };
    const { container } = render(<BranchingPlayer story={story} />);
    expect(container.textContent).toContain("You cross the square and let the day go.");
    expect(container.textContent).not.toContain("What you carry");
  });

  it("a playthrough that spends meter a to 0 before the fuse does not see the made-it button", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    const bar0 = utils.container.querySelector("[data-slot='resource-bar']");
    expect(bar0?.textContent).toContain("oil");
    expect(bar0?.textContent).toContain("nerve");
    expect(bar0?.textContent?.toLowerCase()).not.toMatch(/\bcost\b|\brequires\b|\bmeters\b/);

    clickChoice(utils, "Try the gate latch");
    // "Take Mara with you" carries cost { meter: "a", amount: 2 }, rendered as "−2 oil".
    const gateLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(gateLabels.some((l) => l.includes("−2 oil"))).toBe(true);
    expect(gateLabels.every((l) => !/\bcost\b|\brequires\b|\bmeters\b/i.test(l))).toBe(true);

    const takeMara = utils.getAllByRole("button").find((b) => (b.textContent ?? "").includes("Take Mara with you"))!;
    fireEvent.click(takeMara);
    act(() => { vi.advanceTimersByTime(250); });

    // Meter a ("oil") is now 0.
    expect(utils.container.querySelector("[data-slot='resource-bar']")?.textContent).toContain("oil0");

    clickChoice(utils, "Ask Mara to shield the flame");
    clickChoice(utils, "Go on toward the square");
    clickChoice(utils, "Keep to the dark wall");

    // At the fuse ("mid"), made-it ("Duck in before the doors shut") is hidden; missed-it remains.
    const fuseLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(fuseLabels.some((l) => l.includes("Duck in before the doors shut"))).toBe(false);
    expect(fuseLabels.some((l) => l.includes("Stay on the dock"))).toBe(true);

    // Continue to climax: with meter a still 0, took options are hidden and ignored remains.
    clickChoice(utils, "Stay on the dock");
    clickChoice(utils, "Follow the river wall");
    const climaxLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(climaxLabels.some((l) => l.includes("Stand at the edge"))).toBe(false);
    expect(climaxLabels.some((l) => l.includes("Answer with the pass"))).toBe(false);
    expect(climaxLabels.some((l) => l.includes("Step into the middle"))).toBe(true);
  });

  it("a playthrough that never spends sees every load-bearing button that has no requires", () => {
    const utils = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(utils, "Try the gate latch");

    // Early commitment: both options visible (no requires on either).
    const earlyLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(earlyLabels.some((l) => l.includes("Leave Mara at the gate"))).toBe(true);
    expect(earlyLabels.some((l) => l.includes("Take Mara with you"))).toBe(true);

    clickChoice(utils, "Leave Mara at the gate");
    clickChoice(utils, "Feel along the fence");

    // Item split: both options visible.
    const itemLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(itemLabels.some((l) => l.includes("Go on toward the square"))).toBe(true);
    expect(itemLabels.some((l) => l.includes("Pick up the pass"))).toBe(true);

    clickChoice(utils, "Go on toward the square");
    clickChoice(utils, "Keep to the dark wall");

    // Fuse: both made-it and missed-it visible when meters are untouched.
    const fuseLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(fuseLabels.some((l) => l.includes("Duck in before the doors shut"))).toBe(true);
    expect(fuseLabels.some((l) => l.includes("Stay on the dock"))).toBe(true);

    clickChoice(utils, "Duck in before the doors shut");
    clickChoice(utils, "Step off at the square landing");

    // Climax (without item): both non-requires buttons visible.
    const climaxLabels = [...utils.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(climaxLabels.some((l) => l.includes("Stand at the edge"))).toBe(true);
    expect(climaxLabels.some((l) => l.includes("Step into the middle"))).toBe(true);
  });

  it("hides a choice whose requires is not met, and shows 'needs <name> ≥ <n>' without internal words when met", () => {
    // 1. When met (holding pass, nerve = 2 >= 2): shows "needs nerve ≥ 2"
    const met = render(<BranchingPlayer story={commitmentStory} />);
    clickChoice(met, "Try the gate latch");
    clickChoice(met, "Leave Mara at the gate");
    clickChoice(met, "Feel along the fence");
    clickChoice(met, "Pick up the pass");
    clickChoice(met, "Pat the folded pass");
    clickChoice(met, "Duck in before the doors shut");
    clickChoice(met, "Step off at the square landing");
    const metLabels = [...met.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(metLabels.some((l) => l.includes("Answer with the pass") && l.includes("needs nerve ≥ 2"))).toBe(true);
    expect(metLabels.every((l) => !/\bcost\b|\brequires\b|\bmeters\b/i.test(l))).toBe(true);
    met.unmount();
    cleanup();

    // 2. When not met: taking the pass spends 1 nerve (nerve = 1 < 2, still > 0 so the
    // threshold rule does not fire). Leaving the pass stays free, so a no-spend path remains.
    const unmetStory = cloneStory(commitmentStory);
    unmetStory.passages.find((p) => p.id === "spine")!.choices!.find((c) => c.itemAction === "take")!.cost = { meter: "b", amount: 1 };
    const unmetValidation = validateStory(unmetStory);
    expect(unmetValidation.playable, JSON.stringify(unmetValidation.findings)).toBe(true);
    const unmet = render(<BranchingPlayer story={unmetStory} />);
    const pick = (text: string) => {
      const btn = unmet.getAllByRole("button").find((b) => (b.textContent ?? "").includes(text))!;
      fireEvent.click(btn);
      act(() => { vi.advanceTimersByTime(250); });
    };
    pick("Try the gate latch");
    pick("Leave Mara at the gate");
    pick("Feel along the fence");
    pick("Pick up the pass");
    pick("Pat the folded pass");
    pick("Duck in before the doors shut");
    pick("Step off at the square landing");
    const unmetLabels = [...unmet.container.querySelectorAll("[data-slot='choice']")].map((el) => el.textContent ?? "");
    expect(unmetLabels.some((l) => l.includes("Answer with the pass"))).toBe(false);
    expect(unmetLabels.some((l) => l.includes("Step into the middle"))).toBe(true);
  });

  it("stories without meters render no resource bar", () => {
    const { container } = render(<BranchingPlayer story={REAL_STORIES["1812"]} />);
    expect(container.querySelector("[data-slot='resource-bar']")).toBeNull();
  });
});
