// ════════════════════════════════════════════════════════════════
// BRANCHING PLAYER (Product 2, new model) — Step 1.
//
// A SEPARATE, self-contained player for a BranchingStory passage graph. It does
// NOT touch GeneratedCampaign or the systems engine. It loads a story, renders
// the current passage's prose, shows its choices as buttons, follows `next` on
// click, RECORDS the choice-history (what the responsive ending + quiz will read),
// and stops at an ending. No phase windows, no day-count, no resource bars — the
// story IS the graph.
// ════════════════════════════════════════════════════════════════
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  passageMap,
  isEnding,
  validateStory,
  shuffleStoryQuestions,
  tallyCommitmentLean,
  leansFromHistory,
  commitmentEchoes,
  holdsItem,
  meterState,
  isChoiceOffered,
  choiceMeterLabel,
  roadState,
  travelBlock,
  travelLabel,
  type BranchingStory,
  type ChoiceStep,
  type PlayResult,
  type StoryValidation,
} from "../generator/branchingStory";
import { isThemeId, playerEraForTheme, type ThemeId } from "./themes";
import { recordAttempt, getStudentId, getStoredStudentName, storeStudentName, storyFingerprint } from "./lib/attempts";

/** The companion's DISPLAY NAME — a placeholder, swappable here and nowhere
 *  else. Label only: the `cowboy`/`cowboyOutro` schema fields, data-slots, and
 *  code identifiers keep their names regardless of what he's called on screen. */
export const COWBOY_DISPLAY_NAME = "Tex";

/** Per-theme marker glyphs for MCQ options and choice buttons.
 *  imperial-chinese-scroll → Chinese numerals; islamic-golden-age → ۞;
 *  others → standard A/B/C letters. */
const CHINESE_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八'];
const CHINESE_SEAL_CHARS = ['印', '章', '璽', '鑑', '信', '令', '書', '記'];
function themeMarker(era: ThemeId, index: number): string {
  if (era === 'imperial-chinese-scroll') return CHINESE_NUMERALS[index] ?? String(index + 1);
  if (era === 'islamic-golden-age') return '۞';
  return String.fromCharCode(65 + index); // A, B, C, D…
}

interface BranchingPlayerProps {
  story: BranchingStory;
  /** Fired once when an ending passage is reached, with the recorded path. */
  onEnd?: (result: PlayResult) => void;
  /** Fired once when the story is too broken to play (validation errors). */
  onUnplayable?: (validation: StoryValidation) => void;
  /** Optional return-to-menu affordance (navigation only). */
  onBack?: () => void;
  /** Period ThemeId for visual theming (e.g. "default", "ww1-fieldpost", "frontier-leather",
   * "classical-marble"); see src/themes.ts. Applied as data-theme on the player root.
   * Overrides story.era if provided. */
  era?: string;
  /** Persistence identity for ATTEMPT records (the save/library layer will
   * supply these once campaigns are persisted). When absent, a deterministic
   * fingerprint of the frozen cartridge is used so scores land today. */
  campaignId?: string;
  campaignVersion?: number;
}

// New-graph rules. Checked-in cartridges (1812, suffrage, reconstruction) and
// the small legacy fixtures predate companion / resolveEnding. They still play
// when these are the only errors. A story that opts into the new shape
// (companion, a commitment, or resolveEnding) must pass the full validator.
const LEGACY_GRAPH_CODES = new Set([
  "choice-count",
  "commitment",
  "diverge",
  "resolve-ending",
  "companion",
  "ending-coverage",
]);

function declaresCommitmentGraph(story: BranchingStory): boolean {
  if (story.companion) return true;
  return story.passages.some((p) => p.resolveEnding === true || p.choices?.some((c) => c.commitment != null));
}

export function canPlayStory(story: BranchingStory, validation: StoryValidation): boolean {
  if (validation.playable) return true;
  if (declaresCommitmentGraph(story)) return false;
  return validation.findings.every((f) => f.level !== "error" || LEGACY_GRAPH_CODES.has(f.code));
}

function BackLink({ onBack }: { onBack?: () => void }) {
  if (!onBack) return null;
  return (
    <button onClick={onBack} className="block w-full text-center text-sm text-[var(--player-text-muted)] hover:text-[var(--player-text)] mt-6 py-2 tracking-wide transition-all duration-150 ease-out min-h-[40px]">
      ← Back to Campaigns
    </button>
  );
}

// Graceful fallback for a story a model emitted broken — a clear message, never a
// crash and never a kid stranded in a dead/looping passage.
function Unplayable({ onBack, era = 'default' }: { onBack?: () => void; era?: ThemeId }) {
  return (
    <div
      data-theme={era}
      data-era={playerEraForTheme(era)}
      className="branching-player min-h-screen bg-[var(--player-bg)] bg-[radial-gradient(at_50%_15%,var(--player-bg-radial)_0%,transparent_55%)] text-[var(--player-text)] font-[var(--player-font-serif)] flex items-center justify-center p-4 sm:p-6"
    >
      <div data-slot="passage" className="max-w-md w-full text-center space-y-3 border border-[var(--player-border)] bg-[var(--player-bg-card)] rounded-[var(--player-card-radius)] p-4 sm:p-6">
        <p className="text-xl font-serif">This story isn&rsquo;t ready to play yet.</p>
        <p className="text-xs sm:text-sm text-[var(--player-text-muted)]">We hit an issue assembling the full story. Please choose a different story from the menu, or ask your teacher to regenerate it.</p>
        <BackLink onBack={onBack} />
      </div>
    </div>
  );
}

