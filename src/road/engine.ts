export type Weather = "clear" | "wind" | "storm";
export type Outcome = "playing" | "through" | "stranded" | "broken";

export interface Stop {
  id: string;
  name: string;
  note: string;
}

export interface Stretch {
  from: string;
  to: string;
  days: number;
  food: number;
  strength: number;
  label: string;
}

export interface Effect {
  food?: number;
  strength?: number;
  trust?: number;
  days?: number;
  guided?: boolean;
  warned?: boolean;
  title: string;
  body: string;
  fact: string;
}

export interface TrailEvent {
  id: string;
  title: string;
  body: string;
  fact: string;
  places: string[];
  choices: { id: string; label: string; detail: string; effect: Effect }[];
}

export interface Journey {
  id: string;
  title: string;
  when: string;
  blurb: string;
  teks: string;
  teksNote: string;
  clockLabel: string;
  words: { food: string; strength: string; trust: string; party: string };
  start: { food: number; strength: number; trust: number; clock: number };
  stops: Stop[];
  stretches: Stretch[];
  events: TrailEvent[];
  check: { q: string; choices: string[]; answer: number; why: string }[];
}

export interface Run {
  journeyId: string;
  stop: string;
  day: number;
  clock: number;
  food: number;
  strength: number;
  trust: number;
  guided: boolean;
  warned: boolean;
  weather: Weather;
  outcome: Outcome;
  event: TrailEvent | null;
  log: { title: string; body: string; fact?: string }[];
}

