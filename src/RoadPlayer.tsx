import { useState } from "react";
import {
  act,
  actionsFor,
  milesRemaining,
  startRun,
  type ActionView,
  type Journey,
  type Run,
  type Rng,
  type Stretch,
} from "./road/engine";
import { SOUTH_PASS, SOUTH_PASS_COPY, type ChoiceCopy } from "./road/journeys";

type Copy = typeof SOUTH_PASS_COPY;

const ACTION_LABEL: Record<string, string> = {
  press: "Press on",
  force: "Force the march",
  wait: "Wait",
  forage: "Forage",
};

function signed(n: number): string {
  if (n > 0) return `+${n}`;
  return `${n}`;
}

function stopName(journey: Journey, id: string): string {
  return journey.stops.find((stop) => stop.id === id)?.name ?? id;
}

function choiceCopy(copy: Copy, id: string): ChoiceCopy | undefined {
  return copy.choices[id];
}

function costLine(action: ActionView): string {
  if (action.id === "wait") return `${action.clock} day. The stop does not change.`;
  if (action.id === "forage") return `${action.clock} day. Forage can return nothing.`;
  if (action.id === "force") {
    const saved = action.clock - action.days;
    return `Saves ${saved} march day. The season spends ${action.clock}. −${action.strength} strength. A mishap can take ${action.mishapStrength} more.`;
  }
  const save = action.savesDays ? ` Saves ${action.savesDays} days.` : "";
  const trust = action.trust ? ` Trust ${signed(action.trust)}.` : "";
  return `${action.miles} miles. ${action.clock} days. −${action.food} food. −${action.strength} strength.${trust}${save}`;
}

function happenedLine(run: Run, copy: Copy): string | null {
  if (!run.last) return null;
  const last = run.last;
  const facts = `${last.miles} miles. March ${last.march}. Season −${last.clock}. Food ${signed(last.food)}. Strength ${signed(last.strength)}.`;
  const choice = choiceCopy(copy, last.actionId);
  if (choice) return `${choice.happened} ${facts}`;
  if (last.actionId === "forage" && last.empty) return `Forage returned nothing. ${facts}`;
  if (last.actionId === "forage") return `Forage brought food in. ${facts}`;
  if (last.actionId === "wait") return `You waited. The stop did not change. ${facts}`;
  if (last.mishap) return `The forced march cost more than the extra strength. ${facts}`;
  if (last.actionId === "force") return `You forced the march. The season spent the day you saved. ${facts}`;
  return `You pressed on. ${facts}`;
}

function StretchChain({ journey, from, current }: { journey: Journey; from: string; current: string }) {
  const outs = journey.stretches.filter((stretch) => stretch.from === from);
  if (outs.length === 0) return null;
  if (outs.length === 1) {
    return (
      <>
        <StretchRow journey={journey} stretch={outs[0]} current={current} />
        <StretchChain journey={journey} from={outs[0].to} current={current} />
      </>
    );
  }
  return (
    <ul className="mt-2 space-y-2 border-l border-stone-700 pl-3">
      {outs.map((stretch) => (
        <li key={stretch.id}>
          <StretchRow journey={journey} stretch={stretch} current={current} />
          <StretchChain journey={journey} from={stretch.to} current={current} />
        </li>
      ))}
    </ul>
  );
}

function StretchRow({ journey, stretch, current }: { journey: Journey; stretch: Stretch; current: string }) {
  const arrivals = journey.stretches.filter((item) => item.to === current).length;
  const here = stretch.to === current && arrivals === 1;
  return (
    <p className={here ? "font-semibold text-amber-100" : "text-stone-300"}>
      <span className="text-stone-400">{stretch.miles} miles</span>
      {" → "}
      {stopName(journey, stretch.to)}
    </p>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <p data-meter={label.toLowerCase()} className="text-sm">
      <span className="text-stone-400">{label}</span>{" "}
      <span className="font-semibold text-stone-50">{value}</span>
    </p>
  );
}

