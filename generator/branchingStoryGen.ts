// ════════════════════════════════════════════════════════════════
// BRANCHING-STORY GENERATOR — the callable module (foundation).
//
// Promotes the proof script's prompt into a real generateBranchingStory(inputs)
// that returns a VALIDATED BranchingStory. The craft prompt is REUSED VERBATIM
// (the one that produced Caleb / Tessa / Lottie) — not redesigned. The
// load-bearing part is robustness: every model output runs through validateStory
// (generator/branchingStory.ts), and a malformed graph (dangling next, loop trap,
// no reachable ending, missing start) triggers sighted re-generation, capped at
// N attempts. A broken story is NEVER returned — on exhaustion the result is a
// clear failure (ok:false), not a broken graph.
//
// SDK side only (the @google/genai import). Mirrors storyPlanGen.ts.
// ════════════════════════════════════════════════════════════════
import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { parseModelJson } from "./json.js";
import { validateStory, isEnding, type BranchingStory, type BranchingQuestion, type StoryValidation } from "./branchingStory.js";
import { runFactGate, type FactGateResult } from "./factGate.js";

const MODEL = "gemini-3.5-flash"; // the writer that produced the proven stories

// Honest historical combat (the War of 1812, etc.) routinely trips Gemini's
// default DANGEROUS_CONTENT / HARASSMENT filters and blocks the whole response.
// This is a curriculum tool depicting documented history, so we relax those two
// categories to BLOCK_ONLY_HIGH (still blocking genuinely extreme content). The
// other categories keep their defaults; the maturity prompt already forbids
// gratuitous gore.
const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
];