export interface Action {
  id: string;
  label: string;
  detail: string;
  enabled: boolean;
  reason?: string;
  stake: "safe" | "gamble" | "cost";
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function fresh(journey: Journey): Run {
  return {
    journeyId: journey.id,
    stop: journey.stops[0].id,
    day: 1,
    clock: journey.start.clock,
    food: journey.start.food,
    strength: journey.start.strength,
    trust: journey.start.trust,
    guided: false,
    warned: false,
    weather: "clear",
    outcome: "playing",
    event: null,
    log: [{ title: journey.stops[0].name, body: journey.blurb }],
  };
}

function stretchFrom(journey: Journey, stop: string) {
  return journey.stretches.find((s) => s.from === stop);
}

function stopById(journey: Journey, id: string) {
  return journey.stops.find((s) => s.id === id) ?? journey.stops[0];
}

function costOf(stretch: Stretch, run: Run) {
  const guide = run.guided ? 0.7 : 1;
  const warned = run.warned ? 0.8 : 1;
  const wind = run.weather === "wind" ? 4 : 0;
  return {
    days: stretch.days,
    food: Math.round(stretch.food * guide * warned),
    strength: Math.round(stretch.strength * guide * warned) + wind,
  };
}

function finish(journey: Journey, run: Run): Run {
  const last = journey.stops[journey.stops.length - 1].id;
  if (run.stop === last && !run.event) return { ...run, outcome: "through" };
  if (run.food <= 0 || run.strength <= 0) return { ...run, outcome: "broken", event: null };
  if (run.clock <= 0) return { ...run, outcome: "stranded", event: null };
  return run;
}

function rollWeather(rng: () => number): Weather {
  const r = rng();
  if (r < 0.18) return "storm";
  if (r < 0.5) return "wind";
  return "clear";
}

function rollEvent(journey: Journey, arrived: string): TrailEvent | null {
  const last = journey.stops[journey.stops.length - 1].id;
  const first = journey.stops[0].id;
  if (arrived === first || arrived === last) return null;
  if (Math.random() > 0.65) return null;
  const here = journey.events.filter((e) => e.places.includes(arrived));
  if (!here.length) return null;
  return here[Math.floor(Math.random() * here.length)];
}

export function actionsFor(journey: Journey, run: Run): Action[] {
  if (run.outcome !== "playing") return [];
  if (run.event) {
    return run.event.choices.map((c) => ({
      id: c.id,
      label: c.label,
      detail: c.detail,
      enabled: true,
      stake: "cost" as const,
    }));
  }
  const words = journey.words;
  const stretch = stretchFrom(journey, run.stop);
  const cost = stretch ? costOf(stretch, run) : null;
  const dest = stretch ? stopById(journey, stretch.to) : null;
  const done = "The journey is already decided.";

  const pressReason = (() => {
    if (!stretch || !cost || !dest) return "You are at the end of the road.";
    if (run.weather === "storm") return "A storm is on the road. Moving would scatter the column.";
    if (run.food < cost.food) return `This stretch needs ${cost.food} ${words.food.toLowerCase()}. You have ${run.food}.`;
    if (run.strength < cost.strength) return "Too spent to make this stretch.";
    return undefined;
  })();

  const forceFood = cost ? cost.food + 4 : 0;
  const forceStrength = cost ? cost.strength + 6 : 0;
  const forceDays = cost ? Math.max(1, cost.days - 1) : 0;
  const forceReason = (() => {
    if (!stretch || !cost) return "You are at the end of the road.";
    if (run.weather === "storm") return "Forcing a march in this would wreck the column.";
    if (run.food < forceFood) return `Forcing it needs ${forceFood} ${words.food.toLowerCase()}.`;
    if (run.strength < forceStrength) return "No strength left to force it.";
    return undefined;
  })();

  return [
    {
      id: "press",
      label: dest ? `Press on to ${dest.name}` : "Press on",
      detail: cost ? `${cost.days} days · −${cost.food} ${words.food.toLowerCase()} · −${cost.strength} ${words.strength.toLowerCase()}` : "No road left",
      enabled: !pressReason,
      reason: pressReason,
      stake: "safe",
    },
    {
      id: "force",
      label: dest ? `Force the march to ${dest.name}` : "Force the march",
      detail: cost ? `${forceDays} day${forceDays === 1 ? "" : "s"} · −${forceFood} ${words.food.toLowerCase()} · someone may not make it` : "No road left",
      enabled: !forceReason,
      reason: forceReason,
      stake: "gamble",
    },
    {
      id: "forage",
      label: "Forage",
      detail: "A day. The country may be bare.",
      enabled: run.weather !== "storm" && run.food < 100,
      reason: run.weather === "storm" ? "Nothing to find in this." : undefined,
      stake: "gamble",
    },
    {
      id: "wait",
      label: "Wait it out",
      detail: "A day. Stores still go.",
      enabled: run.weather === "storm",
      reason: run.weather === "storm" ? undefined : "The sky is open. Waiting only spends the clock.",
      stake: "safe",
    },
  ];
}

function spend(run: Run, days: number): Run {
  return { ...run, day: run.day + days, clock: run.clock - days, weather: rollWeather(Math.random) };
}

function note(run: Run, title: string, body: string, fact?: string): Run {
  return { ...run, log: [{ title, body, fact }, ...run.log].slice(0, 6) };
}

export function act(journey: Journey, run: Run, id: string): Run {
  if (run.outcome !== "playing") return run;
  const action = actionsFor(journey, run).find((a) => a.id === id);
  if (!action?.enabled) return run;
  const words = journey.words;

  if (run.event) {
    const choice = run.event.choices.find((c) => c.id === id);
    if (!choice) return run;
    const e = choice.effect;
    let next: Run = {
      ...run,
      event: null,
      food: clamp(run.food + (e.food ?? 0)),
      strength: clamp(run.strength + (e.strength ?? 0)),
      trust: clamp(run.trust + (e.trust ?? 0)),
      guided: e.guided ? true : run.guided,
      warned: e.warned ? true : run.warned,
    };
    if (e.days) next = spend(next, e.days);
    return finish(journey, note(next, e.title, e.body, e.fact));
  }

  if (id === "press" || id === "force") {
    const stretch = stretchFrom(journey, run.stop);
    if (!stretch) return run;
    const cost = costOf(stretch, run);
    const dest = stopById(journey, stretch.to);
    const forcing = id === "force";
    const days = forcing ? Math.max(1, cost.days - 1) : cost.days;
    const mishap = forcing && Math.random() < 0.4;
    const food = cost.food + (forcing ? 4 : 0) + (mishap ? 8 : 0);
    const strength = cost.strength + (forcing ? 6 : 0) + (mishap ? 10 : 0);
    const arrived: Run = {
      ...spend({ ...run, stop: dest.id, food: clamp(run.food - food), strength: clamp(run.strength - strength), warned: false }, days),
      event: rollEvent(journey, dest.id),
    };
    const wreck = mishap ? " The forced march cost more than it saved." : "";
    return finish(journey, note(arrived, dest.name, `${days === 1 ? "A day" : `${days} days`} of ${stretch.label}. The ${words.party} is at ${dest.name}. ${dest.note}.${wreck}`));
  }

  if (id === "forage") {
    const empty = Math.random() < 0.35;
    const here = stopById(journey, run.stop).name;
    const next = spend({ ...run, food: clamp(run.food + (empty ? 0 : 12)), strength: clamp(run.strength + 4) }, 1);
    return finish(journey, note(next, empty ? "Nothing found" : "A day in camp", empty ? `You stay at ${here}. They come back with empty hands.` : `You stay at ${here}. Something comes back. The clock does not.`));
  }

  const broke = Math.random() < 0.5;
  const next = spend({ ...run, food: clamp(run.food - 6), strength: clamp(run.strength - 4) }, 1);
  next.weather = broke ? "clear" : "storm";
  return finish(journey, note(next, broke ? "It lifts" : "Still holding", broke ? "You wait. By morning the worst has moved off." : "Another day goes into staying put, not into miles."));
}
