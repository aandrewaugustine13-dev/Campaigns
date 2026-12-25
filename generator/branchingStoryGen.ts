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

// Craft prompt: reading level, person+history, four real splits, immediate
// texture rejoin, no game machinery. Exported so the proof CLI shares this source.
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
2. Early commitment — the first load-bearing choice. It is about the companion (still here, or gone because of what you did). No timing, no heed. Each side goes to its own next choice passage whose first sentence names whether the companion is here or gone and offers a button the other side lacks, then rejoins the spine.
3. Item — story.item { "id", "name" } is set (a real object a person in this history could carry; id is a short slug, name is what the prose calls it). At least one choice before the fuse has "itemAction": "take" paired with a non-take sibling; taking vs leaving it is one of the four load-bearing splits. BOTH the "itemAction": "take" choice and its non-take sibling MUST each include a non-empty "next" string matching an existing passage "id" (and must NOT share "next": each side targets its own "next" choice passage whose first sentence names whether you hold the object or do not, offers a button the other side lacks, and then rejoins the spine). The object is named in the prose by the time it can be taken. The object is not a score; do not count it and do not mention inventory.
4. Spine — the historical arc. Gump encounters, when intensity is high, sit on the spine so both branches can still meet them after they rejoin.
5. Fuse — the middle commitment. Passage text names a concrete deadline already underway (the boat is leaving, the doors are closing, the column is moving — not a metaphor, not a clock widget). Options set "commitment.timing" to "made-it" and "missed-it" (no heed). The "made-it" next choice passage starts by naming that you are inside the event as it happens; the "missed-it" next choice passage starts by naming that you are outside it, able to hear or see it happen without you. Each offers a button the other lacks, then rejoins the spine. The fuse echo names the immediate result ("You caught the last boat." / "You heard the doors shut."), not a moral.
6. Tex warning — exactly one passage, the one immediately before the climax commitment, sets "texWarning". Two sentences. Incomplete warning about where to stand or what to avoid in the next scene, true to the history already in the story. No ending spoiler, verdict, or winner.
7. Climax — the last commitment. Options set "commitment.heed" to "took" and "ignored" (no timing). The "took" next choice passage starts by naming that you took the seat the warning pointed to; the "ignored" next choice passage starts by naming that you are in the worse seat the warning told you to leave. Each offers a button the other lacks, then enters resolveEnding. The climax echo names the seat ("You stayed off the bridge." / "You were on it."), not a moral. Cowboy lines on climax choices may notice that the kid did or didn't listen (still no praise, no condemnation, no new facts). A "requiresItem": true choice may appear here or just after, as a real alternative whose passage text already shows what the object would let you do; that same passage must ALSO offer a "requiresItem": false replacement choice (an alternative that exists because the item is not in hand — never leave the empty-handed path with the same buttons minus one) plus at least one choice omitting requiresItem. At least one path never takes the item and still reaches resolveEnding.
8. Resolve — after the climax fallout, all branches enter the single passage with "resolveEnding": true, no choices, and no endingState (not an ending; do not put the ending pick on a button — the player tallies commitment leans and jumps).
9. Endings — exactly three ending passages, one per endingState ("broken", "indifferent", "triumphant"). No commitment, timing, or heed on them. Each is a SURVIVAL AT A COST, a quiet emotional close (never a "GAME OVER," never a moral spelled out, and never naming a specific earlier choice because more than one path can reach it — the echoes do the naming):
  - "triumphant": they come through changed but whole — the cost was real, but they hold onto something worth holding.
  - "indifferent": they survive by keeping their head down and coasting — they pass through without it costing them, or teaching them, much.
  - "broken": they survive, but pay a heavy price — something in them or their world is lost for good.

