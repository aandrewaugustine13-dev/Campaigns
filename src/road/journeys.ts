import { WAGON_MILES_PER_DAY, type EventChoice, type Journey, type Stretch } from "./engine";

// South Pass, 1846. Miles are the trail's, rounded to the mile.
// Mileposts from the Oregon Trail milepost log: South Pass 913.9,
// Pacific Springs 916.5, Parting of the Ways 932.3, Big Sandy 943.1.
// Russell: Fort Bridger road 180.3 topographic miles, Sublette Cutoff
// 111.6, a saving of about 4–5 days. The waterless piece is the
// 40.5 miles from the Big Sandy to the Green. Palmer called it forty
// miles. Meters are 0–100. The days and miles are not scaled.

const stretches: Stretch[] = [
  // 2.6 miles. A short camp at the first water west of the divide.
  { id: "to-springs", from: "south-pass", to: "pacific-springs", miles: 3, days: 1, food: 5, strength: 3 },
  // 15.8 miles on the milepost. One ordinary wagon day is 15.
  { id: "to-parting", from: "pacific-springs", to: "parting", miles: 15, days: 1, food: 8, strength: 5 },
  // About 96 miles, six travel days, plus a day at the post. Water and grass.
  { id: "to-bridger", from: "parting", to: "fort-bridger", miles: 96, days: 7, food: 32, strength: 16 },
  // The rest of the 180-mile water road.
  { id: "bridger-bear", from: "fort-bridger", to: "bear-river", miles: 84, days: 6, food: 28, strength: 14 },
  // 10.8 miles. Last water before the desert.
  { id: "to-sandy", from: "parting", to: "big-sandy", miles: 11, days: 1, food: 6, strength: 4 },
  // 40 miles and no water. Three days. The animals pay here.
  { id: "sandy-green", from: "big-sandy", to: "green-river", miles: 40, days: 3, food: 16, strength: 36 },
  // Rest of the cutoff. 11 + 40 + 60 = 111, against Russell's 111.6.
  { id: "green-bear", from: "green-river", to: "bear-river", miles: 60, days: 4, food: 18, strength: 12 },
];

const sublette: EventChoice[] = [
  { id: "keep-water", stretchId: "to-bridger", trust: 0 },
  { id: "take-cutoff", stretchId: "to-sandy", trust: -6 },
];

export const SOUTH_PASS: Journey = {
  id: "south-pass",
  title: "South Pass",
  clockLabel: "days of season",
  milesPerDay: WAGON_MILES_PER_DAY,
  stops: [
    { id: "south-pass", name: "South Pass" },
    { id: "pacific-springs", name: "Pacific Springs" },
    { id: "parting", name: "Parting of the Ways" },
    { id: "fort-bridger", name: "Fort Bridger" },
    { id: "big-sandy", name: "Big Sandy" },
    { id: "green-river", name: "Green River" },
    { id: "bear-river", name: "Bear River" },
  ],
  stretches,
  events: [{ id: "sublette", at: "parting", choices: sublette }],
  exposed: ["big-sandy", "parting"],
  start: { stopId: "south-pass", day: 1, clock: 18, food: 80, strength: 76, trust: 40 },
};

export interface ChoiceCopy {
  label: string;
  happened: string;
}

export const SOUTH_PASS_COPY = {
  eventTitle: "Parting of the Ways",
  eventLine: "One road keeps the water and spends the season. The other saves the days and spends the animals.",
  choices: {
    "keep-water": {
      label: "Keep the water",
      happened: "You kept the water and spent the season.",
    },
    "take-cutoff": {
      label: "Take the cutoff",
      happened: "You took the cutoff, saved the days, and spent the animals.",
    },
  } as Record<string, ChoiceCopy>,
};

export const JOURNEYS: Journey[] = [SOUTH_PASS];
