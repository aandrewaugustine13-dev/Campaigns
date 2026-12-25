// ════════════════════════════════════════════════════════════════
// BRANCHING STORY — the schema for Product 2's new model: ONE continuous,
// branching narrative (a passage graph), NOT assembled beats. This IS the shape
// the generator already produces (proven 3-for-3 across topics); it is used
// as-is. Pure types + tiny pure helpers, no engine, no UI, no SDK.
//
//   passages: { id, text, choices: [{ text, next }], ending? }  +  a start id.
//
// No phase windows, no day-count, no resources — the story is the graph.
// ════════════════════════════════════════════════════════════════

export type EndingLean = "broken" | "indifferent" | "triumphant";

/** Did this option catch the deadline already underway, or miss it.
 * Only the fuse — exactly one commitment key — sets this. */
export type CommitmentTiming = "made-it" | "missed-it";

/** Did this option take Tex's warning or ignore it.
 * Only the climax commitment — not the fuse — sets this. */
export type CommitmentHeed = "took" | "ignored";

/** What this choice does to the one carried object. Omit means it stays as it is. */
export type ItemAction = "take" | "give" | "lose";

export type MeterKey = "a" | "b";

export interface StoryMeter {
  id: string;
  name: string;
  start: number;
}

export interface StoryMeters {
  a: StoryMeter;
  b: StoryMeter;
}

export interface ChoiceMeterCost {
  meter: MeterKey;
  amount: number;
}

export interface ChoiceMeterRequirement {
  meter: MeterKey;
  atLeast: number;
}

/** The campaign's road. Optional. Stories without one play as a pure graph. */
export interface StoryRoad {
  /** Total miles of the campaign. */
  miles: number;
  /** Days available before the outside clock closes. */
  clock: number;
  /** Starting stores, 0–100. */
  food: number;
  strength: number;
  /** What the clock is. "days before the British reach the bay." */
  clockLabel: string;
  words: { food: string; strength: string };
}

/** What one choice spends. All fields optional. A choice with no travel does not move. */
export interface ChoiceTravel {
  miles?: number;
  days?: number;
  food?: number;
  strength?: number;
}

/** A load-bearing dilemma. Sibling options at the same moment share `key`
 * and must lean different ways. `echo` is one second-person sentence the
 * player shows verbatim — what this choice cost or kept, with no moral.
 * `timing` is set on every option of the single fuse key, and omitted on
 * the other commitments. `heed` is set on every option of the climax key,
 * and omitted on the early commitment and the fuse. */
export interface ChoiceCommitment {
  key: string;
  lean: EndingLean;
  echo: string;
  timing?: CommitmentTiming;
  heed?: CommitmentHeed;
}

export interface BranchingChoice {
  /** The option text shown on the button. */
  text: string;
  /** The id of the passage this choice leads to. */
  next: string;
  /** THE COWBOY's reaction to picking THIS option — the time-looped companion
   * voice (2–3 drawled sentences). Shown on the NEXT passage after the pick.
   * Reacts to the specific choice, teaches sideways, introduces no new facts,
   * never praises or condemns. Optional in the type (legacy stories predate
   * him); the generator enforces presence on every new story. */
  cowboy?: string;
  /** Present only on a load-bearing choice. Texture choices omit it. */
  commitment?: ChoiceCommitment;
  /** "take" means the player now holds story.item. "give" and "lose" mean they do not. */
  itemAction?: ItemAction;
  /** true: offered only while holding story.item. false: offered only while NOT holding it. */
  requiresItem?: boolean;
  /** Allowed only on a load-bearing choice. Subtracts 1 or 2 from meter "a" or "b" (clamped at 0). */
  cost?: ChoiceMeterCost;
  /** Allowed only on a load-bearing choice. Hidden unless meter "a" or "b" is >= atLeast (1 or 2). */
  requires?: ChoiceMeterRequirement;
  /** Optional travel cost. Present only when the story has a `road`.
   * Miles advance the campaign. Days spend the outside clock.
   * Food and strength are stores. Omit on a choice that does not move or spend. */
  travel?: ChoiceTravel;
}

/** A multiple-choice "sage-style" question triggered at a major historical figure encounter or turning point.
 * Replicates the spirit of the original sage questions: substantive, tied to the real moment/figure,
 * educational weight, feels like it comes from the historical context or figure.
 * Exactly one per key encounter when gumpIntensity=high. Used for both in-story sage moments and the final quiz.
 * Ported from SageQuestion but adapted for branching: no rewards, pure history test.
 */
export interface BranchingQuestion {
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  teksRef?: string;
}

export interface BranchingPassage {
  id: string;
  /** Continuous prose for this moment of the story (rendered as-is). */
  text: string;
  /** 2–3 choices, OR omitted on an ending passage. */
  choices?: BranchingChoice[];
  /** True for a terminal passage (no choices). */
  ending?: boolean;
  /** Required on ending passages: the terminal STATE — always a SURVIVAL at a
   * cost. Death is NEVER an ending; the protagonist survives to the aftermath.
   * The validator rejects an ending without one of these three. */
  endingState?: EndingLean;
  /** The single handoff after the climax. No choices. Not an ending — the
   * player tallies commitment leans and jumps to the matching ending. */
  resolveEnding?: true;
  /** Teacher-curated image for this passage (added in review step). */
  image?: {
    thumbUrl: string;
    artist?: string;
    license?: string;
    sourceUrl?: string;
  };
  /** Optional MCQ on a figure-encounter passage (authored only when gumpIntensity
   * is "high" and the protagonist meets a real famous figure). Exactly one per
   * encounter; non-encounter passages carry none. */
  question?: BranchingQuestion;
  /** One named person in the story (not Tex), set on an opening passage
   * by the third passage and before the early commitment. */
  companion?: { name: string; role: string };
  /** Tex's one warning, on the passage immediately before the climax
   * commitment. Shown before the choices, not after. At most one passage
   * sets it. Same voice as his choice lines: 2 sentences, no new facts,
   * no praise, no condemnation, "we/us" for the road. */
  texWarning?: string;
  /** THE COWBOY's closing word — ENDING passages only. Lands on how this
   * specific ending went (fits the endingState), then turns toward the next
   * portal opening: somewhere new, destination always a mystery — never a
   * named or promised next campaign. Same voice rules as his choice
   * reactions; the loop is implied, never explained. Optional in the type
   * (legacy stories predate him); the generator enforces presence on every
   * new story's endings. */
  cowboyOutro?: string;
}

export interface BranchingStory {
  title: string;
  protagonist: string;
  /** One named person in the story. Not Tex. Legacy cartridges omit this;
   * the validator requires a non-empty name on every new story. */
  companion?: { name: string; role: string };
  /** The one object a choice can take, give, or lose. At most one.
   * Legacy cartridges omit it. id is a short slug; name is what the prose calls it. */
  item?: { id: string; name: string };
  /** Two story-named resource meters (start 2, 3, or 4). Legacy cartridges omit this. */
  meters?: StoryMeters;
  /** Optional road. When present, choices may carry a `travel` cost and the
   * player tracks miles, days, and stores. Absent means the story is a pure graph. */
  road?: StoryRoad;
  /** The id of the first passage. */
  start: string;
  passages: BranchingPassage[];
  /** Story scope: "span" (full arc, max 24 passages) or "depth" (single moment, max 18 passages). */
  scope?: "span" | "depth";

  /** Optional era slug for player visual theming (e.g. "civil-war", "medieval", "ancient-rome").
   * When present, the BranchingPlayer sets data-era and the CSS theme variables apply.
   * The generator may set this based on the historical period of the topic.
   */
  era?: string;

  /** When gumpIntensity="high": the core sage-style questions planned for this story.
   * These ensure reliable coverage of key historical figures/events even across branching paths
   * (the generator places the corresponding passages on the main spine with convergence).
   * These feed the final quiz.
   */
  coreSageQuestions?: Array<{
    passageId: string;
    figure: string;
    moment: string;
    question: BranchingQuestion;
  }>;

  /** Final quiz / exam at the end of the playthrough. Pulls from the sage questions the player encountered.
   * Includes review guidance so player can reflect on key events/questions before the assessment.
   * Replicates the original final exam spirit as a meaningful check.
   */
  finalQuiz?: {
    title: string;
    instructions: string; // e.g. "Review the key moments and questions from your journey..."
    questions: Array<BranchingQuestion & { context?: string; fromPassageId?: string }>;
  };

  /** The output language the story was generated in (default "English").
   * All narrative content (passages, questions, quiz) is in this language.
   * Used by the player to generate language-appropriate summary framing.
   */
  outputLanguage?: string;
}

// ── The recorded path ─────────────────────────────────────────────
// One step = the choice taken AT a passage. The ordered list of steps is the
// CHOICE-HISTORY — the record the responsive ending and the quiz will later read
// (which choice at which passage), the graph-native successor to choiceMemory.
export interface ChoiceStep {
  passageId: string;
  choiceIndex: number;
  choiceText: string;
  next: string;
}

