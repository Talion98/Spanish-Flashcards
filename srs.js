// Leitner boxes. Index is the box; value is how many calendar days
// until the card is due again. Box 0 is due the same day.
export const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120];

const DAY_MS = 24 * 60 * 60 * 1000;

export function slugify(spanish) {
  return String(spanish)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseCsv(text) {
  const rows = parseRows(String(text).replace(/^\uFEFF/, ""));
  if (!rows.length) return [];

  const header = rows[0].map((cell) => cell.trim());
  const column = (name) => header.indexOf(name);
  for (const name of ["spanish", "english", "dominican_note", "example", "tag"]) {
    if (column(name) === -1) {
      throw new Error(`cards.csv is missing a "${name}" column`);
    }
  }

  const idColumn = column("id");
  const cards = [];
  const seen = new Set();

  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (row.every((cell) => cell.trim() === "")) continue;

    const spanish = (row[column("spanish")] || "").trim();
    if (!spanish) continue;

    let id = idColumn === -1 ? "" : (row[idColumn] || "").trim();
    if (!id) id = slugify(spanish);
    if (!id) throw new Error(`Row ${index + 1} has no id or Spanish phrase`);
    if (seen.has(id)) throw new Error(`Duplicate card id "${id}"`);
    seen.add(id);

    cards.push({
      id,
      spanish,
      english: (row[column("english")] || "").trim(),
      dominican_note: (row[column("dominican_note")] || "").trim(),
      example: (row[column("example")] || "").trim(),
      tag: (row[column("tag")] || "").trim(),
    });
  }

  return cards;
}

function parseRows(text) {
  const source = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function clampBox(box) {
  const max = INTERVALS.length - 1;
  if (!Number.isFinite(box)) return 0;
  return Math.min(max, Math.max(0, box));
}

// Calendar-day math, so a "1 day" card is due the next local midnight
// even across daylight saving.
export function startOfLocalDay(now) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function addLocalDays(now, days) {
  const date = new Date(startOfLocalDay(now));
  date.setDate(date.getDate() + days);
  return date.getTime();
}

export function calendarDaysBetween(from, to) {
  const start = new Date(from);
  const end = new Date(to);
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((endUtc - startUtc) / DAY_MS);
}

// again: back to box 0, still due today (it returns later in this session).
// hard:  stay in the box, but wait at least until tomorrow.
// good:  move up one box.
// easy:  move up two boxes.
export function schedule(prev, grade, now = Date.now()) {
  const current = clampBox(prev && prev.box);
  let box = current;

  if (grade === "again") box = 0;
  else if (grade === "hard") box = current;
  else if (grade === "good") box = clampBox(current + 1);
  else if (grade === "easy") box = clampBox(current + 2);
  else throw new Error(`Unknown grade "${grade}"`);

  let days = INTERVALS[box];
  if (grade === "hard") days = Math.max(days, 1);
  if (grade === "again") days = 0;

  return { box, due: addLocalDays(now, days) };
}

export function nextIntervalDays(prev, grade, now = Date.now()) {
  const next = schedule(prev, grade, now);
  return Math.max(0, calendarDaysBetween(now, next.due));
}

export function intervalLabel(days) {
  if (days <= 0) return "today";
  if (days === 1) return "1 day";
  return `${days} days`;
}

export function isDue(state, now = Date.now()) {
  if (!state || typeof state.due !== "number" || !Number.isFinite(state.due)) return true;
  return state.due <= now;
}

export function dueCount(cards, progress, now = Date.now()) {
  return cards.reduce((count, card) => count + (isDue(progress[card.id], now) ? 1 : 0), 0);
}