// Generate an educational 300–400 word summary of the specific playthrough.
// Pulls directly from the passages the student actually visited + the quiz facts.
// Respects outputLanguage so framing text matches the story language.
function generateStorySummary(
  story: BranchingStory,
  history: ChoiceStep[],
  endingId: string,
  language: string = "English"
): string {
  const byId = passageMap(story);

  // Reconstruct the exact sequence of passages the student read
  const path: string[] = [story.start];
  history.forEach((h) => path.push(h.next));

  const played = path
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<ReturnType<typeof byId.get>> => !!p && !!p.text);

  if (played.length === 0) {
    return language === "Spanish" ? "Llegaste al final de la historia." : "You reached the end of the story.";
  }

  const parts: string[] = [];

  // Intro (language-aware for POC)
  const protagonist = story.protagonist || "the central figure";
  const title = story.title || "";
  const introEn = `In "${title}", you lived through events as ${protagonist}. Your choices shaped which moments you witnessed and which historical figures you encountered along the way.`;
  const introEs = `En "${title}", viviste eventos como ${protagonist}. Tus elecciones moldearon los momentos que presenciaste y las figuras históricas que encontraste en el camino.`;
  const introOther = `In "${title}", you lived through events as ${protagonist} (story content generated in ${language}). Your choices shaped the moments and historical figures encountered.`;
  parts.push(language === "Spanish" ? introEs : (language === "English" ? introEn : introOther));

  // Sample representative beats from the actual path (beginning, turning points, ending)
  const indices: number[] = [0];
  if (played.length >= 3) indices.push(Math.min(2, played.length - 1));
  if (played.length >= 5) indices.push(Math.floor(played.length * 0.45));
  if (played.length >= 7) indices.push(Math.floor(played.length * 0.7));
  indices.push(played.length - 1);

  const used = new Set<string>();
  indices.forEach((i) => {
    const p = played[i];
    if (!p) return;
    // Take the first 1–2 natural sentences for a concise scene
    let excerpt = p.text.replace(/\s+/g, " ").trim();
    const sentences = excerpt.split(/(?<=[.!?])\s+/).filter(Boolean);
    excerpt = sentences.slice(0, 2).join(" ");
    if (excerpt.length > 210) excerpt = excerpt.slice(0, 207) + "…";
    if (excerpt && !used.has(excerpt)) {
      used.add(excerpt);
      parts.push(excerpt);
    }
  });

  // Personalize with choices the student actually made
  if (history.length > 0) {
    const choiceNotes = history
      .slice(0, 3)
      .map((h) => {
        if (language === "Spanish") return `Elegiste "${h.choiceText}".`;
        if (language === "English") return `You chose "${h.choiceText}."`;
        return `Chose: "${h.choiceText}." (in ${language})`;
      })
      .join(" ");
    if (choiceNotes) parts.push(choiceNotes);
  }

  // Pull educational content from the final quiz (these are the core facts the story was built to teach)
  if (story.finalQuiz?.questions?.length) {
    const takeaways: string[] = [];
    story.finalQuiz.questions.forEach((q: any) => {
      if (typeof q.explanation === "string" && q.explanation.trim()) {
        let exp = q.explanation.replace(/\s+/g, " ").trim();
        if (exp.length > 130) exp = exp.slice(0, 127) + "…";
        takeaways.push(exp);
      }
    });
    if (takeaways.length > 0) {
      parts.push(
        "Important facts from this story: " + takeaways.slice(0, 4).join(" ")
      );
    }
  }

  // Reflective close (language-aware)
  const closeEn = "Reviewing these events and the people involved helps connect the individual moments into a clearer picture of the history.";
  const closeEs = "Revisar estos eventos y las personas involucradas ayuda a conectar los momentos individuales en una imagen más clara de la historia.";
  const closeOther = `Reviewing these events helps understand the history (content in ${language}).`;
  parts.push(language === "Spanish" ? closeEs : (language === "English" ? closeEn : closeOther));

  let summary = parts.join(" ");

  // Ensure we reach a helpful length by adding one more substantial excerpt when the path is rich
  const wordCount = summary.split(/\s+/).length;
  if (wordCount < 260 && played.length > 4) {
    const midPassage = played[Math.floor(played.length / 2)] || played[2];
    if (midPassage) {
      const extra = midPassage.text.replace(/\s+/g, " ").trim().slice(0, 280);
      summary += " " + extra;
    }
  }

  // Cap at ~380 words for readability while staying in the requested 300–400 range
  const words = summary.split(/\s+/);
  if (words.length > 385) {
    summary = words.slice(0, 385).join(" ") + ".";
  }

  return summary;
}

/**
 * Returns the correct indefinite article ("a" or "an") for the given word.
 * This makes the grammar logic reusable and robust against similar issues
 * in other UI strings or future generated text.
 *
 * Basic heuristic:
 * - Words starting with a vowel sound get "an".
 * - Handles common exceptions (e.g. "user", "uniform", "one", silent "h").
 */
function getIndefiniteArticle(word: string): 'a' | 'an' {
  const trimmed = (word || '').trim();
  if (!trimmed) return 'a';

  const lower = trimmed.toLowerCase();

  // Silent 'h' words (start with 'h' letter but vowel sound): "an hour", "an honest"
  if (/^h(our|onest|onor|umble|istoric)/.test(lower)) {
    return 'an';
  }

  const startsWithVowelLetter = /^[aeiou]/.test(lower[0]);

  if (startsWithVowelLetter) {
    // Common exceptions: vowel letter but consonant sound (yoo etc.)
    // e.g. "a user", "a uniform", "a unicorn", "a one", "a European"
    if (/^(uni|use|eur|one|hon|hour|hei|hum)/.test(lower)) {
      return 'a';
    }
    return 'an';
  }

  // Default for consonants
  return 'a';
}

// ── Final-quiz attempt rules ──────────────────────────────────────
// Max 2 attempts total (first + ONE retake). The retake's score is capped at
// 90; attempt 1 is never capped. The recorded FINAL score is the best attempt
// AFTER the cap. Attempts persist per quiz (localStorage) so the lock and the
// best-of survive re-renders and reloads — a refresh must not grant attempt 3.
export const MAX_QUIZ_ATTEMPTS = 2;
export const RETAKE_SCORE_CAP = 90;

/** The score RECORDED for an attempt: attempt 1 uncapped; the retake capped at 90. */
export function recordedAttemptScore(attemptNumber: number, rawPercent: number): number {
  return attemptNumber >= 2 ? Math.min(rawPercent, RETAKE_SCORE_CAP) : rawPercent;
}

/** Final recorded score = BEST attempt (the cap was applied at record time). */
export function finalRecordedScore(attempts: number[]): number | null {
  return attempts.length ? Math.max(...attempts) : null;
}

function quizStorageKey(story: BranchingStory): string | null {
  if (!story.finalQuiz?.questions?.length) return null;
  // Title + question count identifies the quiz well enough for the lock.
  return `branching-quiz-attempts:${story.title}:${story.finalQuiz.questions.length}`;
}

function loadQuizAttempts(key: string | null): number[] {
  if (!key || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => typeof n === 'number').slice(0, MAX_QUIZ_ATTEMPTS)
      : [];
  } catch {
    return [];
  }
}

function saveQuizAttempts(key: string | null, attempts: number[]): void {
  if (!key || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(attempts));
  } catch {
    // Storage blocked/full — the in-memory state still enforces the lock this session.
  }
}