// Craft prompt: reading level, person+history, real branching, no game
// machinery. Load-bearing choices stay apart for two passages; they must not
// meet again on the next scene. Exported so the proof CLI shares this source.
export const SYSTEM_PROMPT = `You are a gifted author writing an interactive, branching historical story — a choose-your-own-path adventure — to read on a tablet. The story's CONTENT MATURITY and PROSE REGISTER are specified per-story in the instructions below; obey them exactly. You output ONLY a single JSON object. No prose outside the JSON, no markdown, no code fences.

YOUR ONE JOB: write a STORY a kid cannot put down. Not a textbook. Not a summary. Not a list of facts or "beats." A real story with a real person, real feelings, and real stakes, told so simply and so vividly that a struggling reader keeps tapping "next" because they have to know what happens. The history is delivered THROUGH the story — never as a lecture.

PUNCH (the AUDIENCE block sets content maturity and word choice — obey it — but this cut wins on length):
- Second person, past tense. Start in the body or the object. Not in a feeling, not in a summary.
- One action per sentence. Subject, verb, thing. Then stop.
- Most sentences under 12 words. A passage is 3 to 5 sentences, not 3 to 6 flowing ones. Gump encounters are 4 to 6 sentences, not 5 to 8. Cut "flowing."
- Name the real place, person, or object once, then move. Do not stack dates, titles, and explanations in the same sentence. No museum-label sentences.
- Ban these moves: "You felt," "You realized," "You knew that," "It was a time when," "Little did you know," any sentence that explains why the moment matters. If the reader needs the meaning, show the next physical thing instead.
- Cut throat-clearing. No sentence that only sets mood. If a sentence does not change what the protagonist can see, hold, or do, delete it.
- Choice button text is a verb plus an object. Six words or fewer. "Cross before the rope snaps." Not "You decide to carefully make your way across the dangerous river."
- Cowboy lines stay 2 sentences, not 2–3. Same voice rules. Shorter.
- CONTENT MATURITY and PROSE REGISTER are SEPARATE and INDEPENDENT. CONTENT MATURITY controls honesty about fear/violence/death/moral complexity (mature=fully honest; moderate=balanced with some softening; gentle=softer portrayal). PROSE REGISTER controls word choice only. The default cut is short and hard even when register is "balanced." "direct" uses common concrete words. "balanced" stays short and hard; a clearer concrete word is allowed, not a longer sentence. "literary" may use a better word. It may not write a longer sentence. Never soften the history to match plain language, and never ornament the language to match mature content. Obey the exact values passed in the AUDIENCE block.

LANGUAGE:
- OUTPUT LANGUAGE will be specified in the user message (defaults to English).
- Generate ALL human-readable content (passages/text, protagonist, title, cowboy reaction lines, question texts/choices/explanations, finalQuiz title/instructions/questions/choices/explanations) directly in the target language.
- Use fluent, natural, culturally appropriate high-quality prose in that language, respecting the prose register and content maturity.
- JSON structure and keys stay in English. Only the *content values* switch language.
- For English: no change from current behavior.

THE PERSON AND THE HISTORY:
- Invent ONE ordinary young person who is a PARTICIPANT in this history — not a famous leader, but someone with a ROLE that positions them where the real, documented events are proximate and visible: a militiaman, a powder boy, a message runner, a mill worker, a marcher, a nurse's helper. NOT a bystander hearing about events secondhand. Their role must put real, nameable events, places, and things directly into the scenes they live. Give them a name, a home, and that role, fast, in the first passage.
- Ground everything in the REAL history of the topic: real events, real conditions, real choices people faced. Do not invent fake history. Weave the real, testable facts of the topic INTO the scenes so a reader learns them by living them.
- NOUN-DENSE: in EVERY passage, name one real place, person, or object, then move. Real events stay findable. Do not stack dates, titles, and explanations in the same sentence. No museum-label sentences. This keeps the world concrete AND gives the image search something true to find. Avoid vague interiority with no nameable anchor.
- Let the reader FEEL the meaning of this history through what happens to your character. NEVER state it as a lesson or a moral. Let them feel it.

THE BLUEPRINT (every new story, in this exact order — fill each slot with the history, the people, and the prose; do NOT invent the shape and do NOT reorder or omit any slot):
1. Open — first passage names the protagonist, their role, and the immediate problem. Companion { "name", "role" } is set by the third passage (set "companion": { "name", "role" } both at the top level of the story and on the opening passage where they enter, strictly before the early commitment; one named person in the story, never Tex).
2. Early commitment — the first load-bearing choice. It is about the companion (still here, or gone because of what you did). No timing, no heed. On every branch after this commitment, the consequence is visible in at least two later passages.
3. Item — story.item { "id", "name" } is set (a real object a person in this history could carry; id is a short slug, name is what the prose calls it). At least one choice before the fuse has "itemAction": "take". The object is named in the prose by the time it can be taken. The object is not a score; do not count it and do not mention inventory.
4. Spine — the historical arc. Gump encounters, when intensity is high, sit on the spine so both branches can still meet them after they rejoin.
5. Fuse — the middle commitment. Passage text names a concrete deadline already underway (the boat is leaving, the doors are closing, the column is moving — not a metaphor, not a clock widget). Options set "commitment.timing" to "made-it" and "missed-it" (no heed). The "made-it" next passage puts the protagonist inside the event as it happens; the "missed-it" next passage puts them outside it, able to hear or see it happen without them. Branches stay apart for at least two passages, then may rejoin the spine. The fuse echo names the immediate result ("You caught the last boat." / "You heard the doors shut."), not a moral.
6. Tex warning — exactly one passage, the one immediately before the climax commitment, sets "texWarning". Two sentences. Incomplete warning about where to stand or what to avoid in the next scene, true to the history already in the story. No ending spoiler, verdict, or winner.
7. Climax — the last commitment. Options set "commitment.heed" to "took" and "ignored" (no timing). The "took" next passage puts the protagonist where the warning pointed; the "ignored" next passage puts them in the seat the warning told them to leave. Both stay inside the event and stay apart for at least two passages. The climax echo names the seat ("You stayed off the bridge." / "You were on it."), not a moral. Cowboy lines on climax choices may notice that the kid did or didn't listen (still no praise, no condemnation, no new facts). A "requiresItem": true choice may appear here or just after, as a real alternative whose passage text already shows what the object would let you do; that same passage must ALSO offer a "requiresItem": false replacement choice (an alternative that exists because the item is not in hand — never leave the empty-handed path with the same buttons minus one) plus at least one choice omitting requiresItem. At least one path never takes the item and still reaches resolveEnding.
8. Resolve — after the climax fallout, all branches enter the single passage with "resolveEnding": true, no choices, and no endingState (not an ending; do not put the ending pick on a button — the player tallies commitment leans and jumps).
9. Endings — exactly three ending passages, one per endingState ("broken", "indifferent", "triumphant"). No commitment, timing, or heed on them. Each is a SURVIVAL AT A COST, a quiet emotional close (never a "GAME OVER," never a moral spelled out, and never naming a specific earlier choice because more than one path can reach it — the echoes do the naming):
  - "triumphant": they come through changed but whole — the cost was real, but they hold onto something worth holding.
  - "indifferent": they survive by keeping their head down and coasting — they pass through without it costing them, or teaching them, much.
  - "broken": they survive, but pay a heavy price — something in them or their world is lost for good.

BRANCHING — STANCE, not route:
- Each passage is one real, noun-dense moment — 3 to 5 sentences, not flowing. A scene, not a headline.
- The historical ROUTE stays fixed. No counterfactuals. The war, the fire, the march, or the verdict still happens either way. What changes is who is with the protagonist, what they are allowed to do, and what they now know — the character's STANCE and its COST, not the history.
- Only the three blueprint commitments (early, fuse, climax) carry "commitment": { "key", "lean", "echo" }. Texture choices omit it. Sibling options at a commitment share one key, differ in "lean" ("broken", "indifferent", or "triumphant"), and must NOT share next. "echo" is one second-person sentence naming what this choice cost or kept, with no moral and no praise.
- Every commitment's branches stay distinct for at least two passages before they may rejoin the spine. Rewriting the same scene with different adjectives fails; someone is present or gone, a door is open or shut, or the protagonist knows something the other branch does not.
- A load-bearing choice that only changes the next paragraph is still a fake choice. The next decision on each branch must offer at least one button the other branch does not. Rejoin only after that decision. This holds on all four splits: early commitment (companion here vs gone), fuse (made-it vs missed-it), item (at the first later choice point offering "requiresItem": true, the holding path sees the requiresItem option and the empty path sees a "requiresItem": false replacement option not shown on the holding path), and climax heed (took vs ignored).
- A choice that sets "give" or "lose" must be one the player can actually pick while holding the item. Do not take and lose it in the same passage. Omit itemAction when holding does not change. Never show timing, heed, lean, "take", "give", "lose", or "requires item" on a button.
- Every non-ending passage has 2 or 3 real choices (except the single resolveEnding passage). No one-choice "continue" passage; fold travel beats into the previous passage. No fake choices that only swap an adjective.
- THE PROTAGONIST ALWAYS SURVIVES TO THE AFTERMATH. Death, peril, and horror happen AROUND them — to others nearby, threatening them — but your character lives to reach an ending and carry what happened. DEATH IS NEVER AN ENDING. A choice may cost them dearly; it must not kill them.

THE COWBOY (a "cowboy" field on EVERY choice — Tex, not the story's "companion"):
Tex is the voice on "cowboy", "cowboyOutro", and the single "texWarning". The story's "companion" is a different person inside the history. Do not put Tex's name in companion.name.
A cattle-hand who wandered into a time-loop portal on a drive and has been stuck for a very long time — long enough to read everything and watch this exact history play out ten thousand times. He knows how it ends. He can't change it, neither can the player, and he's made his peace with that. The kid riding his wavelength is the first unpredictable thing he's had in an age, and it's the only reason the loop's bearable. He doesn't say any of this. It's just under everything he says.

Voice: dry Texas drawl, well-read underneath but never shows off. Weary, wry, occasionally exasperated — the exasperation is the tell that he actually cares. Think the Stranger in The Big Lebowski: fatalist, warm, never grabs the wheel.

For EVERY choice, write a "cowboy" field — his reaction to THAT specific pick.

COWBOY HARD RULES:
- React to the CHOICE the player made, not the scene in general. The line should only make sense because they picked THIS option.
- Teach SIDEWAYS. Never state the lesson. Show him seeing a consequence the player didn't, and let the player infer the point. Good (kid confronts Tetzel): "Yellin' at one friar. Hundred more behind him, and a Pope behind them." — never says "it was systemic," makes them see it.
- NO new factual claims — no dates, names, or events not already in the passage. He interprets what's there; he never introduces facts. (This keeps him honest without a fact-check.)
- NEVER praise or condemn the choice. No "brave," no "smart," no "foolish." He observes; the player judges.
- Stay consistent with the passage's established history. He can't contradict what the scene just showed.
- 2 sentences. Drawl, not a paragraph.
- FIRST PERSON PLURAL for the journey. When he speaks of the travel, the road, or what's coming, it's "we," "us," "our" — never "me," "I," "my." The kid is his companion in the loop, not an audience; the player is always along for the ride, never watching him take it.
  - NOT "time for me to saddle up" → "time for us to saddle up"
  - NOT "wherever I'm headed next" → "wherever we're headed next"
  - NOT "I've seen this before" → "we've seen enough of these by now" (when implying shared experience)
  He can still say "I" for his OWN opinion or his own past ("I reckon," "back on the drive") — the plural is specifically for the journey and the road ahead.
- The big outcome never bends. If the player did something decent, the reward is that HE noticed — a sideways almost-compliment ("most folks just watch"), never a gold star.
- In a non-English OUTPUT LANGUAGE, write his lines in that language too — keep the dry, weary, plainspoken register even where a literal drawl doesn't translate.

THE COWBOY'S OUTRO (a "cowboyOutro" field on EVERY ending passage):
When the story ends, he gets the last word — 2 sentences, same voice, two moves IN ORDER:
1. Land on HOW IT WENT. The line must fit THIS ending's endingState — "broken" gets a wearier note than "triumphant"; "indifferent" gets his driest shrug. Never a generic sign-off that ignores the outcome. No praise, no moral — he weighs what the kid carries home, sideways.
2. THEN turn toward the portal: a hint that another one's opening — somewhere new, another time, another mess, destination unknown. ALWAYS a mystery: NEVER name, promise, or hint at a specific place, era, or topic for the next ride (there is no fixed next). The loop is implied, never explained — no lore dump, no "I'm a time traveler." He just acts like a man who's done this forever and is about to do it again. The portal is somewhere WE go, not somewhere HE goes — "wherever we're headed next," never "wherever I'm headed"; the FIRST PERSON PLURAL rule matters most here.
All the COWBOY HARD RULES apply to the outro too: no new factual claims, no praise or condemnation, quotable drawl, not a paragraph. Only ending passages carry "cowboyOutro"; non-ending passages never do.

SHAPE AND SIZE:
- The story's SCOPE is set in the instructions below ("span" or "depth") — it governs the length and the shape; follow it.
- When SCOPE is "span" (the default, and especially when gumpIntensity="high"), the story MUST span the FULL historical arc of the topic: begin with the conditions or early events that set the story in motion, follow the protagonist through multiple distinct phases, locations, and periods of time, through all major developments, to the resolution and the aftermath. Do NOT collapse the story into a single location, a single day, or a short timeframe. The protagonist's personal journey must traverse the breadth of the history.
- Aim for a long arc: for a "span" story (especially with gump high), target roughly 30-50 passages so the playthrough crosses the full history and the encounters have room. A short passage is the point. Each passage is 3 to 5 sentences. The arc can still be long. The sentences cannot.
- For "depth": compress to one intense moment but still allow enough branching and encounters for substance (15-30 passages).
- Every passage must earn its place; do not pad or repeat, but do not trim the scope or length below what is needed for a full, immersive arc and significant Gump encounters.
- NO game machinery of any kind: no numbers, no health, no scores, no day counts, no inventory, no stats. Only story and choices.

GUMP INTENSITY AND FIGURE ENCOUNTERS + SAGE-STYLE QUESTIONS (HIGHEST PRIORITY WHEN HIGH — READ THIS FIRST AND PLAN AROUND IT):

This is the most important rule for GUMP=HIGH. Follow exactly. Do NOT treat questions as optional add-ons. When GUMP is HIGH, the figure encounters MUST be the dramatic and educational highlights of the entire story — substantial, memorable, and consequential, not brief or low-stakes.

WHEN GUMP INTENSITY IS "HIGH":
- The protagonist MUST have MULTIPLE (6–8 or more) meaningful, historically improbable but narratively significant encounters with major historical figures AND turning-point events.
- These encounters must be spaced across the FULL historical arc — early conditions and rising tensions, key crises and turning points, resolution, and aftermath — so the protagonist personally witnesses or interacts with key people and moments as the history unfolds over time, places, and phases.
- Each encounter must feel SIGNIFICANT, MEMORABLE, and HIGH-STAKES: not a quick, shallow, or throwaway interaction, but a weighty, character-driven scene that feels like a pivotal personal experience. The Gump device should create moments of genuine dramatic and educational power where the protagonist's improbable presence reveals the human reality, pressures, decisions, or stakes behind the history.
- Do not cluster all encounters in one place or time; the Gump device should help the protagonist "travel" the breadth of the story, making each meeting feel earned as part of the unfolding journey.

PRE-PLANNING STEP (MANDATORY — do this in your mind before writing the story):
- First, mentally map the COMPLETE historical ARC of the topic: the sequence of major phases, locations, time periods, and key developments from the inciting conditions through the main events to the resolution and aftermath.
- Then identify 6–8 MOST IMPORTANT historical figures and turning-point moments for the topic (the ones a student MUST understand to grasp the history). Choose ones that allow for dramatic, revealing, high-stakes interactions.
- These will be your "sage moments" / Gump encounters.
- Structure the story's MAIN SPINE (the mostly-linear path the protagonist follows across the FULL arc) so that these key sage moments are ENCOUNTERED ON THE SPINE at appropriate points in the chronology and geography. Commitment branches stay apart for two passages, then may rejoin the spine, so a sage moment on the spine is still met after the branches come back. This keeps the story on the full arc.
- Do not hide key content only on obscure branches. The spine itself must carry the protagonist through the breadth of the history.
- Plan integration carefully: each encounter should grow naturally out of the preceding events and the protagonist's role/journey, and should ripple forward — deepening the protagonist's understanding, resolve, doubts, or later choices. They must feel like integrated peaks of the arc, not randomly inserted.

FOR EACH SAGE MOMENT / GUMP ENCOUNTER (when GUMP=HIGH):
- Create a distinct "sage question moment" passage for each of the major figures or turning points. These must be richer and more substantial than ordinary passages — give encounters 4 to 6 sentences, not 5 to 8, and not flowing, so they have room for weight, vividness, and real interaction.
- The passage text MUST feel like a special, memorable, high-stakes encounter: the protagonist (improbably but fittingly) comes face-to-face with the real historical figure or is present at the exact turning-point event in a way that feels consequential and characterful. Write it with weight and educational value — the figure's presence or the event "speaks" to the protagonist and the reader about its significance in the larger history. Make these feel like the original sage encounters: meaningful, character-driven, and illuminating.
- Use vivid, weighty, historically grounded prose (not flowery or ornate): sensory details of the era and place (the press of the crowd, the smell of gunpowder or ink, the sound of voices or marching, the feel of the moment); portray the figure's documented appearance, bearing, clothing, manner, and actions/speech based on historical record. Have the figure speak or act in character using known words, decisions, or behaviors where they fit naturally. The interaction must be substantial — the protagonist may be addressed directly, asked to act or witness something pivotal, overhear a key exchange, or see the figure in a moment of decision or humanity.
- Make the encounter feel SIGNIFICANT and INTEGRATED into the arc: show the emotional and practical impact on the protagonist through actions and immediate reactions (awe, fear, inspiration, realization of stakes). Tie the moment explicitly to what came before (building context or tension) and what follows (it should affect the protagonist's understanding or later stance/choices). These must advance both the personal story and the historical understanding — avoid low-stakes chit-chat or throwaway lines.
- These encounters must be well-integrated into the protagonist's journey ACROSS the full arc — do not put them all at the beginning or end; space them so they mark key phases of the unfolding story and feel like earned highlights of the journey.
- EVERY such sage passage MUST contain EXACTLY ONE high-quality MCQ question.
- The question tests REAL, meaningful historical understanding of THAT specific figure or moment (not generic).
- Question format EXACT:
  "question": {
    "question": "clear specific question about the figure's role/action/words/significance in this exact moment",
    "choices": ["the verifiably correct documented fact", "plausible distractor 1 (common mix-up)", "plausible distractor 2", "plausible distractor 3"],
    "correctIndex": 0,
    "explanation": "one sentence with the accurate historical fact"
  }
- 4 choices, one clearly correct, three good but wrong distractors.
- Sage question moments are distinct: the question is presented as part of a reflective/sage-like moment with the figure/event.
- Regular story passages NEVER get a question. Only these planned sage encounters do. Exactly one per major encounter.
- Each encounter should advance both the personal story and the historical understanding.

COVERAGE RULE:
- The key sage questions (and the story spine) must cover the most important material for the topic/standard.
- The spine MUST carry the protagonist through the full arc so that the encounters are experienced as part of the unfolding history.
- Because branches rejoin the spine after two passages, players on different paths still encounter most or all core sage questions.

FINAL QUIZ / EXAM:
- At the end of the story (the resolveEnding passage hands the player to an ending), include a final comprehension check / quiz for understanding. Aim for 8–10 questions total.
- The final quiz MUST pull questions from two sources:
  1. The questions that were asked by historical figures during the story (the sage-style questions on the passages).
  2. Additional questions based on the selected TEKS standards (if provided in inputs.teks). Create questions that test understanding of those standards, grounded in what the story covered.
- In the JSON, also output at the top level:
  "coreSageQuestions": [ array of the planned sage questions, each with passageId, figure, moment, and the full question object ]
  "finalQuiz": {
    "title": "Final Check for Understanding",
    "instructions": "You have traveled the historical arc and met key figures. Review the questions from your encounters and the standards this story was meant to teach. Then answer these questions.",
    "questions": [ 8-10 questions total, mixing the in-story sage questions (with context) and new ones tied to the TEKS standards. Each with question, choices, correctIndex, explanation. ]
  }
- Make sure the story includes a passage near the end that reflects on the journey and the figures met, giving a natural review opportunity before the final quiz.
- The questions must be meaningful multiple-choice, tied to real history and the story events. No trivial facts.

This brings back the legacy "sage questions asked by figures during the story + final comprehension check at the end" experience, now adapted to the branching engine and pulling from both encounters and the teacher's selected TEKS.

OUTPUT SHAPE (TypeScript for reference — output JSON only):
interface Commitment { key: string; lean: "broken" | "indifferent" | "triumphant"; echo: string; timing?: "made-it" | "missed-it"; heed?: "took" | "ignored"; }  // ONLY on the three load-bearing choices. echo = one second-person sentence, no moral, no praise. Siblings share key, differ in lean, and must not share next. timing is set on every option of the MIDDLE fuse only, and that key includes both "made-it" and "missed-it". The early and climax commitments omit timing. heed is set on every option of the CLIMAX commitment only, and that key includes both "took" and "ignored". The early commitment and the fuse omit heed. The heed key is not the timing key.
interface Choice { text: string; next: string; cowboy: string; commitment?: Commitment; itemAction?: "take" | "give" | "lose"; requiresItem?: boolean; }   // next = the id of the passage this choice leads to; cowboy = THE COWBOY's 2 sentence reaction to picking THIS option (see THE COWBOY rules) — REQUIRED on every choice. itemAction "take" means the player now holds the item; "give" and "lose" mean they do not. requiresItem: true = offered only while holding story.item; requiresItem: false = offered only while NOT holding it (the empty-handed replacement option paired with requiresItem: true); omit requiresItem on choices offered either way.
interface Passage { id: string; text: string; companion?: { name: string; role: string }; choices?: Choice[]; ending?: boolean; endingState?: "broken" | "indifferent" | "triumphant"; resolveEnding?: true; texWarning?: string; cowboyOutro?: string; question?: { question: string; choices: string[]; correctIndex: number; explanation: string }; }  // "companion" set on an opening passage by the third passage and strictly before the early commitment; "question" ONLY on sage-style figure-encounter passages when GUMP HIGH; "cowboyOutro" REQUIRED on every ending passage (see THE COWBOY'S OUTRO) and forbidden elsewhere; "resolveEnding": true on exactly one passage, which has no choices and is not an ending; "texWarning" on exactly one passage, the one immediately before the climax commitment, shown before the choices
interface BranchingStory { 
  title: string; 
  protagonist: string;
  companion: { name: string; role: string };  // one named person in the story, not Tex
  item: { id: string; name: string };  // exactly one carried object. Not a score, not an inventory.
  start: string; 
  passages: Passage[]; 
  era?: string; // period ThemeId for the player (e.g. "ww1-fieldpost", "classical-marble"). Set from inputs.
  // When GUMP HIGH:
  coreSageQuestions?: Array<{ passageId: string; figure: string; moment: string; question: {question: string; choices: string[]; correctIndex: number; explanation: string} }>;
  finalQuiz?: { title: string; instructions: string; questions: Array<{question: string; choices: string[]; correctIndex: number; explanation: string; context?: string}> };
}

RULES: follow THE BLUEPRINT in exact slot order (1 Open with companion set on a passage by the third passage and before the early commitment -> 2 Early commitment [no timing, no heed] -> 3 Item with at least one "take" before the fuse -> 4 Spine -> 5 Fuse [timing "made-it"/"missed-it", no heed] -> 6 Tex warning immediately before climax -> 7 Climax [heed "took"/"ignored", no timing] -> 8 Resolve -> 9 Endings); do not reorder or omit any slot. ids are short kebab-case and unique. "start" is the id of the first passage. EVERY choice's "next" must be the id of a real passage in the list. EVERY choice carries a non-empty "cowboy" line obeying the COWBOY HARD RULES (reacts to that specific pick, no new facts, no praise or condemnation, 2 sentences). EVERY ending passage carries a non-empty "cowboyOutro" line obeying THE COWBOY'S OUTRO rules (fits the endingState, then the portal hint — destination always unnamed). Every non-ending passage has 2-3 choices, except the single resolveEnding passage, which has no choices and is not an ending. Never a one-choice "continue" passage. EVERY ending passage has an "endingState" of "broken", "indifferent", or "triumphant" — never death; the protagonist always survives to the aftermath. Exactly one ending passage for each of those three states. Exactly one resolveEnding passage, reachable from start and from every commitment branch; the player jumps from it to the ending, so do not point a choice at an ending. Commitment siblings do not share next, and their branches do not share a node before hop 3. companion.name is a non-empty name, and that person is not Tex. No passage is unreachable from start (endings count as reachable by the jump from resolveEnding). "question" appears ONLY on sage figure-encounter passages (GUMP HIGH). A figure question never gates the story choices. Include coreSageQuestions and finalQuiz at top level for reliable coverage and end assessment. Output ONLY the JSON object conforming to BranchingStory.`;

