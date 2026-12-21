// Browser-only tests for stream.js (the Keystream display). Run via test.html.
import { Session } from "./engine.js";
import { Stream } from "./stream.js";

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function run(name, fn) {
  try {
    fn();
    return { name, ok: true };
  } catch (err) {
    return { name, ok: false, error: err.message };
  }
}

const wrongKey = (s) => (s.current === "a" ? "b" : "a");

export function runStreamTests() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const results = [
    run("stream: shows the current letter plus 8 ahead, in order from left to right", () => {
      const s = new Session();
      const stream = new Stream(el, s.alphabet, 8);
      stream.update(s, 0);
      check(el.querySelectorAll(".letter").length === 9, "expected 9 letters");
      for (let i = 0; i <= 8; i++) check(stream.tiles.get(i).textContent === s.target(i), `letter ${i} wrong`);
      for (let i = 1; i <= 8; i++) check(stream.x(i) > stream.x(i - 1), `letter ${i} not right of letter ${i - 1}`);
      check(stream.x(0) === 0, "current letter not centered");
    }),

    run("stream: burst of 15 keys/s, the highlighted letter is always the current target", () => {
      const s = new Session();
      const stream = new Stream(el, s.alphabet, 8);
      let now = 1000;
      stream.update(s, now);
      for (let i = 0; i < 150; i++) {
        now += 1000 / 15;
        s.press(i % 7 === 0 ? wrongKey(s) : s.current, now);
        stream.update(s, now + 1);
        check(stream.nowTile.textContent === s.current, `press ${i}: shows ${stream.nowTile.textContent}, target ${s.current}`);
        check(el.querySelectorAll(".letter.now").length === 1, `press ${i}: not exactly one highlighted letter`);
      }
    }),

    run("stream: typed letters turn green, or red with the pressed key; at most 10 stay visible", () => {
      const s = new Session();
      const stream = new Stream(el, s.alphabet, 8);
      stream.update(s, 0);
      const target0 = s.current;
      s.press(target0, 100);
      const wrong = wrongKey(s);
      s.press(wrong, 200);
      stream.update(s, 300);
      check(stream.tiles.get(0).classList.contains("ok"), "correct letter not green");
      const bad = stream.tiles.get(1);
      check(bad.classList.contains("bad") && bad.querySelector(".pressed").textContent === wrong, "wrong letter not red with pressed key");
      for (let i = 0; i < 30; i++) s.press(s.current, 400 + i);
      stream.update(s, 1000);
      check(el.querySelectorAll(".letter.typed").length === 10, "expected 10 typed letters visible");
    }),

    run("stream: letters are displayed in uppercase", () => {
      const s = new Session();
      const stream = new Stream(el, s.alphabet, 8);
      stream.update(s, 0);
      check(getComputedStyle(stream.nowTile).textTransform === "uppercase", "letters are not uppercase");
    }),

    run("stream: animation settles within 100 ms of a press", () => {
      const s = new Session();
      const stream = new Stream(el, s.alphabet, 8);
      stream.update(s, 0);
      s.press(s.current, 0);
      for (let t = 16; t <= 100; t += 16) stream.update(s, t);
      check(Math.abs(stream.pos - 1) < 0.01, `pos is ${stream.pos}`);
    }),
  ];
  el.remove();
  return results;
}
