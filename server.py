"""Keystream backend: serves the game from static/ and saves runs to SQLite."""

import math
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator

ROOT = Path(__file__).parent
DB_PATH = ROOT / "keyfall.db"

# Must match ALPHABETS in static/engine.js.
ALPHABETS = {
    "letters": "abcdefghijklmnopqrstuvwxyz",
    "home": "asdfjkl;",
    "digits": "0123456789",
    "lettersDigits": "abcdefghijklmnopqrstuvwxyz0123456789",
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    player TEXT NOT NULL,
    mode TEXT NOT NULL,
    view TEXT NOT NULL DEFAULT 'keyfall',
    alphabet TEXT NOT NULL,
    rows_ahead INTEGER NOT NULL,
    duration_s REAL NOT NULL,
    n INTEGER NOT NULL,
    sc INTEGER NOT NULL,
    si INTEGER NOT NULL,
    t REAL NOT NULL,
    b REAL NOT NULL,
    keys_per_s REAL NOT NULL,
    accuracy REAL NOT NULL,
    score_match INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    run_id INTEGER NOT NULL REFERENCES runs(id),
    t_ms REAL NOT NULL,
    target TEXT NOT NULL,
    pressed TEXT NOT NULL,
    correct INTEGER NOT NULL
);
"""


# ---------- request data (the JSON the browser sends) ----------


class Settings(BaseModel):
    mode: Literal["practice", "scored"]
    view: Literal["keyfall", "keystream"] = "keyfall"  # which display was used
    alphabet: Literal["letters", "home", "digits", "lettersDigits"]
    rows_ahead: int = Field(ge=0, le=10)
    duration_s: float = Field(gt=0, le=300)


class Summary(BaseModel):
    n: int
    sc: int
    si: int
    t: float
    b: float


class Event(BaseModel):
    t_ms: float
    target: str = Field(min_length=1, max_length=1)
    pressed: str = Field(min_length=1, max_length=1)
    correct: bool


class RunIn(BaseModel):
    player: str = Field(min_length=1, max_length=40)
    settings: Settings
    summary: Summary
    events: list[Event]

    @model_validator(mode="after")
    def check_time(self):
        if not 0 <= self.summary.t <= self.settings.duration_s:
            raise ValueError("summary.t must be between 0 and settings.duration_s")
        return self


# ---------- database ----------


@contextmanager
def connect():
    """Open the database, commit if the block succeeds (roll back if not), and always close."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # rows behave like dicts: row["player"]
    try:
        with conn:
            yield conn
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    with connect() as conn:
        conn.executescript(SCHEMA)
        # Databases created before the Keystream display have no "view" column: add it.
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(runs)")}
        if "view" not in columns:
            conn.execute("ALTER TABLE runs ADD COLUMN view TEXT NOT NULL DEFAULT 'keyfall'")
    yield


app = FastAPI(title="Keystream", lifespan=lifespan)


def bit_rate(n: int, sc: int, si: int, t: float) -> float:
    """B = log2(N - 1) x max(Sc - Si, 0) / t"""
    if t <= 0:
        return 0.0
    return math.log2(n - 1) * max(sc - si, 0) / t


# ---------- API ----------


@app.post("/api/runs")
def save_run(run: RunIn):
    """Store a finished run. The score is recomputed here from the events, not taken from the browser."""
    n = len(ALPHABETS[run.settings.alphabet])
    sc = sum(1 for e in run.events if e.pressed == e.target)
    si = len(run.events) - sc
    t = run.summary.t
    b = bit_rate(n, sc, si, t)
    match = run.summary.n == n and run.summary.sc == sc and run.summary.si == si and abs(run.summary.b - b) < 1e-6
    total = sc + si

    with connect() as conn:
        cur = conn.execute(
            """INSERT INTO runs (created_at, player, mode, view, alphabet, rows_ahead, duration_s,
                                 n, sc, si, t, b, keys_per_s, accuracy, score_match)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                datetime.now(timezone.utc).isoformat(timespec="seconds"),
                run.player,
                run.settings.mode,
                run.settings.view,
                run.settings.alphabet,
                run.settings.rows_ahead,
                run.settings.duration_s,
                n,
                sc,
                si,
                t,
                b,
                total / t if t > 0 else 0.0,
                sc / total if total else 0.0,
                match,
            ),
        )
        run_id = cur.lastrowid
        conn.executemany(
            "INSERT INTO events (run_id, t_ms, target, pressed, correct) VALUES (?, ?, ?, ?, ?)",
            [(run_id, e.t_ms, e.target, e.pressed, e.pressed == e.target) for e in run.events],
        )
    return {"id": run_id, "b": b, "sc": sc, "si": si, "match": match}


@app.get("/api/runs")
def list_runs(limit: int = 20):
    """Most recent runs first."""
    with connect() as conn:
        rows = conn.execute("SELECT * FROM runs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/leaderboard")
def leaderboard():
    """Best scored run per player, display and alphabet, highest first."""
    # SQLite rule: with MAX() in a GROUP BY, the other plain columns come from the row that had the max.
    with connect() as conn:
        rows = conn.execute(
            """SELECT player, view, alphabet, MAX(b) AS b, sc, si, keys_per_s, accuracy, created_at
               FROM runs WHERE mode = 'scored'
               GROUP BY player, view, alphabet ORDER BY b DESC"""
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/stats")
def stats():
    """Averages per setting (display, alphabet and rows ahead), across all runs."""
    with connect() as conn:
        rows = conn.execute(
            """SELECT view, alphabet, rows_ahead, COUNT(*) AS runs,
                      AVG(keys_per_s) AS keys_per_s, AVG(accuracy) AS accuracy, AVG(b) AS b
               FROM runs GROUP BY view, alphabet, rows_ahead ORDER BY view, alphabet, rows_ahead"""
        ).fetchall()
    return [dict(r) for r in rows]


# The game itself. Mounted last so the /api routes above take priority.
app.mount("/", StaticFiles(directory=ROOT / "static", html=True), name="static")