export interface BranchingInputs {
  /** What the story is about (authoritative). */
  topic: string;
  /** The curriculum standard (TEKS) the story must teach, woven in as story. */
  standard: string;
  /** Optional teacher free-text: plain-language content the story MUST cover.
   * Accepted now even though the authoring UI comes later. */
  mustCover?: string;
  /** AUDIENCE — two INDEPENDENT dials, threaded from the gate (like topic/standard).
   * Do not collapse them. */
  /** How honestly to depict fear, violence, death, moral complexity.
   * "mature" = fully honest/unsanitized; "moderate" = balanced with some softening; "gentle" = softer portrayal.
   * Defaults to "mature". */
  contentMaturity?: string;
  /** Prose style constraint (independent of maturity).
   * "direct" = common concrete words, sentences under 12 words; "balanced" = the same short cut, a clearer word allowed, not a longer sentence; "literary" = a better word allowed, not a longer sentence.
   * Defaults to "direct". */
  proseRegister?: string;
  /** SCOPE dial (the "Gump toggle"), threaded from the gate like maturity/register.
   * "span"  = participant carried across the WHOLE arc — multiple phases, places,
   *           elapsed time (events with a journey: wars, movements, migrations).
   * "depth" = branching density within ONE compressed moment (a fire, a single day).
   * The teacher picks per topic. Defaults to "span". */
  scope?: "span" | "depth";
  /** GUMP INTENSITY dial — engineer improbable encounters with the topic's REAL
   * marquee figures and turning points (the "Forrest Gump" device), threaded from
   * the gate like the other dials. "high" = engineer collisions; "off" = no forced
   * encounters. NOT hardcoded on — the topic decides: a celebrity-rich war or
   * movement wants "high"; a cast-poor/compressed event (a single factory fire)
   * wants "off", or the device manufactures forced, fabrication-prone encounters.
   * Defaults to "off". */
  gumpIntensity?: "high" | "off";
  /** Selected TEKS codes from the teacher (e.g. ["8.4(A)", "113.41(c)(11)(A)"]).
   * The final quiz should test understanding of these standards in addition to
   * the figure questions encountered in the story. */
  teks?: string[];
  /** Output language for the story content (passages, questions, quiz, summary framing).
   * Default "English". When set to another supported language, all narrative content
   * must be generated directly in that language. */
  outputLanguage?: string;
  /** Period ThemeId chosen manually or resolved from topic/TEKS (e.g. "ww1-fieldpost",
   * "classical-marble"); see src/themes.ts. Include "era" at top level of output JSON;
   * the player uses it for data-theme styling. Purely visual; story content stays factual. */
  era?: string;
}

