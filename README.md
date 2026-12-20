# Keyfall

A keyboard game that maximizes the information a player sends per second (bit rate). Random letters fall in the lane of the finger that types them; the player types them as fast as possible while staying accurate. After 60 seconds the game reports the achieved bit rate.

![Keyfall play screen](images/screenshot.png)

## Setup and run

You need **Python 3.11 or newer**, **git** (or download the code as a zip from GitHub) and a current browser (Chrome, Edge, Safari 16.2+ or Firefox 126+). Everything else is set up by the launch script.

The launch script (`run.bat` on Windows, `run.sh` on macOS and Linux) does the following:
1. Finds Python and checks it is 3.11 or newer. It does not install Python itself.
2. Creates a virtual environment in `.venv` inside the project folder (first run only).
3. Installs the pinned packages from `requirements.txt` into `.venv` (downloads only on the first run, so the first run needs internet).
4. Starts the server on `http://localhost:8000` (it creates the database `keyfall.db` on first start).
5. Opens the game in the default browser as soon as the server answers.

Stop the server with Ctrl+C. Later runs skip the setup and start in a few seconds.

### Windows

1. Install Python 3.11 or newer from https://www.python.org/downloads/. The default options are fine; the installer adds the `py` launcher, which `run.bat` uses (ticking "Add python.exe to PATH" is optional).
2. Get the code:
   ```
   git clone https://github.com/VaibhavKamat/keyfall.git
   cd keyfall
   ```
3. Start the game: double-click `run.bat` in File Explorer, or run it from a terminal:
   ```
   run.bat          (Command Prompt)
   .\run.bat        (PowerShell)
   ```
4. To stop, press Ctrl+C and answer `Y` to "Terminate batch job (Y/N)?".

Another port: `set PORT=9000` then `run.bat` (Command Prompt), or `$env:PORT=9000; .\run.bat` (PowerShell).

### macOS

1. Install Python 3.11 or newer, either from https://www.python.org/downloads/ or with Homebrew: `brew install python`. (The `python3` that comes with Apple's developer tools is usually 3.9, which is too old; the script will say so.)
2. Get the code and start the game in Terminal:
   ```
   git clone https://github.com/VaibhavKamat/keyfall.git
   cd keyfall
   ./run.sh
   ```
3. To stop, press Ctrl+C.

Another port: `PORT=9000 ./run.sh`.

### Linux

1. Install Python 3.11 or newer with the `venv` module:
   - Ubuntu / Debian: `sudo apt install python3 python3-venv`
   - Fedora: `sudo dnf install python3`
   - Arch: `sudo pacman -S python`
2. Get the code and start the game:
   ```
   git clone https://github.com/VaibhavKamat/keyfall.git
   cd keyfall
   ./run.sh
   ```
3. To stop, press Ctrl+C.

Another port: `PORT=9000 ./run.sh`.

### Troubleshooting

| Message or problem | Fix |
|---|---|
| "Python 3.11 or newer is required" | Install a newer Python (see your system above), then run the script again |
| "Could not create the virtual environment" (Debian / Ubuntu) | `sudo apt install python3-venv`, then run the script again |
| Package install fails on the first run | The first run downloads packages from PyPI: check the internet connection or proxy, then run the script again |
| "address already in use" | Another program uses port 8000: start with another port (see your system above) |
| `./run.sh: Permission denied` | `chmod +x run.sh`, or start it with `bash run.sh` |
| The browser does not open | Open `http://localhost:8000` manually (or the port you chose) |
| `run.bat` is not recognized in PowerShell | Use `.\run.bat` |

## How to play

1. On the home screen, optionally enter a name (press Enter to leave the box), then press `P` for practice, `S` for the scored 60-second run, or `H` for history.
2. There are 8 lanes, one per finger (left pinky to right pinky, standard QWERTY touch typing). Each lane shows its finger and keys.
3. The **current letter** is in the bottom "NOW" row, outlined in yellow. The **next 6 letters** are stacked above it, each in its finger's lane.
4. Type the current letter (upper or lower case both count). The column drops one row on every key press:
   - correct: a green ring
   - wrong: the lane flashes red, and the key actually pressed appears in red in its own lane
5. Read upward and keep typing. There is no backspace; every press is final.

The header shows time, live bit rate and accuracy. Below 90% accuracy a "slow down" warning appears. The results screen shows the final bit rate, N, Sc, Si, the formula with the numbers filled in, and errors by finger. The full keystroke log can be downloaded as JSON.

## Parameters

| Parameter | Scored run | Practice |
|---|---|---|
| Alphabet | 26 letters A-Z (N = 26) | 26 letters, 8 home-row keys, digits 0-9, or letters + digits |
| Rows ahead (read-ahead) | 6 | 0 to 10 |
| Duration | 60 s | 10 to 300 s |
| Clock start | First key press | First key press |
| Esc | Cancels the run (no result) | Ends the run and shows results |

| Other settings | Value |
|---|---|
| Bit rate display | Updated every 100 ms; shown as `--` during the first second |
| Slow-down warning | Accuracy below 90%, after at least 10 presses |
| Upcoming letter fade | 8% per row (every row of a scored run keeps a contrast of 4.3:1 or better) |
| Drop animation | Catches up to the real position in about 60 ms; never lags behind typing |
| Play screen size | Scales to the window, up to 1.6x on large monitors |

