// Keystream display: one horizontal line of letters. Same interface as Board in board.js.
export const LETTER_W = 46; // pixels between neighbouring letters
const GROUP_GAP = 24; // extra space every 5 letters, for easier reading
const NOW_GAP = 30; // extra space on each side of the current letter
const TYPED_SHOWN = 10; // typed letters kept visible on the left
const TAU_MS = 20; // animation catch-up speed: about 95% of the way in 60 ms
const FADE_PER_STEP = 0.08; // each letter further away is 8% more transparent

export class Stream {
  constructor(el, alphabet, rowsAhead) {
    this.rowsAhead = rowsAhead; // letters shown ahead of the current one
    this.pos = 0; // animated position; chases the real position (number of presses)
    this.n = 0; // real position
    this.lastMs = null;
    this.tiles = new Map(); // target index -> letter element

    el.replaceChildren();
    this.line = document.createElement("div");
    this.line.className = "stream";
    el.appendChild(this.line);
  }

  // Horizontal centre of letter i, in pixels from the centre of the line.
  x(i) {
    const d = i - this.pos;
    return d * LETTER_W + (Math.floor(i / 5) - this.pos / 5) * GROUP_GAP + Math.max(-1, Math.min(1, d)) * NOW_GAP;
  }

  // Called every animation frame.
  update(session, nowMs) {
    const n = session.events.length;
    const dt = this.lastMs === null ? 0 : nowMs - this.lastMs;
    this.lastMs = nowMs;
    this.n = n;
    this.pos += (n - this.pos) * (1 - Math.exp(-dt / TAU_MS));

    for (const [i, tile] of this.tiles) {
      if (i < n - TYPED_SHOWN) {
        tile.remove();
        this.tiles.delete(i);
      }
    }
    for (let i = Math.max(0, n - TYPED_SHOWN); i <= n + this.rowsAhead; i++) {
      let tile = this.tiles.get(i);
      if (!tile) {
        tile = document.createElement("div");
        tile.className = "letter";
        tile.textContent = session.target(i);
        this.line.appendChild(tile);
        this.tiles.set(i, tile);
      }
      if (i < n && !tile.classList.contains("typed")) {
        // Typed: green if correct; red with the pressed key underneath if wrong.
        const event = session.events[i];
        tile.classList.add("typed", event.correct ? "ok" : "bad");
        if (!event.correct) {
          const pressed = document.createElement("div");
          pressed.className = "pressed";
          pressed.textContent = event.pressed;
          tile.appendChild(pressed);
        }
        tile.animate([{ scale: 1.25 }, { scale: 1 }], 150); // short pop on the letter just typed
      }
      tile.classList.toggle("now", i === n);
      tile.style.opacity = Math.max(0.2, 1 - Math.abs(i - n) * FADE_PER_STEP);
      tile.style.transform = `translateX(${this.x(i)}px)`;
    }
  }

  get nowTile() {
    return this.tiles.get(this.n);
  }

  // Nothing extra to do: update() colors the typed letter and pops it on the next frame.
  feedback() {}
}