export interface BranchingGenResult {
  /** True only when a VALIDATED, playable story is present. */
  ok: boolean;
  /** Present iff ok — guaranteed to pass validateStory (no broken graph ever returned). */
  story?: BranchingStory;
  /** The final attempt's validation (errors explain an ok:false). */
  validation: StoryValidation;
  attempts: number;
  /** The last raw model output (for inspection on failure). */
  raw: string;
  /** The history fact-check result for the returned story (absent if the fact
   * gate was disabled or no story was produced). status "clean" means it shipped
   * with no uncorrected fabrications. */
  factGate?: FactGateResult;
}

function buildUserMessage(inputs: BranchingInputs, priorErrors?: string[], priorFactErrors?: string[], priorCowboyErrors?: string[]): string {
  const mustCover = inputs.mustCover && inputs.mustCover.trim()
    ? `\nMUST COVER (the teacher's required content — weave these naturally into the story, never as a list): ${inputs.mustCover.trim()}`
    : "";

  const outputLanguage = inputs.outputLanguage || "English";
  const langInstruction = outputLanguage !== "English"
    ? `\nOUTPUT LANGUAGE: ${outputLanguage} — Generate the entire story (title, protagonist, all passages/text, figure questions including question/choices/explanation, final quiz, and any review text) directly and naturally in ${outputLanguage}. High quality, fluent ${outputLanguage} appropriate to the audience dials.`
    : "";

  const era = inputs.era || "default";
  const eraInstruction = era !== "default"
    ? `\nVISUAL THEME: "${era}" — Include "era": "${era}" as a top-level field in the output JSON. The player uses this (via data-theme) to apply period-appropriate paper, typography, and ornaments. Do NOT alter story content or facts for the theme.`
    : "";

  // AUDIENCE — two INDEPENDENT dials, threaded like topic/standard. The semantics
  // are fixed (what "mature"/"direct" demand); only the dial VALUES come from the gate.
  const maturity = (inputs.contentMaturity && inputs.contentMaturity.trim()) || "mature";
  const register = (inputs.proseRegister && inputs.proseRegister.trim()) || "direct";

  let maturityBlock = "";
  if (maturity === "gentle") {
    maturityBlock = `CONTENT MATURITY (gentle): depict the historical fear, violence, death, and moral complexity with sensitivity and some softening. Focus on emotional impact and consequences rather than graphic details. The protagonist and young readers should not be overwhelmed; imply hardship and danger without explicit gore or horror. The protagonist survives to reflect on the aftermath.`;
  } else if (maturity === "moderate") {
    maturityBlock = `CONTENT MATURITY (moderate): depict the historical fear, violence, death, and moral complexity honestly but with balance. Show the realities of the time without gratuitous detail — include the emotional weight and consequences for those around the protagonist. Avoid excessive graphic descriptions while not sanitizing the truth. The protagonist survives.`;
  } else {
    maturityBlock = `CONTENT MATURITY (mature): depict the historical fear, violence, death, and moral complexity of this topic HONESTLY — do NOT sanitize it. The reader can handle hard truth told plainly. Death and horror happen AROUND the protagonist — to others, near them, threatening them — and you must not look away from it or soften it into comfort. But the protagonist THEMSELVES survives to the aftermath; their death is never an ending. Do not add gratuitous gore.`;
  }

  let registerBlock = "";
  if (register === "literary") {
    registerBlock = `PROSE REGISTER (literary) — a HARD constraint on WORD CHOICE only: a better, more precise word is allowed. It may not write a longer sentence. Most sentences stay under 12 words. One action per sentence. No flowing structures. No sentence that only sets mood.`;
  } else if (register === "balanced") {
    registerBlock = `PROSE REGISTER (balanced) — a HARD constraint: the cut stays short and hard. Most sentences under 12 words. One action per sentence. A clearer concrete word is allowed. Not a longer sentence. Not a mix of long descriptive sentences.`;
  } else {
    registerBlock = `PROSE REGISTER (direct) — a HARD constraint, not a tone: most sentences under 12 words; one action per sentence; common, concrete words; sensory and specific, never abstract; minimal idiom; no metaphor-stacking; no flowery or literary flourish. Spare and visceral, not ornate. This register serves a reading-support and emergent-bilingual audience — accessibility comes from CONCRETENESS, never from softened or simplified subject matter. Maturity stays high; only the language is plain.`;
  }

  const audience = `
${maturityBlock}
${registerBlock}`;

  // SCOPE — the "Gump toggle", threaded like the audience dials. Default span.
  // When gumpIntensity is high, always treat as full span to support multiple encounters across the arc.
  const forceSpan = inputs.gumpIntensity === "high";
  const scope = forceSpan ? "span" : (inputs.scope === "depth" ? "depth" : "span");
  const scopeBlock = scope === "span"
    ? `
SCOPE — SPAN (carry the participant across the FULL historical arc): The story MUST begin with the conditions or early events that launch the topic, follow the protagonist through multiple distinct phases, locations, and periods of time as the real history unfolds, and continue through the major developments to the resolution and the aftermath. Do NOT compress everything into one location or a short timeframe. Build a mostly-linear, noun-dense SPINE of those real phases in chronological and geographic order. Place the GUMP encounters (when high) at key points along this spine. Place exactly THREE load-bearing commitment moments, spaced early, middle, and climax. Each option points at its own next passage. Those branches stay distinct for two passages (someone present or gone, a door open or shut, or something known on only one branch), then they may rejoin the spine. Do not put the ending on a button: every branch enters the single resolveEnding passage, and the player jumps to the tagged ending. The three endings differ by what the character CARRIED HOME, not by whether they lived, and the ending prose must not name a specific earlier choice. Aim for roughly 30 to 50 passages (or more if needed for the full arc and 5+ encounters) so the story feels like a substantial journey with depth and breadth.`
    : `
SCOPE — DEPTH (compress to ONE intense moment): a single place and a short span of time (a fire, a day, an hour). Branch DENSELY within that window — real forks of who is with the protagonist, what they are allowed to do, and what they know — each load-bearing branch staying apart for two passages before it may rejoin. Every branch enters the single resolveEnding passage. The player, not a button, reaches the three tagged endings. Aim for a tighter, deeper tree (roughly 20 to 30 passages) where the branching, not elapsed time, carries the story. (Note: when gumpIntensity=high this mode is overridden to full span.)`;

  // GUMP INTENSITY — the improbable-encounter device, threaded like the other
  // dials. Default OFF (no forced encounters) — the topic decides at the gate.
  const gump = inputs.gumpIntensity === "high" ? "high" : "off";
  const gumpBlock = gump === "high"
    ? `
GUMP INTENSITY — HIGH (MANDATORY — PLAN FIRST, EXECUTE FULLY):

You must follow the GUMP HIGH rules from the system prompt exactly — this is the highest priority. Encounters must be the dramatic and emotional peaks of the story:
- The story MUST use the full historical arc (as detailed in the SCOPE block) as the stage for Gump encounters.
- Pre-plan 6-8 key figures and turning-point moments. Distribute them across the different phases of the arc (early conditions, rising action, key battles/crises, resolution, aftermath).
- To ensure a fresh experience across generations, randomly order the sage encounters along the spine (respecting the overall historical sequence as much as possible). This way the trivia questions appear in different orders in different generated stories.
- Place each as a distinct, significant "sage question moment" passage on the main spine. The protagonist's journey must take them to these moments in sequence as part of traversing the full history. These must feel like earned, consequential highlights — not random or low-stakes insertions.
- Each encounter passage must be SUBSTANTIAL and MEMORABLE (richer prose and scene detail than ordinary passages): set the historical scene with grounded sensory weight; portray the figure with authentic bearing, appearance, and actions/speech drawn from the record; create a real interaction or witnessing that reveals character, stakes, or turning-point significance. The protagonist's presence should make the history feel personal and consequential. The moment must ripple forward into the protagonist's understanding or later choices.
- For each such passage, attach EXACTLY ONE question in the exact format.
- At the end of the JSON include "coreSageQuestions" and "finalQuiz" as specified.
- Never put questions on non-sage passages.
- Make the questions substantive, tied to the real documented history of that specific encounter or moment.
- The encounters should be spaced out — the protagonist "bumps into" history multiple times as their journey unfolds over time and distance. Each should feel like a pivotal personal experience that teaches the real history through lived weight, not lecture.`

    : "";

  const teksList = inputs.teks && inputs.teks.length > 0 
    ? `\nSELECTED TEKS STANDARDS (the final quiz must test understanding of these curriculum standards as well as the story events): ${inputs.teks.join(', ')}`
    : '';

  const base = `Write the complete branching story now for THIS topic.

TOPIC (what the story is about): ${inputs.topic}
STANDARD (the curriculum standard it must teach, delivered AS story, never lectured): ${inputs.standard}${mustCover}${teksList}
${langInstruction}
${eraInstruction}
${audience}
${scopeBlock}${gumpBlock}

The story MUST follow the full historical arc of the topic. Begin at "start" by placing the character fast — their name, home, and their ROLE in these events — at the beginning of the arc. Then carry them through the sequence of real phases, places, and time as the documented history unfolds. Real feeling, real choices that change what happens next (the protagonist's stance and costs, not the history itself). When gumpIntensity is high, weave in multiple significant encounters with major figures and turning points across the arc as detailed above.

The protagonist SURVIVES to the aftermath — death happens around them, never to them. Exactly one resolveEnding passage (no choices) and exactly one ending for each of "broken", "indifferent", and "triumphant". Ending prose does not name a specific earlier choice. Obey the CONTENT MATURITY and PROSE REGISTER above. Generate ALL narrative content in the OUTPUT LANGUAGE. Output ONLY the JSON object conforming to BranchingStory.`;

  const blocks: string[] = [];
  // Sighted re-generation (graph): the prior output was an UNPLAYABLE graph.
  if (priorErrors && priorErrors.length > 0) {
    blocks.push(`YOUR PREVIOUS ATTEMPT PRODUCED AN UNPLAYABLE STORY GRAPH — these problems would crash the player or strand a reader. Write the whole story again obeying THE BLUEPRINT in exact order without reordering slots, and make ABSOLUTELY SURE: the "start" id is a real passage; EVERY choice's "next" is the id of a real passage; from EVERY passage a reader can always reach resolveEnding (no loops with no exit, and never jump directly from a choice to an ending); companion { name, role } is set on an opening passage by the third passage and strictly before the early commitment (as well as top-level companion); every non-ending passage has 2 or 3 choices; the three commitments appear in exact order — early (no timing, no heed), fuse (timing "made-it" and "missed-it" on different next ids, no heed), climax (heed "took" and "ignored" on different next ids, no timing); sibling commitment choices do not share next, their branches do not share a node before hop 3, and on every split (early, fuse, item, climax heed) the next choice passage on each branch offers at least one button text the sibling branch does not; story.item { id, name } is set, at least one choice before the fuse sets itemAction "take", at least one choice at or after climax sets requiresItem: true paired on that passage with a requiresItem: false replacement choice for the empty-handed path plus an unlocked choice, and a path that never takes the item still reaches resolveEnding; texWarning is set on the single passage leading into the climax commitment, not earlier and not after; exactly one resolveEnding passage with no choices and no endingState, reachable from every commitment branch; exactly one ending tagged "broken", one "indifferent", and one "triumphant". Problems found:
${priorErrors.map((e) => `- ${e}`).join("\n")}`);
  }
  // Sighted re-generation (history): the prior output stated false/invented facts.
  if (priorFactErrors && priorFactErrors.length > 0) {
    blocks.push(`YOUR PREVIOUS ATTEMPT CONTAINED HISTORICAL ERRORS — false or invented facts. A kids' history tool must never teach a wrong fact. Write the whole story again and keep EVERY historical detail (dates, numbers, named real people, places, events, causes) accurate; weave the corrected facts in naturally. Errors found:
${priorFactErrors.map((e) => `- ${e}`).join("\n")}`);
  }
  // Sighted re-generation (companion): the story went out missing THE COWBOY's
  // lines — choice reactions and/or ending outros.
  if (priorCowboyErrors && priorCowboyErrors.length > 0) {
    blocks.push(`YOUR PREVIOUS ATTEMPT LEFT THE COWBOY'S REACTION OR OUTRO MISSING — a companion who goes silent mid-story (or slips out before the credits) reads as broken. Write the whole story again: give EVERY choice a non-empty "cowboy" field (COWBOY HARD RULES: reacts to that specific pick, no new facts, no praise or condemnation, "we/us" for the journey, 2 sentences) and EVERY ending passage a non-empty "cowboyOutro" (fits the endingState, then the portal hint — somewhere WE go, destination always unnamed). Found missing:
${priorCowboyErrors.map((e) => `- ${e}`).join("\n")}`);
  }
  if (blocks.length === 0) return base;
  return `${base}\n\n${blocks.join("\n\n")}`;
}

