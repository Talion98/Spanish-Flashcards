import {
  dueCount,
  intervalLabel,
  isDue,
  nextIntervalDays,
  parseCsv,
  schedule,
  calendarDaysBetween,
} from "./srs.js";

const PROGRESS_KEY = "espanol.progress.v1";
const SETTINGS_KEY = "espanol.settings.v1";
const GRADES = [
  ["again", "Again"],
  ["hard", "Hard"],
  ["good", "Good"],
  ["easy", "Easy"],
];

const state = {
  cards: [],
  progress: loadProgress(),
  settings: loadSettings(),
  queue: [],
  revealed: false,
  practice: false,
  query: "",
  expandedId: null,
};

const main = document.querySelector("#main");

applyTheme(state.settings.theme);
syncOffline();
bind();
registerServiceWorker();
loadCards();

window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (state.settings.theme === "system") applyTheme("system");
});
window.addEventListener("online", syncOffline);
window.addEventListener("offline", syncOffline);

function bind() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.id === "theme-btn") {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      state.settings.theme = next;
      applyTheme(next);
      saveSettings();
      renderChrome();
      return;
    }

    if (button.dataset.direction) {
      state.settings.direction = button.dataset.direction;
      saveSettings();
      render();
      return;
    }

    if (button.dataset.tag) {
      state.settings.tag = button.dataset.tag;
      saveSettings();
      buildQueue({ practice: false });
      render();
      return;
    }

    if (button.dataset.view) {
      state.settings.view = button.dataset.view;
      saveSettings();
      render();
      return;
    }

    if (button.id === "reveal-btn" || button.id === "show-btn") {
      reveal();
      return;
    }

    if (button.dataset.grade) {
      rate(button.dataset.grade);
      return;
    }

    if (button.id === "practice-btn") {
      state.settings.view = "study";
      buildQueue({ practice: true });
      saveSettings();
      render();
      return;
    }

    if (button.id === "due-btn") {
      state.settings.view = "study";
      buildQueue({ practice: false });
      saveSettings();
      render();
      return;
    }

    if (button.id === "retry-btn") {
      loadCards();
      return;
    }

    if (button.dataset.expand) {
      state.expandedId = state.expandedId === button.dataset.expand ? null : button.dataset.expand;
      renderWords();
      renderChrome();
    }
  });

  document.addEventListener("input", (event) => {
    if (event.target.id !== "search") return;
    state.query = event.target.value;
    renderWordItems();
  });

  document.addEventListener("keydown", (event) => {
    if (event.target.closest("button, input, textarea")) return;
    if (state.settings.view !== "study" || !state.queue.length) return;

    if (event.key === " " && !state.revealed) {
      event.preventDefault();
      reveal();
      return;
    }

    const keys = { 1: "again", 2: "hard", 3: "good", 4: "easy" };
    if (state.revealed && keys[event.key]) {
      event.preventDefault();
      rate(keys[event.key]);
    }
  });
}

async function loadCards() {
  main.innerHTML = `<p class="loading">Loading cards…</p>`;
  try {
    const response = await fetch(new URL("./cards.csv", import.meta.url));
    if (!response.ok) throw new Error(`Could not load cards.csv (${response.status})`);
    state.cards = parseCsv(await response.text());
    if (activeTag() !== state.settings.tag) state.settings.tag = "all";
    renderTags();
    buildQueue({ practice: false });
    render();
  } catch (error) {
    renderChrome();
    main.innerHTML = `
      <div class="empty error">
        <h2>Cards didn't load</h2>
        <p>${esc(error.message || "Something went wrong reading cards.csv.")}</p>
        <button type="button" class="show" id="retry-btn">Try again</button>
      </div>`;
  }
}

function render() {
  renderChrome();
  if (state.settings.view === "words") renderWords();
  else renderStudy();
}

function renderChrome() {
  const count = state.cards.length ? dueCount(matching(), state.progress) : 0;
  const due = document.querySelector("#due-count");
  due.innerHTML = `<strong>${count}</strong><span>due today</span>`;
  due.setAttribute("aria-label", `${count} ${count === 1 ? "card" : "cards"} due today`);

  document.querySelector("#dir-es").setAttribute("aria-pressed", String(state.settings.direction === "es-en"));
  document.querySelector("#dir-en").setAttribute("aria-pressed", String(state.settings.direction === "en-es"));

  setCurrent(document.querySelector("#tab-study"), state.settings.view === "study");
  setCurrent(document.querySelector("#tab-list"), state.settings.view === "words");

  const tag = activeTag();
  for (const button of document.querySelectorAll("#tags button")) {
    button.setAttribute("aria-pressed", String(button.dataset.tag === tag));
  }

  const themeButton = document.querySelector("#theme-btn");
  const dark = document.documentElement.dataset.theme === "dark";
  themeButton.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
}