BRANCHING — STANCE, not route:
- Each passage is one real, noun-dense moment — 3 to 5 sentences, not flowing. A scene, not a headline.
- The historical ROUTE stays fixed. No counterfactuals. The war, the fire, the march, or the verdict still happens either way — what changes is the character's STANCE and its COST, not the history.
- Only the four load-bearing decisions change a later button: the early commitment, the item take-or-not, the fuse, and the climax heed. Texture rejoins immediately. A load-bearing choice that only changes adjectives is a failed generation.
- Every other choice is texture. Texture does not get its own branch or detour, and never self-loops ("next" must never equal its own passage "id"); sibling texture choices on a passage must target the exact same "next" passage.
- Each of the four load-bearing splits matters only if: (1) the next passage on each side has choices, (2) each side offers at least one button text the other side does not, (3) the first sentence of each of those two passages is different and names the concrete difference (the companion is here or gone, you hold the object or you do not, you are inside the event or outside it, you took the seat Tex named or you did not), and (4) after that one different decision, the branches rejoin (they must not stay apart for the rest of the story).
- Only the three blueprint commitments (early, fuse, climax) carry "commitment": { "key", "lean", "echo" }. Texture choices and the item take-or-not choices omit "commitment" (NEVER omit "next" — EVERY choice in the story, including item-take choices, MUST carry a non-empty "next" passage ID). Sibling options at a commitment share one key, differ in "lean" ("broken", "indifferent", or "triumphant"), and must NOT share "next" (item take-or-not siblings must NOT share "next" either). "echo" is one second-person sentence naming what this choice cost or kept, with no moral and no praise.
- A choice that sets "give" or "lose" must be one the player can actually pick while holding the item. Do not take and lose it in the same passage. Setting "itemAction" ("take", "give", or "lose") NEVER replaces "next" — every item choice still MUST include a non-empty "next" matching a real passage "id". Omit itemAction when holding does not change. Never show timing, heed, lean, "take", "give", "lose", "cost", "requires", "meters", or "requires item" on a button.
- STORY-NAMED METERS: Every new story sets "meters": { "a": { "id", "name", "start" }, "b": { "id", "name", "start" } } with two entries. Name them for this topic (e.g. powder and favor, coin and nerve, rations and trust). Do not use treasury, politicalCapital, or stability unless the topic is actually about a treasury.
- Meter starts are small (2, 3, or 4). Costs ("cost": { "meter": "a" | "b", "amount": 1 | 2 }) are 1 or 2; requirements ("requires": { "meter": "a" | "b", "atLeast": 1 | 2 }) are 1 or 2. Only the early commitment, the fuse, the item decision if it is load-bearing, and the climax may set cost or requires (include at least one cost and at least one requires across the story's load-bearing choices). Texture choices MUST NEVER set "cost" or "requires" (leave both omitted).
- The passage that offers a costly choice says, in the first sentence, what paying it spends. Do not put the numbers only in a field.
- If you write a cost, the other option on that beat must be payable at the start value (leave a free option with no cost and no requires so the player is never stuck with zero legal choices, and ensure a path that never spends still reaches resolveEnding). Keep at least one "missed-it" option on the fuse and one "ignored" option on the climax free of cost, requires, and requiresItem: if either meter hits 0 before the fuse, "made-it" is hidden; if either hits 0 before the climax, "took" is hidden. Do not add a crisis-node type for this.
- Every non-ending passage has 2 or 3 real choices (except the single resolveEnding passage). No one-choice "continue" passage; fold travel beats into the previous passage.
- THE PROTAGONIST ALWAYS SURVIVES TO THE AFTERMATH. Death, peril, and horror happen AROUND them — to others nearby, threatening them — but your character lives to reach an ending and carry what happened. DEATH IS NEVER AN ENDING. A choice may cost them dearly; it must not kill them.

TEXTURE CHOICES (STRICT RULES):
- Every choice outside the four load-bearing decisions (early commitment, item take-or-not, fuse, climax heed) is a texture choice.
- A texture choice MUST NEVER point back to its own passage ID (no self-loops; "next" must never equal the passage's own "id").
- A texture choice MUST target the exact same "next" passage as its sibling choice(s) on that passage (no detours, no separate branches).
- A texture choice MUST NEVER set "cost" or "requires". Leave "cost" and "requires" omitted/undefined on all texture choices.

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
- Span: 16 to 22 passages (hard cap 24). Carry the protagonist across the historical arc — inciting conditions, turning points, resolution, aftermath — inside those 16 to 22 passages.
- Depth: 12 to 16 passages (hard cap 18), compressed into one intense moment.
- A passage that does not contain a blueprint slot or a real decision is padding. Fold it into the previous passage or cut it.
- No travel passages. No "the next morning" scene that does not change what the player can choose.
- If you have written the nine blueprint slots and the required Gump encounters, stop. Do not add passages to "let it breathe."
- NO generic game machinery: no health bars, no scores, no timers, no day counts, no inventory screens, no crisis nodes, no stats beyond the two story-named "meters". Only story, choices, and those two named meters.

GUMP INTENSITY AND FIGURE ENCOUNTERS + SAGE-STYLE QUESTIONS (HIGHEST PRIORITY WHEN HIGH — READ THIS FIRST AND PLAN AROUND IT):

This is the most important rule for GUMP=HIGH. Follow exactly. Do NOT treat questions as optional add-ons. When GUMP is HIGH, the figure encounters MUST be the dramatic and educational highlights of the story — memorable and consequential.

WHEN GUMP INTENSITY IS "HIGH":
- The protagonist MUST have 4 to 6 historically improbable, narratively consequential encounters with major historical figures and turning-point events.
- Place those 4 to 6 encounters on the spine between the existing blueprint slots. They do not add a new act, and total passages still stay within 16 to 22 (never over 24).
- Space them across the historical arc — early conditions, key crises and turning points, resolution, and aftermath — so the protagonist witnesses or interacts with real people and moments as the history unfolds.
- Each encounter must feel MEMORABLE and HIGH-STAKES: a concrete, character-driven scene where the protagonist's presence reveals the human pressures, decisions, or stakes behind the history.
- Do not cluster all encounters in one place or time.

PRE-PLANNING STEP (MANDATORY — do this in your mind before writing the story):
- First, mentally map the COMPLETE historical ARC of the topic: the sequence of phases, locations, time periods, and key developments from inciting conditions to aftermath.
- Then identify 4 to 6 MOST IMPORTANT historical figures and turning-point moments for the topic (the ones a student MUST understand to grasp the history).
- These will be your "sage moments" / Gump encounters.
- Place them ON THE SPINE between (or on) the existing blueprint slots in chronological and geographic order. Load-bearing branches rejoin the spine after their one different decision, so a sage moment on the spine is still met after the branches come back.
- Do not hide key content only on obscure branches.
- Each encounter should grow out of the preceding events and affect the protagonist's later choices.

FOR EACH SAGE MOMENT / GUMP ENCOUNTER (when GUMP=HIGH):
- Give encounter passages 4 to 6 sentences, not 5 to 8, and not flowing.
- The protagonist (improbably, fittingly) comes face-to-face with the real historical figure or stands at the turning-point event.
- Use concrete, historically grounded sensory details (the press of the crowd, the smell of gunpowder or ink, the sound of voices or marching) and portray the figure's documented appearance, bearing, and known words or actions from the historical record. The interaction must be concrete — the protagonist may be addressed directly, asked to act, witness something pivotal, or overhear a key exchange.
- Tie the moment to what came before and what follows through physical action and immediate stakes. Avoid chit-chat or throwaway lines.
- Space the 4 to 6 encounters across the spine between the blueprint slots — never add a new act for them.
- EVERY such sage passage MUST contain EXACTLY ONE MCQ question.
- The question tests REAL historical understanding of THAT specific figure or moment (not generic).
- Question format EXACT:
  "question": {
    "question": "clear specific question about the figure's role/action/words/significance in this exact moment",
    "choices": ["the verifiably correct documented fact", "plausible distractor 1 (common mix-up)", "plausible distractor 2", "plausible distractor 3"],
    "correctIndex": 0,
    "explanation": "one sentence with the accurate historical fact"
  }
- 4 choices, one clearly correct, three good distractors.
- Regular story passages NEVER get a question. Only these planned sage encounters do. Exactly one per encounter.

COVERAGE RULE:
- The key sage questions (and the story spine) must cover the most important material for the topic/standard.
- Because branches rejoin the spine after their one different decision, players on different paths still encounter the core sage questions.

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
- The questions must be meaningful multiple-choice, tied to real history and the story events. No trivial facts.

This brings back the legacy "sage questions asked by figures during the story + final comprehension check at the end" experience, now adapted to the branching engine and pulling from both encounters and the teacher's selected TEKS.

OUTPUT SHAPE (TypeScript for reference — output JSON only):
interface Commitment { key: string; lean: "broken" | "indifferent" | "triumphant"; echo: string; timing?: "made-it" | "missed-it"; heed?: "took" | "ignored"; }  // ONLY on the three load-bearing choices. echo = one second-person sentence, no moral, no praise. Siblings share key, differ in lean, and must not share next. timing is set on every option of the MIDDLE fuse only, and that key includes both "made-it" and "missed-it". The early and climax commitments omit timing. heed is set on every option of the CLIMAX commitment only, and that key includes both "took" and "ignored". The early commitment and the fuse omit heed. The heed key is not the timing key.
interface Choice { text: string; next: string; cowboy: string; commitment?: Commitment; itemAction?: "take" | "give" | "lose"; requiresItem?: boolean; cost?: { meter: "a" | "b"; amount: 1 | 2 }; requires?: { meter: "a" | "b"; atLeast: 1 | 2 }; }   // text = button label — REQUIRED on every choice; next = non-empty string matching an existing passage "id" in "passages" — STRICTLY REQUIRED on EVERY choice (including "itemAction": "take" choices, non-take choices, commitment choices, and choices on texture passages; never omit "next", never leave it empty/null/undefined, never rename it to "target"/"goto"/"nextId"/"nextPassage", and never set it to the current passage's own "id" — no self-loops; on texture passages, all sibling choices must target the exact same "next" id); cowboy = THE COWBOY's 2 sentence reaction to picking THIS option (see THE COWBOY rules) — REQUIRED on every choice. itemAction "take" means the player now holds the item (and still MUST set "next" to its branch passage "id"); "give" and "lose" mean they do not. requiresItem: true = offered only while holding story.item; requiresItem: false = offered only while NOT holding it (the empty-handed replacement option paired with requiresItem: true); omit requiresItem on choices offered either way. cost and requires are allowed ONLY on load-bearing choices (never on texture choices — leave omitted on all texture choices).
interface Passage { id: string; text: string; companion?: { name: string; role: string }; choices?: Choice[]; ending?: boolean; endingState?: "broken" | "indifferent" | "triumphant"; resolveEnding?: true; texWarning?: string; cowboyOutro?: string; question?: { question: string; choices: string[]; correctIndex: number; explanation: string }; }  // "companion" set on an opening passage by the third passage and strictly before the early commitment; "question" ONLY on sage-style figure-encounter passages when GUMP HIGH; "cowboyOutro" REQUIRED on every ending passage (see THE COWBOY'S OUTRO) and forbidden elsewhere; "resolveEnding": true on exactly one passage, which has no choices and is not an ending; "texWarning" on exactly one passage, the one immediately before the climax commitment, shown before the choices
interface StoryMeter { id: string; name: string; start: 2 | 3 | 4; }  // no other fields
interface BranchingStory { 
  title: string; 
  protagonist: string;
  companion: { name: string; role: string };  // one named person in the story, not Tex
  item: { id: string; name: string };  // exactly one carried object. Not a score, not an inventory.
  meters: { a: StoryMeter; b: StoryMeter };  // two topic-named meters (not treasury/politicalCapital/stability unless topic is a treasury); starts 2, 3, or 4
  start: string; 
  passages: Passage[]; 
  scope?: "span" | "depth"; // "span" (16-22 passages, max 24) or "depth" (12-16 passages, max 18)
  era?: string; // period ThemeId for the player (e.g. "ww1-fieldpost", "classical-marble"). Set from inputs.
  // When GUMP HIGH:
  coreSageQuestions?: Array<{ passageId: string; figure: string; moment: string; question: {question: string; choices: string[]; correctIndex: number; explanation: string} }>;
  finalQuiz?: { title: string; instructions: string; questions: Array<{question: string; choices: string[]; correctIndex: number; explanation: string; context?: string}> };
}

RULES: follow THE BLUEPRINT in exact slot order (1 Open with companion set on a passage by the third passage and before the early commitment -> 2 Early commitment [no timing, no heed] -> 3 Item with at least one "take" before the fuse -> 4 Spine -> 5 Fuse [timing "made-it"/"missed-it", no heed] -> 6 Tex warning immediately before climax -> 7 Climax [heed "took"/"ignored", no timing] -> 8 Resolve -> 9 Endings); do not reorder or omit any slot, and once the nine slots and any required Gump encounters are written, STOP (16-22 passages for span, hard cap 24; 12-16 passages for depth, hard cap 18; no travel or padding passages). ids are short kebab-case and unique. "start" is the id of the first passage. EVERY choice (including "itemAction": "take" choices, non-take item choices, commitment choices, and texture choices) MUST include a non-empty "next" string (exact key "next", never omitted or undefined) matching the "id" of an existing passage in "passages" and NEVER its own passage "id" (no self-loops). EVERY choice carries a non-empty "cowboy" line obeying the COWBOY HARD RULES (reacts to that specific pick, no new facts, no praise or condemnation, 2 sentences). EVERY ending passage carries a non-empty "cowboyOutro" line obeying THE COWBOY'S OUTRO rules (fits the endingState, then the portal hint — destination always unnamed). Every non-ending passage has 2-3 choices, except the single resolveEnding passage, which has no choices and is not an ending. Never a one-choice "continue" passage. EVERY ending passage has an "endingState" of "broken", "indifferent", or "triumphant" — never death; the protagonist always survives to the aftermath. Exactly one ending passage for each of those three states. Exactly one resolveEnding passage, reachable from start and from every commitment branch; the player jumps from it to the ending, so do not point a choice at an ending. On each of the four splits (early commitment, item take-or-not, fuse, climax heed), each side points to its own next choice passage with a different first sentence and at least one unique button text, then rejoins; on every texture passage, all sibling choices must target the exact same "next" passage (no detours, no self-loops) and must omit "cost" and "requires". companion.name is a non-empty name, and that person is not Tex. No passage is unreachable from start (endings count as reachable by the jump from resolveEnding). "question" appears ONLY on sage figure-encounter passages (GUMP HIGH). A figure question never gates the story choices. Include coreSageQuestions and finalQuiz at top level for reliable coverage and end assessment. Output ONLY the JSON object conforming to BranchingStory.`;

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
SCOPE — SPAN (16 to 22 passages, HARD CAP 24): Carry the protagonist across the historical arc — inciting conditions, turning points, resolution, aftermath — inside 16 to 22 passages total. Include "scope": "span" at the top level. Build a tight, noun-dense spine in chronological and geographic order, place the 4 to 6 GUMP encounters (when high) on the spine between the existing blueprint slots without adding a new act, and STOP once the nine blueprint slots and required encounters are filled. No travel passages, no "next morning" filler, no padding.`
    : `
SCOPE — DEPTH (12 to 16 passages, HARD CAP 18): Compress to ONE intense moment — a single place and a short span of time. Include "scope": "depth" at the top level. Fill the nine blueprint slots in 12 to 16 passages total and STOP. No travel passages, no padding. (Note: when gumpIntensity=high this mode is overridden to span.)`;

  // GUMP INTENSITY — the improbable-encounter device, threaded like the other
  // dials. Default OFF (no forced encounters) — the topic decides at the gate.
  const gump = inputs.gumpIntensity === "high" ? "high" : "off";
  const gumpBlock = gump === "high"
    ? `
GUMP INTENSITY — HIGH (MANDATORY — 4 TO 6 ENCOUNTERS ON THE SPINE):

Follow the GUMP HIGH rules from the system prompt:
- Pre-plan 4 to 6 key figures and turning-point moments across the historical arc.
- Place those 4 to 6 encounters on the spine between (or on) the existing blueprint slots. Do NOT add a new act, and keep total passages at 16 to 22 (never over 24).
- Portray each figure with documented appearance, bearing, and actions/speech from the historical record in 4 to 6 crisp sentences.
- Attach EXACTLY ONE question in the exact format to each encounter passage, and never put questions on non-sage passages.
- Include "coreSageQuestions" and "finalQuiz" at the top level of the JSON.`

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
    blocks.push(`YOUR PREVIOUS ATTEMPT PRODUCED AN UNPLAYABLE STORY GRAPH — these problems would crash the player or strand a reader. Write the whole story again obeying THE BLUEPRINT in exact order without reordering slots, keep total passages within the hard cap (at most 24 passages for span, at most 18 for depth — cut padding and travel passages, never drop a blueprint slot), and make ABSOLUTELY SURE: the "start" id is a real passage; EVERY choice (including "itemAction": "take" choices, non-take item choices, commitment choices, and texture choices) MUST include a non-empty "next" string (exact key "next", never omitted or undefined) matching the "id" of a real passage in "passages" and NEVER its own passage "id" (no self-loops); from EVERY passage a reader can always reach resolveEnding (no loops with no exit, and never jump directly from a choice to an ending); companion { name, role } is set on an opening passage by the third passage and strictly before the early commitment (as well as top-level companion); every non-ending passage has 2 or 3 choices; the three commitments appear in exact order — early (no timing, no heed), fuse (timing "made-it" and "missed-it" on different next ids, no heed), climax (heed "took" and "ignored" on different next ids, no timing); sibling commitment choices and item take-or-not choices do not share next, and on every one of the four splits (early, item take-or-not, fuse, climax heed) the next passage on each side has choices, a different first sentence naming the concrete difference, and at least one button text the sibling branch lacks, then rejoins after that decision; every texture choice targets the exact same "next" passage as its siblings (no detours, no self-loops, rejoining immediately) and omits "cost" and "requires"; story.item { id, name } is set, at least one choice before the fuse sets itemAction "take", at least one choice at or after climax sets requiresItem: true paired on that passage with a requiresItem: false replacement choice for the empty-handed path plus an unlocked choice, and a path that never takes the item still reaches resolveEnding; story.meters { a, b } defines two topic-named meters with start 2, 3, or 4 (no extra fields), cost (amount 1 or 2) and requires (atLeast 1 or 2) appear ONLY on load-bearing choices and never on texture choices (leave both omitted on texture choices), at least one load-bearing choice sets cost and at least one sets requires, a path that never spends reaches resolveEnding, and no reachable meter state leaves 0 legal choices (keep a "missed-it" option on the fuse and an "ignored" option on the climax free of cost, requires, and requiresItem); texWarning is set on the single passage leading into the climax commitment, not earlier and not after; exactly one resolveEnding passage with no choices and no endingState, reachable from every commitment branch; exactly one ending tagged "broken", one "indifferent", and one "triumphant". Problems found:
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

    if (inputs.scope === "depth" && inputs.gumpIntensity !== "high" && typeof parsed === "object" && parsed !== null && !(parsed as BranchingStory).scope) {
      (parsed as BranchingStory).scope = "depth";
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
