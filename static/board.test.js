// Browser-only tests for board.js (it needs a real page to draw on). Run via test.html.
import { Session, laneOf } from "./engine.js";
import { Board } from "./board.js";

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

export function runBoardTests() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const results = [
    run("board: 8 lanes are drawn and visible", () => {
      const board = new Board(el, "abcdefghijklmnopqrstuvwxyz", 6);
      check(board.lanes.length === 8 && el.querySelectorAll(".track").length === 8, "wrong lane count");
      board.lanes.forEach((lane, i) => {
        const style = getComputedStyle(lane);
        check(lane.offsetWidth > 0 && lane.offsetHeight > 0 && style.opacity === "1", `lane ${i} is not visible`);
      });
    }),

    run("board: shows the current target plus 6 rows ahead, each in its finger lane", () => {
      const s = new Session();
      const board = new Board(el, s.alphabet, 6);
      board.update(s, 0);
      check(el.querySelectorAll(".tile").length === 7, "expected 7 tiles");
      for (let i = 0; i <= 6; i++) {
        const tile = board.tiles.get(i);
        check(tile.textContent === s.target(i), `tile ${i} shows the wrong letter`);
        check(tile.parentElement === board.lanes[laneOf(s.target(i))], `tile ${i} is in the wrong lane`);
      }
    }),

    run("board: burst of 15 keys/s, NOW row always shows the correct target", () => {
      const s = new Session();
      const board = new Board(el, s.alphabet, 6);
      let now = 1000;
      board.update(s, now);
      for (let i = 0; i < 150; i++) {
        now += 1000 / 15; // one key every 66.7 ms
        const key = i % 7 === 0 ? (s.current === "a" ? "b" : "a") : s.current;
        s.press(key, now);
        board.update(s, now + 1); // one frame later
        const nowTile = board.nowTile;
        check(nowTile.textContent === s.current, `press ${i}: NOW shows ${nowTile.textContent}, target is ${s.current}`);
        check(nowTile.classList.contains("now"), `press ${i}: current tile not highlighted`);
        check(el.querySelectorAll(".tile.now").length === 1, `press ${i}: more than one highlighted tile`);
        check(nowTile.parentElement === board.lanes[laneOf(s.current)], `press ${i}: wrong lane`);
      }
    }),

    run("board: letters are displayed in uppercase", () => {
      const s = new Session();
      const board = new Board(el, s.alphabet, 6);
      board.update(s, 0);
      check(getComputedStyle(board.nowTile).textTransform === "uppercase", "tiles are not uppercase");
      check(getComputedStyle(el.querySelector(".label .keys")).textTransform === "uppercase", "lane keys are not uppercase");
    }),

    run("board: animation settles within 100 ms of a press", () => {
      const s = new Session();
      const board = new Board(el, s.alphabet, 6);
      board.update(s, 0);
      s.press(s.current, 0);
      for (let t = 16; t <= 100; t += 16) board.update(s, t);
      check(Math.abs(board.pos - 1) < 0.01, `pos is ${board.pos}`);
    }),
  ];
  el.remove();
  return results;
}
