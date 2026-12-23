import type { Journey } from "./engine";

export const JOURNEYS: Journey[] = [
  {
    id: "south-pass",
    title: "South Pass",
    when: "1846",
    blurb: "Fort Bridger is behind the wagons. Twelve days of season. The stores will not cover a careful crossing.",
    teks: "WG.7B",
    teksNote: "Physical geography and push-pull forces shape the route. The pass is open for a short window. Alkali, grade, and weather decide who gets through.",
    clockLabel: "days of season",
    words: { food: "Food", strength: "Strength", trust: "Trust", party: "party" },
    start: { food: 64, strength: 78, trust: 30, clock: 12 },
    stops: [
      { id: "bridger", name: "Fort Bridger", note: "Trading post on Black's Fork" },
      { id: "sandy", name: "Little Sandy", note: "Alkali, and almost no water" },
      { id: "pass", name: "South Pass", note: "The continental divide" },
      { id: "springs", name: "Pacific Springs", note: "First water west of the divide" },
      { id: "green", name: "Green River", note: "The ferry, and the way on" },
    ],
    stretches: [
      { from: "bridger", to: "sandy", days: 2, food: 16, strength: 8, label: "sage and alkali" },
      { from: "sandy", to: "pass", days: 2, food: 20, strength: 14, label: "the climb to the divide" },
      { from: "pass", to: "springs", days: 1, food: 12, strength: 10, label: "down the west slope" },
      { from: "springs", to: "green", days: 2, food: 14, strength: 8, label: "open country to the ferry" },
    ],
    events: [
      {
        id: "alkali",
        title: "Alkali water",
        body: "The only water here is white with alkali. Drink it and keep the day, or spend a day finding a seep.",
        fact: "Alkali flats on the Sublette Cutoff and around the Sandy killed stock and sickened people. Clean water was a day's detour, not a given.",
        places: ["sandy"],
        choices: [
          { id: "alkali-drink", label: "Drink it", detail: "Keep the day. Strength takes the hit.", effect: { strength: -14, title: "Alkali", body: "You drink. By evening two of the party are down.", fact: "Bad water was a routine cause of illness on the trail, not a rare disaster." } },
          { id: "alkali-seep", label: "Find clean water", detail: "A day. The legs come back.", effect: { days: 1, food: -4, strength: 8, title: "A seep", body: "You spend the day and find a seep. The season is shorter.", fact: "Parties that knew the country traded time for water. Time was the resource the season would not replace." } },
        ],
      },
      {
        id: "company",
        title: "Another party",
        body: "A smaller train is camped ahead. They will trade news of the next stretch for flour.",
        fact: "Trail information traveled by word of mouth between companies. A warning about a bog or a bad ford was worth food.",
        places: ["pass", "springs"],
        choices: [
          { id: "company-trade", label: "Trade for the warning", detail: "Flour now. The next stretch costs less.", effect: { food: -8, warned: true, title: "News of the trail", body: "Flour changes hands. They tell you where the next stretch bogs.", fact: "The next march costs less because you were told where not to go." } },
          { id: "company-pass", label: "Keep the flour", detail: "No bargain. No warning.", effect: { title: "No bargain", body: "You keep the flour. They keep what they know.", fact: "Keeping the stores felt safe. It left the next stretch exactly as hard as it was." } },
        ],
      },
    ],
    check: [
      { q: "What actually closes the crossing?", choices: ["Running out of stories", "The season, the stores, or the strength of the party", "Reaching the pass"], answer: 1, why: "The pass is a place. The constraint is time and what you have left to spend." },
      { q: "Why does alkali water matter on this road?", choices: ["It is a landmark", "Bad water costs strength or a day, and the season will not give the day back", "It ends the trail"], answer: 1, why: "WG.7B: the land shapes the route. Here the land makes you choose between health and time." },
    ],
  },
  {
    id: "anabasis",
    title: "The Ten Thousand",
    when: "401 BC",
    blurb: "Cunaxa is lost. The road home is through country that is not yours, and the pursuit is behind you.",
    teks: "WH.1B",
    teksNote: "A classical army stranded after a battle. Geography, supply, and discipline decide whether they see the sea.",
    clockLabel: "days before the pursuit closes",
    words: { food: "Rations", strength: "Strength", trust: "Discipline", party: "column" },
    start: { food: 58, strength: 74, trust: 48, clock: 16 },
    stops: [
      { id: "cunaxa", name: "Cunaxa", note: "The battle is already lost" },
      { id: "tigris", name: "The Tigris", note: "A river and a pursuit" },
      { id: "mountains", name: "The mountains", note: "Snow and people who do not want you" },
      { id: "pass", name: "The high pass", note: "The worst of the climb" },
      { id: "sea", name: "The sea", note: "Water that means home" },
    ],
    stretches: [
      { from: "cunaxa", to: "tigris", days: 2, food: 14, strength: 10, label: "downriver, with a pursuit" },
      { from: "tigris", to: "mountains", days: 3, food: 16, strength: 14, label: "into the hills" },
      { from: "mountains", to: "pass", days: 2, food: 14, strength: 16, label: "snow and a contested road" },
      { from: "pass", to: "sea", days: 2, food: 12, strength: 10, label: "down toward the water" },
    ],
    events: [
      {
        id: "ford",
        title: "The ford is watched",
        body: "The far bank is held. Cross now and take the losses, or look upstream and spend a day.",
        fact: "Xenophon's account turns on rivers and passes the army could not simply walk through. A day spent finding a ford was a day the pursuit also used.",
        places: ["tigris"],
        choices: [
          { id: "ford-now", label: "Cross now", detail: "Keep the day. Strength falls.", effect: { strength: -16, title: "Across", body: "You cross under pressure. The column is thinner.", fact: "A forced crossing keeps the clock and spends the men." } },
          { id: "ford-up", label: "Look upstream", detail: "A day. Fewer losses.", effect: { days: 1, strength: -6, title: "A ford upstream", body: "You find a shallow place. The day is gone. More of the column is still walking.", fact: "Time for a better crossing was the trade the march kept making." } },
        ],
      },
      {
        id: "tribes",
        title: "People on the pass",
        body: "They know the road and they do not want an army on it. Grain buys a guide. Nothing buys a fight.",
        fact: "The Ten Thousand dealt with local peoples the whole way. A guide was a transaction, not a friendship.",
        places: ["mountains", "pass"],
        choices: [
          { id: "tribes-pay", label: "Pay for a guide", detail: "Rations now. Later stretches cost less.", effect: { food: -8, guided: true, title: "A guide", body: "Grain changes hands. Someone who knows the country walks with you.", fact: "Local knowledge was the difference between a pass and a dead end." } },
          { id: "tribes-fight", label: "Force the pass", detail: "Keep the rations. Strength falls.", effect: { strength: -12, title: "Through", body: "You force it. The rations stay. The column pays in legs.", fact: "Keeping the stores and spending the men was a real choice, and it shows up in the casualties." } },
        ],
      },
    ],
    check: [
      { q: "What is the constraint on this march?", choices: ["The story running out of pages", "Pursuit, supply, and a country that is not theirs", "Winning the battle"], answer: 1, why: "Cunaxa is already lost. The game is the road home." },
      { q: "Why does a guide change the next stretch?", choices: ["It makes the prose better", "Someone who knows the country keeps you off the worst ground, so the stretch costs less", "It ends the pursuit"], answer: 1, why: "The cost is in the rules. The guide is a transaction that changes the cost." },
    ],
  },
  {
    id: "long-march",
    title: "The Long March",
    when: "1934–35",
    blurb: "Jiangxi will not hold. Sixteen days before the pursuit closes the next river. The grain will not cover a careful march.",
    teks: "WH.1F",
    teksNote: "A 20th-century retreat under pursuit. Rivers, discipline, and supply decide whether the column gets out of the ring.",
    clockLabel: "days before the ring closes",
    words: { food: "Grain", strength: "Strength", trust: "Discipline", party: "column" },
    start: { food: 50, strength: 70, trust: 52, clock: 16 },
    stops: [
      { id: "jiangxi", name: "Jiangxi", note: "The ring is already closing" },
      { id: "xiang", name: "Xiang River", note: "The first crossing, under fire" },
      { id: "zunyi", name: "Zunyi", note: "A pause, and an argument about the road" },
      { id: "luding", name: "Luding", note: "The bridge and the gorge" },
      { id: "northwest", name: "The northwest", note: "Open country, and an end to the ring" },
    ],
    stretches: [
      { from: "jiangxi", to: "xiang", days: 2, food: 12, strength: 14, label: "west, with the ring behind" },
      { from: "xiang", to: "zunyi", days: 3, food: 16, strength: 16, label: "into the mountains" },
      { from: "zunyi", to: "luding", days: 2, food: 14, strength: 16, label: "toward the gorge" },
      { from: "luding", to: "northwest", days: 3, food: 16, strength: 12, label: "the long grass to the northwest" },
    ],
    events: [
      {
        id: "river",
        title: "The crossing is watched",
        body: "The far bank is held. Cross now and take the losses, or look for a ford and spend a day.",
        fact: "The Xiang crossing was the march's first disaster. A watched river is a choice between time and men.",
        places: ["xiang", "luding"],
        choices: [
          { id: "river-now", label: "Cross now", detail: "Keep the day. Strength falls.", effect: { strength: -16, title: "Across", body: "You cross under fire. The column is on the far bank. It is thinner.", fact: "Keeping the day at a watched river is how a column gets smaller." } },
          { id: "river-ford", label: "Find a ford", detail: "A day. Fewer losses.", effect: { days: 1, strength: -6, title: "A ford", body: "You lose the day and keep more of the column.", fact: "A day spent looking was a day the pursuit also marched." } },
        ],
      },
      {
        id: "split",
        title: "The column argues",
        body: "Two roads. One is shorter and exposed. One is longer and quiet. Discipline decides whether you stay one column.",
        fact: "Zunyi was a fight about the road, not a rest. A column that splits moves faster and arrives weaker.",
        places: ["zunyi"],
        choices: [
          { id: "split-hold", label: "Hold the column together", detail: "A day of argument. Discipline rises.", effect: { days: 1, trust: 12, title: "One column", body: "You stop and settle it. The column moves as one. The clock does not care.", fact: "Unity cost a day. The day was the price of still being one army." } },
          { id: "split-push", label: "Take the short road", detail: "Keep the day. Discipline frays.", effect: { trust: -14, title: "Two speeds", body: "You take the short road. The rear falls behind.", fact: "The short road keeps the clock and spends the cohesion." } },
        ],
      },
    ],
    check: [
      { q: "What is the ring?", choices: ["A metaphor in the prose", "The pursuit closing the next river. Days are the resource.", "The end of the march"], answer: 1, why: "The clock is the encirclement. Spending a day is spending the thing the pursuit is also spending." },
      { q: "Why is holding the column together a cost?", choices: ["It is not. Unity is free.", "It takes a day, and the day is what the ring is closing", "It ends the march"], answer: 1, why: "A meaningful choice has a price on both sides. Here the price of unity is time." },
    ],
  },
];

export function journeyById(id: string) {
  return JOURNEYS.find((j) => j.id === id) ?? JOURNEYS[0];
}
