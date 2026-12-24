// Rules for a road. This file decides every move.
// It does not read prose and it does not pick a passage.
// Journeys supply stops, stretches, events, and a clock label.
// The screen shows what actionsFor returns and calls act.

/** Wagon road. Oregon Trail emigrant pace. */
export const WAGON_MILES_PER_DAY = 15;

/** Foot column. Wait is a rest day, in the clear and in a storm. */
export const FOOT_KM_PER_DAY = 15;

export const DEFAULT_PACE = {
  wagonMilesPerDay: WAGON_MILES_PER_DAY,
  footKmPerDay: FOOT_KM_PER_DAY,
} as const;

/** Certain extra strength on a forced march, before any mishap. */
export const FORCE_EXTRA_STRENGTH = 8;

/** A forced march can go wrong. The mishap costs more than the extra strength. */
export const MISHAP_CHANCE = 0.35;
export const MISHAP_EXTRA_STRENGTH = 26;
export const MISHAP_EXTRA_FOOD = 8;

/** Forage spends a day. This is what comes back when the day is not empty. */
export const FORAGE_FOOD = 8;
export const FORAGE_EMPTY_CHANCE = 0.5;

const STORM_CHANCE = 0.18;
const STORM_CHANCE_EXPOSED = 0.34;

export type Stake = "safe" | "gamble" | "cost";
export type Outcome = "playing" | "through" | "stranded" | "broken";
export type Weather = "clear" | "storm";
export type Rng = () => number;

export interface Stop {
  id: string;
  name: string;
}

export interface Stretch {
  id: string;
  from: string;
  to: string;
  miles: number;
  days: number;
  food: number;
  strength: number;
}

/** A choice names a stretch. The stretch decides the next stop. */
export interface EventChoice {
  id: string;
  stretchId: string;
  /** Signed. Negative spends trust. Trust does not end a run. */
  trust: number;
}

export interface TrailEvent {
  id: string;
  at: string;
  choices: EventChoice[];
}

export interface Journey {
  id: string;
  title: string;
  clockLabel: string;
  /** Ordinary rate for this road. Wagon journeys use WAGON_MILES_PER_DAY. */
  milesPerDay: number;
  stops: Stop[];
  stretches: Stretch[];
  events: TrailEvent[];
  /** Stops where a storm is more likely. */
  exposed: string[];
  start: {
    stopId: string;
    day: number;
    clock: number;
    food: number;
    strength: number;
    trust: number;
  };
}

export interface LastMove {
  actionId: string;
  miles: number;
  /** Days the march itself took. A force is one below the season spend. */
  march: number;
  /** Days the outside clock spent. */
  clock: number;
  food: number;
  strength: number;
  trust: number;
  mishap: boolean;
  empty: boolean;
  stopId: string;
}

export interface Run {
  journeyId: string;
  stopId: string;
  day: number;
  clock: number;
  food: number;
  strength: number;
  trust: number;
  weather: Weather;
  outcome: Outcome;
  eventId: string | null;
  resolved: string[];
  last: LastMove | null;
}

export interface ActionView {
  id: string;
  stake: Stake;
  legal: boolean;
  reason?: string;
  miles: number;
  /** March days this action records. */
  days: number;
  /** Days the outside clock spends. */
  clock: number;
  food: number;
  strength: number;
  /** Signed trust delta. */
  trust: number;
  savesDays?: number;
  mishapFood?: number;
  mishapStrength?: number;
  to?: string;
}

interface Bill {
  miles: number;
  march: number;
  clock: number;
  food: number;
  strength: number;
  trust: number;
  to: string;
}

