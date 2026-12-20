// Tests for engine.js. Run by opening test.html in the browser (or with Node: node static/engine.test.js).
import { ALPHABETS, LANES, laneOf, randomIndex, bitRate, Session, errorsByLane } from "./engine.js";

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function near(a, b, tol = 1e-9) {
  return Math.abs(a - b) <= tol;
}

// A letter that is not the session's current target.
function wrongKey(session) {
  return session.current === "a" ? "b" : "a";
}

// --- bit rate formula ---

test("bitRate: worked example 262 correct, 8 wrong, 60 s, N=26", () => {
  const b = bitRate(26, 262, 8, 60);
  check(near(b, (Math.log2(25) * 254) / 60), `got ${b}`);
  check(near(b, 19.659, 1e-3), `got ${b}`);
});

test("bitRate: N=3 gives 1 bit per net correct selection", () => {
  check(near(bitRate(3, 10, 0, 10), 1), "expected 1 bps");
});

test("bitRate: more wrong than correct gives 0", () => {
  check(bitRate(26, 5, 9, 60) === 0, "expected 0");
});

test("bitRate: t = 0 gives 0", () => {
  check(bitRate(26, 1, 0, 0) === 0, "expected 0");
});

// --- randomness ---

test("randomIndex: always in range for several n", () => {
  for (const n of [3, 8, 10, 26, 36]) {
    for (let i = 0; i < 10000; i++) {
      const r = randomIndex(n);
      check(Number.isInteger(r) && r >= 0 && r < n, `n=${n} got ${r}`);
    }
  }
});

test("randomIndex: uniform over 26 letters (chi-square, 260,000 draws)", () => {
  const n = 26;
  const draws = 260000;
  const counts = new Array(n).fill(0);
  for (let i = 0; i < draws; i++) counts[randomIndex(n)]++;
  const expected = draws / n;
  const chi2 = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
  // 25 degrees of freedom; 52.62 is the p = 0.001 critical value.
  // A fair generator fails this about 1 time in 1000.
  check(chi2 < 52.62, `chi-square ${chi2.toFixed(2)} >= 52.62`);
});

// --- finger lanes ---

test("lanes: every letter a-z is in exactly one lane", () => {
  for (const ch of ALPHABETS.letters) {
    const owners = LANES.filter((lane) => lane.keys.includes(ch)).length;
    check(owners === 1, `${ch} is in ${owners} lanes`);
  }
});

test("lanes: every key of every alphabet has a lane", () => {
  for (const [name, alphabet] of Object.entries(ALPHABETS)) {
    for (const ch of alphabet) check(laneOf(ch) !== undefined, `${name}: ${ch} has no lane`);
  }
});

test("lanes: spot checks", () => {
  check(laneOf("a") === 0 && laneOf("g") === 3 && laneOf("j") === 4 && laneOf("p") === 7, "wrong lane");
});

// --- session ---

test("session: correct press counts as correct and advances", () => {
  const s = new Session();
  const first = s.current;
  const e = s.press(first, 1000);
  check(e.correct && s.sc === 1 && s.si === 0, "not counted as correct");
  check(s.events.length === 1 && s.targets[0] === first, "did not advance");
});

test("session: wrong press counts as wrong and still advances", () => {
  const s = new Session();
  const e = s.press(wrongKey(s), 1000);
  check(!e.correct && s.sc === 0 && s.si === 1, "not counted as wrong");
  check(s.events.length === 1, "did not advance");
});

test("session: upper case and lower case both count as correct", () => {
  const s = new Session();
  const upper = s.press(s.current.toUpperCase(), 1000);
  const lower = s.press(s.current.toLowerCase(), 1100);
  check(upper.correct && lower.correct && s.sc === 2, "a case was not accepted");
  check(upper.pressed === upper.target, "pressed key not stored in lower case");
});

test("session: wrong letter in upper case is still wrong", () => {
  const s = new Session();
  check(!s.press(wrongKey(s).toUpperCase(), 1000).correct, "wrong upper-case key counted as correct");
});

test("session: auto-repeat is ignored", () => {
  const s = new Session();
  check(s.press(s.current, 1000, true) === null && s.events.length === 0, "repeat was counted");
});

test("session: keys outside the alphabet are ignored", () => {
  const s = new Session();
  for (const key of ["Shift", " ", "1", "Enter", "Backspace", ";"]) {
    check(s.press(key, 1000) === null, `${key} was counted`);
  }
  check(s.events.length === 0 && s.startMs === null, "clock started on ignored key");
});

test("session: clock starts on the first counted key press", () => {
  const s = new Session();
  check(s.elapsedS(5000) === 0, "clock running before first press");
  s.press(s.current, 5000);
  check(s.events[0].t_ms === 0, "first event not at 0 ms");
  check(near(s.elapsedS(7500), 2.5), "elapsed wrong");
});

test("session: elapsed is never negative (frame time slightly before key time)", () => {
  const s = new Session();
  s.press(s.current, 5000);
  check(s.elapsedS(4990) === 0, "negative elapsed");
});

test("session: presses at or after 60.0 s are ignored; elapsed stops at 60", () => {
  const s = new Session();
  s.press(s.current, 0);
  check(s.press(s.current, 59999) !== null, "press before 60 s rejected");
  check(s.press(s.current, 60000) === null, "press at 60 s accepted");
  check(s.press(s.current, 61000) === null, "press after 60 s accepted");
  check(s.isOver(60000) && s.elapsedS(90000) === 60, "end not handled");
});

test("session: targets come from the alphabet and are fixed once drawn", () => {
  const s = new Session(ALPHABETS.home);
  for (let i = 0; i < 200; i++) check(ALPHABETS.home.includes(s.target(i)), "target outside alphabet");
  const t5 = s.target(5);
  check(s.target(5) === t5, "target changed");
});

test("session: home-row alphabet accepts ';'", () => {
  const s = new Session(ALPHABETS.home);
  while (s.current !== ";") s.press(s.current, 1000);
  check(s.press(";", 1000).correct, "';' not accepted");
});

test("session: log summary matches a recount of its events", () => {
  const s = new Session();
  let now = 0;
  for (let i = 0; i < 300; i++) {
    now += 150;
    s.press(i % 10 === 0 ? wrongKey(s) : s.current, now);
  }
  const log = s.log(now);
  const sc = log.events.filter((e) => e.correct).length;
  const si = log.events.length - sc;
  check(log.summary.sc === sc && log.summary.si === si, "counts do not match events");
  check(near(log.summary.b, bitRate(26, sc, si, log.summary.t)), "b does not match");
  check(log.summary.n === 26, "n wrong");
});

// --- errors by finger ---

test("errorsByLane: counts wrong presses under the finger that should have typed the target", () => {
  const events = [
    { target: "a", pressed: "s", correct: false }, // left pinky
    { target: "q", pressed: "w", correct: false }, // left pinky
    { target: "j", pressed: "h", correct: false }, // right index
    { target: "k", pressed: "k", correct: true }, // correct: not counted
  ];
  const counts = errorsByLane(events);
  check(counts.length === 8, "expected 8 lanes");
  check(counts[0] === 2 && counts[4] === 1, `got ${counts}`);
  check(counts.reduce((a, b) => a + b, 0) === 3, "total should equal wrong presses");
});

export function runTests() {
  return tests.map(({ name, fn }) => {
    try {
      fn();
      return { name, ok: true };
    } catch (err) {
      return { name, ok: false, error: err.message };
    }
  });
}

// When run with Node, print results and set the exit code.
if (typeof window === "undefined") {
  const results = runTests();
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : "  -- " + r.error}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
