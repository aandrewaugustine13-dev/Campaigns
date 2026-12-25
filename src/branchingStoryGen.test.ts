// Proves the generateBranchingStory REPAIR loop by EXERCISE (mocked Gemini
// client, scripted output per attempt) — the robustness the live CLI can't
// guarantee on its own: a model that returns a BROKEN graph must trigger a
// sighted re-generation, and a story that never validates must NEVER be returned
// (ok:false), not silently shipped. The real parseModelJson + validateStory run
// unmocked, so the validator is the actual gate.
import { describe, it, expect, beforeEach, vi } from "vitest";

const h = vi.hoisted(() => ({ userMessages: [] as string[], responses: [] as string[] }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (args: { contents: string }) => {
        const idx = h.userMessages.length;
        h.userMessages.push(args.contents);
        const text = h.responses[idx] ?? h.responses[h.responses.length - 1] ?? "{}";
        return { text };
      },
    };
  },
  Type: {
    TYPE_UNSPECIFIED: "TYPE_UNSPECIFIED", STRING: "STRING", NUMBER: "NUMBER",
    INTEGER: "INTEGER", BOOLEAN: "BOOLEAN", ARRAY: "ARRAY", OBJECT: "OBJECT", NULL: "NULL",
  },
  // Module-level SAFETY_SETTINGS in branchingStoryGen/factGate read these enums at import time.
  HarmCategory: {
    HARM_CATEGORY_DANGEROUS_CONTENT: "HARM_CATEGORY_DANGEROUS_CONTENT",
    HARM_CATEGORY_HARASSMENT: "HARM_CATEGORY_HARASSMENT",
  },
  HarmBlockThreshold: { BLOCK_ONLY_HIGH: "BLOCK_ONLY_HIGH" },
}));

import { generateBranchingStory, SYSTEM_PROMPT } from "../generator/branchingStoryGen";
import { validateStory, type BranchingStory, type BranchingChoice } from "../generator/branchingStory";

const COW = "We keep walking. Seen this bend before.";

function fork(next: string, a = "Take the lane", b = "Take the alley"): BranchingChoice[] {
  return [
    { text: a, next, cowboy: COW },
    { text: b, next, cowboy: COW },
  ];
}

