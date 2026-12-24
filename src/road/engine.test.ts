import { describe, expect, it } from "vitest";
import {
  FOOT_KM_PER_DAY,
  FORCE_EXTRA_STRENGTH,
  MISHAP_EXTRA_FOOD,
  MISHAP_EXTRA_STRENGTH,
  WAGON_MILES_PER_DAY,
  act,
  actionsFor,
  milesRemaining,
  startRun,
  type Rng,
} from "./engine";
import { SOUTH_PASS } from "./journeys";

const clear: Rng = () => 0.99;

function script(values: number[]): Rng {
  let i = 0;
  return () => {
    const value = values[i];
    i += 1;
    return value === undefined ? 0.99 : value;
  };
}

function go(actionId: string, rng: Rng = clear) {
  return act(SOUTH_PASS, startRun(SOUTH_PASS), actionId, rng);
}

describe("South Pass rules", () => {
  it("starts on the pass with three meters and a season clock", () => {
    const run = startRun(SOUTH_PASS);
    expect(SOUTH_PASS.milesPerDay).toBe(WAGON_MILES_PER_DAY);
    expect(WAGON_MILES_PER_DAY).toBe(15);
    expect(FOOT_KM_PER_DAY).toBe(15);
    expect(run.stopId).toBe("south-pass");
    expect(run.day).toBe(1);
    expect(run.clock).toBe(18);
    expect(run.food).toBe(80);
    expect(run.strength).toBe(76);
    expect(run.trust).toBe(40);
    expect(run.outcome).toBe("playing");
    expect(milesRemaining(SOUTH_PASS, run)).toBe(3 + 15 + 11 + 40 + 60);
  });

  it("prices every stretch at the wagon rate", () => {
    for (const stretch of SOUTH_PASS.stretches) {
      expect(stretch.miles).toBeLessThanOrEqual(SOUTH_PASS.milesPerDay * stretch.days);
    }
    expect(SOUTH_PASS.stretches.find((stretch) => stretch.id === "sandy-green")?.miles).toBe(40);
  });

  it("press spends the listed cost and the stretch picks the next stop", () => {
    const run = go("press");
    expect(run.stopId).toBe("pacific-springs");
    expect(run.day).toBe(2);
    expect(run.clock).toBe(17);
    expect(run.food).toBe(75);
    expect(run.strength).toBe(73);
    expect(run.last?.miles).toBe(3);
  });

  it("force saves a march day and the season still spends it", () => {
    const pressed = go("press");
    const forced = go("force");
    expect(forced.stopId).toBe(pressed.stopId);
    expect(forced.clock).toBe(pressed.clock);
    expect(forced.day).toBe(pressed.day);
    expect(forced.strength).toBe(pressed.strength - FORCE_EXTRA_STRENGTH);
    expect(forced.last?.march).toBe(0);
    expect(pressed.last?.march).toBe(1);
    expect(forced.last?.clock).toBe(1);
  });

  it("a forced-march mishap costs more", () => {
    const clean = go("force", () => 0.99);
    const wrecked = go("force", () => 0);
    expect(wrecked.strength).toBe(clean.strength - MISHAP_EXTRA_STRENGTH);
    expect(wrecked.food).toBe(clean.food - MISHAP_EXTRA_FOOD);
    expect(wrecked.last?.mishap).toBe(true);
    expect(wrecked.weather).toBe("storm");
  });

  it("wait spends a day and stays put", () => {
    const run = go("wait");
    expect(run.stopId).toBe("south-pass");
    expect(run.day).toBe(2);
    expect(run.clock).toBe(17);
    expect(run.food).toBe(80);
    expect(run.strength).toBe(76);
  });

  it("forage can return nothing", () => {
    const empty = go("forage", () => 0);
    const found = go("forage", () => 0.99);
    expect(empty.stopId).toBe("south-pass");
    expect(empty.food).toBe(80);
    expect(empty.last?.empty).toBe(true);
    expect(empty.clock).toBe(17);
    expect(found.food).toBeGreaterThan(80);
  });

  it("a storm locks press and force and says why", () => {
    const stormed = go("press", () => 0);
    expect(stormed.weather).toBe("storm");
    const actions = actionsFor(SOUTH_PASS, stormed);
    const press = actions.find((action) => action.id === "press");
    const force = actions.find((action) => action.id === "force");
    const wait = actions.find((action) => action.id === "wait");
    expect(press?.legal).toBe(false);
    expect(force?.legal).toBe(false);
    expect(press?.reason).toMatch(/storm/i);
    expect(force?.reason).toMatch(/storm/i);
    expect(wait?.legal).toBe(true);
    expect(act(SOUTH_PASS, stormed, "press", clear)).toBe(stormed);
  });

  it("an unaffordable stretch stays illegal and names the short meter", () => {
    const run = { ...startRun(SOUTH_PASS), food: 4 };
    const press = actionsFor(SOUTH_PASS, run).find((action) => action.id === "press");
    expect(press?.legal).toBe(false);
    expect(press?.reason).toMatch(/You have 4/);
    expect(act(SOUTH_PASS, run, "press", clear)).toBe(run);
  });

  it("opens the Sublette choice with both roads priced", () => {
    let run = startRun(SOUTH_PASS);
    run = act(SOUTH_PASS, run, "press", clear);
    run = act(SOUTH_PASS, run, "press", clear);
    expect(run.stopId).toBe("parting");
    expect(run.eventId).toBe("sublette");
    const actions = actionsFor(SOUTH_PASS, run);
    const water = actions.find((action) => action.id === "keep-water");
    const cutoff = actions.find((action) => action.id === "take-cutoff");
    expect(water).toMatchObject({ stake: "cost", legal: true, miles: 180, clock: 13, food: 60, strength: 30 });
    expect(cutoff).toMatchObject({ stake: "cost", legal: true, miles: 111, clock: 8, food: 40, strength: 52, savesDays: 5 });
    expect(cutoff!.savesDays).toBeGreaterThanOrEqual(4);
    expect(cutoff!.savesDays).toBeLessThanOrEqual(7);
    expect(cutoff!.strength).toBeGreaterThan(water!.strength);
    expect(SOUTH_PASS.events[0].choices.every((choice) => !("to" in choice))).toBe(true);
  });

  it("the stretch, not the choice text, picks the stop", () => {
    let run = startRun(SOUTH_PASS);
    run = act(SOUTH_PASS, run, "press", clear);
    run = act(SOUTH_PASS, run, "press", clear);
    const water = act(SOUTH_PASS, run, "keep-water", clear);
    const cutoff = act(SOUTH_PASS, run, "take-cutoff", clear);
    expect(water.stopId).toBe("bear-river");
    expect(cutoff.stopId).toBe("bear-river");
    expect(water.outcome).toBe("through");
    expect(cutoff.outcome).toBe("through");
    expect(cutoff.clock).toBeGreaterThan(water.clock);
    expect(cutoff.strength).toBeLessThan(water.strength);
    expect(water.eventId).toBeNull();
  });

  it("ends stranded when the season is gone, with no legal move", () => {
    let run = startRun(SOUTH_PASS);
    for (let i = 0; i < 18; i += 1) run = act(SOUTH_PASS, run, "wait", clear);
    expect(run.outcome).toBe("stranded");
    expect(run.clock).toBe(0);
    expect(run.stopId).toBe("south-pass");
    const actions = actionsFor(SOUTH_PASS, run);
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.every((action) => !action.legal)).toBe(true);
    expect(actions.every((action) => /stranded|season/i.test(action.reason ?? ""))).toBe(true);
  });

  it("ends stranded when food hits zero", () => {
    const broke = act(SOUTH_PASS, { ...startRun(SOUTH_PASS), food: 5 }, "press", clear);
    expect(broke.food).toBe(0);
    expect(broke.outcome).toBe("stranded");
    expect(actionsFor(SOUTH_PASS, broke).every((action) => !action.legal)).toBe(true);
  });

  it("ends broken when strength hits zero", () => {
    const rng = script([0, 0.99, 0, 0.99]);
    let run = startRun(SOUTH_PASS);
    run = act(SOUTH_PASS, run, "force", rng);
    expect(run.outcome).toBe("playing");
    run = act(SOUTH_PASS, run, "force", rng);
    expect(run.strength).toBe(0);
    expect(run.outcome).toBe("broken");
    const actions = actionsFor(SOUTH_PASS, run);
    expect(actions.every((action) => !action.legal)).toBe(true);
    expect(actions[0].reason).toMatch(/broken/i);
  });
});