function ActionButton({
  action,
  label,
  onPick,
}: {
  action: ActionView;
  label: string;
  onPick: (id: string) => void;
}) {
  const stake = action.stake === "safe" ? "Safe" : action.stake === "gamble" ? "Gamble" : "Cost";
  return (
    <button
      type="button"
      data-legal={action.legal ? "true" : "false"}
      aria-disabled={action.legal ? undefined : true}
      onClick={() => {
        if (action.legal) onPick(action.id);
      }}
      className={[
        "w-full rounded-lg border px-3 py-2 text-left min-h-11",
        action.legal
          ? "border-stone-500 bg-stone-100 text-stone-900"
          : "road-illegal border-stone-800 bg-stone-900 text-stone-400",
      ].join(" ")}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-xs uppercase tracking-wide">{stake}</span>
      </span>
      <span className="mt-1 block text-sm">{action.legal ? costLine(action) : action.reason}</span>
    </button>
  );
}

export default function RoadPlayer({
  journey = SOUTH_PASS,
  copy = SOUTH_PASS_COPY,
  rng = Math.random,
  onBack,
}: {
  journey?: Journey;
  copy?: Copy;
  rng?: Rng;
  onBack?: () => void;
}) {
  const [run, setRun] = useState(() => startRun(journey));
  const actions = actionsFor(journey, run);
  const here = stopName(journey, run.stopId);
  const eventUp = run.eventId != null;
  const line = happenedLine(run, copy);
  const showEvent = eventUp || (run.last != null && choiceCopy(copy, run.last.actionId) != null);

  return (
    <main className="min-h-screen bg-stone-950 text-stone-100">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 py-6">
        <header>
          {onBack && (
            <button type="button" onClick={onBack} className="mb-3 text-sm text-stone-400 underline">
              Back
            </button>
          )}
          <p className="text-xs uppercase tracking-widest text-stone-400">{journey.milesPerDay} miles a day</p>
          <h1 className="text-3xl font-semibold">{journey.title}</h1>
          <p className="mt-1 text-lg">{here}</p>
        </header>

        <section className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
          <p>{milesRemaining(journey, run)} miles remaining</p>
          <p>Day {run.day}</p>
          <p>
            {run.clock} {journey.clockLabel}
          </p>
          <Meter label="Food" value={run.food} />
          <Meter label="Strength" value={run.strength} />
          <Meter label="Trust" value={run.trust} />
        </section>

        <section>
          <h2 className="text-xs uppercase tracking-widest text-stone-400">Trail</h2>
          <div className="mt-2 text-sm">
            <p className={run.stopId === journey.stops[0]?.id ? "font-semibold text-amber-100" : "text-stone-200"}>
              {journey.stops[0]?.name}
              {run.stopId === journey.stops[0]?.id ? " · here" : ""}
            </p>
            <StretchChain journey={journey} from={journey.start.stopId} current={run.stopId} />
          </div>
        </section>

        {run.outcome !== "playing" && (
          <p role="status" className="text-lg font-semibold">
            {run.outcome === "stranded" ? "Stranded" : run.outcome === "broken" ? "Broken" : "Through"}
          </p>
        )}

        {showEvent && (
          <section>
            <h2 className="text-xs uppercase tracking-widest text-stone-400">Event</h2>
            <p className="mt-1 text-lg">{copy.eventTitle}</p>
            {eventUp && <p className="mt-1 text-sm text-stone-300">{copy.eventLine}</p>}
            {line && run.last && choiceCopy(copy, run.last.actionId) && (
              <p className="mt-2 text-sm text-amber-100">{line}</p>
            )}
          </section>
        )}

        {!showEvent && line && <p className="text-sm text-stone-300">{line}</p>}

        <ul className="flex flex-col gap-2">
          {actions.map((action) => (
            <li key={action.id}>
              <ActionButton
                action={action}
                label={choiceCopy(copy, action.id)?.label ?? ACTION_LABEL[action.id] ?? action.id}
                onPick={(id) => setRun((prev) => act(journey, prev, id, rng))}
              />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
