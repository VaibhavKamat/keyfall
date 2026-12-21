// Keystream core engine: alphabets, finger lanes, random targets, scoring, keystroke log.
// No screen drawing here; board.js and game.js use these exports.

export const ALPHABETS = {
  letters: "abcdefghijklmnopqrstuvwxyz",
  home: "asdfjkl;",
  digits: "0123456789",
  lettersDigits: "abcdefghijklmnopqrstuvwxyz0123456789",
};

// One lane per finger, left pinky to right pinky (standard QWERTY touch typing).
export const LANES = [
  { hand: "left", finger: "pinky", keys: "qaz1" },
  { hand: "left", finger: "ring", keys: "wsx2" },
  { hand: "left", finger: "middle", keys: "edc3" },
  { hand: "left", finger: "index", keys: "rtfgvb45" },
  { hand: "right", finger: "index", keys: "yuhjnm67" },
  { hand: "right", finger: "middle", keys: "ik8" },
  { hand: "right", finger: "ring", keys: "ol9" },
  { hand: "right", finger: "pinky", keys: "p0;" },
];

const LANE_OF = {};
LANES.forEach((lane, i) => {
  for (const key of lane.keys) LANE_OF[key] = i;
});

export function laneOf(key) {
  return LANE_OF[key];
}

// Uniform random integer in 0..n-1. Rejection sampling removes modulo bias.
export function randomIndex(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % n;
}

// B = log2(N - 1) x max(Sc - Si, 0) / t
export function bitRate(n, sc, si, t) {
  if (t <= 0) return 0;
  return (Math.log2(n - 1) * Math.max(sc - si, 0)) / t;
}

// One run of the game. Times are milliseconds from performance.now().
export class Session {
  constructor(alphabet = ALPHABETS.letters, durationS = 60) {
    this.alphabet = alphabet;
    this.durationS = durationS;
    this.targets = [];
    this.events = [];
    this.sc = 0;
    this.si = 0;
    this.startMs = null;
  }

  // Target at position i; new targets are drawn on demand, each independently.
  target(i) {
    while (this.targets.length <= i) {
      this.targets.push(this.alphabet[randomIndex(this.alphabet.length)]);
    }
    return this.targets[i];
  }

  get current() {
    return this.target(this.events.length);
  }

  elapsedS(nowMs) {
    if (this.startMs === null) return 0;
    return Math.min(Math.max((nowMs - this.startMs) / 1000, 0), this.durationS);
  }

  isOver(nowMs) {
    return this.elapsedS(nowMs) >= this.durationS;
  }

  // Handle one keydown. Returns the recorded event, or null if the key does not count.
  press(key, nowMs, repeat = false) {
    if (repeat) return null;
    const pressed = key.toLowerCase();
    if (pressed.length !== 1 || !this.alphabet.includes(pressed)) return null;
    if (this.isOver(nowMs)) return null;
    if (this.startMs === null) this.startMs = nowMs;

    const target = this.current;
    const event = { t_ms: nowMs - this.startMs, target, pressed, correct: pressed === target };
    this.events.push(event);
    if (event.correct) this.sc++;
    else this.si++;
    return event;
  }

  bitRate(nowMs) {
    return bitRate(this.alphabet.length, this.sc, this.si, this.elapsedS(nowMs));
  }

  log(nowMs) {
    const t = this.elapsedS(nowMs);
    return {
      summary: { n: this.alphabet.length, sc: this.sc, si: this.si, t, b: this.bitRate(nowMs) },
      events: this.events,
    };
  }
}

// Wrong presses per lane (the finger that should have typed the target), as an array of 8 counts.
export function errorsByLane(events) {
  const counts = new Array(LANES.length).fill(0);
  for (const e of events) if (!e.correct) counts[laneOf(e.target)]++;
  return counts;
}

// Save any object as a downloaded JSON file.
export function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