function renderTags() {
  const tags = [];
  for (const card of state.cards) {
    if (card.tag && !tags.includes(card.tag)) tags.push(card.tag);
  }
  document.querySelector("#tags").innerHTML = ["all", ...tags]
    .map((tag) => {
      const label = tag === "all" ? "All" : tagLabel(tag);
      return `<button type="button" data-tag="${esc(tag)}">${esc(label)}</button>`;
    })
    .join("");
}

function renderStudy() {
  const card = state.queue[0];
  if (!card) {
    main.innerHTML = emptyStudyHtml();
    return;
  }

  const englishFront = state.settings.direction === "en-es";
  const front = englishFront ? card.english : card.spanish;
  const back = englishFront ? card.spanish : card.english;
  const frontLang = englishFront ? "en" : "es";
  const backLang = englishFront ? "es" : "en";
  const left = state.queue.length;
  const leftLabel = state.practice
    ? `${left} left in this session`
    : `${left} ${left === 1 ? "card" : "cards"} due in this set`;

  main.innerHTML = `
    ${state.practice ? `<p class="banner">Practice. Grades still update the schedule on this phone.</p>` : ""}
    <p class="session">${esc(leftLabel)}</p>
    <div class="scene">
      <div class="card${state.revealed ? " is-flipped" : ""}" id="card">
        <div class="face front"${state.revealed ? " inert" : ""}>
          <button type="button" class="face-btn" id="reveal-btn" aria-expanded="${state.revealed ? "true" : "false"}">
            <span class="face-top">
              <span class="kicker">${frontLang === "es" ? "Español" : "English"}</span>
              <span class="pill">${esc(tagLabel(card.tag))}</span>
            </span>
            <span class="phrase" lang="${frontLang}">${esc(front)}</span>
            <span class="hint">Tap to reveal</span>
          </button>
        </div>
        <div class="face back" lang="${backLang}"${state.revealed ? "" : " inert"}>
          <div class="face-top">
            <span class="kicker">${backLang === "es" ? "Español" : "English"}</span>
            <span class="pill">${esc(tagLabel(card.tag))}</span>
          </div>
          <p class="phrase">${esc(back)}</p>
          ${noteBlock("Dominican note", card.dominican_note, "en")}
          ${noteBlock("Example", card.example, "es", true)}
        </div>
      </div>
    </div>
    <div class="action-bar">
      <button type="button" class="show" id="show-btn"${state.revealed ? " hidden" : ""}>Show answer</button>
      <div class="grades" id="grades"${state.revealed ? "" : " hidden"}>
        ${gradeButtons(card)}
      </div>
    </div>`;
}

function noteBlock(label, text, lang, example = false) {
  if (!text) return "";
  return `<section class="note"><p class="kicker">${label}</p><p class="${example ? "example" : ""}" lang="${lang}">${esc(text)}</p></section>`;
}

function gradeButtons(card) {
  const prev = state.progress[card.id];
  return GRADES.map(([grade, label]) => {
    const days = nextIntervalDays(prev, grade);
    return `<button type="button" class="grade grade-${grade}" data-grade="${grade}" aria-label="${label}, ${intervalLabel(days)}"><span>${label}</span><small>${intervalLabel(days)}</small></button>`;
  }).join("");
}

function emptyStudyHtml() {
  const scoped = matching();
  if (!scoped.length) {
    return `<div class="empty"><h2>No cards here</h2><p>Nothing is tagged ${esc(tagLabel(activeTag()))}.</p></div>`;
  }
  if (state.practice) {
    return `<div class="empty">
      <h2>Session done</h2>
      <p>Grades are saved on this phone.</p>
      <button type="button" class="show" id="practice-btn">Practice again</button>
      <button type="button" class="ghost" id="due-btn">Back to due cards</button>
    </div>`;
  }
  const waiting = scoped.length;
  return `<div class="empty">
    <h2>You're caught up</h2>
    <p>Nothing in this set is due today. ${
        waiting === 1
          ? "One card comes back on its own schedule."
          : `${waiting} cards come back on their own schedule.`
      }</p>
    <button type="button" class="show" id="practice-btn">Practice anyway</button>
  </div>`;
}

function renderWords() {
  const cards = visibleWords();
  main.innerHTML = `
    <div class="words-head">
      <h2>All words</h2>
      <p>${cards.length} ${cards.length === 1 ? "word" : "words"}</p>
    </div>
    <input class="search" id="search" type="search" enterkeyhint="search" placeholder="Search Spanish or English" value="${esc(state.query)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
    <div id="word-items">${wordItemsHtml(cards)}</div>`;
}

function renderWordItems() {
  const host = document.querySelector("#word-items");
  if (!host) {
    renderWords();
    return;
  }
  const cards = visibleWords();
  host.innerHTML = wordItemsHtml(cards);
  const count = document.querySelector(".words-head p");
  if (count) count.textContent = `${cards.length} ${cards.length === 1 ? "word" : "words"}`;
}