// A minimal VALID story under the fixed blueprint: open (sets companion),
// early commitment, item take-or-not on the spine before the fuse, fuse commitment,
// Tex warning leading into climax commitment (with requiresItem: true + requiresItem: false + unlocked),
// one distinct choice passage per split with different first sentences, immediate texture rejoins,
// shared resolveEnding, and three endings.
function validStory(): BranchingStory {
  return {
    title: "T",
    protagonist: "Ned",
    companion: { name: "Mara", role: "sister" },
    item: { id: "pass", name: "pass" },
    meters: {
      a: { id: "oil", name: "oil", start: 2 },
      b: { id: "nerve", name: "nerve", start: 2 },
    },
    start: "p1",
    passages: [
      { id: "p1", text: "You are Ned, a runner. Mara waits at the gate with the lamp.", companion: { name: "Mara", role: "sister" }, choices: fork("early") },
      { id: "early", text: "Keeping the lamp lit past the gate spends your oil.", choices: [
        { text: "Leave Mara", next: "a1", cowboy: COW, commitment: { key: "gate", lean: "broken", echo: "You left Mara at the gate." } },
        { text: "Keep Mara", next: "b1", cowboy: COW, cost: { meter: "a", amount: 1 }, commitment: { key: "gate", lean: "triumphant", echo: "You kept Mara beside you." } },
      ] },
      { id: "a1", text: "Mara stays behind the closed gate. The lane ahead is dark.", choices: fork("spine", "Feel the dark wall", "Cut across the ditch") },
      { id: "b1", text: "Mara walks at your shoulder with the lamp. Her light shows the ruts.", choices: fork("spine", "Follow Mara's lamp", "Ask Mara to watch the corner") },
      { id: "spine", text: "A paper pass lies on the bench.", choices: [
        { text: "Leave the pass", next: "no-pass", cowboy: COW },
        { text: "Take the pass", next: "with-pass", cowboy: COW, itemAction: "take" },
      ] },
      { id: "no-pass", text: "Your coat pocket is empty as you leave the bench.", choices: fork("fuse", "Keep to the hedge", "Hurry toward the pier") },
      { id: "with-pass", text: "The paper pass rests inside your coat pocket.", choices: fork("fuse", "Button your coat", "Walk down to the pier") },
      { id: "fuse", text: "The ferry rope is slipping off the post.", choices: [
        { text: "Jump aboard", next: "f1", cowboy: COW, commitment: { key: "ferry", lean: "triumphant", echo: "You caught the ferry.", timing: "made-it" } },
        { text: "Stay on the pier", next: "m1", cowboy: COW, commitment: { key: "ferry", lean: "broken", echo: "You missed the ferry.", timing: "missed-it" } },
      ] },
      { id: "f1", text: "You stand on the ferry deck as it clears the pier.", choices: fork("warn", "Grip the ferry rail", "Duck behind the wheelhouse") },
      { id: "m1", text: "You stand on the empty pier as the ferry pulls away.", choices: fork("warn", "Run the muddy towpath", "Climb the riverbank") },
      { id: "warn", text: "The rope on the bridge is taut. The pass and steady nerve let you cross by the weir.", texWarning: "Don't be on the bridge when it starts. We can see it from the bank.", choices: [
        { text: "Stand on the bank", next: "t1", cowboy: COW, requiresItem: false, commitment: { key: "seat", lean: "triumphant", echo: "You stayed off the bridge.", heed: "took" } },
        { text: "Stay on the bridge", next: "i1", cowboy: COW, commitment: { key: "seat", lean: "broken", echo: "You were on it.", heed: "ignored" } },
        { text: "Show the pass", next: "p2", cowboy: COW, requiresItem: true, requires: { meter: "b", atLeast: 2 }, commitment: { key: "seat", lean: "indifferent", echo: "You crossed at the weir.", heed: "took" } },
      ] },
      { id: "t1", text: "You stand on the river bank off the bridge.", choices: fork("resolve", "Brace against the willow", "Crouch by the reeds") },
      { id: "i1", text: "You stand in the middle of the bridge planks.", choices: fork("resolve", "Grab the bridge cable", "Drop to the planks") },
      { id: "p2", text: "The watch takes your pass and waves you onto the weir.", choices: fork("resolve", "Cross the stone weir", "Wait by the sluice gate") },
      { id: "resolve", text: "The square holds still.", resolveEnding: true },
      { id: "e1", text: "End A.", ending: true, endingState: "triumphant", cowboyOutro: "Held together, mostly. Door's hummin' again." },
      { id: "e2", text: "End B.", ending: true, endingState: "broken", cowboyOutro: "Some rides cost. Another one's openin'." },
      { id: "e3", text: "End C.", ending: true, endingState: "indifferent", cowboyOutro: "Passed through clean. Another door's openin' for us." },
    ],
  };
}
// BROKEN: a dangling next (p1 → "ghost") — the player would wall.
function brokenStory(): BranchingStory {
  return {
    title: "T", protagonist: "x", start: "p1",
    passages: [
      { id: "p1", text: "Start.", choices: [
        { text: "a", next: "ghost", cowboy: "Off you go, then." },
        { text: "b", next: "e2", cowboy: "Quiet road. Suits some." },
      ] },
      { id: "e2", text: "End.", ending: true, endingState: "indifferent", cowboyOutro: "Passed through clean. Saddle up." },
    ],
  };
}