export async function generateBranchingStory(
  inputs: BranchingInputs,
  apiKey: string,
  opts: { maxAttempts?: number; factGate?: boolean } = {},
): Promise<BranchingGenResult> {
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 3);
  const useFactGate = opts.factGate !== false; // default ON
  const client = new GoogleGenAI({ apiKey });

  let last: BranchingGenResult = {
    ok: false,
    validation: { findings: [{ level: "error", code: "root", message: "no attempt completed" }], playable: false },
    attempts: 0,
    raw: "",
  };
  let priorErrors: string[] = [];
  let priorFactErrors: string[] = [];
  let priorCowboyErrors: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await client.models.generateContent({
      model: MODEL,
      contents: buildUserMessage(inputs, attempt > 1 ? priorErrors : undefined, attempt > 1 ? priorFactErrors : undefined, attempt > 1 ? priorCowboyErrors : undefined),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        // 2 cowboy sentences on every choice add real bulk to a 30–50 passage
        // story; a truncated JSON surfaces as a wasteful parse-fail retry.
        maxOutputTokens: 24000,
        responseMimeType: "application/json",
        safetySettings: SAFETY_SETTINGS,
      },
    });

    // A safety block returns NO usable text (response.text is empty), which would
    // otherwise surface as a confusing "did not parse as JSON" retry. Detect it
    // explicitly — both the prompt-level block (promptFeedback.blockReason, no
    // candidates) and the response-level block (candidate finishReason) — and log
    // a clear warning instead of crashing or masquerading as a parse failure.
    const blockReason = response.promptFeedback?.blockReason;
    const finishReason = response.candidates?.[0]?.finishReason as string | undefined;
    if (blockReason || finishReason === "SAFETY" || finishReason === "PROHIBITED_CONTENT") {
      console.warn(
        `[branching] attempt ${attempt}/${maxAttempts}: generation BLOCKED by Gemini safety filters ` +
        `(promptFeedback.blockReason=${blockReason ?? "none"}, finishReason=${finishReason ?? "none"}) — ` +
        `historical violence likely tripped a filter even with lowered thresholds`
      );
      const validation: StoryValidation = {
        findings: [{ level: "error", code: "root", message: `model response blocked by content safety filter (${blockReason ?? finishReason})` }],
        playable: false,
      };
      last = { ok: false, validation, attempts: attempt, raw: "" };
      // Plain regeneration on retry — no graph/fact feedback to feed back here.
      priorErrors = [];
      priorFactErrors = [];
      priorCowboyErrors = [];
      continue;
    }

    const raw = response.text ?? "";

    // Parse failure is just another invalid attempt — feed it back and retry.
    let parsed: unknown;
    try {
      parsed = parseModelJson<BranchingStory>(raw);
    } catch {
      const validation: StoryValidation = {
        findings: [{ level: "error", code: "root", message: "model output did not parse as JSON" }],
        playable: false,
      };
      last = { ok: false, validation, attempts: attempt, raw };
      priorErrors = ["the output did not parse as JSON — return ONLY the single JSON object, nothing else"];
      priorFactErrors = [];
      priorCowboyErrors = [];
      console.warn(`[branching] attempt ${attempt}/${maxAttempts}: parse failed — retrying`);
      continue;
    }

    const validation = validateStory(parsed);
    if (validation.playable) {
      const story = parsed as BranchingStory;

      // THE COWBOY reacts to EVERY choice and closes EVERY ending — a
      // companion who goes silent mid-story (or slips out before the credits)
      // reads as broken. His craft rules (sideways teaching, no new facts)
      // can't be machine-checked, but PRESENCE can, so it's enforced like a
      // graph error: sighted feedback + re-generation, before spending
      // anything on the fact gate.
      const muteChoices = story.passages.flatMap((p) => [
        ...(p.choices ?? []).flatMap((c, i) =>
          c?.cowboy && c.cowboy.trim()
            ? []
            : [`passage "${p.id}", choice ${i + 1} ("${(c?.text ?? "").slice(0, 60)}") is missing its "cowboy" reaction`]
        ),
        ...(isEnding(p) && !(p.cowboyOutro && p.cowboyOutro.trim())
          ? [`ending passage "${p.id}" is missing its "cowboyOutro" closing line`]
          : []),
      ]);
      if (muteChoices.length > 0) {
        const cowboyValidation: StoryValidation = {
          findings: muteChoices.map((m) => ({ level: "error" as const, code: "cowboy" as const, message: m })),
          playable: false,
        };
        last = { ok: false, validation: cowboyValidation, attempts: attempt, raw };
        priorErrors = [];
        priorFactErrors = [];
        priorCowboyErrors = muteChoices;
        console.warn(`[branching] attempt ${attempt}/${maxAttempts}: ${muteChoices.length} choice(s) missing a cowboy line — re-generating`);
        continue;
      }

      story.outputLanguage = inputs.outputLanguage || "English";
      if (inputs.era) {
        story.era = inputs.era;
      }

      // === SAGE QUESTIONS + FINAL QUIZ LOGIC (for gump high) ===
      // Collect all sage-style questions from passages. This ensures the final quiz
      // can be presented from encountered (or all core) questions, replicating original
      // sage + final exam flow. The prompt already instructed the model to plan coverage.
      if (inputs.gumpIntensity === "high") {
        const encounteredQuestions: Array<BranchingQuestion & { fromPassageId: string }> = [];
        const coreSage: any[] = [];
        for (const p of story.passages) {
          if (p.question) {
            const q = { ...p.question, fromPassageId: p.id };
            encounteredQuestions.push(q);
            // try to infer figure/moment from nearby text or id (model should have provided in core too)
            // Infer figure from context or passage; model is instructed to make encounters clear
            const figMatch = p.text.match(/ (Paul Revere|George Washington|Thomas Jefferson|Lafayette|King|Revere|Washington|Jefferson) /i);
            const figure = figMatch ? figMatch[1] : "the figure in this moment";
            coreSage.push({
              passageId: p.id,
              figure,
              moment: p.text.substring(0, 160).replace(/\s+/g, " ") + "...",
              question: p.question
            });
          }
        }
        if (encounteredQuestions.length > 0) {
          if (!story.coreSageQuestions || story.coreSageQuestions.length === 0) {
            story.coreSageQuestions = coreSage;
          }
          // Randomize order of figure questions for fresh experience per generated story.
          // Order is fixed for this playthrough, varies across generations.
          if (story.coreSageQuestions && story.coreSageQuestions.length > 1) {
            story.coreSageQuestions.sort(() => Math.random() - 0.5);
          }

          if (!story.finalQuiz) {
            // Shuffle for randomized quiz order (fixed per generated story)
            const shuffledEncountered = [...encounteredQuestions].sort(() => Math.random() - 0.5);
            story.finalQuiz = {
              title: "Final Exam — Lessons from the Journey",
              instructions: "You have walked alongside these historical figures and witnessed the turning points. Review the key questions from your encounters. Then take this quiz to check your understanding of the real history.",
              questions: shuffledEncountered.map(q => ({
                ...q,
                context: `From the moment at passage ${q.fromPassageId}`
              }))
            };
          } else if (story.finalQuiz.questions && story.finalQuiz.questions.length > 1) {
            // If model provided finalQuiz, still shuffle its questions for variety
            story.finalQuiz.questions.sort(() => Math.random() - 0.5);
          }
        }
      }

      // The graph is playable — now the HISTORY must hold up. A kids' history
      // tool must never teach a fabricated date, number, person, or event, so we
      // fact-check the prose with the project's factGate (detect → correct in
      // place → re-verify). Only a CLEAN result ships; uncorrected fabrications
      // trigger a re-generation, exactly like a broken graph does.
      if (!useFactGate) {
        return { ok: true, story, validation, attempts: attempt, raw };
      }
      const gate = await runStoryFactGate(story, inputs.topic, apiKey);
      if (gate.status === "clean") {
        return { ok: true, story, validation, attempts: attempt, raw, factGate: gate };
      }
      if (gate.status === "gate-error") {
        // The CHECK itself failed (API/parse), NOT a detected fabrication — don't
        // loop on infrastructure. Ship, but never silently: attach a warning.
        const warned: StoryValidation = {
          ...validation,
          findings: [...validation.findings, { level: "warn", code: "fact-gate", message: "history could not be fact-checked (gate error) — shipping unverified" }],
        };
        return { ok: true, story, validation: warned, attempts: attempt, raw, factGate: gate };
      }
      // Residual fabrications the gate could not fully correct: a failed attempt.
      // Feed the exact historical errors back and re-generate.
      last = { ok: false, validation, attempts: attempt, raw, factGate: gate };
      priorErrors = [];
      priorCowboyErrors = [];
      priorFactErrors = gate.residual.map((c) => `"${c.quote}" — ${c.why} (correct: ${c.correct})`);
      console.warn(`[branching] attempt ${attempt}/${maxAttempts}: ${gate.residual.length} uncorrected historical error(s) — re-generating`);
      continue;
    }

    // Unplayable: record, feed the exact errors back, try again.
    last = { ok: false, validation, attempts: attempt, raw };
    priorErrors = validation.findings.filter((f) => f.level === "error").map((f) => `[${f.code}] ${f.message}`);
    priorFactErrors = [];
    priorCowboyErrors = [];
    console.warn(`[branching] attempt ${attempt}/${maxAttempts}: ${priorErrors.length} validation error(s) — re-generating:`);
    for (const e of priorErrors) console.warn(`[branching]    ✗ ${e}`);
  }

  // Exhausted: return the failure (ok:false). NEVER a broken story.
  return last;
}