export default function BranchingPlayer({ story: rawStory, onEnd, onUnplayable, onBack, era: eraProp = 'default', campaignId, campaignVersion }: BranchingPlayerProps) {
  // Randomize MCQ answer positions on load so the correct choice isn't always
  // "A". Deterministic + memoized: stable for the life of this story instance,
  // and every downstream read (encounter MCQ, scoring, final-quiz review) uses
  // this same normalized story.
  const story = useMemo(() => shuffleStoryQuestions(rawStory), [rawStory]);
  // Normalize to a known ThemeId. Legacy stories may carry old era slugs
  // (e.g. "western", "cold-war") that no longer match a theme; fall back to
  // 'default' so the player is always styled rather than rendering bare.
  const rawEra = eraProp || story?.era;
  const era: ThemeId = isThemeId(rawEra) ? rawEra : 'default';
  // The BOLD per-era player theming keys on data-era with its own slug
  // vocabulary (western/revolutionary/…), not the ThemeId. Map across.
  const playerEra = playerEraForTheme(era);
  const byId = useMemo(() => passageMap(story), [story]);
  // Validate up front: the player only ever runs a story proven safe start-to-end,
  // so a malformed graph degrades gracefully instead of rendering into a wall.
  const validation = useMemo(() => validateStory(story), [story]);
  const playable = canPlayStory(story, validation);

  const [currentId, setCurrentId] = useState(story.start);
  const [history, setHistory] = useState<ChoiceStep[]>([]);
  // onEnd / onUnplayable fire exactly once per playthrough (a ref survives re-renders).
  const firedRef = useRef(false);

  // For in-story sage/figure questions. Answering records feedback. It does
  // not gate the story choices — the passage choices render either way.
  // feedbackHidden only collapses the feedback panel.
  const [answeredQuestion, setAnsweredQuestion] = useState<number | null>(null);
  const [feedbackHidden, setFeedbackHidden] = useState(false);

  // For final comprehension check / quiz at end
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Recorded attempt scores for THIS quiz (attempt-2 cap already applied),
  // loaded from / persisted to localStorage so the 2-attempt lock and the
  // best-of survive re-renders and reloads.
  const quizKey = useMemo(() => quizStorageKey(story), [story]);
  const [quizAttempts, setQuizAttempts] = useState<number[]>(() => loadQuizAttempts(quizKey));
  useEffect(() => {
    setQuizAttempts(loadQuizAttempts(quizKey));
  }, [quizKey]);
  const attemptsUsed = quizAttempts.length;
  const quizLocked = attemptsUsed >= MAX_QUIZ_ATTEMPTS;
  const bestScore = finalRecordedScore(quizAttempts);
  // The score recorded for the most recent submission (shown after submit).
  const lastRecordedScore = attemptsUsed > 0 ? quizAttempts[attemptsUsed - 1] : null;

  // ATTEMPT persistence identity. The name is a display label the kid types —
  // the KEY is the minted studentId; nothing ever matches on the name.
  const [studentName, setStudentName] = useState(getStoredStudentName);

  // Polish: micro loading state for smoother passage changes and quiz submit
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

  // Visual feedback for choice selection
  const [selectedChoiceIndex, setSelectedChoiceIndex] = useState<number | null>(null);

  // Text-to-speech for accessibility (per-passage read aloud)
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // The cowboy's reaction to the pick just made. The lean is not shown.
  const [recentChoice, setRecentChoice] = useState<{ text: string; cowboy?: string } | null>(null);

  const current = byId.get(currentId);

  // Progress for student: clear step counter (even in branching, shows how far in their path)
  const currentStep = history.length + 1;
  const totalPassages = story.passages.length;

  // Lightweight collection for sense of accomplishment
  const visitedPassageIds = useMemo(() => {
    const ids = new Set<string>([story.start, ...history.map(h => h.passageId)]);
    if (currentId) ids.add(currentId);
    return ids;
  }, [history, currentId, story.start]);

  const figuresMet = useMemo(() => {
    if (!story.coreSageQuestions || story.coreSageQuestions.length === 0) return [];
    return story.coreSageQuestions
      .filter(sq => visitedPassageIds.has(sq.passageId))
      .map(sq => sq.figure);
  }, [story.coreSageQuestions, visitedPassageIds]);

  const keyMomentsExperienced = useMemo(() => {
    let count = 0;
    story.passages.forEach(p => {
      if (visitedPassageIds.has(p.id) && p.question) count++;
    });
    return count;
  }, [story.passages, visitedPassageIds]);

  // Score derived only after the student submits the final quiz
  const quizScore = useMemo(() => {
    if (!quizSubmitted || !story.finalQuiz?.questions?.length) return null;
    const questions = story.finalQuiz.questions;
    const correctCount = questions.reduce((acc: number, q: any, idx: number) => {
      return acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0);
    }, 0);
    const total = questions.length;
    const percent = Math.round((correctCount / total) * 100);
    return { correct: correctCount, total, percent };
  }, [quizSubmitted, story.finalQuiz, quizAnswers]);

  // The story summary is generated from the exact path the student took
  // plus the built-in quiz content. It only computes after submission.
  const storySummary = useMemo(() => {
    if (!quizSubmitted || !story.finalQuiz) return "";
    const lang = story.outputLanguage || "English";
    return generateStorySummary(story, history, currentId, lang);
  }, [quizSubmitted, story, history, currentId]);

  const choose = useCallback((choiceIndex: number) => {
    const p = byId.get(currentId);
    const c = p?.choices?.[choiceIndex];
    if (!c || !byId.has(c.next) || isAdvancing) return; // defensive + prevent double
    setRecentChoice({ text: c.text, cowboy: c.cowboy?.trim() || undefined });
    setSelectedChoiceIndex(choiceIndex);
    setIsAdvancing(true);
    // Small delay + visual feedback for smoother "page turn" feel between passages
    setTimeout(() => {
      setHistory((h) => [...h, { passageId: currentId, choiceIndex, choiceText: c.text, next: c.next }]);
      setCurrentId(c.next);
      setIsAdvancing(false);
      setSelectedChoiceIndex(null);
    }, 200); // slightly longer to show feedback
  }, [byId, currentId, isAdvancing]);

  // Text-to-speech handler using Web Speech API
  const handleSpeak = useCallback(() => {
    if (!current?.text || typeof window === 'undefined') return;

    const synth = window.speechSynthesis;
    if (!synth) {
      // Browser doesn't support it - silently do nothing for now (first version)
      return;
    }

    // If currently speaking this or anything, stop it
    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }

    // Cancel any ongoing speech (important for reliability)
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(current.text);
    // Make it student-friendly: slightly slower and clear
    utterance.rate = 0.92;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => {
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
    };

    utteranceRef.current = utterance;
    synth.speak(utterance);
    setIsSpeaking(true);
  }, [current, isSpeaking]);

  // Per-passage reset (answer gate + feedback collapse) and stop speech on leave
  useEffect(() => {
    setAnsweredQuestion(null);
    setFeedbackHidden(false);

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [currentId]);

  // Cleanup on component unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!playable && !firedRef.current) {
      firedRef.current = true;
      onUnplayable?.(validation);
      return;
    }
    if (playable && isEnding(current) && !firedRef.current) {
      firedRef.current = true;
      onEnd?.({ endingId: currentId, history });
    }
  }, [playable, validation, current, currentId, history, onEnd, onUnplayable]);

  // resolveEnding has no button. Tally the commitments taken and jump.
  // A later commitment wins; with none taken, the tally is indifferent.
  useEffect(() => {
    if (!playable || !current?.resolveEnding) return;
    const lean = tallyCommitmentLean(leansFromHistory(story, history));
    const ending = story.passages.find((p) => isEnding(p) && p.endingState === lean);
    if (!ending || ending.id === currentId) return;
    setCurrentId(ending.id);
  }, [playable, current, currentId, history, story]);

  // A broken story (or a missing current passage, the runtime safety net) → fallback.
  if (!playable || !current) return <Unplayable onBack={onBack} era={era} />;

  const ended = isEnding(current);
  const holding = holdsItem(story, history);
  const meters = meterState(story, history);
  const road = roadState(story, history);
  const roadBroke = !!road && (road.food <= 0 || road.strength <= 0 || road.clock <= 0);
  const isResolve = current.resolveEnding === true;
  const carry = ended ? commitmentEchoes(story, history) : [];

  // Determine passage type for visual distinction
  const hasFigureQuestion = !!current.question;
  const hasChoices = !ended && !isResolve && (current.choices?.length ?? 0) > 0;

  // Ending visuals for the three distinct endings
  const endingVisuals = {
    broken: {
      label: "Broken",
      color: "text-[var(--player-danger)]",
      border: "border-[color:var(--player-danger-border)]",
      bg: "bg-[var(--player-danger-bg)]",
      description: "You survived, but the journey took a heavy toll. Something vital was lost or broken within you."
    },
    indifferent: {
      label: "Indifferent",
      color: "text-[var(--player-neutral)]",
      border: "border-[color:var(--player-neutral-border)]",
      bg: "bg-[var(--player-neutral-bg)]",
      description: "You made it through unscathed in spirit. The events passed over you, leaving little mark."
    },
    triumphant: {
      label: "Triumphant",
      color: "text-[var(--player-success)]",
      border: "border-[color:var(--player-success-border)]",
      bg: "bg-[var(--player-success-bg)]",
      description: "You came through changed for the better. The costs were real, but you hold onto something meaningful."
    }
  };

  const currentEnding = ended && current.endingState ? endingVisuals[current.endingState] : null;

  return (
    <div
      data-theme={era}
      data-era={playerEra}
      className="branching-player min-h-screen bg-[var(--player-bg)] bg-[radial-gradient(at_50%_15%,var(--player-bg-radial)_0%,transparent_55%)] text-[var(--player-text)] font-[var(--player-font-serif)] flex items-center justify-center p-4 sm:p-6"
    >
      <div data-slot="passage" data-theme={era} className="max-w-xl w-full space-y-4 sm:space-y-5 px-1">
        {/* Kicker eyebrow — passage type label styled by the period theme */}
        {(hasFigureQuestion || hasChoices || ended) && (
          <div data-slot="kicker">
            {hasFigureQuestion ? 'Figure Encounter' : ended ? 'Ending' : 'Decision Point'}
          </div>
        )}

        {/* Story title — rendered as the period masthead (themes.css styles the
            story-title slot per era). Islamic wraps it in an ʿunwan panel; WWI
            adds the violet field-censor stamp. */}
        <div data-slot="masthead">
          {era === 'islamic-golden-age' ? (
            <div data-slot="unwan">
              <h1 data-slot="story-title" className="text-center">{story.title}</h1>
            </div>
          ) : (
            <h1 data-slot="story-title" className="text-center">{story.title}</h1>
          )}
          {era === 'ww1-fieldpost' && (
            <div className="text-center mt-2">
              <span data-slot="censor-stamp">Passed by<br />Field Censor</span>
            </div>
          )}
        </div>

        {/* Clear progress indicator — high-visibility for students */}
        <div data-slot="tracker" className="text-center -mt-1 mb-1">
          <div className="inline-flex items-baseline gap-1.5 text-xs sm:text-[10px] tracking-[1.5px] text-[var(--player-text-muted)]">
            <span>Passage</span>
            <span className="font-mono text-[var(--player-text-accent)] tabular-nums">{currentStep}</span>
            {totalPassages > 0 && <span className="opacity-60">/ {totalPassages}</span>}
          </div>
          {/* Subtle progress bar for finished / engaging feel */}
          <div className="mt-1.5 mx-auto w-36 h-[3px] bg-[var(--player-progress-track)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--player-progress-fill)] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.round((currentStep / Math.max(1, totalPassages)) * 100))}%` }}
            />
          </div>
          {/* Light collection / progress elements for sense of accomplishment */}
          {(figuresMet.length > 0 || keyMomentsExperienced > 0) && (
            <div className="mt-0.5 text-center text-xs sm:text-[9px] text-[var(--player-text-muted)] tracking-wider flex justify-center gap-3">
              {figuresMet.length > 0 && (
                <span title={figuresMet.join(', ')}>
                  Figures: {figuresMet.length}{story.coreSageQuestions ? `/${story.coreSageQuestions.length}` : ''}
                </span>
              )}
              {keyMomentsExperienced > 0 && (
                <span>Key moments: {keyMomentsExperienced}</span>
              )}
            </div>
          )}
        </div>

        {/* Story-named resource bar — rendered only when story.meters is defined */}
        {story.meters && meters && (
          <div
            data-slot="resource-bar"
            className="flex items-center justify-center gap-6 px-3 py-1.5 rounded-[var(--player-card-radius)] border border-[var(--player-border)] bg-[var(--player-bg-card-muted)]/60 text-xs tracking-wide text-[var(--player-text-muted)]"
          >
            <span className="inline-flex items-baseline gap-1.5">
              <span>{story.meters.a.name}</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--player-text-accent)]">{meters.a}</span>
            </span>
            <span className="h-3 w-px bg-[var(--player-border)]" aria-hidden="true" />
            <span className="inline-flex items-baseline gap-1.5">
              <span>{story.meters.b.name}</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--player-text-accent)]">{meters.b}</span>
            </span>
          </div>
        )}

        {/* Road strip — only when the campaign has a road. Miles, clock, stores. */}
        {story.road && road && (
          <div
            data-slot="road"
            className="rounded-[var(--player-card-radius)] border border-[var(--player-border)] bg-[var(--player-bg-card-muted)]/60 px-3 py-2 text-xs text-[var(--player-text-muted)]"
          >
            <div className="flex flex-wrap justify-between gap-x-3">
              <span>Day {road.day}</span>
              <span>{Math.min(road.miles, story.road.miles)} / {story.road.miles} mi</span>
              <span className={road.clock <= 4 ? "text-red-700" : ""}>{road.clock} {story.road.clockLabel}</span>
            </div>
            <div className="mt-1.5 flex gap-3">
              <span>{story.road.words.food} {road.food}</span>
              <span>{story.road.words.strength} {road.strength}</span>
            </div>
          </div>
        )}

        {roadBroke && (
          <div className="rounded-[var(--player-card-radius)] border border-red-300 bg-red-50 px-3 py-3 text-sm">
            <p className="font-semibold">The road stops here</p>
            <p className="mt-1 text-[var(--player-text-muted)]">
              {road && road.clock <= 0
                ? "The clock ran out before the end of the campaign."
                : "The stores or the strength ran out. There is no further legal move."}
            </p>
          </div>
        )}

        {/* Passage card: image (optional) + prose in a contained, game-like panel */}
        <div 
          className={`rounded-[var(--player-card-radius)] overflow-hidden transition-all duration-200 ease-out ${isAdvancing ? 'opacity-40 scale-[0.995]' : 'opacity-100 scale-100'} ${
            currentEnding 
              ? `${currentEnding.border} ${currentEnding.bg}` 
              : hasFigureQuestion 
                ? 'border-2 border-[var(--player-figure-border)] bg-[var(--player-figure-bg)]' 
                : hasChoices 
                  ? 'border border-[var(--player-border-muted)] bg-[var(--player-bg-card-decision)]' 
                  : 'border border-[var(--player-border)] bg-[var(--player-bg-card)]'
          }`}
        >
          {/* Teacher-curated image (if any) — shown during review/play for visual stories */}
          {current.image?.thumbUrl && (
            <div>
              <img
                src={current.image.thumbUrl}
                alt=""
                className={`w-full h-auto ${hasFigureQuestion ? 'border-b-2 border-[var(--player-figure-border)]/50' : ''}`}
              />
              {(current.image.artist || current.image.license) && (
                <div className="text-[10px] sm:text-xs text-[var(--player-text-muted)] px-4 pt-1.5 pb-2 border-t border-[var(--player-border)]">
                  {current.image.artist || "Curated"} {current.image.license ? `· ${current.image.license}` : ""}
                  {current.image.sourceUrl && (
                    <>
                      {" · "}
                      <a
                        href={current.image.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[var(--player-text)]"
                      >
                        Source
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* The story passage prose — key triggers natural re-animation on change.
              data-slot="body": the period drop-cap / illuminated initial lands on
              this block's first <p> (the prose). */}
          <div data-slot="body" key={currentId} className={`p-4 sm:p-6 transition-all duration-300 ease-out ${hasFigureQuestion ? 'bg-[var(--player-bg-card-muted)]/50' : ''}`}>
            {/* Type indicator for visual distinction */}
            {(hasFigureQuestion || hasChoices) && (
              <div className={`mb-3 text-xs uppercase tracking-[2px] flex items-center gap-2 ${hasFigureQuestion ? 'text-[var(--player-text-accent)] font-medium' : 'text-[var(--player-text-accent-2)]'}`}>
                {hasFigureQuestion ? (
                  <span>Figure Encounter</span>
                ) : hasChoices ? (
                  <span>Decision Point</span>
                ) : null}
              </div>
            )}

            {/* THE COWBOY — the companion's reaction to the pick just made.
                Shows on the passage that pick led to, endings included (the
                final choice deserves his line too). */}
            {recentChoice?.cowboy && (
              <div data-slot="cowboy" key={`cowboy-${currentId}`} className="mb-3 flex items-start gap-3 border-l-2 border-[var(--player-border-accent)] bg-[var(--player-bg-card-muted)]/60 rounded-r-lg pl-3 pr-3 py-2">
                {/* PLACEHOLDER portrait — one fixed image for all eras, hardcoded
                    on purpose (NOT the per-era asset pipeline). Source art is a
                    wide landscape with the face right-of-center; object-position
                    frames it in the round crop. Decorative: the label names him. */}
                <img
                  src="/branching/cowboy-placeholder.png"
                  alt=""
                  aria-hidden="true"
                  className="w-12 h-12 sm:w-14 sm:h-14 flex-shrink-0 rounded-full object-cover border border-[var(--player-border-accent)]"
                  style={{ objectPosition: '62% 28%' }}
                />
                <div>
                  <div className="text-[10px] uppercase tracking-[2px] text-[var(--player-text-accent-2)]">{COWBOY_DISPLAY_NAME}</div>
                  <p className="mt-1 text-sm italic leading-[1.6] text-[var(--player-text-prose)]">{recentChoice.cowboy}</p>
                </div>
              </div>
            )}

            {/* Brief consequence hint from recent choice (legacy stories without cowboy lines) */}
            {!ended && recentChoice && !recentChoice.cowboy && (
              <div className="mb-2 text-xs text-[var(--player-text-muted)] italic border-l-2 border-[var(--player-border-muted)] pl-2">
                Because you chose this...
              </div>
            )}

            {/* Speaker button for text-to-speech accessibility */}
            <div className="flex justify-end mb-2">
              <button
                data-slot="tts"
                onClick={handleSpeak}
                className={`inline-flex items-center gap-1.5 text-xs px-3 py-2 min-h-[36px] rounded-md transition-all duration-150 ease-out border ${
                  isSpeaking
                    ? 'bg-[var(--player-btn-bg-selected)] border-[var(--player-btn-border-selected)] text-[var(--player-btn-accent)]'
                    : 'border-[var(--player-btn-border)] text-[var(--player-btn-text-muted)] hover:text-[var(--player-btn-accent)] hover:border-[var(--player-btn-border-hover)] hover:bg-[var(--player-btn-bg-hover)]'
                }`}
                aria-label={isSpeaking ? 'Stop reading passage aloud' : 'Read passage aloud'}
                title={isSpeaking ? 'Stop' : 'Read aloud'}
              >
                <span className="text-sm">{isSpeaking ? '⏹' : '🔊'}</span>
                <span className="font-medium tracking-wide">{isSpeaking ? 'Stop' : 'Read'}</span>
              </button>
            </div>

            {carry.length > 0 && (
              <div data-slot="what-you-carry" className="mb-4">
                <div className="text-xs uppercase tracking-[2px] text-[var(--player-text-muted)] mb-2">What you carry</div>
                <ul className="space-y-1 text-sm leading-[1.6] text-[var(--player-text-prose)]">
                  {carry.map((echo, i) => (
                    <li key={i}>{echo}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-lg sm:text-xl leading-[1.7] sm:leading-[1.75] font-serif whitespace-pre-line text-[var(--player-text-prose)]">
              {current.text}
            </p>
          </div>
        </div>

        {/* In-story question from historical figure (sage-style trivia, when present on the passage) */}
        {current.question && (
          <div
            data-slot="figure-encounter"
            className="border-2 border-[var(--player-figure-border)] bg-[var(--player-figure-bg)] rounded-[var(--player-card-radius)] p-4 sm:p-5 transition-all duration-300 ease-out player-gentle-reveal"
            style={era === 'imperial-chinese-scroll' ? { '--seal-glyph': `"${CHINESE_SEAL_CHARS[currentStep % CHINESE_SEAL_CHARS.length]}"` } as React.CSSProperties : undefined}
          >
            <div className="flex items-center gap-2 mb-2">
              <span data-slot="figure-role" className="uppercase text-xs tracking-[2px] text-[var(--player-figure-accent)] font-medium">Historical Figure Encounter</span>
            </div>
            <p data-slot="figure-name" className="font-medium text-[var(--player-figure-accent-2)] mb-1">A historical figure asks:</p>
            <p className="mt-1 text-base sm:text-lg font-medium text-[var(--player-text-prose)] leading-[1.65]">“{current.question.question}”</p>
            {answeredQuestion === null ? (
              <div data-slot="mcq" className="mt-4 space-y-3">
                {current.question.choices.map((c: string, i: number) => (
                  <button
                    key={i}
                    data-slot="mcq-option"
                    onClick={() => setAnsweredQuestion(i)}
                    className="block w-full text-left px-4 py-3.5 min-h-[44px] flex items-center gap-3 rounded-xl border border-[var(--player-btn-border)] bg-[var(--player-btn-bg)] hover:bg-[var(--player-btn-bg-hover)] hover:border-[var(--player-btn-border-hover)] hover:-translate-y-px active:scale-[0.985] transition-all duration-150 ease-out text-[var(--player-btn-text-muted)] text-[15px] sm:text-base font-medium touch-manipulation"
                  >
                    <span className="marker font-semibold">{themeMarker(era, i)}</span>
                    <span>{c}</span>
                  </button>
                ))}
              </div>
            ) : feedbackHidden ? (
              // Collapsed feedback. The answer stays recorded; hiding it does not
              // change the story choices, which were never locked.
              <button
                onClick={() => setFeedbackHidden(false)}
                className="mt-3 px-2 py-1 text-sm text-[var(--player-text-accent-2)] underline hover:text-[var(--player-text-accent)] transition-all duration-150 ease-out min-h-[32px]"
              >
                Show feedback
              </button>
            ) : (
              <div className="mt-3 text-sm transition-all duration-200 ease-out">
                <p className="text-[var(--player-text-muted)]">Your answer: <strong className="text-[var(--player-text-prose)]">{current.question.choices[answeredQuestion]}</strong></p>
                <p className={answeredQuestion === current.question.correctIndex ? "text-[var(--player-success)] font-semibold mt-1" : "text-[var(--player-danger)] font-semibold mt-1"}>
                  {answeredQuestion === current.question.correctIndex ? "Correct!" : "Not quite."}
                </p>
                <p className="mt-1 text-[var(--player-text-muted)]">{current.question.explanation}</p>
                <button
                  onClick={() => setFeedbackHidden(true)}
                  className="mt-2 px-2 py-1 text-sm text-[var(--player-text-accent-2)] underline hover:text-[var(--player-text-accent)] transition-all duration-150 ease-out min-h-[32px]"
                >
                  Hide feedback
                </button>
              </div>
            )}
          </div>
        )}

        {ended ? (
          <>
            <div
              data-slot="ending"
              data-state={current.endingState || undefined}
              className={`text-center pt-1 ${currentEnding ? currentEnding.border : ''}`}
            >
              <p className={`ending-label text-xs tracking-[3px] uppercase ${currentEnding ? currentEnding.color : 'text-[var(--player-text-muted)]'}`}>
                {currentEnding ? `— ${currentEnding.label} —` : "— The End —"}
              </p>
              <div className="h-px w-8 bg-[var(--player-divider)] mx-auto my-2" />
            </div>

            {currentEnding && (
              <div className={`mt-4 mb-4 p-4 rounded-2xl border ${currentEnding.border} ${currentEnding.bg} text-center transition-all duration-300 ease-out player-gentle-reveal`}>
                <div className={`font-medium text-lg tracking-tight ${currentEnding.color}`}>You reached {getIndefiniteArticle(currentEnding.label)} {currentEnding.label} ending</div>
                <p className="mt-2 text-sm text-[var(--player-text-muted)]">{currentEnding.description}</p>
                {history.length > 0 && (
                  <p className="mt-1 text-[10px] text-[var(--player-text-muted)]">Your choices shaped this path.</p>
                )}
              </div>
            )}

            {/* THE COWBOY'S OUTRO — his last word on how it went, and the
                portal turning over again. Same styling as his reactions. */}
            {current.cowboyOutro?.trim() && (
              <div data-slot="cowboy-outro" className="mb-4 flex items-start gap-3 border-l-2 border-[var(--player-border-accent)] bg-[var(--player-bg-card-muted)]/60 rounded-r-lg pl-3 pr-3 py-2 player-gentle-reveal">
                <img
                  src="/branching/cowboy-placeholder.png"
                  alt=""
                  aria-hidden="true"
                  className="w-12 h-12 sm:w-14 sm:h-14 flex-shrink-0 rounded-full object-cover border border-[var(--player-border-accent)]"
                  style={{ objectPosition: '62% 28%' }}
                />
                <div>
                  <div className="text-[10px] uppercase tracking-[2px] text-[var(--player-text-accent-2)]">{COWBOY_DISPLAY_NAME}</div>
                  <p className="mt-1 text-sm italic leading-[1.6] text-[var(--player-text-prose)]">{current.cowboyOutro}</p>
                </div>
              </div>
            )}

            {/* Final check for understanding / comprehension quiz at the end of playthrough */}
            {story.finalQuiz && (
              <div data-slot="mcq" className={`mt-5 border-2 border-[var(--player-quiz-border)] bg-[var(--player-quiz-bg)] rounded-[var(--player-card-radius)] p-5 transition-all duration-200 ease-out shadow-sm ${isSubmittingQuiz ? 'opacity-80' : ''}`}>
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-2xl">🏆</span>
                  <h2 className="font-semibold text-xl text-[var(--player-text-accent)] tracking-tight">{story.finalQuiz.title}</h2>
                </div>
                <p className="text-sm mb-5 text-[var(--player-text-muted)] leading-relaxed">{story.finalQuiz.instructions}</p>
                {!quizSubmitted && quizLocked ? (
                  // Both attempts used (possibly in an earlier session — attempts
                  // persist per quiz). The quiz is LOCKED: no form, no third try.
                  <div className="text-center py-4 space-y-2 player-gentle-reveal">
                    <div className="text-[10px] uppercase tracking-[2px] text-[var(--player-text-accent-2)]">Quiz Locked</div>
                    <p className="text-sm text-[var(--player-text-muted)]">You have used both attempts on this quiz.</p>
                    {bestScore !== null && (
                      <div className="inline-flex items-baseline gap-2 bg-[var(--player-quiz-question-bg)] border border-[var(--player-quiz-border)]/30 rounded-2xl px-6 py-2">
                        <span className="text-3xl font-semibold tabular-nums text-[var(--player-text-accent)]">{bestScore}%</span>
                        <span className="text-[10px] text-[var(--player-text-muted)]">final recorded score</span>
                      </div>
                    )}
                  </div>
                ) : !quizSubmitted ? (
                  <div className="space-y-4">
                    <div className="text-center text-[10px] uppercase tracking-[2px] text-[var(--player-text-muted)]">
                      Attempt {attemptsUsed + 1} of {MAX_QUIZ_ATTEMPTS}
                      {attemptsUsed + 1 === MAX_QUIZ_ATTEMPTS && (
                        <span className="block mt-0.5 normal-case tracking-normal">Final attempt — a retake scores at most {RETAKE_SCORE_CAP}%.</span>
                      )}
                    </div>
                    {/* Display label only — the attempt is keyed on a minted id, never this text */}
                    <label className="block text-sm text-[var(--player-text-muted)]">
                      <span className="block mb-1 text-[10px] uppercase tracking-[2px]">Your name (shown to your teacher)</span>
                      <input
                        type="text"
                        value={studentName}
                        maxLength={60}
                        onChange={(e) => { setStudentName(e.target.value); storeStudentName(e.target.value); }}
                        placeholder="First name"
                        className="w-full px-3 py-2 rounded-xl border border-[var(--player-btn-border)] bg-[var(--player-btn-bg)] text-[var(--player-text-prose)] text-sm"
                      />
                    </label>
                    {story.finalQuiz.questions.map((q: any, qi: number) => {
                      const selected = quizAnswers[qi];
                      return (
                        <div key={qi} className="rounded-2xl border border-[var(--player-quiz-option-border)] bg-[var(--player-quiz-question-bg)] p-4">
                          <div className="flex items-baseline gap-2 mb-3">
                            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--player-quiz-label-bg)] text-[var(--player-quiz-label-text)]">Q{qi + 1}</span>
                            <p className="text-[var(--player-text-prose)] font-medium leading-[1.6]">{q.question}</p>
                          </div>
                          <div className="space-y-3">
                            {q.choices.map((c: string, ci: number) => {
                              const isSel = selected === ci;
                              return (
                                <button
                                  key={ci}
                                  type="button"
                                  data-slot="mcq-option"
                                  onClick={() => setQuizAnswers(prev => ({...prev, [qi]: ci}))}
                                  className={`w-full text-left px-4 py-3.5 min-h-[44px] flex items-center rounded-xl border text-sm sm:text-[15px] transition-all duration-150 ease-out flex items-center gap-3 font-medium touch-manipulation ${
                                    isSel 
                                      ? 'border-[var(--player-quiz-option-border-selected)] bg-[var(--player-quiz-option-selected-bg)] text-[var(--player-btn-text)] ring-1 ring-[var(--player-quiz-option-border-selected)]/30' 
                                      : 'border-[var(--player-quiz-option-border)] bg-[var(--player-quiz-option-bg)] hover:bg-[var(--player-btn-bg-hover)] hover:-translate-y-px text-[var(--player-btn-text-muted)] hover:border-[var(--player-btn-border-hover)]'
                                  }`}
                                >
                                  <span className={`marker inline-flex items-center justify-center w-5 h-5 rounded-full border text-xs flex-shrink-0 ${isSel ? 'border-[var(--player-quiz-option-border-selected)] bg-[var(--player-btn-accent)] text-[var(--player-bg-card)]' : 'border-[var(--player-btn-border)] text-[var(--player-btn-text-muted)]'}`}>
                                    {themeMarker(era, ci)}
                                  </span>
                                  <span>{c}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                    <button
                      onClick={() => {
                        if (quizLocked) return; // hard stop: both attempts already used
                        setIsSubmittingQuiz(true);
                        const questions = story.finalQuiz!.questions;
                        const correct = questions.reduce((acc: number, q: any, idx: number) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0);
                        const rawPercent = Math.round((correct / questions.length) * 100);
                        // Record this attempt: attempt 1 uncapped, the retake capped at 90.
                        const recorded = recordedAttemptScore(attemptsUsed + 1, rawPercent);
                        // Pleasant micro-delay for feedback — makes submit feel deliberate & processed
                        setTimeout(() => {
                          const nextAttempts = [...quizAttempts, recorded];
                          setQuizAttempts(nextAttempts);
                          saveQuizAttempts(quizKey, nextAttempts);
                          setQuizSubmitted(true);
                          setIsSubmittingQuiz(false);
                          // Persist the ATTEMPT record (separate from the frozen
                          // cartridge, stamped with the version played). Fire and
                          // forget — persistence never blocks or breaks the quiz.
                          void recordAttempt({
                            studentId: getStudentId(),
                            studentName: studentName.trim(),
                            campaignId: campaignId ?? storyFingerprint(story),
                            campaignVersion: campaignVersion ?? 1,
                            attemptNumber: nextAttempts.length,
                            score: recorded,
                            bestScore: finalRecordedScore(nextAttempts) ?? recorded,
                          });
                        }, 320);
                      }}
                      className="mt-3 w-full px-6 py-3.5 min-h-[48px] flex items-center justify-center bg-[var(--player-btn-bg-hover)] hover:bg-[var(--player-btn-bg)] hover:-translate-y-px active:bg-[var(--player-btn-bg)] text-[var(--player-btn-text)] rounded-[var(--player-card-radius)] border-2 border-[var(--player-btn-border-selected)]/50 text-base font-semibold tracking-wide transition-all duration-150 ease-out disabled:opacity-50 touch-manipulation"
                      disabled={Object.keys(quizAnswers).length < (story.finalQuiz.questions?.length || 0) || isSubmittingQuiz || quizLocked}
                    >
                      {isSubmittingQuiz ? "Checking your answers…" : "Submit Final Answers"}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 text-sm player-gentle-reveal">
                    {/* Results header — shows the RECORDED score for this attempt
                        (the retake is capped at 90 even if the raw score was higher) */}
                    <div className="text-center pb-2">
                      <div className="text-[10px] uppercase tracking-[2px] text-[var(--player-text-accent-2)] mb-1">
                        Quiz Complete — Attempt {attemptsUsed} of {MAX_QUIZ_ATTEMPTS}
                      </div>
                      {quizScore && lastRecordedScore !== null && (
                        <div className={`inline-flex items-center gap-3 bg-[var(--player-quiz-question-bg)] border border-[var(--player-quiz-border)]/30 rounded-2xl px-6 py-2 transition-all duration-300 ${lastRecordedScore >= 90 ? 'player-high-score ring-1 ring-[color:var(--player-success-border)] border-[color:var(--player-success-border)]' : ''}`}>
                          <div className={`text-3xl font-semibold tabular-nums ${lastRecordedScore >= 90 ? 'text-[var(--player-success)]' : 'text-[var(--player-text-accent)]'}`}>{lastRecordedScore}%</div>
                          <div className="text-left text-[10px] leading-tight">
                            <div className="text-[var(--player-text-prose)]">{quizScore.correct} / {quizScore.total} correct</div>
                            {lastRecordedScore < quizScore.percent && (
                              <div className="text-[var(--player-text-muted)]">scored {quizScore.percent}% — retake capped at {RETAKE_SCORE_CAP}%</div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {story.finalQuiz.questions.map((q: any, qi: number) => {
                      const userAns = quizAnswers[qi];
                      const correct = userAns === q.correctIndex;
                      return (
                        <div 
                          key={qi} 
                          className={`rounded-xl border p-4 transition-all duration-200 ease-out ${correct 
                            ? 'border-[color:var(--player-success-border)] bg-[var(--player-success-bg)]'
                            : 'border-[color:var(--player-danger-border)] bg-[var(--player-danger-bg)]'
                          }`}
                        >
                          <p className="text-[var(--player-text-prose)] font-medium mb-2"><strong>Q{qi + 1}: </strong>{q.question}</p>
                          
                          <div className="space-y-1 text-[13px]">
                            <div className={`flex items-start gap-2 ${correct ? 'text-[var(--player-success)]' : 'text-[var(--player-danger)]'}`}>
                              <span className="font-mono mt-0.5">You:</span> 
                              <strong className="text-[var(--player-text-prose)]">{q.choices[userAns]}</strong> 
                              <span>{correct ? "✓" : "✗"}</span>
                            </div>
                            <div className="flex items-start gap-2 text-[var(--player-text-muted)]">
                              <span className="font-mono mt-0.5">Correct:</span> 
                              <span>{q.choices[q.correctIndex]}</span>
                            </div>
                          </div>

                          <p className="mt-2 text-[var(--player-text-muted)] text-sm leading-snug">{q.explanation}</p>
                          {q.context && <p className="text-[10px] text-[var(--player-text-muted)] mt-1">({q.context})</p>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Post-quiz learning support: always show a story summary after the quiz is submitted.
                Retake is offered only for scores below 90% and reuses the exact same questions. */}
            {quizSubmitted && story.finalQuiz && quizScore && (
              <div className="mt-6 space-y-4">
                {/* Educational story summary — generated from the passages the student actually played */}
                {storySummary && (
                  <div className="border border-[var(--player-border)] bg-[var(--player-bg-card)] rounded-[var(--player-card-radius)] p-5">
                    <div className="uppercase tracking-[2.5px] text-[var(--player-text-accent-2)] text-xs mb-2">What happened in your story</div>
                    <div className="text-[var(--player-text-prose)] leading-[1.65] text-sm sm:text-[15px]">
                      {storySummary}
                    </div>
                  </div>
                )}

                {/* Ending + Quiz results summary */}
                <div className={`text-center border-2 rounded-[var(--player-card-radius)] p-5 ${currentEnding ? currentEnding.border + ' ' + currentEnding.bg : 'border-[var(--player-border)] bg-[var(--player-bg-card)]'} player-gentle-reveal`}>
                  {currentEnding && (
                    <div className={`text-lg font-medium mb-1 ${currentEnding.color}`}>
                      {currentEnding.label} Ending
                    </div>
                  )}
                  {history.length > 0 && (
                    <div className="text-[10px] text-[var(--player-text-muted)] mt-0.5">Shaped by the choices you made along the way.</div>
                  )}
                  <p className={(bestScore ?? 0) >= 90 ? "text-[var(--player-success)] font-semibold text-lg tracking-tight" : "text-[var(--player-text-muted)] text-base"}>
                    {(bestScore ?? 0) >= 90
                      ? `Excellent work! Final recorded score: ${bestScore}%.`
                      : `Final recorded score: ${bestScore}% — best of ${attemptsUsed} attempt${attemptsUsed === 1 ? '' : 's'}.`}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--player-text-muted)]">
                    {(bestScore ?? 0) >= 90
                      ? "You have a strong understanding of the key events and figures."
                      : "Review the summary and consider what you might do differently."}
                  </p>
                  {/* ONE retake only, and only when the best score still isn't 90+.
                      After both attempts the quiz is locked — no third try. */}
                  {!quizLocked && (bestScore ?? 0) < 90 ? (
                    <button
                      onClick={() => {
                        setQuizAnswers({});
                        setQuizSubmitted(false);
                      }}
                      className="mt-3 px-6 py-2.5 min-h-[40px] rounded-2xl border border-[var(--player-border-accent)] bg-[var(--player-bg-card-muted)] hover:bg-[var(--player-bg-card-inner)] hover:-translate-y-px text-[var(--player-text-prose)] text-sm tracking-wide transition-all duration-150 ease-out"
                    >
                      Retake the Final Quiz (final attempt — scores at most {RETAKE_SCORE_CAP}%)
                    </button>
                  ) : quizLocked ? (
                    <p className="mt-3 text-[10px] uppercase tracking-[2px] text-[var(--player-text-muted)]">No attempts remaining — quiz locked</p>
                  ) : null}
                </div>
              </div>
            )}
          </>
        ) : isResolve ? null : (
          <>
            {current.texWarning?.trim() && (
              <div data-slot="tex-warning" className="mb-3 flex items-start gap-3 border-l-2 border-[var(--player-border-accent)] bg-[var(--player-bg-card-muted)]/60 rounded-r-lg pl-3 pr-3 py-2">
                <img
                  src="/branching/cowboy-placeholder.png"
                  alt=""
                  aria-hidden="true"
                  className="w-12 h-12 sm:w-14 sm:h-14 flex-shrink-0 rounded-full object-cover border border-[var(--player-border-accent)]"
                  style={{ objectPosition: '62% 28%' }}
                />
                <div>
                  <div className="text-[10px] uppercase tracking-[2px] text-[var(--player-text-accent-2)]">{COWBOY_DISPLAY_NAME}</div>
                  <p className="mt-1 text-sm italic leading-[1.6] text-[var(--player-text-prose)]">{current.texWarning.trim()}</p>
                </div>
              </div>
            )}
            {/* Decision moment indicator (only for non-figure passages) */}
            {!hasFigureQuestion && (
              <div className="text-xs uppercase tracking-[2px] text-[var(--player-text-muted)] mb-1 flex items-center gap-1.5">
                Make your choice
              </div>
            )}
            <div className={`space-y-3 pt-1 transition-all duration-200 ease-out ${isAdvancing ? 'opacity-70 pointer-events-none' : ''} ${!hasFigureQuestion ? 'border border-[var(--player-divider-muted)] rounded-[var(--player-card-radius)] p-2 bg-[var(--player-bg-card-muted)]' : ''}`}>
              {(current.choices ?? []).map((c, i) => ({ c, i })).filter(({ c }) => isChoiceOffered(c, holding, meters)).map(({ c, i }) => {
              const isSelected = selectedChoiceIndex === i;
              const meterNote = choiceMeterLabel(story, c);
              const tNote = travelLabel(c.travel);
              const blocked = travelBlock(road, c.travel, story.road?.words ?? { food: "food", strength: "strength" });

              return (
                <button
                  key={i}
                  data-slot="choice"
                  onClick={() => choose(i)}
                  disabled={isAdvancing || !!blocked || roadBroke}
                  className={`block w-full text-left px-4 py-4 min-h-[48px] flex items-center rounded-[var(--player-card-radius)] border transition-all duration-150 ease-out text-[var(--player-btn-text)] text-base sm:text-[17px] leading-[1.5] font-medium disabled:opacity-50 touch-manipulation
                    ${isSelected
                      ? 'border-[var(--player-btn-border-selected)] bg-[var(--player-btn-bg-selected)] scale-[1.02] shadow-sm player-choice-confirm'
                      : 'border-[var(--player-btn-border)] bg-[var(--player-btn-bg)] hover:bg-[var(--player-btn-bg-hover)] hover:-translate-y-px active:scale-[0.985] active:bg-[var(--player-btn-bg-hover)]'
                    }`}
                >
                  <span className="flex items-center justify-between w-full gap-2">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="marker font-semibold opacity-85">{themeMarker(era, i)}</span>
                      <span>{c.text}</span>
                      {(meterNote || tNote) && (
                        <span data-slot="choice-meter" className="text-xs font-normal text-[var(--player-btn-text-muted)]">
                          {blocked ?? [meterNote, tNote].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <span className="text-[var(--player-btn-accent)] text-sm transition-all duration-150 ease-out">→</span>
                    )}
                  </span>
                </button>
              );
            })}
            </div>
          </>
        )}

        <BackLink onBack={onBack} />
      </div>
    </div>
  );
}