describe("generateBranchingStory — robustness (repair loop, exercised)", () => {
  beforeEach(() => { h.userMessages = []; h.responses = []; });

  it("the prompt forbids converging a load-bearing choice onto one next scene and locks the blueprint order and length caps", () => {
    expect(SYSTEM_PROMPT).not.toMatch(/MAY CONVERGE/);
    expect(SYSTEM_PROMPT).not.toMatch(/30-50|15-30|substantial|richer|what they are allowed to do/i);
    expect(SYSTEM_PROMPT).toMatch(/THE BLUEPRINT/);
    expect(SYSTEM_PROMPT).toMatch(/1\. Open[\s\S]*2\. Early commitment[\s\S]*3\. Item[\s\S]*4\. Spine[\s\S]*5\. Fuse[\s\S]*6\. Tex warning[\s\S]*7\. Climax[\s\S]*8\. Resolve[\s\S]*9\. Endings/);
    expect(SYSTEM_PROMPT).toMatch(/16 to 22 passages/);
    expect(SYSTEM_PROMPT).toMatch(/12 to 16 passages/);
    expect(SYSTEM_PROMPT).toMatch(/let it breathe/);
    expect(SYSTEM_PROMPT).toMatch(/Only the four load-bearing decisions change a later button/);
    expect(SYSTEM_PROMPT).toMatch(/Texture rejoins immediately\. A load-bearing choice that only changes adjectives is a failed generation\./);
    expect(SYSTEM_PROMPT).toMatch(/TEXTURE CHOICES \(STRICT RULES\):/);
    expect(SYSTEM_PROMPT).toMatch(/A texture choice MUST NEVER point back to its own passage ID \(no self-loops/);
    expect(SYSTEM_PROMPT).toMatch(/A texture choice MUST target the exact same "next" passage as its sibling choice/);
    expect(SYSTEM_PROMPT).toMatch(/A texture choice MUST NEVER set "cost" or "requires"/);
    expect(SYSTEM_PROMPT).toMatch(/A "requiresItem": true choice may appear here or just after/);
    expect(SYSTEM_PROMPT).not.toMatch(/texture choice[^\n]*requiresItem/i);
    expect(SYSTEM_PROMPT).toMatch(/STRICTLY REQUIRED on EVERY choice \(including "itemAction": "take" choices/);
    expect(SYSTEM_PROMPT).toMatch(/BOTH the "itemAction": "take" choice and its non-take sibling MUST each include a non-empty "next" string/);
    expect(SYSTEM_PROMPT).toMatch(/Every new story sets "meters"/);
    expect(SYSTEM_PROMPT).toMatch(/resolveEnding/);
  });

  it("the fixtures are what we think (valid is playable, broken has a dangling next)", () => {
    expect(validateStory(validStory()).playable).toBe(true);
    const v = validateStory(brokenStory());
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "dangling-next")).toBe(true);
  });

  it("re-generates: a broken first attempt → retries WITH the errors fed back → valid second attempt", async () => {
    h.responses = [JSON.stringify(brokenStory()), JSON.stringify(validStory())];

    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { factGate: false });

    // It actually RETRIED (two model calls), not one-and-done.
    expect(h.userMessages.length).toBe(2);
    // First attempt was blind; the SECOND fed the graph errors back.
    expect(h.userMessages[0]).not.toMatch(/UNPLAYABLE STORY GRAPH/);
    expect(h.userMessages[1]).toMatch(/UNPLAYABLE STORY GRAPH/);
    expect(h.userMessages[1]).toMatch(/dangling-next/);
    // And it RECOVERED with a VALIDATED story.
    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(2);
    expect(res.validation.playable).toBe(true);
    expect(res.story).toBeDefined();
  });

  it("re-generates when an item-take choice omits next (explicit missing-next error fed back)", async () => {
    const missingItemNext = validStory();
    const itemPassage = missingItemNext.passages.find((p) => p.id === "spine")!;
    const takeChoice = itemPassage.choices!.find((c) => c.itemAction === "take")!;
    delete (takeChoice as { next?: string }).next;

    const v = validateStory(missingItemNext);
    expect(v.playable).toBe(false);
    expect(v.findings.some((f) => f.code === "dangling-next" && /missing a required non-empty "next" passage id/.test(f.message))).toBe(true);

    h.responses = [JSON.stringify(missingItemNext), JSON.stringify(validStory())];
    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { factGate: false });

    expect(h.userMessages.length).toBe(2);
    expect(h.userMessages[1]).toMatch(/missing a required non-empty "next" passage id/);
    expect(h.userMessages[1]).toMatch(/EVERY choice \(including "itemAction": "take" choices/);
    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(2);
  });

  it("NEVER returns a broken story: always-invalid → ok:false, no story, after maxAttempts", async () => {
    h.responses = [JSON.stringify(brokenStory())]; // every attempt is broken

    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { maxAttempts: 3, factGate: false });

    expect(h.userMessages.length).toBe(3);
    expect(res.ok).toBe(false);
    expect(res.story).toBeUndefined(); // a malformed graph is never shipped
    expect(res.validation.playable).toBe(false);
    expect(res.validation.findings.some((f) => f.level === "error")).toBe(true);
  });

  it("does NOT retry when the first attempt is already valid (no wasted call)", async () => {
    h.responses = [JSON.stringify(validStory())];
    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { factGate: false });
    expect(h.userMessages.length).toBe(1);
    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(1);
  });

  it("treats unparseable output as an invalid attempt and re-generates", async () => {
    h.responses = ["this is not json at all", JSON.stringify(validStory())];
    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { factGate: false });
    expect(h.userMessages.length).toBe(2);
    expect(h.userMessages[1]).toMatch(/parse as JSON|UNPLAYABLE/);
    expect(res.ok).toBe(true);
  });

  it("re-generates when a choice is missing its COWBOY line (sighted companion feedback, not a graph error)", async () => {
    const mute = validStory();
    delete (mute.passages[0].choices![0] as any).cowboy;
    h.responses = [JSON.stringify(mute), JSON.stringify(validStory())];

    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { factGate: false });

    expect(h.userMessages.length).toBe(2);
    expect(h.userMessages[1]).toMatch(/COWBOY'S REACTION/);
    expect(h.userMessages[1]).toContain(`passage "p1", choice 1`);
    expect(h.userMessages[1]).not.toMatch(/UNPLAYABLE STORY GRAPH/);
    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(2);
    // The shipped story has a line on EVERY choice.
    for (const p of res.story!.passages) for (const c of p.choices ?? []) expect(c.cowboy?.trim()).toBeTruthy();
  });

  it("re-generates when an ENDING is missing its cowboyOutro (same sighted companion feedback)", async () => {
    const mute = validStory();
    delete (mute.passages.find((p) => p.id === "e1") as { cowboyOutro?: string } | undefined)?.cowboyOutro;
    h.responses = [JSON.stringify(mute), JSON.stringify(validStory())];

    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key", { factGate: false });

    expect(h.userMessages.length).toBe(2);
    expect(h.userMessages[1]).toMatch(/cowboyOutro/);
    expect(h.userMessages[1]).toContain(`ending passage "e1"`);
    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(2);
    // The shipped story closes EVERY ending with his outro.
    for (const p of res.story!.passages) if (p.ending) expect(p.cowboyOutro?.trim()).toBeTruthy();
  });

  it("threads the teacher's mustCover note into the prompt", async () => {
    h.responses = [JSON.stringify(validStory())];
    await generateBranchingStory({ topic: "t", standard: "s", mustCover: "SHOW_THE_CHALK_MARKS" }, "key", { factGate: false });
    expect(h.userMessages[0]).toMatch(/MUST COVER/);
    expect(h.userMessages[0]).toMatch(/SHOW_THE_CHALK_MARKS/);
  });
});

