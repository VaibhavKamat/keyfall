// Wires the screens together: home -> (practice settings) -> play -> results, plus history.
import { ALPHABETS, LANES, Session, errorsByLane, downloadJSON } from "./engine.js";
import { Board } from "./board.js";

// The scored run is always the same, so every player is measured the same way.
const SCORED = { alphabet: "letters", rowsAhead: 6, durationS: 60 };
const SLOW_DOWN_BELOW = 0.9; // accuracy that triggers the warning
const SLOW_DOWN_MIN_PRESSES = 10; // no warning from the first one or two presses
const MAX_ZOOM = 1.6; // largest scale-up of the play screen on big monitors

const $ = (id) => document.getElementById(id);

let settings = null; // { mode, alphabet, rowsAhead, durationS } of the current run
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

function practiceSettings() {
  return {
    mode: "practice",
    alphabet: $("alphabet").value,
    rowsAhead: Number($("rows").value),
    durationS: Number($("duration").value),
  };
}

function startRun(runSettings) {
  settings = runSettings;
  session = new Session(ALPHABETS[settings.alphabet], settings.durationS);
  board = new Board($("board"), session.alphabet, settings.rowsAhead);
  $("mode").textContent = settings.mode === "scored" ? "SCORED RUN" : "PRACTICE";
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
      alphabet: settings.alphabet,
      rows_ahead: settings.rowsAhead,
      duration_s: settings.durationS,
    },
    ...session.log(nowMs),
  };
  const { n, sc, si, t, b } = finalLog.summary;
  const total = sc + si;
  $("done-title").textContent = settings.mode === "scored" ? "SCORED RUN - FINAL BIT RATE" : "PRACTICE - BIT RATE";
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
      heading("LEADERBOARD (best scored run per player)"),
      table(
        ["Player", "Bit rate", "Keys/sec", "Accuracy", "Date"],
        leaders.map((r) => [r.player, `${r.b.toFixed(1)} bps`, r.keys_per_s.toFixed(2), pct(r.accuracy), when(r.created_at)]),
      ),
      heading("RECENT RUNS"),
      table(
        ["Player", "Mode", "Alphabet", "Rows", "Bit rate", "Keys/sec", "Accuracy", "Date"],
        runs.map((r) => [
          r.player, r.mode, ALPHABET_NAMES[r.alphabet], r.rows_ahead,
          `${r.b.toFixed(1)} bps`, r.keys_per_s.toFixed(2), pct(r.accuracy), when(r.created_at),
        ]),
      ),
      heading("AVERAGES PER SETTING"),
      table(
        ["Alphabet", "Rows", "Runs", "Bit rate", "Keys/sec", "Accuracy"],
        stats.map((r) => [
          ALPHABET_NAMES[r.alphabet], r.rows_ahead, r.runs, `${r.b.toFixed(1)} bps`, r.keys_per_s.toFixed(2), pct(r.accuracy),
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
    if (key === "p") show("setup");
    if (key === "s") startRun({ mode: "scored", ...SCORED });
    if (key === "h") showHistory();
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

$("legend").replaceChildren(
  ...LANES.map((lane) => chip(lane, [...lane.keys].filter((k) => ALPHABETS.letters.includes(k)).join(""))),
);
$("player").value = localStorage.getItem("keyfall-player") || "";
$("player").addEventListener("input", () => localStorage.setItem("keyfall-player", $("player").value));
$("go-practice").addEventListener("click", () => show("setup"));
$("go-history").addEventListener("click", showHistory);
$("history-home").addEventListener("click", goHome);
$("go-scored").addEventListener("click", () => startRun({ mode: "scored", ...SCORED }));
$("setup-back").addEventListener("click", goHome);
$("start-practice").addEventListener("click", () => startRun(practiceSettings()));
$("again").addEventListener("click", () => startRun(settings));
$("done-home").addEventListener("click", goHome);
$("download").addEventListener("click", () => {
  downloadJSON(finalLog, `keyfall-${finalLog.settings.mode}-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`);
});