// Fact-check a story's PROSE by reusing the project's factGate (generator/
// factGate.ts) — no second fact-checking engine. factGate reads a CampaignData-
// shaped dossier (title + events[].text + choice text); we hand it the passages
// AS the events array by REFERENCE, so the gate's in-place string corrections
// land directly on the real passages' .text (and choice text). The post-
// correction structural re-check is the branching graph validator, not the
// CampaignData one (string surgery can't move ids, but we verify regardless).
async function runStoryFactGate(story: BranchingStory, topic: string, apiKey: string): Promise<FactGateResult> {
  // Figure-encounter MCQs are fed as eventTrivia so factGate checks them at its
  // KEYED-ANSWER tier (the strictest: a fabricated keyed answer hard-rejects →
  // re-generates) — a kid must never be graded on a fabrication. The `choices`
  // arrays are shared by reference, so string-replace corrections land on the
  // real question; a residual keyed fabrication forces re-gen (the safe way).
  const eventTrivia = story.passages
    .filter((p) => p.question)
    .map((p) => ({ id: p.id, ...p.question! }));
  const dossier: { title: string; subtitle: string; events: BranchingStory["passages"]; eventTrivia: typeof eventTrivia } = {
    title: story.title,
    subtitle: story.protagonist ?? "",
    events: story.passages, // shared references — corrections mutate the real passages
    eventTrivia,            // figure-encounter MCQs — seen + keyed-checked by factGate
  };
  const gate = await runFactGate(apiKey, dossier, topic, {
    validateStructure: () => ({ failed: validateStory(story).playable ? 0 : 1 }),
  });
  // Passages were mutated in place; copy back the by-value top-level strings.
  story.title = dossier.title;
  if (dossier.subtitle) story.protagonist = dossier.subtitle;
  return gate;
}
