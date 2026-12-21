// Wires the screens together: home -> (practice settings) -> play -> results, plus history.
import { ALPHABETS, LANES, Session, errorsByLane, downloadJSON } from "./engine.js";
import { Board } from "./board.js";
import { Stream } from "./stream.js";

// The two displays. Both use the same rules and scoring; only the drawing differs.
// scoredAhead: letters shown ahead of the current one in a scored run.
const VIEWS = {
  keyfall: {
    name: "Keyfall",
    Display: Board,
    scoredAhead: 6,
    rules: "Every letter falls in the lane of the finger that types it.<br>Type the letter in the bottom row. Read upward. Don't stop.",
  },
  keystream: {
    name: "Keystream",
    Display: Stream,
    scoredAhead: 8,
    rules: "Type the letter in the yellow box. The line moves on with every key.<br>Read ahead to the right. Don't stop.",
  },
};

// The scored run is the same for every player with the same display and alphabet choice.
const SCORED = { mode: "scored", durationS: 60 };
const SLOW_DOWN_BELOW = 0.9; // accuracy that triggers the warning
const SLOW_DOWN_MIN_PRESSES = 10; // no warning from the first one or two presses
const MAX_ZOOM = 1.6; // largest scale-up of the play screen on big monitors

const $ = (id) => document.getElementById(id);

let view = "keyfall"; // display chosen on the home screen
let digits = false; // scored run with letters + digits instead of letters only
let settings = null; // { mode, view, alphabet, rowsAhead, durationS } of the current run
let session = null;
let board = null;
let frame = 0;
let lastHudMs = 0;
let finalLog = null;
let saveToken = 0; // identifies the latest save, so a slow reply for an older run is ignored

const ALPHABET_NAMES = { letters: "26 letters", home: "8 home-row keys", digits: "Digits", lettersDigits: "Letters + digits" };

function show(screen) {
  for (const id of ["home", "history", "setup", "play", "done"]) $(id).hidden = id !== screen;
}

// Choose the display: updates the radio buttons, rules text and legend, and remembers the choice.
function setView(name) {
  view = name;
  localStorage.setItem("keyfall-view", name);
  for (const radio of document.querySelectorAll('input[name="view"]')) radio.checked = radio.value === name;
  $("rules").innerHTML = VIEWS[name].rules;
  $("legend").hidden = name !== "keyfall";
}

// Include digits in the scored run or not: updates the checkbox, bits per key and legend, and remembers the choice.
function setDigits(on) {
  digits = on;
  localStorage.setItem("keyfall-digits", on ? "1" : "0");
  $("digits").checked = on;
  const alphabet = ALPHABETS[scoredAlphabet()];
  $("bits").textContent = Math.log2(alphabet.length - 1).toFixed(2);
  $("legend").replaceChildren(...LANES.map((lane) => chip(lane, [...lane.keys].filter((k) => alphabet.includes(k)).join(""))));
}

function scoredAlphabet() {
  return digits ? "lettersDigits" : "letters";
}

function scoredSettings() {
  return { ...SCORED, view, alphabet: scoredAlphabet(), rowsAhead: VIEWS[view].scoredAhead };
}

function showSetup() {
  $("setup-title").textContent = `Practice - ${VIEWS[view].name}`;
  show("setup");
}

function practiceSettings() {
  return {
    mode: "practice",
    view,
    alphabet: $("alphabet").value,
    rowsAhead: Number($("rows").value),
    durationS: Number($("duration").value),
  };
}

function startRun(runSettings) {
  settings = runSettings;
  session = new Session(ALPHABETS[settings.alphabet], settings.durationS);
  board = new VIEWS[settings.view].Display($("board"), session.alphabet, settings.rowsAhead);
  $("mode").textContent = `${settings.mode === "scored" ? "SCORED RUN" : "PRACTICE"} - ${VIEWS[settings.view].name.toUpperCase()}`;
  $("play-hint").textContent =
    settings.mode === "scored"
      ? "Clock starts on your first key. Esc cancels."
      : "Clock starts on your first key. Esc stops the run.";
  $("slow-down").hidden = true;
  show("play");
  fitPlay();
  lastHudMs = 0;
  updateHud(performance.now());
  frame = requestAnimationFrame(tick);
}

// Scale the play screen to fill the window: smaller on a small laptop, larger on a big monitor.
// CSS zoom scales the layout itself, so text and borders stay sharp.
function fitPlay() {
  const play = $("play");
  play.style.zoom = 1;
  const scale = Math.min(MAX_ZOOM, (innerHeight - 24) / play.offsetHeight, (innerWidth - 24) / play.offsetWidth);
  play.style.zoom = scale;
}