// ── factGate (HISTORY) wiring — detector-proves-the-cure ─────────────────────
// The real factGate orchestration (detect → correct → re-verify) and the real
// applyOps string surgery run UNMOCKED; only the model RESPONSES are scripted.
// So these prove the WIRING: a playable graph with a planted false fact is
// caught and corrected before it ships, a clean story passes untouched, and an
// uncorrectable fabrication is never shipped (it forces a re-generation).
describe("generateBranchingStory — factGate (history) is wired into the loop", () => {
  beforeEach(() => { h.userMessages = []; h.responses = []; });

  function storyWithClaim(text: string): BranchingStory {
    const s = validStory();
    s.passages[0].text = text; // the opening passage carries the (false) historical claim
    return s;
  }
  const FALSE_CLAIM = "The War of 1812 began in the year 1066.";
  const TRUE_FIX = "The War of 1812 began in the year 1812.";

  it("CATCHES a planted fabrication and CORRECTS it in place before shipping (one generation, no re-gen)", async () => {
    h.responses = [
      JSON.stringify(storyWithClaim(FALSE_CLAIM)),                                                                              // 0: generation — playable graph, WRONG history
      JSON.stringify({ claims: [{ quote: FALSE_CLAIM, why: "the war began in 1812, not 1066", kind: "external", correct: TRUE_FIX }] }), // 1: factCheck flags it
      JSON.stringify({ ops: [{ op: "replace", find: FALSE_CLAIM, replace: TRUE_FIX }] }),                                       // 2: corrector op
      JSON.stringify({ unresolved: [] }),                                                                                       // 3: re-verify — resolved
    ];

    const res = await generateBranchingStory({ topic: "the War of 1812", standard: "s" }, "key");

    expect(res.ok).toBe(true);
    expect(res.attempts).toBe(1);                 // fixed by CORRECTION, not a re-generation
    expect(res.factGate?.status).toBe("clean");
    expect(res.factGate?.flagged).toBe(1);
    expect(res.factGate?.opsApplied).toBe(1);
    // THE CURE: the shipped story no longer teaches the fabrication.
    const start = res.story!.passages.find((p) => p.id === res.story!.start)!;
    expect(start.text).toContain("1812");
    expect(start.text).not.toContain("1066");
    // The string surgery did not break the graph.
    expect(validateStory(res.story!).playable).toBe(true);
  });

  it("passes a CLEAN story UNTOUCHED (no correction, prose unchanged)", async () => {
    const clean = validStory();
    h.responses = [
      JSON.stringify(clean),          // 0: generation
      JSON.stringify({ claims: [] }), // 1: factCheck — nothing wrong
    ];

    const res = await generateBranchingStory({ topic: "t", standard: "s" }, "key");

    expect(res.ok).toBe(true);
    expect(h.userMessages.length).toBe(2);          // generation + one fact check, no corrector/re-verify
    expect(res.factGate?.status).toBe("clean");
    expect(res.factGate?.flagged).toBe(0);
    expect(res.factGate?.opsApplied).toBe(0);
    // byte-identical content — factGate touched nothing; the generator's
    // own outputLanguage stamp is the only addition.
    expect(res.story).toEqual({ ...clean, outputLanguage: "English" });
  });

  it("NEVER ships an uncorrectable fabrication — it re-generates with the HISTORY error fed back", async () => {
    h.responses = [
      JSON.stringify(storyWithClaim(FALSE_CLAIM)),                                                                              // 0: gen attempt 1 — wrong history
      JSON.stringify({ claims: [{ quote: FALSE_CLAIM, why: "the war began in 1812", kind: "external", correct: TRUE_FIX }] }), // 1: factCheck flags
      JSON.stringify({ ops: [{ op: "replace", find: "A SUBSTRING THAT APPEARS NOWHERE IN THE STORY", replace: "x" }] }),       // 2: corrector op cannot apply -> residual stands
      JSON.stringify(validStory()),                                                                                            // 3: gen attempt 2 — clean
      JSON.stringify({ claims: [] }),                                                                                          // 4: factCheck attempt 2 — clean
    ];

    const res = await generateBranchingStory({ topic: "the War of 1812", standard: "s" }, "key", { maxAttempts: 3 });

    expect(res.attempts).toBe(2);                   // it RE-GENERATED rather than ship the fabrication
    expect(res.ok).toBe(true);
    // The re-gen prompt named the HISTORICAL error — not a graph error.
    const regenPrompt = h.userMessages[3];
    expect(regenPrompt).toMatch(/HISTORICAL ERRORS/);
    expect(regenPrompt).toContain("1066");
    expect(regenPrompt).not.toMatch(/UNPLAYABLE STORY GRAPH/);
    // The shipped story is the clean one.
    expect(res.factGate?.status).toBe("clean");
    expect(res.story!.passages.find((p) => p.id === res.story!.start)!.text).not.toContain("1066");
  });
});