export interface PlayResult {
  /** The id of the ending passage reached. */
  endingId: string;
  /** The ordered choices taken to get there. */
  history: ChoiceStep[];
}

// ── tiny pure helpers (shared by the player and later steps) ──────
export function passageMap(story: BranchingStory): Map<string, BranchingPassage> {
  return new Map(story.passages.map((p) => [p.id, p]));
}

// ── MCQ answer-position randomization ─────────────────────────────
// The model reliably emits the correct choice FIRST, so without this every
// question's answer is "A". We deterministically shuffle each question's
// choices (seeded by the question text) and remap correctIndex. Deterministic
// = the same question always lands the same order, so the answer never jumps
// between re-renders and replays stay stable; but across a story the correct
// position is spread over A/B/C/D.

// FNV-1a string hash → 32-bit seed.
function hashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// mulberry32 PRNG — tiny, fast, deterministic from a 32-bit seed.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Return a copy of the question with its choices deterministically shuffled
 *  and correctIndex remapped to the choice's new position. Stable across calls
 *  (seeded by question + choice text). Questions with <2 choices pass through. */
export function shuffleQuestion<Q extends BranchingQuestion>(q: Q): Q {
  const n = q.choices.length;
  if (n <= 1) return q;
  const rand = mulberry32(hashSeed(`${q.question} ${q.choices.join("|")}`));
  const order = q.choices.map((_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    choices: order.map((i) => q.choices[i]),
    correctIndex: order.indexOf(q.correctIndex),
  };
}

/** Return a copy of the story with every MCQ's answer position randomized —
 *  covers per-passage figure encounters, coreSageQuestions, and the finalQuiz.
 *  Navigation choices (passage `choices`) are untouched; only `question.choices`
 *  are shuffled, so the graph is unchanged. */
export function shuffleStoryQuestions(story: BranchingStory): BranchingStory {
  return {
    ...story,
    passages: story.passages.map((p) =>
      p.question ? { ...p, question: shuffleQuestion(p.question) } : p
    ),
    coreSageQuestions: story.coreSageQuestions?.map((s) => ({
      ...s,
      question: shuffleQuestion(s.question),
    })),
    finalQuiz: story.finalQuiz
      ? {
          ...story.finalQuiz,
          questions: story.finalQuiz.questions.map((q) => shuffleQuestion(q)),
        }
      : undefined,
  };
}

// A passage is TERMINAL if it has no choices — the player stops there. An
// explicit ending:true is the authored form; a no-choices passage without the
// flag is still treated as terminal so the player never walls a kid (the
// validator warns about the missing flag, but it stays playable).
// resolveEnding is the exception: no choices, and not an ending. The player
// leaves it by jumping to the tallied ending.
export function isEnding(p: BranchingPassage | undefined): boolean {
  if (!p || p.resolveEnding === true) return false;
  return p.ending === true || !(p.choices && p.choices.length > 0);
}

const ENDING_LEANS: EndingLean[] = ["broken", "indifferent", "triumphant"];

export function isEndingLean(v: unknown): v is EndingLean {
  return v === "broken" || v === "indifferent" || v === "triumphant";
}

/** Latest commitment decides. Two earlier "broken" leans and a later
 * "triumphant" resolve to triumphant. No commitment leaves a tie nothing
 * later can break, which resolves to indifferent. */
export function tallyCommitmentLean(leans: EndingLean[]): EndingLean {
  return leans.length ? leans[leans.length - 1] : "indifferent";
}

export function leansFromHistory(story: BranchingStory, history: ChoiceStep[]): EndingLean[] {
  const byId = passageMap(story);
  const leans: EndingLean[] = [];
  for (const step of history) {
    const lean = byId.get(step.passageId)?.choices?.[step.choiceIndex]?.commitment?.lean;
    if (isEndingLean(lean)) leans.push(lean);
  }
  return leans;
}

/** Echo sentences for the commitments actually taken, in order, verbatim. */
export function commitmentEchoes(story: BranchingStory, history: ChoiceStep[]): string[] {
  const byId = passageMap(story);
  const echoes: string[] = [];
  for (const step of history) {
    const echo = byId.get(step.passageId)?.choices?.[step.choiceIndex]?.commitment?.echo;
    if (typeof echo === "string" && echo.trim()) echoes.push(echo);
  }
  return echoes;
}

/** Whether the choices already taken leave the player holding story.item.
 * "take" sets it. "give" and "lose" clear it. */
export function holdsItem(story: BranchingStory, history: ChoiceStep[]): boolean {
  const byId = passageMap(story);
  let holds = false;
  for (const step of history) {
    const action = byId.get(step.passageId)?.choices?.[step.choiceIndex]?.itemAction;
    if (action === "take") holds = true;
    else if (action === "give" || action === "lose") holds = false;
  }
  return holds;
}

/** Current { a, b } meter values from choice history, clamped at 0.
 * Stories without a `meters` field have no resource state and return null. */
export function meterState(
  story: BranchingStory,
  history: ChoiceStep[],
): { a: number; b: number } | null {
  if (!story.meters) return null;
  const byId = passageMap(story);
  const state = {
    a: story.meters.a.start,
    b: story.meters.b.start,
  };
  for (const step of history) {
    const cost = byId.get(step.passageId)?.choices?.[step.choiceIndex]?.cost;
    if (cost && (cost.meter === "a" || cost.meter === "b") && typeof cost.amount === "number") {
      state[cost.meter] = Math.max(0, state[cost.meter] - cost.amount);
    }
  }
  return state;
}

/** Whether a choice is offered given current item holding and meter state.
 * Applies item gating, meter `requires` and `cost` affordability, and the 0-meter
 * threshold rule at the fuse (hides "made-it") and climax (hides "took"). */
export function isChoiceOffered(
  choice: BranchingChoice,
  holding: boolean,
  meters: { a: number; b: number } | null,
): boolean {
  if (choice.requiresItem === true && !holding) return false;
  if (choice.requiresItem === false && holding) return false;
  if (meters) {
    if (choice.requires && meters[choice.requires.meter] < choice.requires.atLeast) return false;
    if (choice.cost && meters[choice.cost.meter] < choice.cost.amount) return false;
    const depleted = meters.a <= 0 || meters.b <= 0;
    if (depleted && choice.commitment?.timing === "made-it") return false;
    if (depleted && choice.commitment?.heed === "took") return false;
  }
  return true;
}

/** Short player label for a choice's meter cost/requirement (e.g. "−1 powder"
 * or "needs nerve ≥ 2"), without internal field words. */
export function choiceMeterLabel(
  story: BranchingStory,
  choice: BranchingChoice,
): string | null {
  if (!story.meters) return null;
  const parts: string[] = [];
  if (choice.cost && (choice.cost.meter === "a" || choice.cost.meter === "b")) {
    const m = story.meters[choice.cost.meter];
    if (m?.name) parts.push(`−${choice.cost.amount} ${m.name}`);
  }
  if (choice.requires && (choice.requires.meter === "a" || choice.requires.meter === "b")) {
    const m = story.meters[choice.requires.meter];
    if (m?.name) parts.push(`needs ${m.name} ≥ ${choice.requires.atLeast}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Current road position from choice history. Null when the story has no road. */
export function roadState(
  story: BranchingStory,
  history: ChoiceStep[],
): { miles: number; day: number; clock: number; food: number; strength: number } | null {
  if (!story.road) return null;
  const byId = passageMap(story);
  const state = {
    miles: 0,
    day: 1,
    clock: story.road.clock,
    food: story.road.food,
    strength: story.road.strength,
  };
  for (const step of history) {
    const t = byId.get(step.passageId)?.choices?.[step.choiceIndex]?.travel;
    if (!t) continue;
    state.miles += t.miles ?? 0;
    state.day += t.days ?? 0;
    state.clock -= t.days ?? 0;
    state.food = Math.max(0, state.food - (t.food ?? 0));
    state.strength = Math.max(0, state.strength - (t.strength ?? 0));
  }
  return state;
}

/** Why a travel choice cannot be taken, or null if it can. */
export function travelBlock(
  road: { clock: number; food: number; strength: number } | null,
  travel: ChoiceTravel | undefined,
  words: { food: string; strength: string },
): string | null {
  if (!road || !travel) return null;
  if ((travel.days ?? 0) > road.clock) return "Not enough days left on the clock.";
  if ((travel.food ?? 0) > road.food) return `Needs ${travel.food} ${words.food.toLowerCase()}. You have ${road.food}.`;
  if ((travel.strength ?? 0) > road.strength) return "Too spent for this.";
  return null;
}

/** Short label for a choice's travel cost. */
export function travelLabel(travel: ChoiceTravel | undefined): string | null {
  if (!travel) return null;
  const parts: string[] = [];
  if (travel.miles) parts.push(`${travel.miles} mi`);
  if (travel.days) parts.push(`${travel.days} day${travel.days === 1 ? "" : "s"}`);
  if (travel.food) parts.push(`−${travel.food} food`);
  if (travel.strength) parts.push(`−${travel.strength} strength`);
  return parts.length ? parts.join(" · ") : null;
}

// ── Graph validation (robustness against real generator output) ───
// The generator is a model; it WILL eventually emit a broken graph. validateStory
// is the reusable detector the player relies on to degrade gracefully (clear
// fallback) instead of crashing or stranding a kid in a wall. Promoted from the
// proof script's sanity() and extended with the loop-TRAP check (a reachable
// passage from which no ending can ever be reached).
export interface StoryFinding {
  level: "error" | "warn";
  code: "root" | "passages" | "start" | "no-start" | "dup-id" | "dead-end"
      | "dangling-next" | "unreachable" | "trap-no-ending" | "no-ending" | "shape"
      | "fact-gate" | "ending-state" | "cowboy" | "choice-count" | "commitment"
      | "diverge" | "diverge-options" | "texture" | "resolve-ending" | "companion" | "ending-coverage" | "timing" | "heed" | "item" | "blueprint" | "length" | "meters";
  message: string;
}

export interface StoryValidation {
  findings: StoryFinding[];
  /** No error-level findings ⇒ safe to play start-to-end. */
  playable: boolean;
}

// Passages reachable from start (forward walk over choices).
function reachableFromStart(story: BranchingStory, byId: Map<string, BranchingPassage>): Set<string> {
  const seen = new Set<string>();
  const stack: string[] = [story.start];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    for (const c of byId.get(id)!.choices ?? []) stack.push(c.next);
  }
  return seen;
}

// Passages from which SOME ending is reachable (reverse fixpoint from terminals).
// resolveEnding counts: the player jumps from it to an ending, so it is not a trap.
function canReachEnding(story: BranchingStory, byId: Map<string, BranchingPassage>): Set<string> {
  const ok = new Set<string>();
  for (const p of story.passages) if (isEnding(p) || p.resolveEnding === true) ok.add(p.id);
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of story.passages) {
      if (ok.has(p.id)) continue;
      for (const c of p.choices ?? []) {
        if (byId.has(c.next) && ok.has(c.next)) { ok.add(p.id); changed = true; break; }
      }
    }
  }
  return ok;
}

// Nodes within `maxDist` steps of `start`, including `start` at distance 0.
function ball(byId: Map<string, BranchingPassage>, start: string, maxDist: number): Set<string> {
  const seen = new Set<string>();
  if (!byId.has(start)) return seen;
  let frontier = [start];
  seen.add(start);
  for (let d = 0; d < maxDist; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const c of byId.get(id)?.choices ?? []) {
        if (!c || typeof c.next !== "string" || !byId.has(c.next) || seen.has(c.next)) continue;
        seen.add(c.next);
        next.push(c.next);
      }
    }
    frontier = next;
  }
  return seen;
}

export function validateStory(data: unknown): StoryValidation {
  const findings: StoryFinding[] = [];
  const err = (code: StoryFinding["code"], message: string) => findings.push({ level: "error", code, message });
  const warn = (code: StoryFinding["code"], message: string) => findings.push({ level: "warn", code, message });
  const done = (): StoryValidation => ({ findings, playable: findings.every((f) => f.level !== "error") });

  if (typeof data !== "object" || data === null) { err("root", "story is not an object"); return done(); }
  const s = data as BranchingStory;
  if (!Array.isArray(s.passages) || s.passages.length === 0) { err("passages", "passages must be a non-empty array"); return done(); }
  if (typeof s.start !== "string" || !s.start) { err("start", "start must be a non-empty string"); return done(); }
  const hasPassageCompanion = s.passages.some(
    (p) => typeof p?.companion?.name === "string" && Boolean(p.companion.name.trim()),
  );
  if ((typeof s.companion?.name !== "string" || !s.companion.name.trim()) && !hasPassageCompanion) {
    err("companion", "companion.name must be a non-empty string");
  }

  const byId = new Map<string, BranchingPassage>();
  for (const p of s.passages) {
    if (!p || typeof p.id !== "string" || !p.id) { err("shape", "a passage is missing an id"); continue; }
    if (byId.has(p.id)) warn("dup-id", `duplicate passage id "${p.id}" (last one wins)`);
    byId.set(p.id, p);
  }

  if (!byId.has(s.start)) err("no-start", `start "${s.start}" is not a passage`);

  for (const p of s.passages) {
    if (!p?.id) continue;
    const hasChoices = Array.isArray(p.choices) && p.choices.length > 0;
    if (p.resolveEnding === true) {
      if (p.ending) err("resolve-ending", `${p.id}: resolveEnding is not an ending`);
      if (hasChoices) err("resolve-ending", `${p.id}: resolveEnding must have no choices`);
      if (p.endingState) err("resolve-ending", `${p.id}: resolveEnding must not carry endingState`);
    }
    if (hasChoices && p.ending) warn("shape", `${p.id}: has both choices and ending:true (played as an ending)`);
    if (!hasChoices && p.ending !== true && p.resolveEnding !== true) warn("dead-end", `${p.id}: no choices and no ending:true — played as an ending, but mark it explicitly`);
    if (!isEnding(p) && p.resolveEnding !== true && (!hasChoices || (p.choices?.length ?? 0) < 2)) {
      err("choice-count", `${p.id}: non-ending passage has ${p.choices?.length ?? 0} choice(s); need 2 or 3`);
    }
    for (const c of p.choices ?? []) {
      if (!c || typeof c.next !== "string" || !c.next.trim()) {
        err("dangling-next", `${p.id}: choice "${(c?.text ?? "").slice(0, 60)}" is missing a required non-empty "next" passage id`);
      } else if (!byId.has(c.next)) {
        err("dangling-next", `${p.id}: choice → "${c.next}" (no such passage)`);
      }
    }
    checkCommitmentMoment(p, byId, err);
  }

  checkFuse(s, err);
  checkHeed(s, err);
  checkItem(s, byId, err);
  checkBlueprint(s, byId, err);
  checkDivergeOptions(s, byId, err);
  checkTextureChoices(s, byId, err);
  checkLength(s, err);
  checkMeters(s, byId, err);

  if (!s.passages.some((p) => isEnding(p))) err("no-ending", "the story has no ending passage");

  // Ending CATEGORY: every ending is a survival-at-a-cost in one of the three
  // canonical terminal states. Death is never an ending — an ending without a
  // valid endingState is rejected (the validator can't read prose, so the tag
  // is how "the protagonist survives to the aftermath" becomes machine-checkable).
  const VALID_STATES = new Set(ENDING_LEANS);
  for (const p of s.passages) {
    if (p?.id && isEnding(p) && !(p.endingState && VALID_STATES.has(p.endingState)))
      err("ending-state", `${p.id}: ending has no valid endingState (must be "broken", "indifferent", or "triumphant" — death is never an ending)`);
  }

  for (const lean of ENDING_LEANS) {
    const n = s.passages.filter((p) => p?.id && isEnding(p) && p.endingState === lean).length;
    if (n !== 1) err("ending-coverage", `expected exactly one "${lean}" ending, found ${n}`);
  }

  const resolves = s.passages.filter((p) => p?.resolveEnding === true);
  if (resolves.length !== 1) {
    err("resolve-ending", `expected exactly one resolveEnding passage, found ${resolves.length}`);
  }

  // Reachability (only meaningful once start resolves).
  if (byId.has(s.start)) {
    const reach = reachableFromStart(s, byId);
    // Endings are not linked by a button. The player jumps to them from
    // resolveEnding, so a reachable resolveEnding makes each ending reachable.
    if (resolves.length === 1 && reach.has(resolves[0].id)) {
      for (const p of s.passages) {
        if (p?.id && isEnding(p) && isEndingLean(p.endingState)) reach.add(p.id);
      }
    } else if (resolves.length === 1) {
      err("resolve-ending", `${resolves[0].id}: resolveEnding is not reachable from start`);
    }
    for (const p of s.passages) if (p?.id && !reach.has(p.id)) warn("unreachable", `${p.id}: unreachable from start`);
    const canEnd = canReachEnding(s, byId);
    for (const id of reach) {
      if (!canEnd.has(id)) err("trap-no-ending", `${id}: reachable, but NO ending can be reached from it (loop trap)`);
    }
  }

  return done();
}

// One commitment moment: 2 or 3 siblings, one key, different leans, different
// next ids, and no shared node before hop 3 (the passage after two private ones).
function checkCommitmentMoment(
  p: BranchingPassage,
  byId: Map<string, BranchingPassage>,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const choices = p.choices ?? [];
  const committed = choices.filter((c) => c?.commitment != null);
  if (committed.length === 0) return;
  if (committed.length !== choices.length) {
    err("commitment", `${p.id}: a commitment moment mixes committed and texture choices`);
  }
  const keys = new Set(committed.map((c) => (typeof c.commitment?.key === "string" ? c.commitment.key.trim() : "")));
  if (keys.size !== 1 || keys.has("")) {
    err("commitment", `${p.id}: sibling commitment options must share one non-empty key`);
  }
  const hasItemPair =
    committed.some((c) => c?.requiresItem === true) &&
    committed.some((c) => c?.requiresItem === false);
  if (hasItemPair) {
    const heldSlice = committed.filter((c) => c?.requiresItem !== false);
    const emptySlice = committed.filter((c) => c?.requiresItem !== true);
    for (const slice of [heldSlice, emptySlice]) {
      if (slice.length < 2 || slice.length > 3) {
        err("commitment", `${p.id}: a commitment moment has ${slice.length} visible option(s); need 2 or 3`);
      }
      const sliceLeans = slice.map((c) => c.commitment?.lean);
      if (new Set(sliceLeans).size !== sliceLeans.length || sliceLeans.some((l) => !isEndingLean(l))) {
        err("commitment", `${p.id}: commitment options must have different leans`);
      }
    }
  } else {
    if (committed.length < 2 || committed.length > 3) {
      err("commitment", `${p.id}: a commitment moment has ${committed.length} option(s); need 2 or 3`);
    }
    const leans = committed.map((c) => c.commitment?.lean);
    if (new Set(leans).size !== leans.length || leans.some((l) => !isEndingLean(l))) {
      err("commitment", `${p.id}: commitment options must have different leans`);
    }
  }
  const nexts = committed.map((c) => c.next);
  if (new Set(nexts).size !== nexts.length) {
    err("commitment", `${p.id}: sibling commitment choices must not share next`);
  }
  for (const c of committed) {
    if (typeof c.commitment?.echo !== "string" || !c.commitment.echo.trim()) {
      err("commitment", `${p.id}: commitment echo must be a non-empty sentence`);
    }
  }
  // Hop 1 is the branch's private decision passage (the choice's next). Each
  // branch must offer its own choice passage, must not step into a sibling's
  // opening passage, and must rejoin after that decision rather than staying
  // apart for the rest of the story.
  const opens = nexts.filter((id) => byId.has(id));
  const near = opens.map((id) => ball(byId, id, 1));
  const reach2 = opens.map((id) => ball(byId, id, 2));
  for (let i = 0; i < opens.length; i++) {
    const openP = byId.get(opens[i]);
    if (!openP || openP.resolveEnding === true || isEnding(openP) || (openP.choices?.length ?? 0) === 0) {
      err("diverge", `${p.id}: branch "${opens[i]}" must lead to a passage with choices`);
    }
    for (let j = i + 1; j < opens.length; j++) {
      if (near[i].has(opens[j])) {
        err("diverge", `${p.id}: branch "${opens[i]}" steps directly into sibling "${opens[j]}"`);
      }
      if (near[j].has(opens[i])) {
        err("diverge", `${p.id}: branch "${opens[j]}" steps directly into sibling "${opens[i]}"`);
      }
      const rejoins = [...reach2[i]].some((node) => node !== opens[i] && node !== opens[j] && reach2[j].has(node));
      if (!rejoins) {
        err("diverge", `${p.id}: branches "${opens[i]}" and "${opens[j]}" must rejoin after their decision`);
      }
    }
  }
}

function isCommitmentTiming(v: unknown): v is CommitmentTiming {
  return v === "made-it" || v === "missed-it";
}

// Stories with no commitment fields are legacy cartridges (1812, suffrage,
// reconstruction). They skip the fuse. A story that already has commitments
// needs exactly one timed key, with both timings on different next ids.
function checkFuse(
  story: BranchingStory,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const byKey = new Map<string, { timing: ChoiceCommitment["timing"]; next: string }[]>();
  for (const p of story.passages) {
    for (const c of p?.choices ?? []) {
      if (c?.commitment == null) continue;
      const key = typeof c.commitment.key === "string" ? c.commitment.key.trim() : "";
      const list = byKey.get(key) ?? [];
      list.push({ timing: c.commitment.timing, next: c.next });
      byKey.set(key, list);
    }
  }
  if (byKey.size === 0) return;

  const carries = (list: { timing: ChoiceCommitment["timing"] }[]) => list.some((o) => o.timing != null);
  const complete = (list: { timing: ChoiceCommitment["timing"] }[]) =>
    list.every((o) => isCommitmentTiming(o.timing)) && list.some((o) => o.timing === "made-it") && list.some((o) => o.timing === "missed-it");

  const entries = [...byKey.entries()];
  const carriers = entries.filter(([, list]) => carries(list));
  const fuses = entries.filter(([, list]) => complete(list));

  if (carriers.length !== 1) {
    err("timing", `expected exactly one commitment key to carry timing, found ${carriers.length}`);
  }

  if (fuses.length === 1) {
    const [fuseKey, list] = fuses[0];
    const madeNext = new Set(list.filter((o) => o.timing === "made-it").map((o) => o.next));
    const missedNext = new Set(list.filter((o) => o.timing === "missed-it").map((o) => o.next));
    for (const next of madeNext) {
      if (missedNext.has(next)) err("timing", `${fuseKey}: "made-it" and "missed-it" must use different next ids`);
    }
    for (const [key, opts] of entries) {
      if (key === fuseKey) continue;
      if (opts.some((o) => o.timing != null)) err("timing", `${key}: a non-fuse commitment must not set timing`);
    }
    if (carriers.length === 1) return;
  }

  for (const [key, list] of carriers) {
    if (list.some((o) => o.timing != null && !isCommitmentTiming(o.timing))) {
      err("timing", `${key}: timing must be "made-it" or "missed-it"`);
    }
    if (list.some((o) => o.timing == null)) {
      err("timing", `${key}: every option on the timed key must set timing`);
    }
    if (!list.some((o) => o.timing === "made-it") || !list.some((o) => o.timing === "missed-it")) {
      err("timing", `${key}: the timed key must include both "made-it" and "missed-it"`);
    }
  }
}

function isCommitmentHeed(v: unknown): v is CommitmentHeed {
  return v === "took" || v === "ignored";
}

// Same exemption as the fuse: no commitment fields means a legacy cartridge.
// A story that already has commitments needs one texWarning and one heed key,
// and that key must not be the fuse.
function checkHeed(
  story: BranchingStory,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const byKey = new Map<string, { heed: ChoiceCommitment["heed"]; timing: ChoiceCommitment["timing"]; next: string }[]>();
  for (const p of story.passages) {
    for (const c of p?.choices ?? []) {
      if (c?.commitment == null) continue;
      const key = typeof c.commitment.key === "string" ? c.commitment.key.trim() : "";
      const list = byKey.get(key) ?? [];
      list.push({ heed: c.commitment.heed, timing: c.commitment.timing, next: c.next });
      byKey.set(key, list);
    }
  }
  if (byKey.size === 0) return;

  const warnings = story.passages.filter((p) => typeof p?.texWarning === "string" && p.texWarning.trim());
  if (warnings.length !== 1) {
    err("heed", `expected exactly one texWarning, found ${warnings.length}`);
  }

  const entries = [...byKey.entries()];
  const timingKeys = new Set(entries.filter(([, list]) => list.some((o) => o.timing != null)).map(([key]) => key));
  const carries = (list: { heed: ChoiceCommitment["heed"] }[]) => list.some((o) => o.heed != null);
  const complete = (list: { heed: ChoiceCommitment["heed"] }[]) =>
    list.every((o) => isCommitmentHeed(o.heed)) && list.some((o) => o.heed === "took") && list.some((o) => o.heed === "ignored");

  const carriers = entries.filter(([, list]) => carries(list));
  const heeds = entries.filter(([, list]) => complete(list));

  if (carriers.length !== 1) {
    err("heed", `expected exactly one commitment key to carry heed, found ${carriers.length}`);
  }
  for (const [key] of carriers) {
    if (timingKeys.has(key)) err("heed", `${key}: the heed key must not be the key that uses timing`);
  }

  if (heeds.length === 1 && !timingKeys.has(heeds[0][0])) {
    const [heedKey, list] = heeds[0];
    const tookNext = new Set(list.filter((o) => o.heed === "took").map((o) => o.next));
    const ignoredNext = new Set(list.filter((o) => o.heed === "ignored").map((o) => o.next));
    for (const next of tookNext) {
      if (ignoredNext.has(next)) err("heed", `${heedKey}: "took" and "ignored" must use different next ids`);
    }
    for (const [key, opts] of entries) {
      if (key === heedKey) continue;
      if (opts.some((o) => o.heed != null)) err("heed", `${key}: a non-climax commitment must not set heed`);
    }
    if (carriers.length === 1) return;
  }

  for (const [key, list] of carriers) {
    if (list.some((o) => o.heed != null && !isCommitmentHeed(o.heed))) {
      err("heed", `${key}: heed must be "took" or "ignored"`);
    }
    if (list.some((o) => o.heed == null)) {
      err("heed", `${key}: every option on the heed key must set heed`);
    }
    if (!list.some((o) => o.heed === "took") || !list.some((o) => o.heed === "ignored")) {
      err("heed", `${key}: the heed key must include both "took" and "ignored"`);
    }
  }
}

const ITEM_ACTIONS: ItemAction[] = ["take", "give", "lose"];

function isItemAction(v: unknown): v is ItemAction {
  return v === "take" || v === "give" || v === "lose";
}

// No item field and no requiresItem: a legacy cartridge, or a story that
// does not use the object. A story that gates a choice must name the item,
// offer a take, leave one choice on that passage unlocked, and still have
// a path to an ending that never takes it.
function checkItem(
  story: BranchingStory,
  byId: Map<string, BranchingPassage>,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  let takes = 0;
  let gated = 0;
  for (const p of story.passages) {
    for (const c of p?.choices ?? []) {
      if (c?.itemAction != null && !isItemAction(c.itemAction)) {
        err("item", `${p?.id ?? "?"}: itemAction must be ${ITEM_ACTIONS.map((a) => `"${a}"`).join(", ")}`);
      }
      if (c?.itemAction === "take") takes++;
      if (c?.requiresItem === true) gated++;
    }
  }
  const hasItem = story.item != null;
  if (!hasItem && gated === 0) return;

  if (gated > 0 && !hasItem) {
    err("item", "a choice sets requiresItem but the story has no item");
  }
  if (gated > 0 && takes === 0) {
    err("item", "a choice sets requiresItem but no choice has itemAction \"take\"");
  }
  if (!hasItem) return;

  const id = story.item && typeof story.item.id === "string" ? story.item.id.trim() : "";
  const name = story.item && typeof story.item.name === "string" ? story.item.name.trim() : "";
  if (!id || !name) err("item", "story.item must be one object with a non-empty id and name");
  if (takes === 0) err("item", "story.item needs at least one choice with itemAction \"take\"");
  if (gated === 0) err("item", "story.item needs at least one choice with requiresItem");

  for (const p of story.passages) {
    const choices = p?.choices ?? [];
    if (choices.length > 0 && choices.every((c) => c?.requiresItem === true)) {
      err("item", `${p.id}: every choice requires the item`);
    }
    if (choices.length > 0 && choices.every((c) => c?.requiresItem === false)) {
      err("item", `${p.id}: every choice requires not holding the item`);
    }
  }

  const arrival = new Map<string, Set<boolean>>();
  const seen = new Set<string>();
  const queue: { id: string; holding: boolean }[] = [{ id: story.start, holding: false }];
  while (queue.length) {
    const { id, holding } = queue.shift()!;
    const mark = `${id}:${holding ? 1 : 0}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    const p = byId.get(id);
    if (!p) continue;
    const states = arrival.get(id) ?? new Set<boolean>();
    states.add(holding);
    arrival.set(id, states);
    for (const c of p.choices ?? []) {
      if (c?.requiresItem === true && !holding) continue;
      if (c?.requiresItem === false && holding) continue;
      let nextHolding = holding;
      if (c?.itemAction === "take") nextHolding = true;
      else if (c?.itemAction === "give" || c?.itemAction === "lose") nextHolding = false;
      if (typeof c?.next === "string") queue.push({ id: c.next, holding: nextHolding });
    }
  }

  for (const p of story.passages) {
    const choices = p?.choices ?? [];
    if (!choices.some((c) => c?.requiresItem === true)) continue;
    const states = arrival.get(p.id);
    const onlyWithout = !!states && states.size > 0 && ![...states].some((h) => h);
    const hasFree = choices.some((c) => c?.requiresItem !== true);
    if (onlyWithout && !hasFree) {
      err("item", `${p.id}: requiresItem is only reachable without the item, and every choice requires it`);
    }
  }

  const walked = new Set<string>();
  const open = [story.start];
  let reachedEnd = false;
  while (open.length) {
    const id = open.shift()!;
    if (walked.has(id)) continue;
    walked.add(id);
    const p = byId.get(id);
    if (!p) continue;
    if (isEnding(p) || p.resolveEnding === true) { reachedEnd = true; break; }
    for (const c of p.choices ?? []) {
      if (c?.itemAction === "take" || c?.requiresItem === true) continue;
      if (typeof c?.next === "string") open.push(c.next);
    }
  }
  if (!reachedEnd) err("item", "a path that never takes the item must still reach an ending");
}

type BlueprintStage = 0 | 1 | 2 | 3;
type CommitmentSlot = "early" | "fuse" | "climax";

// Fixed nine-slot blueprint. Runs only on stories that already have commitments
// so legacy cartridges (1812, suffrage, reconstruction) stay exempt.
function checkBlueprint(
  story: BranchingStory,
  byId: Map<string, BranchingPassage>,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const byKey = new Map<string, { timing: ChoiceCommitment["timing"]; heed: ChoiceCommitment["heed"] }[]>();
  for (const p of story.passages) {
    for (const c of p?.choices ?? []) {
      if (c?.commitment == null) continue;
      const key = typeof c.commitment.key === "string" ? c.commitment.key.trim() : "";
      const list = byKey.get(key) ?? [];
      list.push({ timing: c.commitment.timing, heed: c.commitment.heed });
      byKey.set(key, list);
    }
  }
  if (byKey.size === 0) return;

  const reported = new Set<string>();
  const fail = (message: string) => {
    if (reported.has(message)) return;
    reported.add(message);
    err("blueprint", message);
  };

  // Slot 9: endings carry no commitment, timing, or heed, and cover all three states.
  for (const p of story.passages) {
    if (!p?.id || p.ending !== true) continue;
    if ((p.choices ?? []).some((c) => c?.commitment != null)) {
      fail(`${p.id}: ending passage must not carry commitment, timing, or heed`);
    }
  }
  for (const lean of ENDING_LEANS) {
    const count = story.passages.filter((p) => p?.id && isEnding(p) && p.endingState === lean).length;
    if (count !== 1) fail(`blueprint requires one "${lean}" ending passage, found ${count}`);
  }

  // Slot 8: exactly one resolveEnding passage, reachable from every commitment branch.
  const resolves = story.passages.filter((p) => p?.resolveEnding === true);
  if (resolves.length !== 1) {
    fail(`blueprint requires one resolveEnding passage, found ${resolves.length}`);
  } else {
    const resolve = resolves[0];
    if (resolve.ending || resolve.endingState || (resolve.choices?.length ?? 0) > 0) {
      fail(`${resolve.id}: resolveEnding must have no choices and no endingState`);
    }
    const canReachResolve = new Set<string>([resolve.id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const p of story.passages) {
        if (!p?.id || canReachResolve.has(p.id)) continue;
        for (const c of p.choices ?? []) {
          if (typeof c?.next === "string" && byId.has(c.next) && canReachResolve.has(c.next)) {
            canReachResolve.add(p.id);
            changed = true;
            break;
          }
        }
      }
    }
    if (byId.has(story.start) && !canReachResolve.has(story.start)) {
      fail(`${resolve.id}: resolveEnding is not reachable from start`);
    }
    for (const p of story.passages) {
      if (!p?.id) continue;
      for (const c of p.choices ?? []) {
        if (c?.commitment == null) continue;
        if (typeof c.next !== "string" || !byId.has(c.next) || !canReachResolve.has(c.next)) {
          fail(`${p.id}: commitment branch "${c?.next ?? ""}" cannot reach resolveEnding`);
        }
      }
    }
  }

  // Slot 3: story.item exists (and a "take" exists before the fuse, checked below).
  const itemId = typeof story.item?.id === "string" ? story.item.id.trim() : "";
  const itemName = typeof story.item?.name === "string" ? story.item.name.trim() : "";
  if (!itemId || !itemName) {
    fail("blueprint requires story.item with non-empty id and name");
  }

  // Slots 2, 5, 7: classify the three commitment keys.
  const slotByKey = new Map<string, CommitmentSlot>();
  const earlyKeys: string[] = [];
  const fuseKeys: string[] = [];
  const climaxKeys: string[] = [];
  for (const [key, opts] of byKey.entries()) {
    if (!key) continue;
    const anyTiming = opts.some((o) => o.timing != null);
    const anyHeed = opts.some((o) => o.heed != null);
    if (!anyTiming && !anyHeed) {
      earlyKeys.push(key);
      slotByKey.set(key, "early");
    } else if (anyTiming && !anyHeed) {
      fuseKeys.push(key);
      slotByKey.set(key, "fuse");
    } else if (anyHeed && !anyTiming) {
      climaxKeys.push(key);
      slotByKey.set(key, "climax");
    } else {
      fail(`${key}: commitment key must not mix timing and heed`);
    }
  }
  if (byKey.size !== 3 || earlyKeys.length !== 1 || fuseKeys.length !== 1 || climaxKeys.length !== 1) {
    fail("blueprint requires three commitments: early (no timing, no heed), fuse (timing, no heed), and climax (heed, no timing)");
  }

  if (!byId.has(story.start)) return;

  const passageSlot = (p: BranchingPassage): CommitmentSlot | null => {
    for (const c of p.choices ?? []) {
      if (c?.commitment == null) continue;
      const key = typeof c.commitment.key === "string" ? c.commitment.key.trim() : "";
      return slotByKey.get(key) ?? null;
    }
    return null;
  };

  // Walk from start tracking commitment order, companion before early, and item take before fuse.
  const seen = new Set<string>();
  const queue: { id: string; stage: BlueprintStage; hasCompanion: boolean; depth: number }[] = [
    { id: story.start, stage: 0, hasCompanion: false, depth: 0 },
  ];
  const stagesAt = new Map<string, Set<BlueprintStage>>();
  const climaxIds = new Set<string>();
  let visitedEarly = false;
  let visitedFuse = false;
  let visitedClimax = false;
  let anyCompanionBeforeEarly = false;
  let hasTakeBeforeFuse = false;

  while (queue.length) {
    const { id, stage, hasCompanion, depth } = queue.shift()!;
    const cappedDepth = Math.min(depth, 3);
    const mark = `${id}:${stage}:${hasCompanion ? 1 : 0}:${cappedDepth}`;
    if (seen.has(mark)) continue;
    seen.add(mark);

    const p = byId.get(id);
    if (!p) continue;
    const slot = passageSlot(p);

    const stages = stagesAt.get(id) ?? new Set<BlueprintStage>();
    stages.add(stage);
    stagesAt.set(id, stages);

    let nextCompanion = hasCompanion;
    if (p.companion != null) {
      const cName = typeof p.companion.name === "string" ? p.companion.name.trim() : "";
      const cRole = typeof p.companion.role === "string" ? p.companion.role.trim() : "";
      if (!cName || !cRole) {
        fail(`${p.id}: companion must set non-empty name and role`);
      } else if (stage !== 0 || slot !== null) {
        fail(`${p.id}: companion must be set on a passage before the early commitment`);
      } else if (depth > 2) {
        fail(`${p.id}: companion must be set by the third passage`);
      } else {
        nextCompanion = true;
        anyCompanionBeforeEarly = true;
      }
    }

    if ((stage === 0 || stage === 1) && slot !== "fuse" && slot !== "climax") {
      if ((p.choices ?? []).some((c) => c?.itemAction === "take")) {
        hasTakeBeforeFuse = true;
      }
    }

    let nextStage: BlueprintStage = stage;
    if (slot === "early") {
      visitedEarly = true;
      if (stage !== 0) {
        fail(`${p.id}: early commitment must appear before fuse and climax`);
      }
      if (!nextCompanion) {
        fail(`${p.id}: companion must be set on a passage before the early commitment`);
      }
      nextStage = 1;
    } else if (slot === "fuse") {
      visitedFuse = true;
      if (stage === 0) {
        fail(`${p.id}: fuse commitment appears before the early commitment`);
      } else if (stage !== 1) {
        fail(`${p.id}: fuse commitment must appear after early and before climax`);
      }
      nextStage = 2;
    } else if (slot === "climax") {
      visitedClimax = true;
      climaxIds.add(p.id);
      if (stage < 2) {
        fail(`${p.id}: climax commitment appears before the fuse`);
      } else if (stage !== 2) {
        fail(`${p.id}: climax commitment must appear last`);
      }
      nextStage = 3;
    } else if (p.resolveEnding === true) {
      if (stage !== 3) {
        fail(`${p.id}: resolveEnding reached before all three commitments`);
      }
      continue;
    } else if (isEnding(p)) {
      fail(`${p.id}: branch reaches an ending directly instead of resolveEnding`);
      continue;
    }

    for (const c of p.choices ?? []) {
      if (typeof c?.next === "string" && byId.has(c.next)) {
        queue.push({ id: c.next, stage: nextStage, hasCompanion: nextCompanion, depth: cappedDepth + 1 });
      }
    }
  }

  if (earlyKeys.length === 1 && fuseKeys.length === 1 && climaxKeys.length === 1) {
    if (!visitedEarly || !visitedFuse || !visitedClimax) {
      fail("all three commitments (early, fuse, climax) must be reachable in order from start");
    }
  }
  if (!anyCompanionBeforeEarly) {
    fail("companion must be set on a passage before the early commitment");
  }
  if (!hasTakeBeforeFuse) {
    fail('at least one choice before the fuse must set itemAction "take"');
  }

  // Slot 6: texWarning is on the passage leading into the climax commitment, not earlier and not after.
  const warnings = story.passages.filter((p) => typeof p?.texWarning === "string" && p.texWarning.trim());
  if (warnings.length !== 1) {
    fail(`blueprint requires one texWarning passage, found ${warnings.length}`);
  } else if (climaxIds.size > 0) {
    const w = warnings[0];
    const wStages = stagesAt.get(w.id);
    const onClimax = climaxIds.size === 1 && climaxIds.has(w.id) && !!wStages && wStages.size === 1 && wStages.has(2);
    const choices = w.choices ?? [];
    const leadsDirectlyToClimax =
      passageSlot(w) === null &&
      !!wStages &&
      wStages.size === 1 &&
      wStages.has(2) &&
      choices.length > 0 &&
      choices.every((c) => typeof c?.next === "string" && climaxIds.has(c.next));

    let coversAllPathsToClimax = false;
    if (leadsDirectlyToClimax) {
      const seenWithoutW = new Set<string>();
      const open = [story.start];
      let bypassed = false;
      while (open.length) {
        const cur = open.shift()!;
        if (cur === w.id || seenWithoutW.has(cur)) continue;
        seenWithoutW.add(cur);
        if (climaxIds.has(cur)) {
          bypassed = true;
          break;
        }
        for (const c of byId.get(cur)?.choices ?? []) {
          if (typeof c?.next === "string" && byId.has(c.next)) open.push(c.next);
        }
      }
      coversAllPathsToClimax = !bypassed;
    }

    if (!onClimax && !(leadsDirectlyToClimax && coversAllPathsToClimax)) {
      const isAfter =
        w.resolveEnding === true ||
        isEnding(w) ||
        (!!wStages && [...wStages].some((st) => st >= 3));
      fail(
        isAfter
          ? `${w.id}: texWarning appears after the climax commitment`
          : `${w.id}: texWarning must be on the passage leading into the climax commitment, not earlier`,
      );
    }
  }
}

function nextChoicePassage(
  byId: Map<string, BranchingPassage>,
  startId: string,
): BranchingPassage | undefined {
  if (typeof startId !== "string" || !byId.has(startId)) return undefined;
  const p = byId.get(startId)!;
  if (p.resolveEnding === true || isEnding(p)) return undefined;
  if ((p.choices?.length ?? 0) > 0) return p;
  return undefined;
}

function visibleChoicesFor(choices: BranchingChoice[], holding?: boolean): BranchingChoice[] {
  if (holding === true) return choices.filter((c) => c?.requiresItem !== false);
  if (holding === false) return choices.filter((c) => c?.requiresItem !== true);
  return choices;
}

function choiceTextSet(choices: BranchingChoice[]): Set<string> {
  const out = new Set<string>();
  for (const c of choices) {
    const t = typeof c?.text === "string" ? c.text.trim() : "";
    if (t) out.add(t);
  }
  return out;
}

function firstSentence(text: unknown): string {
  if (typeof text !== "string") return "";
  const trimmed = text.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^[^.!?]+[.!?]?/);
  return (match ? match[0] : trimmed).replace(/\s+/g, " ").trim().toLowerCase();
}

// Each of the four load-bearing splits (early commitment, fuse, item take-or-not,
// climax heed) must lead on each side to a choice passage with a different first
// sentence and at least one choice text the other side lacks, then rejoin.
// Legacy stories without commitments stay exempt.
function checkDivergeOptions(
  story: BranchingStory,
  byId: Map<string, BranchingPassage>,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const hasCommitments = story.passages.some((p) =>
    (p?.choices ?? []).some((c) => c?.commitment != null),
  );
  if (!hasCommitments) return;

  const reported = new Set<string>();
  const fail = (message: string) => {
    if (reported.has(message)) return;
    reported.add(message);
    err("diverge-options", message);
  };

  const compareChoiceLists = (
    label: string,
    choicesA: BranchingChoice[],
    choicesB: BranchingChoice[],
  ): void => {
    const setA = choiceTextSet(choicesA);
    const setB = choiceTextSet(choicesB);
    if (setA.size === 0 || setB.size === 0) return;
    const aSubB = [...setA].every((t) => setB.has(t));
    const bSubA = [...setB].every((t) => setA.has(t));
    if (aSubB && bSubA) {
      fail(`${label}: sibling branches offer the same choice options`);
      return;
    }
    if (bSubA) {
      const extras = choicesA.filter((c) => {
        const t = typeof c?.text === "string" ? c.text.trim() : "";
        return t && !setB.has(t);
      });
      if (extras.length > 0 && extras.every((c) => c?.requiresItem === true)) {
        fail(`${label}: empty side is a subset of holding side and extra options are all requiresItem with no replacement`);
      } else {
        fail(`${label}: one branch offers only a subset of its sibling's choice options`);
      }
      return;
    }
    if (aSubB) {
      const extras = choicesB.filter((c) => {
        const t = typeof c?.text === "string" ? c.text.trim() : "";
        return t && !setA.has(t);
      });
      if (extras.length > 0 && extras.every((c) => c?.requiresItem === true)) {
        fail(`${label}: empty side is a subset of holding side and extra options are all requiresItem with no replacement`);
      } else {
        fail(`${label}: one branch offers only a subset of its sibling's choice options`);
      }
    }
  };

  const compareBranchPair = (
    label: string,
    cA: BranchingChoice,
    cB: BranchingChoice,
    forceHoldA?: boolean,
    forceHoldB?: boolean,
  ): void => {
    if (typeof cA?.next !== "string" || typeof cB?.next !== "string") return;
    if (!byId.has(cA.next) || !byId.has(cB.next)) return;
    if (cA.next === cB.next) {
      fail(`${label}: split choices share next passage "${cA.next}"`);
      return;
    }
    const pA = nextChoicePassage(byId, cA.next);
    const pB = nextChoicePassage(byId, cB.next);
    if (!pA) {
      fail(`${label}: branch "${cA.next}" must have choices`);
      return;
    }
    if (!pB) {
      fail(`${label}: branch "${cB.next}" must have choices`);
      return;
    }
    const sentA = firstSentence(pA.text);
    const sentB = firstSentence(pB.text);
    if (!sentA || !sentB || sentA === sentB) {
      fail(`${label} (${pA.id} vs ${pB.id}): first sentence of both branch passages is identical`);
    }
    const reachA = ball(byId, pA.id, 2);
    const reachB = ball(byId, pB.id, 2);
    const rejoins = [...reachA].some((node) => node !== pA.id && node !== pB.id && reachB.has(node));
    if (!rejoins) {
      fail(`${label} (${pA.id} vs ${pB.id}): branches must rejoin after their decision`);
    }

    const holdA = forceHoldA ?? (cA.requiresItem === true ? true : cA.requiresItem === false ? false : undefined);
    const holdB = forceHoldB ?? (cB.requiresItem === true ? true : cB.requiresItem === false ? false : undefined);
    const listA = visibleChoicesFor(pA.choices ?? [], holdA);
    const listB = visibleChoicesFor(pB.choices ?? [], holdB);
    compareChoiceLists(`${label} (${pA.id} vs ${pB.id})`, listA, listB);
    if (holdA === undefined && holdB === undefined) {
      const hasGated =
        (pA.choices ?? []).some((c) => c?.requiresItem != null) ||
        (pB.choices ?? []).some((c) => c?.requiresItem != null);
      if (hasGated) {
        compareChoiceLists(
          `${label} without item (${pA.id} vs ${pB.id})`,
          visibleChoicesFor(pA.choices ?? [], false),
          visibleChoicesFor(pB.choices ?? [], false),
        );
      }
    }
  };

  for (const p of story.passages) {
    if (!p?.id) continue;
    const choices = p.choices ?? [];
    const committed = choices.filter((c) => c?.commitment != null);

    if (committed.length >= 2) {
      const hasTiming = committed.some((c) => c.commitment?.timing != null);
      const hasHeed = committed.some((c) => c.commitment?.heed != null);

      // 1. Early commitment — companion still here vs gone.
      if (!hasTiming && !hasHeed) {
        for (let i = 0; i < committed.length; i++) {
          for (let j = i + 1; j < committed.length; j++) {
            compareBranchPair(`early (${p.id})`, committed[i], committed[j]);
          }
        }
      }

      // 2. Fuse — made-it vs missed-it.
      if (hasTiming) {
        const made = committed.filter((c) => c.commitment?.timing === "made-it");
        const missed = committed.filter((c) => c.commitment?.timing === "missed-it");
        for (const m of made) {
          for (const x of missed) {
            compareBranchPair(`fuse (${p.id})`, m, x);
          }
        }
      }

      // 4. Climax heed — took vs ignored.
      if (hasHeed) {
        const took = committed.filter((c) => c.commitment?.heed === "took");
        const ignored = committed.filter((c) => c.commitment?.heed === "ignored");
        for (const t of took) {
          for (const x of ignored) {
            compareBranchPair(`climax (${p.id})`, t, x);
          }
        }
      }
    }

    // 3a. Item take-or-not — holding the object vs not holding it.
    const takes = choices.filter((c) => c?.itemAction === "take");
    const nonTakes = choices.filter((c) => c && c.itemAction !== "take");
    if (takes.length > 0 && nonTakes.length > 0) {
      for (const cTake of takes) {
        for (const cLeave of nonTakes) {
          compareBranchPair(`item-take (${p.id})`, cTake, cLeave, true, false);
        }
      }
    }
  }

  // 3b. Item gate — at the first later choice point where requiresItem is offered,
  // the empty path must see a replacement option rather than a subset.
  if (!byId.has(story.start) || !story.item) return;

  const arrival = new Map<string, Set<boolean>>();
  const seenAll = new Set<string>();
  const allQueue: { id: string; holding: boolean }[] = [{ id: story.start, holding: false }];
  while (allQueue.length) {
    const { id, holding } = allQueue.shift()!;
    const mark = `${id}:${holding ? 1 : 0}`;
    if (seenAll.has(mark)) continue;
    seenAll.add(mark);
    const p = byId.get(id);
    if (!p) continue;
    const states = arrival.get(id) ?? new Set<boolean>();
    states.add(holding);
    arrival.set(id, states);
    for (const c of p.choices ?? []) {
      if (c?.requiresItem === true && !holding) continue;
      if (c?.requiresItem === false && holding) continue;
      let nextHolding = holding;
      if (c?.itemAction === "take") nextHolding = true;
      else if (c?.itemAction === "give" || c?.itemAction === "lose") nextHolding = false;
      if (typeof c?.next === "string" && byId.has(c.next)) {
        allQueue.push({ id: c.next, holding: nextHolding });
      }
    }
  }

  const firstRequiresItemIds = new Set<string>();
  const seenFirst = new Set<string>();
  const firstQueue: { id: string; holding: boolean }[] = [{ id: story.start, holding: false }];
  while (firstQueue.length) {
    const { id, holding } = firstQueue.shift()!;
    const mark = `${id}:${holding ? 1 : 0}`;
    if (seenFirst.has(mark)) continue;
    seenFirst.add(mark);
    const p = byId.get(id);
    if (!p) continue;
    if (holding && (p.choices ?? []).some((c) => c?.requiresItem === true)) {
      firstRequiresItemIds.add(id);
      continue;
    }
    for (const c of p.choices ?? []) {
      if (c?.requiresItem === true && !holding) continue;
      if (c?.requiresItem === false && holding) continue;
      let nextHolding = holding;
      if (c?.itemAction === "take") nextHolding = true;
      else if (c?.itemAction === "give" || c?.itemAction === "lose") nextHolding = false;
      if (typeof c?.next === "string" && byId.has(c.next)) {
        firstQueue.push({ id: c.next, holding: nextHolding });
      }
    }
  }

  for (const id of firstRequiresItemIds) {
    const p = byId.get(id);
    if (!p) continue;
    const states = arrival.get(id);
    const heldChoices = visibleChoicesFor(p.choices ?? [], true);
    if (states?.has(false)) {
      const emptyChoices = visibleChoicesFor(p.choices ?? [], false);
      compareChoiceLists(`item (${p.id})`, heldChoices, emptyChoices);
    }
  }
}

// Every choice outside the four load-bearing decisions (the three commitments
// and the item take-or-not split) is texture: its target passage must also be
// reachable from each sibling choice within one hop.
function checkTextureChoices(
  story: BranchingStory,
  byId: Map<string, BranchingPassage>,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const hasCommitments = story.passages.some((p) =>
    (p?.choices ?? []).some((c) => c?.commitment != null),
  );
  if (!hasCommitments) return;

  for (const p of story.passages) {
    if (!p?.id || isEnding(p) || p.resolveEnding === true) continue;
    const choices = p.choices ?? [];
    if (choices.length < 2) continue;
    const isCommitment = choices.some((c) => c?.commitment != null);
    const isItemTakeSplit =
      choices.some((c) => c?.itemAction === "take") &&
      choices.some((c) => c && c.itemAction !== "take");
    if (isCommitment || isItemTakeSplit) continue;

    for (let i = 0; i < choices.length; i++) {
      const c = choices[i];
      if (!c || typeof c.next !== "string" || !byId.has(c.next)) continue;
      for (let j = 0; j < choices.length; j++) {
        if (i === j) continue;
        const sib = choices[j];
        if (!sib || typeof sib.next !== "string" || !byId.has(sib.next)) continue;
        if (!ball(byId, sib.next, 1).has(c.next)) {
          err(
            "texture",
            `${p.id}: texture choice "${c.text}" -> "${c.next}" is not reachable from sibling "${sib.next}" within one hop`,
          );
          break;
        }
      }
    }
  }
}

const MAX_SPAN_PASSAGES = 24;
const MAX_DEPTH_PASSAGES = 18;

// Stories with commitments follow the nine-slot blueprint and stop: at most 24
// passages for span (or when scope is omitted) and at most 18 for depth.
// Legacy cartridges without commitments stay exempt.
function checkLength(
  story: BranchingStory,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const hasCommitments = story.passages.some((p) =>
    (p?.choices ?? []).some((c) => c?.commitment != null),
  );
  if (!hasCommitments) return;

  const isDepth = story.scope === "depth";
  const cap = isDepth ? MAX_DEPTH_PASSAGES : MAX_SPAN_PASSAGES;
  if (story.passages.length > cap) {
    err(
      "length",
      `story has ${story.passages.length} passages; max is ${cap} for ${isDepth ? "depth" : "span"}`,
    );
  }
}

function isMeterKey(v: unknown): v is MeterKey {
  return v === "a" || v === "b";
}

// Validates optional story-named meters on commitment stories. Stories without
// a `meters` field (including legacy 1812, suffrage, reconstruction) skip this
// check unless a choice mistakenly sets `cost` or `requires`.
function checkMeters(
  story: BranchingStory,
  byId: Map<string, BranchingPassage>,
  err: (code: StoryFinding["code"], message: string) => void,
): void {
  const anyChoiceUsesMeters = story.passages.some((p) =>
    (p?.choices ?? []).some((c) => c?.cost != null || c?.requires != null),
  );
  if (story.meters == null) {
    if (anyChoiceUsesMeters) {
      err("meters", "a choice sets cost or requires, but story.meters is not defined");
    }
    return;
  }

  const hasCommitments = story.passages.some((p) =>
    (p?.choices ?? []).some((c) => c?.commitment != null),
  );
  if (!hasCommitments) return;

  if (typeof story.meters !== "object") {
    err("meters", "story.meters must be an object with keys a and b");
    return;
  }

  const meterKeys = Object.keys(story.meters);
  if (meterKeys.some((k) => k !== "a" && k !== "b")) {
    err("meters", "story.meters may only define meters a and b");
  }

  let validMeters = true;
  for (const key of ["a", "b"] as const) {
    const m = (story.meters as unknown as Record<string, unknown>)[key] as StoryMeter | undefined;
    if (!m || typeof m !== "object") {
      err("meters", `meters.${key} must be an object with id, name, and start`);
      validMeters = false;
      continue;
    }
    const extraFields = Object.keys(m).filter((f) => f !== "id" && f !== "name" && f !== "start");
    if (extraFields.length > 0) {
      err("meters", `meters.${key} has unexpected field(s): ${extraFields.join(", ")}`);
      validMeters = false;
    }
    if (typeof m.id !== "string" || !m.id.trim()) {
      err("meters", `meters.${key}.id must be a non-empty string`);
      validMeters = false;
    }
    if (typeof m.name !== "string" || !m.name.trim()) {
      err("meters", `meters.${key}.name must be a non-empty string`);
      validMeters = false;
    }
    if (m.start !== 2 && m.start !== 3 && m.start !== 4) {
      err("meters", `meters.${key}.start must be 2, 3, or 4`);
      validMeters = false;
    }
  }

  let costCount = 0;
  let requiresCount = 0;

  for (const p of story.passages) {
    if (!p?.id) continue;
    const choices = p.choices ?? [];
    const isItemTakeSplit =
      choices.some((c) => c?.itemAction === "take") &&
      choices.some((c) => c && c.itemAction !== "take");

    for (const c of choices) {
      if (!c) continue;
      const isLoadBearing = c.commitment != null || isItemTakeSplit;
      if (c.cost != null) {
        costCount++;
        if (!isLoadBearing) {
          err("meters", `${p.id}: texture choice "${c.text}" must not set cost`);
        }
        const costFields = typeof c.cost === "object" ? Object.keys(c.cost) : [];
        if (
          typeof c.cost !== "object" ||
          !isMeterKey(c.cost.meter) ||
          (c.cost.amount !== 1 && c.cost.amount !== 2) ||
          costFields.some((f) => f !== "meter" && f !== "amount")
        ) {
          err("meters", `${p.id}: cost must set meter ("a" | "b") and amount (1 | 2)`);
        }
      }
      if (c.requires != null) {
        requiresCount++;
        if (!isLoadBearing) {
          err("meters", `${p.id}: texture choice "${c.text}" must not set requires`);
        }
        const reqFields = typeof c.requires === "object" ? Object.keys(c.requires) : [];
        if (
          typeof c.requires !== "object" ||
          !isMeterKey(c.requires.meter) ||
          (c.requires.atLeast !== 1 && c.requires.atLeast !== 2) ||
          reqFields.some((f) => f !== "meter" && f !== "atLeast")
        ) {
          err("meters", `${p.id}: requires must set meter ("a" | "b") and atLeast (1 | 2)`);
        }
      }
    }
  }

  if (costCount < 1) {
    err("meters", "at least one load-bearing choice must set cost");
  }
  if (requiresCount < 1) {
    err("meters", "at least one load-bearing choice must set requires");
  }

  if (!validMeters || !byId.has(story.start)) return;

  const startMeters = { a: story.meters.a.start, b: story.meters.b.start };

  // A path that never spends must still reach resolveEnding.
  const freeSeen = new Set<string>();
  const freeQueue: { id: string; holding: boolean }[] = [{ id: story.start, holding: false }];
  let freeReachedResolve = false;
  while (freeQueue.length) {
    const { id, holding } = freeQueue.shift()!;
    const mark = `${id}:${holding ? 1 : 0}`;
    if (freeSeen.has(mark)) continue;
    freeSeen.add(mark);
    const p = byId.get(id);
    if (!p) continue;
    if (p.resolveEnding === true) {
      freeReachedResolve = true;
      break;
    }
    for (const c of p.choices ?? []) {
      if (!c || c.cost != null) continue;
      if (!isChoiceOffered(c, holding, startMeters)) continue;
      let nextHolding = holding;
      if (c.itemAction === "take") nextHolding = true;
      else if (c.itemAction === "give" || c.itemAction === "lose") nextHolding = false;
      if (typeof c.next === "string" && byId.has(c.next)) {
        freeQueue.push({ id: c.next, holding: nextHolding });
      }
    }
  }
  if (!freeReachedResolve) {
    err("meters", "a path that never spends must still reach resolveEnding");
  }

  // Every reachable (passage, holding, a, b) state on a non-terminal passage
  // must offer at least one legal choice so a depleted meter never strands the player.
  const stateSeen = new Set<string>();
  const stateQueue: { id: string; holding: boolean; a: number; b: number }[] = [
    { id: story.start, holding: false, a: startMeters.a, b: startMeters.b },
  ];
  const strandedReported = new Set<string>();
  while (stateQueue.length) {
    const { id, holding, a, b } = stateQueue.shift()!;
    const mark = `${id}:${holding ? 1 : 0}:${a}:${b}`;
    if (stateSeen.has(mark)) continue;
    stateSeen.add(mark);
    const p = byId.get(id);
    if (!p || p.resolveEnding === true || isEnding(p)) continue;
    const offered = (p.choices ?? []).filter((c) => c && isChoiceOffered(c, holding, { a, b }));
    if (offered.length === 0) {
      if (!strandedReported.has(p.id)) {
        strandedReported.add(p.id);
        err("meters", `${p.id}: reachable meter state (${a}, ${b}) leaves zero legal choices`);
      }
      continue;
    }
    for (const c of offered) {
      let nextHolding = holding;
      if (c.itemAction === "take") nextHolding = true;
      else if (c.itemAction === "give" || c.itemAction === "lose") nextHolding = false;
      let nextA = a;
      let nextB = b;
      if (c.cost && isMeterKey(c.cost.meter) && typeof c.cost.amount === "number") {
        if (c.cost.meter === "a") nextA = Math.max(0, nextA - c.cost.amount);
        else nextB = Math.max(0, nextB - c.cost.amount);
      }
      if (typeof c.next === "string" && byId.has(c.next)) {
        stateQueue.push({ id: c.next, holding: nextHolding, a: nextA, b: nextB });
      }
    }
  }
}