// Runs once per screen refresh while playing.
function tick(nowMs) {
  if (session.isOver(nowMs)) return finish(nowMs);
  board.update(session, nowMs);
  if (nowMs - lastHudMs >= 100) {
    updateHud(nowMs);
    lastHudMs = nowMs;
  }
  frame = requestAnimationFrame(tick);
}

function updateHud(nowMs) {
  const t = session.elapsedS(nowMs);
  const total = session.sc + session.si;
  const accuracy = total ? session.sc / total : 1;
  $("time").textContent = t.toFixed(1);
  $("bps").textContent = t < 1 ? "--" : session.bitRate(nowMs).toFixed(1);
  $("acc").textContent = total ? `${Math.round(100 * accuracy)}%` : "--";
  $("sc").textContent = session.sc;
  $("si").textContent = session.si;
  $("slow-down").hidden = !(total >= SLOW_DOWN_MIN_PRESSES && accuracy < SLOW_DOWN_BELOW);
  $("play-hint").hidden = !$("slow-down").hidden;
}

function finish(nowMs) {
  cancelAnimationFrame(frame);
  finalLog = {
    settings: {
      mode: settings.mode,
      view: settings.view,
      alphabet: settings.alphabet,
      rows_ahead: settings.rowsAhead,
      duration_s: settings.durationS,
    },
    ...session.log(nowMs),
  };
  const { n, sc, si, t, b } = finalLog.summary;
  const total = sc + si;
  const viewName = VIEWS[settings.view].name.toUpperCase();
  $("done-title").textContent =
    settings.mode === "scored" ? `SCORED RUN - ${viewName} - FINAL BIT RATE` : `PRACTICE - ${viewName} - BIT RATE`;
  $("final-b").textContent = `${b.toFixed(1)} bps`;
  $("final-detail").textContent =
    `N = ${n}   Correct (Sc) = ${sc}   Wrong (Si) = ${si}   t = ${t.toFixed(1)} s   ` +
    `Keys/sec ${t ? (total / t).toFixed(2) : "0.00"}   Accuracy ${total ? ((100 * sc) / total).toFixed(1) : "0.0"}%`;
  $("final-formula").textContent = `B = log2(${n - 1}) x max(${sc} - ${si}, 0) / ${t.toFixed(1)} = ${b.toFixed(2)} bps`;
  const errors = errorsByLane(finalLog.events);
  $("finger-errors").replaceChildren(...LANES.map((lane, i) => chip(lane, String(errors[i]), errors[i] > 0, lane.finger)));
  show("done");
  saveRun(finalLog);
}

function playerName() {
  return $("player").value.trim() || "player";
}

// Send the finished run to the backend. The game works without it; only saving stops.
async function saveRun(log) {
  const token = ++saveToken;
  const status = (text) => {
    if (token === saveToken) $("save-status").textContent = text;
  };
  status("Saving...");
  try {
    const res = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ player: playerName(), ...log }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const saved = await res.json();
    status(
      saved.match
        ? `Saved. Server check: score confirmed (${saved.b.toFixed(2)} bps).`
        : `Saved. Server check: score MISMATCH (server computed ${saved.b.toFixed(2)} bps).`,
    );
  } catch {
    status("Not saved: server not reachable.");
  }
}

async function showHistory() {
  show("history");
  $("history-body").textContent = "Loading...";
  try {
    const get = async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    };
    const [leaders, runs, stats] = await Promise.all([get("/api/leaderboard"), get("/api/runs"), get("/api/stats")]);
    const pct = (x) => `${(100 * x).toFixed(1)}%`;
    $("history-body").replaceChildren(
      heading("LEADERBOARD (best scored run per player, display and alphabet)"),
      table(
        ["Player", "Display", "Alphabet", "Bit rate", "Keys/sec", "Accuracy", "Date"],
        leaders.map((r) => [
          r.player, VIEWS[r.view].name, ALPHABET_NAMES[r.alphabet], `${r.b.toFixed(1)} bps`, r.keys_per_s.toFixed(2), pct(r.accuracy),
          when(r.created_at),
        ]),
      ),
      heading("RECENT RUNS"),
      table(
        ["Player", "Mode", "Display", "Alphabet", "Ahead", "Bit rate", "Keys/sec", "Accuracy", "Date"],
        runs.map((r) => [
          r.player, r.mode, VIEWS[r.view].name, ALPHABET_NAMES[r.alphabet], r.rows_ahead,
          `${r.b.toFixed(1)} bps`, r.keys_per_s.toFixed(2), pct(r.accuracy), when(r.created_at),
        ]),
      ),
      heading("AVERAGES PER SETTING"),
      table(
        ["Display", "Alphabet", "Ahead", "Runs", "Bit rate", "Keys/sec", "Accuracy"],
        stats.map((r) => [
          VIEWS[r.view].name, ALPHABET_NAMES[r.alphabet], r.rows_ahead, r.runs, `${r.b.toFixed(1)} bps`, r.keys_per_s.toFixed(2), pct(r.accuracy),
        ]),
      ),
    );
  } catch {
    $("history-body").textContent = "History unavailable: server not reachable.";
  }
}