function clampMeter(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function stretchFrom(journey: Journey, stopId: string): Stretch | undefined {
  const outs = journey.stretches.filter((stretch) => stretch.from === stopId);
  return outs.length === 1 ? outs[0] : undefined;
}

function stretchById(journey: Journey, id: string): Stretch | undefined {
  return journey.stretches.find((stretch) => stretch.id === id);
}

/** Follow a stretch to the end of a unique chain. A fork stops the walk. */
export function chainFrom(journey: Journey, start: Stretch): Stretch[] {
  const chain = [start];
  const seen = new Set<string>([start.id]);
  let stop = start.to;
  for (;;) {
    const outs = journey.stretches.filter((stretch) => stretch.from === stop);
    if (outs.length !== 1) break;
    if (seen.has(outs[0].id)) break;
    seen.add(outs[0].id);
    chain.push(outs[0]);
    stop = outs[0].to;
  }
  return chain;
}

/** A press cannot outrun the journey's ordinary rate. */
function coveredMiles(journey: Journey, stretch: Stretch): number {
  const days = Math.max(1, stretch.days);
  return Math.min(stretch.miles, journey.milesPerDay * days);
}

function completes(journey: Journey, stretch: Stretch): boolean {
  return coveredMiles(journey, stretch) >= stretch.miles;
}

function sumChain(journey: Journey, chain: Stretch[], trust: number): Bill {
  const miles = chain.reduce((n, stretch) => n + coveredMiles(journey, stretch), 0);
  const last = chain[chain.length - 1];
  const arrived = chain.every((stretch) => completes(journey, stretch));
  return {
    miles,
    march: chain.reduce((n, stretch) => n + stretch.days, 0),
    clock: chain.reduce((n, stretch) => n + stretch.days, 0),
    food: chain.reduce((n, stretch) => n + stretch.food, 0),
    strength: chain.reduce((n, stretch) => n + stretch.strength, 0),
    trust,
    to: arrived ? last.to : chain[0].from,
  };
}

/**
 * Press moves the ordinary rate, capped by the stretch, and spends the
 * listed days, food, and strength. Force saves one march day and spends
 * extra strength. That saved day is still spent by the outside clock.
 */
function travelBill(journey: Journey, stretch: Stretch, mode: "press" | "force"): Bill {
  const saved = mode === "force" ? Math.min(1, stretch.days) : 0;
  const march = Math.max(0, stretch.days - saved);
  return {
    miles: coveredMiles(journey, stretch),
    march,
    clock: march + saved,
    food: stretch.food,
    strength: stretch.strength + (mode === "force" ? FORCE_EXTRA_STRENGTH : 0),
    trust: 0,
    to: completes(journey, stretch) ? stretch.to : stretch.from,
  };
}

function endReason(run: Run): string | undefined {
  if (run.outcome === "broken") return "Strength is gone. The run is broken. No further move.";
  if (run.outcome === "stranded") {
    if (run.food <= 0) return "Food is gone. The run is stranded. No further move.";
    return "The season is gone. The run is stranded. No further move.";
  }
  if (run.outcome === "through") return "The road is finished. No further move.";
  return undefined;
}

function afford(journey: Journey, run: Run, bill: Bill): string | undefined {
  const ended = endReason(run);
  if (ended) return ended;
  if (run.food < bill.food) return `This needs ${bill.food} food. You have ${run.food}.`;
  if (run.strength < bill.strength) return `This needs ${bill.strength} strength. You have ${run.strength}.`;
  if (run.clock < bill.clock) return `This needs ${bill.clock} ${journey.clockLabel}. You have ${run.clock}.`;
  return undefined;
}

function viewFrom(
  id: string,
  stake: Stake,
  bill: Bill,
  reason: string | undefined,
  extra: Partial<ActionView> = {},
): ActionView {
  return {
    id,
    stake,
    legal: !reason,
    reason,
    miles: bill.miles,
    days: bill.march,
    clock: bill.clock,
    food: bill.food,
    strength: bill.strength,
    trust: bill.trust,
    to: bill.to,
    ...extra,
  };
}

function eventAt(journey: Journey, run: Run): TrailEvent | undefined {
  if (!run.eventId) return undefined;
  return journey.events.find((event) => event.id === run.eventId);
}

export function startRun(journey: Journey): Run {
  return openEvent(journey, {
    journeyId: journey.id,
    stopId: journey.start.stopId,
    day: journey.start.day,
    clock: journey.start.clock,
    food: journey.start.food,
    strength: journey.start.strength,
    trust: journey.start.trust,
    weather: "clear",
    outcome: "playing",
    eventId: null,
    resolved: [],
    last: null,
  });
}

function openEvent(journey: Journey, run: Run): Run {
  if (run.outcome !== "playing") return { ...run, eventId: null };
  const event = journey.events.find((item) => item.at === run.stopId && !run.resolved.includes(item.id));
  return { ...run, eventId: event ? event.id : null };
}

function rollWeather(journey: Journey, stopId: string, rng: Rng): Weather {
  const chance = journey.exposed.includes(stopId) ? STORM_CHANCE_EXPOSED : STORM_CHANCE;
  return rng() < chance ? "storm" : "clear";
}

function finish(journey: Journey, run: Run): Run {
  let outcome: Outcome = "playing";
  if (run.strength <= 0) outcome = "broken";
  else if (run.food <= 0 || run.clock <= 0) outcome = "stranded";
  else if (!run.eventId && !journey.stretches.some((stretch) => stretch.from === run.stopId)) outcome = "through";
  if (outcome !== "playing") return { ...run, outcome, eventId: null };
  return { ...run, outcome };
}

function settle(journey: Journey, run: Run, rng: Rng): Run {
  const weathered: Run = { ...run, weather: rollWeather(journey, run.stopId, rng) };
  if (weathered.strength <= 0 || weathered.food <= 0 || weathered.clock <= 0) {
    return finish(journey, { ...weathered, eventId: null });
  }
  return finish(journey, openEvent(journey, weathered));
}

function withBill(run: Run, actionId: string, bill: Bill, mishap: boolean, empty: boolean): Run {
  const food = clampMeter(run.food - bill.food);
  const strength = clampMeter(run.strength - bill.strength);
  const trust = clampMeter(run.trust + bill.trust);
  return {
    ...run,
    stopId: bill.to,
    day: run.day + bill.clock,
    clock: run.clock - bill.clock,
    food,
    strength,
    trust,
    eventId: null,
    last: {
      actionId,
      miles: bill.miles,
      march: bill.march,
      clock: bill.clock,
      food: food - run.food,
      strength: strength - run.strength,
      trust: trust - run.trust,
      mishap,
      empty,
      stopId: bill.to,
    },
  };
}

/** Miles still in front of the party, taking the shorter road at a fork. */
export function milesRemaining(journey: Journey, run: Run): number {
  let miles = 0;
  let stop = run.stopId;
  const seen = new Set<string>();
  while (!seen.has(stop)) {
    seen.add(stop);
    const outs = journey.stretches.filter((stretch) => stretch.from === stop);
    if (outs.length === 0) break;
    const next = outs.reduce((best, stretch) => {
      const bestMiles = chainFrom(journey, best).reduce((n, item) => n + item.miles, 0);
      const these = chainFrom(journey, stretch).reduce((n, item) => n + item.miles, 0);
      return these < bestMiles ? stretch : best;
    });
    const chain = chainFrom(journey, next);
    miles += chain.reduce((n, stretch) => n + stretch.miles, 0);
    stop = chain[chain.length - 1].to;
  }
  return miles;
}

export function actionsFor(journey: Journey, run: Run): ActionView[] {
  const ended = endReason(run);
  const event = eventAt(journey, run);
  const actions: ActionView[] = [];

  if (event) {
    const bills = event.choices.map((choice) => {
      const stretch = stretchById(journey, choice.stretchId);
      return stretch ? sumChain(journey, chainFrom(journey, stretch), choice.trust) : null;
    });
    const slowest = bills.reduce((max, bill) => (bill ? Math.max(max, bill.clock) : max), 0);
    event.choices.forEach((choice, index) => {
      const bill = bills[index];
      if (!bill) return;
      const broke = afford(journey, run, bill);
      const saves = slowest - bill.clock;
      actions.push(viewFrom(choice.id, "cost", bill, ended ?? broke, saves > 0 ? { savesDays: saves } : {}));
    });
  }

  const fork = journey.stretches.filter((stretch) => stretch.from === run.stopId).length > 1;
  const stretch = stretchFrom(journey, run.stopId);
  const pressBill = stretch ? travelBill(journey, stretch, "press") : emptyBill(run.stopId);
  const forceBill = stretch ? travelBill(journey, stretch, "force") : emptyBill(run.stopId);

  const pressBlocked = ended
    ?? (event || fork ? "The road splits. Choose before you move." : undefined)
    ?? (!stretch ? "No road leaves this place." : undefined)
    ?? (run.weather === "storm" ? "A storm is on the trail. Press stays dark until it lifts." : undefined)
    ?? afford(journey, run, pressBill);
  const forceBlocked = ended
    ?? (event || fork ? "The road splits. Choose before you move." : undefined)
    ?? (!stretch ? "No road leaves this place." : undefined)
    ?? (run.weather === "storm" ? "A storm is on the trail. Force stays dark until it lifts." : undefined)
    ?? afford(journey, run, forceBill);

  actions.push(
    viewFrom("press", "safe", pressBill, pressBlocked),
    viewFrom("force", "gamble", forceBill, forceBlocked, {
      mishapFood: MISHAP_EXTRA_FOOD,
      mishapStrength: MISHAP_EXTRA_STRENGTH,
    }),
    viewFrom("wait", "safe", { miles: 0, march: 1, clock: 1, food: 0, strength: 0, trust: 0, to: run.stopId }, ended),
    viewFrom("forage", "gamble", { miles: 0, march: 1, clock: 1, food: 0, strength: 0, trust: 0, to: run.stopId }, ended),
  );

  return actions;
}

function emptyBill(stopId: string): Bill {
  return { miles: 0, march: 0, clock: 0, food: 0, strength: 0, trust: 0, to: stopId };
}

export function act(journey: Journey, run: Run, actionId: string, rng: Rng = Math.random): Run {
  const action = actionsFor(journey, run).find((item) => item.id === actionId);
  if (!action?.legal) return run;

  if (actionId === "wait") {
    const next = withBill(run, "wait", { miles: 0, march: 1, clock: 1, food: 0, strength: 0, trust: 0, to: run.stopId }, false, false);
    return settle(journey, next, rng);
  }

  if (actionId === "forage") {
    const empty = rng() < FORAGE_EMPTY_CHANCE;
    const gained = empty ? 0 : FORAGE_FOOD;
    const food = clampMeter(run.food + gained);
    const next: Run = {
      ...run,
      day: run.day + 1,
      clock: run.clock - 1,
      food,
      last: {
        actionId: "forage",
        miles: 0,
        march: 1,
        clock: 1,
        food: food - run.food,
        strength: 0,
        trust: 0,
        mishap: false,
        empty,
        stopId: run.stopId,
      },
    };
    return settle(journey, next, rng);
  }

  const event = eventAt(journey, run);
  const choice = event?.choices.find((item) => item.id === actionId);
  if (choice) {
    const stretch = stretchById(journey, choice.stretchId);
    if (!stretch) return run;
    const bill = sumChain(journey, chainFrom(journey, stretch), choice.trust);
    const marked: Run = { ...run, resolved: [...run.resolved, event!.id], eventId: null };
    return settle(journey, withBill(marked, choice.id, bill, false, false), rng);
  }

  const stretch = stretchFrom(journey, run.stopId);
  if (!stretch) return run;
  if (actionId === "press") {
    return settle(journey, withBill(run, "press", travelBill(journey, stretch, "press"), false, false), rng);
  }
  if (actionId === "force") {
    const bill = travelBill(journey, stretch, "force");
    const mishap = rng() < MISHAP_CHANCE;
    if (mishap) {
      bill.food += MISHAP_EXTRA_FOOD;
      bill.strength += MISHAP_EXTRA_STRENGTH;
    }
    return settle(journey, withBill(run, "force", bill, mishap, false), rng);
  }

  return run;
}
