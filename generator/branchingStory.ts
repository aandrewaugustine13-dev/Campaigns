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
  /** The id of the first passage. */
  start: string;
  passages: BranchingPassage[];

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
      | "diverge" | "resolve-ending" | "companion" | "ending-coverage" | "timing" | "heed";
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
  if (typeof s.companion?.name !== "string" || !s.companion.name.trim()) {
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
      if (!c || typeof c.next !== "string" || !byId.has(c.next)) err("dangling-next", `${p.id}: choice → "${c?.next}" (no such passage)`);
    }
    checkCommitmentMoment(p, byId, err);
  }

  checkFuse(s, err);
  checkHeed(s, err);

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
  if (committed.length < 2 || committed.length > 3) {
    err("commitment", `${p.id}: a commitment moment has ${committed.length} option(s); need 2 or 3`);
  }
  const leans = committed.map((c) => c.commitment?.lean);
  if (new Set(leans).size !== leans.length || leans.some((l) => !isEndingLean(l))) {
    err("commitment", `${p.id}: commitment options must have different leans`);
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
  // Hop 1 is the branch's opening passage (the choice's next). Hop 2 is the
  // passage after that. Those two stay private. Hop 3 may rejoin the spine.
  const opens = nexts.filter((id) => byId.has(id));
  const near = opens.map((id) => ball(byId, id, 1));
  const mid = opens.map((id) => ball(byId, id, 2));
  for (let i = 0; i < opens.length; i++) {
    if (near[i].size < 2) {
      err("diverge", `${p.id}: branch "${opens[i]}" ends before two passages`);
    }
    for (let j = i + 1; j < opens.length; j++) {
      for (const node of near[i]) {
        if (mid[j].has(node)) err("diverge", `${p.id}: branches share "${node}" before hop 3`);
      }
      for (const node of near[j]) {
        if (node !== opens[j] && mid[i].has(node)) err("diverge", `${p.id}: branches share "${node}" before hop 3`);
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
