// The play board: 8 finger lanes, falling target tiles, and hit / miss feedback.
import { LANES, laneOf } from "./engine.js";

export const ROW_H = 56; // pixels per row
const TAU_MS = 20; // animation catch-up speed: about 95% of the way in 60 ms
const FADE_PER_ROW = 0.08; // keeps 6 rows ahead readable (contrast 4.3:1 or better)

export class Board {
  constructor(el, alphabet, rowsAhead) {
    this.rowsAhead = rowsAhead;
    this.pos = 0; // animated position; chases the real position (number of presses)
    this.n = 0; // real position
    this.lastMs = null;
    this.tiles = new Map(); // target index -> tile element

    el.replaceChildren();
    el.style.setProperty("--rows", rowsAhead + 1);
    const tracks = div("tracks");
    const labels = div("labels");
    tracks.appendChild(div("now-band"));
    this.lanes = LANES.map((lane) => {
      const track = div(`track ${lane.finger} ${lane.hand}`);
      tracks.appendChild(track);
      const label = div(`label ${lane.finger} ${lane.hand}`);
      label.append(div("finger", lane.finger), div("keys", [...lane.keys].filter((k) => alphabet.includes(k)).join(" ")));
      labels.appendChild(label);
      return track;
    });
    el.append(tracks, labels);
  }

  // Called every animation frame. Shows the current target and the next rowsAhead targets.
  update(session, nowMs) {
    const n = session.events.length;
    const dt = this.lastMs === null ? 0 : nowMs - this.lastMs;
    this.lastMs = nowMs;
    this.n = n;
    this.pos += (n - this.pos) * (1 - Math.exp(-dt / TAU_MS));

    for (const [i, tile] of this.tiles) {
      if (i < n) {
        tile.remove();
        this.tiles.delete(i);
      }
    }
    for (let i = n; i <= n + this.rowsAhead; i++) {
      let tile = this.tiles.get(i);
      if (!tile) {
        const key = session.target(i);
        tile = div("tile", key);
        this.lanes[laneOf(key)].appendChild(tile);
        this.tiles.set(i, tile);
      }
      tile.classList.toggle("now", i === n);
      tile.style.opacity = Math.max(0.2, 1 - (i - n) * FADE_PER_ROW);
      tile.style.transform = `translateY(${-(i - this.pos) * ROW_H}px)`;
    }
  }

  get nowTile() {
    return this.tiles.get(this.n);
  }

  // Brief feedback for one key press: green ring if correct; red lane flash and the pressed key if wrong.
  feedback(event) {
    const lane = this.lanes[laneOf(event.target)];
    if (event.correct) {
      const ring = div("hit-ring");
      lane.appendChild(ring);
      fadeOut(ring, [{ transform: "scale(0.7)", opacity: 1 }, { transform: "scale(1.5)", opacity: 0 }], 300);
    } else {
      lane.animate([{ backgroundColor: "rgba(239, 68, 68, 0.35)", offset: 0 }], 250);
      const ghost = div("tile ghost", event.pressed);
      this.lanes[laneOf(event.pressed)].appendChild(ghost);
      fadeOut(ghost, [{ opacity: 1 }, { opacity: 0 }], 400);
    }
  }
}

function div(className, text) {
  const el = document.createElement("div");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// Play an animation on an element, then remove the element.
function fadeOut(el, keyframes, ms) {
  el.animate(keyframes, ms).finished.then(() => el.remove());
}
