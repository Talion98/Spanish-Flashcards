import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  INTERVALS,
  calendarDaysBetween,
  dueCount,
  intervalLabel,
  isDue,
  nextIntervalDays,
  parseCsv,
  schedule,
  slugify,
} from "../srs.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const SEED = [
  {
    id: "hola-como-estas",
    spanish: "Hola, ¿cómo estás?",
    english: "Hi, how are you?",
    dominican_note: "Dominicans often shorten it to ¿Cómo tú tá? in casual speech, dropping the s sounds.",
    example: "Hola, ¿cómo estás, Carla?",
    tag: "drill",
  },
  {
    id: "mucho-gusto",
    spanish: "Mucho gusto.",
    english: "Nice to meet you.",
    dominican_note: "Standard everywhere; with family, a hug or cheek kiss usually goes with it.",
    example: "Mucho gusto, soy Theo.",
    tag: "drill",
  },
  {
    id: "estoy-bien-gracias-y-tu",
    spanish: "Estoy bien, gracias. ¿Y tú?",
    english: "I'm good, thanks. And you?",
    dominican_note: "Casually you'll hear Toy bien or Tamo bien (we're good), with the es- and s dropped.",
    example: "Estoy bien, gracias. ¿Y tú, suegra?",
    tag: "drill",
  },
  {
    id: "tienes-hambre",
    spanish: "¿Tienes hambre?",
    english: "Are you hungry?",
    dominican_note: "Dominicans commonly keep the subject: ¿Tú tienes hambre?, often pronounced ¿Tú tiene hambre?",
    example: "¿Tienes hambre? Hay arroz.",
    tag: "food",
  },
  {
    id: "esta-muy-rico",
    spanish: "Está muy rico.",
    english: "It's really tasty.",
    dominican_note: "Same in DR; you may also hear Está bueno or, very casual, Eso está jevi.",
    example: "La comida está muy rica.",
    tag: "food",
  },
  {
    id: "que-lo-que",
    spanish: "¿Qué lo qué?",
    english: "What's up? (casual greeting)",
    dominican_note: "Very Dominican and informal; standard Spanish would be ¿Qué tal? Use with friends and family, not formally.",
    example: "¿Qué lo qué, primo?",
    tag: "greetings",
  },
  {
    id: "como-estan-todos",
    spanish: "¿Cómo están todos?",
    english: "How is everybody?",
    dominican_note: "Common at Dominican family gatherings; casually it often sounds like ¿Cómo tán todo?",
    example: "Hola, ¿cómo están todos?",
    tag: "family",
  },
  {
    id: "tengo-hambre",
    spanish: "Tengo hambre.",
    english: "I'm hungry.",
    dominican_note: "Standard in DR too; the final s and some consonants are often softened in casual speech.",
    example: "Tengo hambre, ¿qué hay de comer?",
    tag: "food",
  },
  {
    id: "todo-esta-muy-rico",
    spanish: "Todo está muy rico.",
    english: "Everything is delicious.",
    dominican_note: "Same in DR; a big compliment to whoever cooked.",
    example: "Todo está muy rico, gracias.",
    tag: "food",
  },
  {
    id: "me-puedes-pasar-el-arroz",
    spanish: "¿Me puedes pasar el arroz?",
    english: "Can you pass me the rice?",
    dominican_note: "Rice is at nearly every Dominican meal; casually ¿Me pasa el arroz? also works.",
    example: "¿Me puedes pasar el arroz, por favor?",
    tag: "food",
  },
  {
    id: "gracias-por-la-comida",
    spanish: "Gracias por la comida.",
    english: "Thanks for the food.",
    dominican_note: "A polite thing to say to the cook at a family meal.",
    example: "Gracias por la comida, suegra.",
    tag: "food",
  },
  {
    id: "jevi",
    spanish: "jevi",
    english: "cool / great (casual)",
    dominican_note: "Dominican slang, from English heavy; informal, use with friends and family.",
    example: "¡Eso está jevi!",
    tag: "slang",
  },
];