function wordItemsHtml(cards) {
  if (!cards.length) {
    return `<div class="empty"><h2>No matches</h2><p>Try another word, or switch topic.</p></div>`;
  }
  return cards
    .map((card) => {
      const open = state.expandedId === card.id;
      return `<button type="button" class="word" data-expand="${esc(card.id)}" aria-expanded="${open ? "true" : "false"}">
        <span class="word-es" lang="es">${esc(card.spanish)}</span>
        <span class="word-en" lang="en">${esc(card.english)}</span>
        <span class="word-meta"><span>${esc(tagLabel(card.tag))}</span><span>${esc(statusText(card))}</span></span>
        ${open ? `<span class="word-detail">${noteBlock("Dominican note", card.dominican_note, "en")}${noteBlock("Example", card.example, "es", true)}</span>` : ""}
      </button>`;
    })
    .join("");
}

function reveal() {
  if (state.revealed || !state.queue.length) return;
  state.revealed = true;
  const card = state.queue[0];
  document.querySelector("#card")?.classList.add("is-flipped");
  document.querySelector("#show-btn")?.setAttribute("hidden", "");
  document.querySelector("#grades")?.removeAttribute("hidden");
  document.querySelector(".front")?.setAttribute("inert", "");
  document.querySelector(".back")?.removeAttribute("inert");
  const answer = state.settings.direction === "en-es" ? card.spanish : card.english;
  const revealButton = document.querySelector("#reveal-btn");
  if (revealButton) revealButton.setAttribute("aria-expanded", "true");
  announce(`${answer}. ${card.dominican_note}`);
}

function rate(grade) {
  const card = state.queue[0];
  if (!card || !state.revealed) return;
  const now = Date.now();
  state.progress[card.id] = schedule(state.progress[card.id], grade, now);
  saveProgress();
  state.queue.shift();
  if (grade === "again") state.queue.push(card);
  state.revealed = false;
  announce(`${grade}. ${state.queue.length} left.`);
  render();
}

function buildQueue({ practice }) {
  state.practice = practice;
  const pool = matching().filter((card) => practice || isDue(state.progress[card.id]));
  state.queue = shuffle(pool);
  state.revealed = false;
}

function matching() {
  const tag = activeTag();
  return state.cards.filter((card) => tag === "all" || card.tag === tag);
}

function visibleWords() {
  const needle = fold(state.query.trim());
  return matching().filter((card) => {
    if (!needle) return true;
    return fold([card.spanish, card.english, card.dominican_note, card.example, card.tag, card.id].join(" ")).includes(needle);
  });
}

function activeTag() {
  const tags = new Set(state.cards.map((card) => card.tag));
  if (state.settings.tag !== "all" && !tags.has(state.settings.tag)) return "all";
  return state.settings.tag;
}

function statusText(card) {
  const saved = state.progress[card.id];
  if (!saved) return "New";
  if (isDue(saved)) return "Due today";
  const days = calendarDaysBetween(Date.now(), saved.due);
  if (days <= 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

function tagLabel(tag) {
  return String(tag)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function announce(message) {
  const live = document.querySelector("#live");
  if (live) live.textContent = message;
}

function applyTheme(choice) {
  const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = choice === "light" || choice === "dark" ? choice : dark ? "dark" : "light";
  document.documentElement.dataset.theme = resolved;
}

function syncOffline() {
  document.querySelector("#offline").hidden = navigator.onLine;
}

function setCurrent(button, current) {
  if (current) button.setAttribute("aria-current", "page");
  else button.removeAttribute("aria-current");
}

function shuffle(list) {
  const copy = list.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const progress = {};
    for (const [id, value] of Object.entries(raw)) {
      if (!value || typeof value !== "object") continue;
      const box = Number(value.box);
      const due = Number(value.due);
      if (!Number.isFinite(box) || !Number.isFinite(due)) continue;
      progress[id] = { box, due };
    }
    return progress;
  } catch {
    return {};
  }
}

function loadSettings() {
  const fallback = { direction: "es-en", theme: "system", tag: "all", view: "study" };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    return {
      direction: raw.direction === "en-es" ? "en-es" : "es-en",
      theme: raw.theme === "light" || raw.theme === "dark" ? raw.theme : "system",
      tag: typeof raw.tag === "string" && raw.tag ? raw.tag : "all",
      view: raw.view === "words" ? "words" : "study",
    };
  } catch {
    return fallback;
  }
}

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(state.progress));
  } catch {
    // Private mode can refuse storage. The session still works.
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch {
    // Ignore quota and private-mode failures.
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) window.location.reload();
  });
  const register = () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).catch((error) => {
      console.error("Service worker registration failed", error);
    });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register);
}

function fold(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