## Scoring

```
B = log2(N - 1) x max(Sc - Si, 0) / t      (bits per second)
```

- **N:** alphabet size (26). Each correct key is worth log2(25) = 4.64 bits.
- **Sc / Si:** correct and incorrect key presses. Every press of a key in the alphabet counts as exactly one of them. Other keys and held-key auto-repeat are ignored.
- **t:** seconds since the first key press; 60 for the final score. Presses at or after 60.0 s are ignored.

The live bit rate uses the elapsed time so far. Since each wrong key cancels a correct one, the score equals bits per key x keys per second x (2 x accuracy - 1): at 90% accuracy a player keeps only 80% of their raw rate.

**Verification.** Every finished run is sent to the backend, which recounts Sc and Si from the individual key presses (`pressed == target`), takes N from its own alphabet list, and recomputes B. The results screen shows "score confirmed" when it matches. The downloaded keystroke log contains every press with its time, target and pressed key, so the score can also be recomputed by hand.

## Design choices

**Alphabet: 26 letters.** Bit rate is bits per selection times selections per second. Bits grow only logarithmically with N, while the time to find and hit a target grows quickly, so the best alphabet is the largest one players can hit without aiming or searching: the letters touch typists have practiced for years. Alternatives considered:
- Digits (N = 10): 3.17 bits per key, and top-row digits are slower than letters.
- Letters + digits (N = 36): about 10% more bits per key, but digits are slower and some glyphs are easy to confuse (0/O, 1/L).
- Picture grids or mouse targets: visual search and pointing take about a second per selection.
- Speech: slower than typing, and recognition errors make ground truth ambiguous.
- Words or word-like strings: predictable letters carry fewer real bits than the formula credits, and break the i.i.d. requirement.

**Input: the keyboard.** No aiming, no search, and the input device most people have practiced most. Keys are read on key-down, so fast overlapping typing works.

**Finger lanes.** Before a letter can be typed it has to be translated into a finger movement. Keyfall shows that movement directly: the lane is the finger. This shortens the path from target to action, reduces wrong-finger errors, and makes hand alternation (fast) and same-finger repeats (slow) visible ahead of time. It mirrors a principle from BCI decoding: present the target in the form closest to the motor command. The letter is always printed, so the lane is a cue, never the ground truth.

**Read-ahead.** Six upcoming targets are visible, so recognizing the next letter overlaps with typing the current one. This removes per-key reaction time, the main cost in reaction-style tasks. The sequence stays fully i.i.d.; it is only visible earlier.

**Self-paced.** The column drops one row per key press; nothing falls on a timer. A fixed tempo would either hold fast players back or push slow players into errors.

**Wrong presses still advance.** If the column waited for the correct key, one mistake would put every letter already read ahead out of step. Advancing keeps read-ahead aligned, and each press has exactly one unambiguous outcome.

**Clock starts on the first key press.** The score measures typing, not reaction to a start signal. The live bit rate is hidden for the first second, where a tiny t gives meaningless spikes.

**Uppercase display, case-insensitive input.** Capitals match the keycaps and are easier to tell apart than b/d/p/q; Shift or Caps Lock never cause errors.

**One meaning per color.** Yellow: type this now. Green: correct. Red: wrong. Purple, orange, pink, blue: pinky, ring, middle, index finger (mirrored between hands).

**Feedback that protects accuracy.** Each wrong key costs as much as a correct key earns, so the game shows which finger slipped, warns below 90% accuracy, and reports errors by finger at the end.

**Randomness.** Targets come from `crypto.getRandomValues` with rejection sampling, so every letter has probability exactly 1/26, independent of all previous letters. Repeats such as `AA` occur at their natural rate. Lane position is a fixed function of the letter and adds no structure.

**Fixed scored run.** 26 letters, 6 rows ahead, 60 s for everyone; practice mode lets players try other alphabets and read-ahead depths during warm-up.

**Architecture.** All gameplay runs in the browser (plain HTML, CSS and JavaScript, no build step), so key presses are judged instantly with no network delay. A small FastAPI backend serves the page, verifies and stores runs in SQLite, and provides a History screen (leaderboard of best scored runs, recent runs, averages per alphabet and rows-ahead setting). If the backend is unreachable, the game still plays; only saving and history stop.

## Project layout

```
static/              browser code
  index.html         screens
  style.css          layout and colors
  engine.js          rules: alphabets, finger lanes, random targets, scoring, keystroke log
  board.js           lanes, falling letters, animation, feedback
  game.js            screens, keyboard, game loop, saving, history
  engine.test.js     engine tests
  board.test.js      board tests (browser)
  test.html          runs the browser tests
server.py            FastAPI backend and SQLite storage
tests/               backend tests
images/              screenshot for this README
run.sh, run.bat      setup and start (macOS / Linux, Windows)
open_browser.py      opens the browser once the server answers
```

## Tests

| Tests | Command |
|---|---|
| Engine (rules, randomness, scoring) | `node static/engine.test.js` |
| Engine and board in the browser | start the game, open `http://localhost:8000/test.html` |
| Backend | `.venv/bin/python -m pip install -r requirements-dev.txt`, then `.venv/bin/python -m pytest` (Windows: `.venv\Scripts\python` instead of `.venv/bin/python`) |
