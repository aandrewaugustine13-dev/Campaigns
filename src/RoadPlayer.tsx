import { useState } from "react";
import { act, actionsFor, fresh, type Journey, type Run } from "./road/engine";
import { JOURNEYS, journeyById } from "./road/journeys";

function Meter({ label, value }: { label: string; value: number }) {
  const low = value < 25;
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-1 flex justify-between text-xs uppercase tracking-wide text-stone-500">
        <span>{label}</span>
        <span className={low ? "text-red-700" : "text-stone-800"}>{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className={`h-full ${low ? "bg-red-700" : "bg-stone-800"}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function Trail({ journey, run }: { journey: Journey; run: Run }) {
  const here = journey.stops.findIndex((s) => s.id === run.stop);
  return (
    <div>
      <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${journey.stops.length}, minmax(0, 1fr))` }}>
        {journey.stops.map((stop, i) => (
          <li key={stop.id} className={`text-center text-xs leading-tight ${i === here ? "font-semibold text-amber-800" : i < here ? "text-stone-800" : "text-stone-400"}`}>
            <span className={`mx-auto mb-1 block h-2 w-2 rounded-full ${i === here ? "bg-amber-700" : i < here ? "bg-stone-800" : "bg-stone-300"}`} />
            {stop.name}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function RoadPlayer({ onBack }: { onBack: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);

  if (!picked || !run) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-5 py-10">
        <p className="text-xs uppercase tracking-[0.18em] text-stone-500">Campaigns</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-stone-900">A road, a clock, a column</h1>
        <p className="mt-3 text-stone-600">Pick a journey. The land and the stores decide what you can do. The words only report it.</p>
        <ul className="mt-6 flex flex-col gap-2">
          {JOURNEYS.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                onClick={() => { setPicked(j.id); setRun(fresh(j)); setAnswers({}); setChecked(false); }}
                className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-left shadow-sm hover:border-stone-400"
              >
                <span className="block text-sm font-semibold text-stone-900">{j.title}</span>
                <span className="block text-xs text-stone-500">{j.when} · {j.teks}</span>
                <span className="mt-1 block text-sm text-stone-600">{j.blurb}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onBack} className="mt-6 text-sm text-stone-500 underline">Back</button>
      </main>
    );
  }

  const journey = journeyById(picked);
  const here = journey.stops.find((s) => s.id === run.stop) ?? journey.stops[0];
  const actions = actionsFor(journey, run);
  const beat = run.log[0];
  const ended = run.outcome !== "playing";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <header>
        <p className="text-xs uppercase tracking-[0.18em] text-stone-500">{journey.title} · {journey.when} · {journey.teks}</p>
        <h1 className="mt-1 text-3xl font-semibold text-stone-900">{here.name}</h1>
        <p className="text-sm text-stone-600">{here.note}</p>
      </header>

      <section className="rounded-xl border border-stone-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap gap-x-4 text-sm text-stone-700">
          <span>Day {run.day}</span>
          <span className={run.clock <= 4 ? "text-red-700" : ""}>{run.clock} {journey.clockLabel}</span>
          <span className="capitalize">{run.weather}</span>
          {run.guided && <span>Guide with you</span>}
          {run.warned && <span>Trail warned</span>}
        </div>
        <Trail journey={journey} run={run} />
        <div className="mt-4 flex gap-4">
          <Meter label={journey.words.food} value={run.food} />
          <Meter label={journey.words.strength} value={run.strength} />
          <Meter label={journey.words.trust} value={run.trust} />
        </div>
      </section>

      <section className={`rounded-xl border p-4 ${run.event ? "border-amber-400 bg-amber-50" : "border-stone-200 bg-white"}`}>
        <p className="text-xs uppercase tracking-wide text-stone-500">{run.event ? "A choice on the road" : "What just happened"}</p>
        <h2 className="mt-1 text-xl font-semibold">{run.event?.title ?? beat?.title}</h2>
        <p className="mt-2 text-sm text-stone-700">{run.event?.body ?? beat?.body}</p>
        {(run.event?.fact || beat?.fact) && <p className="mt-2 text-xs text-stone-500">{run.event?.fact ?? beat?.fact}</p>}
      </section>

      {ended ? (
        <End journey={journey} run={run} answers={answers} setAnswers={setAnswers} checked={checked} onCheck={() => setChecked(true)} onAgain={() => { setRun(fresh(journey)); setAnswers({}); setChecked(false); }} onBack={onBack} />
      ) : (
        <ul className="flex flex-col gap-2">
          {actions.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                disabled={!a.enabled}
                onClick={() => setRun(act(journey, run, a.id))}
                className={`w-full rounded-lg border px-3 py-2 text-left disabled:opacity-50 ${a.stake === "gamble" ? "border-amber-400 bg-amber-50" : "border-stone-200 bg-white"}`}
              >
                <span className="block text-sm font-medium">{a.label}</span>
                <span className="block text-xs text-stone-500">{a.enabled ? a.detail : a.reason}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function End({
  journey, run, answers, setAnswers, checked, onCheck, onAgain, onBack,
}: {
  journey: Journey;
  run: Run;
  answers: Record<number, number>;
  setAnswers: (a: Record<number, number>) => void;
  checked: boolean;
  onCheck: () => void;
  onAgain: () => void;
  onBack: () => void;
}) {
  const title = run.outcome === "through" ? "Through" : run.outcome === "stranded" ? "The clock ran out" : "The column stops";
  const body = run.outcome === "through"
    ? `You reached ${journey.stops[journey.stops.length - 1].name}. The ${journey.words.party} is thinner than it was, and it is still a ${journey.words.party}.`
    : run.outcome === "stranded"
      ? "The days ran out before the end of the road. The time you spent waiting was the time the road needed."
      : `${journey.words.food} or ${journey.words.strength.toLowerCase()} hit the bottom. There is no further legal move.`;
  const score = journey.check.filter((q, i) => answers[i] === q.answer).length;
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-stone-700">{body}</p>
      <p className="mt-3 text-xs text-stone-500">{journey.teks} · {journey.teksNote}</p>
      <ol className="mt-4 flex flex-col gap-3">
        {journey.check.map((q, i) => (
          <li key={q.q}>
            <p className="text-sm font-medium">{q.q}</p>
            <div className="mt-1 flex flex-col gap-1">
              {q.choices.map((c, ci) => (
                <button key={c} type="button" onClick={() => setAnswers({ ...answers, [i]: ci })} className={`rounded border px-2 py-1 text-left text-sm ${answers[i] === ci ? "border-stone-800" : "border-stone-200"}`}>{c}</button>
              ))}
            </div>
            {checked && <p className="mt-1 text-xs text-stone-500">{answers[i] === q.answer ? "Yes. " : "Not that. "}{q.why}</p>}
          </li>
        ))}
      </ol>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onCheck} className="rounded-lg bg-stone-900 px-4 py-2 text-sm text-white">Check</button>
        {checked && <span className="self-center text-sm text-stone-600">{score} / {journey.check.length}</span>}
        <button type="button" onClick={onAgain} className="rounded-lg border border-stone-300 px-4 py-2 text-sm">Run it again</button>
        <button type="button" onClick={onBack} className="text-sm text-stone-500 underline">Menu</button>
      </div>
    </section>
  );
}