test("cards.csv is the 12 seeded phrases, keyed by a stable slug", () => {
  const cards = parseCsv(readFileSync(join(root, "cards.csv"), "utf8"));
  assert.deepEqual(cards, SEED);
  for (const card of cards) assert.equal(card.id, slugify(card.spanish));
  assert.equal(new Set(cards.map((card) => card.id)).size, 12);
});

test("a blank id is derived from the Spanish phrase, and commas inside quotes survive", () => {
  const cards = parseCsv(
    "spanish,english,dominican_note,example,tag\nBuenos días.,Good morning.,A note.,\"Buenos días, suegra.\",greetings\n",
  );
  assert.equal(cards[0].id, "buenos-dias");
  assert.equal(cards[0].example, "Buenos días, suegra.");
});

test("quoted quotes and a missing column are handled", () => {
  const cards = parseCsv('spanish,english,dominican_note,example,tag\nHola,"Say ""hi""",note,ex,slang\n');
  assert.equal(cards[0].english, 'Say "hi"');
  assert.throws(() => parseCsv("spanish,english\nHola,Hi\n"), /missing a "dominican_note" column/);
  assert.throws(
    () => parseCsv("id,spanish,english,dominican_note,example,tag\na,Hola,Hi,n,e,t\na,Otro,Hi,n,e,t\n"),
    /Duplicate card id "a"/,
  );
});

test("Leitner grades use the 0, 1, 3, 7, 14, 30, 60, 120 day boxes", () => {
  assert.deepEqual(INTERVALS, [0, 1, 3, 7, 14, 30, 60, 120]);
  // 7 March 2026 is the day before a US daylight-saving change.
  const now = new Date(2026, 2, 7, 15, 30, 0).getTime();

  assert.equal(nextIntervalDays(null, "again", now), 0);
  assert.equal(nextIntervalDays(null, "hard", now), 1);
  assert.equal(nextIntervalDays(null, "good", now), 1);
  assert.equal(nextIntervalDays(null, "easy", now), 3);
  assert.equal(intervalLabel(0), "today");
  assert.equal(intervalLabel(1), "1 day");
  assert.equal(intervalLabel(14), "14 days");

  const again = schedule(null, "again", now);
  assert.equal(again.box, 0);
  assert.equal(isDue(again, now), true);

  const hard = schedule(null, "hard", now);
  const hardDate = new Date(hard.due);
  assert.equal(hard.box, 0);
  assert.equal(hardDate.getFullYear(), 2026);
  assert.equal(hardDate.getMonth(), 2);
  assert.equal(hardDate.getDate(), 8);
  assert.equal(hardDate.getHours(), 0);
  assert.equal(hardDate.getMinutes(), 0);
  assert.equal(isDue(hard, now), false);

  const easy = schedule(null, "easy", now);
  assert.equal(easy.box, 2);
  assert.equal(calendarDaysBetween(now, easy.due), 3);

  let state = null;
  const boxes = [];
  for (let step = 0; step < 8; step += 1) {
    state = schedule(state, "good", now);
    boxes.push(state.box);
  }
  assert.deepEqual(boxes, [1, 2, 3, 4, 5, 6, 7, 7]);

  const stayed = schedule({ box: 3, due: now }, "hard", now);
  assert.equal(stayed.box, 3);
  assert.equal(calendarDaysBetween(now, stayed.due), 7);
  assert.equal(schedule(stayed, "easy", now).box, 5);
  assert.equal(schedule({ box: 5, due: now }, "easy", now).box, 7);
  assert.equal(INTERVALS[7], 120);

  const original = { box: 3, due: now };
  schedule(original, "again", now);
  assert.deepEqual(original, { box: 3, due: now });
  assert.throws(() => schedule(null, "nope", now), /Unknown grade/);
});

test("adding a card does not reset progress stored under other ids", () => {
  const now = new Date(2026, 11, 1, 9, 0, 0).getTime();
  const progress = { "hola-como-estas": schedule(null, "good", now) };
  const cards = [{ id: "hola-como-estas" }, { id: "jevi" }];
  assert.equal(progress["hola-como-estas"].box, 1);
  assert.equal(isDue(progress["hola-como-estas"], now), false);
  assert.equal(isDue(progress.jevi, now), true);
  assert.equal(dueCount(cards, progress, now), 1);
});
