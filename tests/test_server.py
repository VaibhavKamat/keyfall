"""Backend tests. Run: .venv/bin/python -m pytest"""

import math

import pytest
from fastapi.testclient import TestClient

import server


@pytest.fixture
def client(tmp_path, monkeypatch):
    # Each test gets its own empty database file.
    monkeypatch.setattr(server, "DB_PATH", tmp_path / "test.db")
    with TestClient(server.app) as c:  # "with" runs the startup code that creates the tables
        yield c


def make_run(player="ana", mode="scored", alphabet="letters", correct=10, wrong=2, t=60.0):
    """A run in the same shape the browser sends."""
    events = [{"t_ms": i * 100.0, "target": "a", "pressed": "a", "correct": True} for i in range(correct)]
    events += [{"t_ms": 5000.0 + i * 100, "target": "a", "pressed": "b", "correct": False} for i in range(wrong)]
    n = len(server.ALPHABETS[alphabet])
    b = math.log2(n - 1) * max(correct - wrong, 0) / t
    return {
        "player": player,
        "settings": {"mode": mode, "alphabet": alphabet, "rows_ahead": 6, "duration_s": 60},
        "summary": {"n": n, "sc": correct, "si": wrong, "t": t, "b": b},
        "events": events,
    }


def test_save_and_read_back(client):
    res = client.post("/api/runs", json=make_run(correct=262, wrong=8))
    assert res.status_code == 200
    body = res.json()
    assert body["match"] is True
    assert body["b"] == pytest.approx(19.659, abs=1e-3)

    runs = client.get("/api/runs").json()
    assert len(runs) == 1
    run = runs[0]
    assert (run["player"], run["mode"], run["sc"], run["si"], run["n"]) == ("ana", "scored", 262, 8, 26)
    assert run["accuracy"] == pytest.approx(262 / 270)
    assert run["keys_per_s"] == pytest.approx(270 / 60)


def test_events_are_stored(client):
    run_id = client.post("/api/runs", json=make_run(correct=5, wrong=1)).json()["id"]
    with server.connect() as conn:
        rows = conn.execute("SELECT * FROM events WHERE run_id = ?", (run_id,)).fetchall()
    assert len(rows) == 6
    assert sum(r["correct"] for r in rows) == 5


def test_tampered_summary_is_detected(client):
    run = make_run(correct=10, wrong=2)
    run["summary"]["sc"] = 50  # claims more correct presses than the events show
    run["summary"]["b"] = 99.0
    body = client.post("/api/runs", json=run).json()
    assert body["match"] is False
    assert body["sc"] == 10  # the server keeps its own count
    stored = client.get("/api/runs").json()[0]
    assert stored["b"] == pytest.approx(math.log2(25) * 8 / 60)
    assert stored["score_match"] == 0


def test_correctness_comes_from_pressed_and_target(client):
    run = make_run(correct=3, wrong=0)
    run["events"][0]["pressed"] = "z"  # still says correct: true
    body = client.post("/api/runs", json=run).json()
    assert (body["sc"], body["si"], body["match"]) == (2, 1, False)


def test_leaderboard_best_scored_run_per_player(client):
    client.post("/api/runs", json=make_run(player="ana", correct=100, wrong=0))
    client.post("/api/runs", json=make_run(player="ana", correct=200, wrong=0))
    client.post("/api/runs", json=make_run(player="ben", correct=150, wrong=0))
    client.post("/api/runs", json=make_run(player="ben", mode="practice", correct=900, wrong=0))
    board = client.get("/api/leaderboard").json()
    assert [r["player"] for r in board] == ["ana", "ben"]
    assert board[0]["sc"] == 200  # columns come from ana's best run
    assert board[1]["sc"] == 150  # practice runs are not on the leaderboard


def test_stats_grouped_by_setting(client):
    client.post("/api/runs", json=make_run(alphabet="letters", correct=10, wrong=0))
    client.post("/api/runs", json=make_run(alphabet="letters", correct=20, wrong=0))
    client.post("/api/runs", json=make_run(alphabet="home", mode="practice", correct=30, wrong=0))
    stats = {(r["alphabet"], r["rows_ahead"]): r for r in client.get("/api/stats").json()}
    assert stats[("letters", 6)]["runs"] == 2
    assert stats[("letters", 6)]["keys_per_s"] == pytest.approx((10 / 60 + 20 / 60) / 2)
    assert stats[("home", 6)]["runs"] == 1


@pytest.mark.parametrize(
    "change",
    [
        lambda r: r["settings"].update(alphabet="greek"),
        lambda r: r["settings"].update(mode="ranked"),
        lambda r: r["summary"].update(t=61.0),  # longer than the run
        lambda r: r.update(player=""),
        lambda r: r["events"][0].update(pressed="ab"),
    ],
)
def test_invalid_runs_are_rejected(client, change):
    run = make_run()
    change(run)
    assert client.post("/api/runs", json=run).status_code == 422
    assert client.get("/api/runs").json() == []


def test_game_page_is_served(client):
    res = client.get("/")
    assert res.status_code == 200
    assert "<title>Keyfall</title>" in res.text
    assert client.get("/engine.js").status_code == 200