function heading(text) {
  const h = document.createElement("h3");
  h.textContent = text;
  return h;
}

// Build a <table> from a list of column names and a list of rows (each a list of cell values).
function table(columns, rows) {
  if (!rows.length) {
    const p = document.createElement("p");
    p.className = "muted small";
    p.textContent = "No runs yet.";
    return p;
  }
  const el = document.createElement("table");
  const head = el.createTHead().insertRow();
  for (const c of columns) head.appendChild(document.createElement("th")).textContent = c;
  const body = el.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const cell of row) tr.insertCell().textContent = cell;
  }
  return el;
}

// Saved times are UTC text such as "2026-12-20T19:21:23+00:00"; show them in local time.
function when(iso) {
  return new Date(iso).toLocaleString();
}

// A small box in a finger's color: used for the home-screen legend and the errors-by-finger row.
// caption (optional) is a small line of text under the main text.
function chip(lane, text, highlight = false, caption = "") {
  const el = document.createElement("div");
  el.className = `chip ${lane.finger} ${lane.hand}${highlight ? " highlight" : ""}`;
  el.textContent = text;
  if (caption) {
    const small = document.createElement("div");
    small.className = "caption";
    small.textContent = caption;
    el.appendChild(small);
  }
  return el;
}

function goHome() {
  cancelAnimationFrame(frame);
  show("home");
}

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "BUTTON" && e.key === "Enter") return; // let the button handle it
  const key = e.key.toLowerCase();

  if (!$("play").hidden) {
    if (e.key === "Escape") return settings.mode === "scored" ? goHome() : finish(performance.now());
    const event = session.press(e.key, e.timeStamp, e.repeat);
    if (event) {
      e.preventDefault();
      board.feedback(event);
    }
  } else if (!$("home").hidden) {
    if (e.target.id === "player") {
      if (e.key === "Enter") $("player").blur(); // finish typing the name; shortcuts work again
      return; // letters typed into the name box are not shortcuts
    }
    if (key === "p") showSetup();
    if (key === "s") startRun(scoredSettings());
    if (key === "h") showHistory();
    if (key === "v") setView(view === "keyfall" ? "keystream" : "keyfall");
    if (key === "d") setDigits(!digits);
  } else if (!$("history").hidden) {
    if (e.key === "Escape") goHome();
  } else if (!$("setup").hidden) {
    if (e.key === "Enter") startRun(practiceSettings());
    if (e.key === "Escape") goHome();
  } else if (!$("done").hidden) {
    if (e.key === "Enter") startRun(settings);
    if (e.key === "Escape") goHome();
  }
});

window.addEventListener("resize", () => {
  if (!$("play").hidden) fitPlay();
});

$("player").value = localStorage.getItem("keyfall-player") || "";
$("player").addEventListener("input", () => localStorage.setItem("keyfall-player", $("player").value));
for (const radio of document.querySelectorAll('input[name="view"]')) {
  radio.addEventListener("change", () => setView(radio.value));
}
setView(localStorage.getItem("keyfall-view") === "keyfall" ? "keyfall" : "keystream");
$("digits").addEventListener("change", () => setDigits($("digits").checked));
setDigits(localStorage.getItem("keyfall-digits") === "1");
$("go-practice").addEventListener("click", showSetup);
$("go-history").addEventListener("click", showHistory);
$("history-home").addEventListener("click", goHome);
$("go-scored").addEventListener("click", () => startRun(scoredSettings()));
$("setup-back").addEventListener("click", goHome);
$("start-practice").addEventListener("click", () => startRun(practiceSettings()));
$("again").addEventListener("click", () => startRun(settings));
$("done-home").addEventListener("click", goHome);
$("download").addEventListener("click", () => {
  downloadJSON(finalLog, `keystream-${finalLog.settings.mode}-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`);
});
