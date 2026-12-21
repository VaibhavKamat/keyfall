# Keystream

A keyboard game that maximizes the information a player sends per second (bit rate). Random letters appear one after another; the player types them as fast as possible while staying accurate. After 60 seconds the game reports the achieved bit rate.

Two displays, same rules and scoring:
- **Keystream** (default): one line of letters that moves left with every key press, like a typing test.
- **Keyfall**: each letter falls in the lane of the finger that types it. It mainly gives an idea of where each letter is on the keyboard and which finger types it.

For a high score, Keystream with letters only (digits not included) is usually best: it gave the highest scores in testing.

![Keystream play screen](images/keystream.png)

![Keyfall play screen](images/screenshot.png)

## Setup and run

You need the `keystream` zip file, a current browser (Chrome, Edge, Safari 16.2+ or Firefox 126+) and an internet connection for the first run. Everything else, Python included, is set up by the launch script; no admin rights are needed.

Having **Python 3.11 or newer** already installed is recommended (https://www.python.org/downloads/): the script then uses it and skips the Python download.

The launch script (`run.bat` on Windows, `run.sh` on macOS and Linux) does the following:
1. Uses the installed Python if it is 3.11 or newer. Otherwise it downloads [uv](https://docs.astral.sh/uv/) and uses it to install Python 3.13 into `.uv` inside the project folder (first run only, about 40 MB). Nothing outside the project folder is changed, and the installed Python is not added to the PATH.
2. Creates a virtual environment in `.venv` inside the project folder (first run only).
3. Installs the pinned packages from `requirements.txt` into `.venv` (downloads only on the first run, so the first run needs internet).
4. Starts the server on `http://localhost:8000` (it creates the database `keyfall.db` on first start).
5. Opens the game in the default browser as soon as the server answers.

Stop the server with Ctrl+C. Later runs skip the setup and start in a few seconds. To remove everything, delete the project folder.

### Windows

1. Unzip the file: right-click it, choose "Extract All", then open the `keystream` folder.
2. Start the game: double-click `run.bat` in File Explorer, or run it from a terminal:
   ```
   cd keystream
   run.bat          (Command Prompt)
   .\run.bat        (PowerShell)
   ```
3. To stop, press Ctrl+C and answer `Y` to "Terminate batch job (Y/N)?".

Another port: `set PORT=9000` then `run.bat` (Command Prompt), or `$env:PORT=9000; .\run.bat` (PowerShell).

### macOS

1. Unzip the file and start the game in Terminal:
   ```
   unzip keystream.zip
   cd keystream
   ./run.sh
   ```
2. To stop, press Ctrl+C.

The `python3` that comes with Apple's developer tools is usually 3.9, which is too old; the script then installs its own Python 3.13.

Another port: `PORT=9000 ./run.sh`.

### Linux

1. Unzip the file and start the game:
   ```
   unzip keystream.zip
   cd keystream
   ./run.sh
   ```
2. To stop, press Ctrl+C.

If no Python 3.11 or newer is installed, the script needs `curl` or `wget` to install one (most distributions include at least one).

Another port: `PORT=9000 ./run.sh`.

### Troubleshooting

| Message or problem | Fix |
|---|---|
| "Could not install uv" | The first run downloads uv and Python: check the internet connection or proxy, then run the script again. Or install Python 3.11 or newer yourself (https://www.python.org/downloads/) |
| "Installing Python needs curl or wget" (Linux) | Install one, e.g. `sudo apt install curl`, or install Python 3.11 or newer, then run the script again |
| "Could not create the virtual environment" (Debian / Ubuntu) | `sudo apt install python3-venv`, then run the script again |
| Package install fails on the first run | The first run downloads packages from PyPI: check the internet connection or proxy, then run the script again |
| "address already in use" | Another program uses port 8000: start with another port (see your system above) |
| `./run.sh: Permission denied` | `chmod +x run.sh`, or start it with `bash run.sh` |
| The browser does not open | Open `http://localhost:8000` manually (or the port you chose) |
| `run.bat` is not recognized in PowerShell | Use `.\run.bat` |

## How to play

1. On the home screen, choose the display (Keystream or Keyfall; `V` switches) and whether the scored run includes digits 0-9 (`D` switches; both choices are remembered), optionally enter a name (press Enter to leave the box), then press `P` for practice, `S` for the scored 60-second run, or `H` for history.
2. Type the current letter, outlined in yellow. Upper or lower case both count. There is no backspace; every press is final, and every press moves on to the next letter, right or wrong.

**Keystream:**
- One line. The current letter is in the yellow box in the middle; the next 8 wait to its right, in groups of five. Read to the right.
- Typed letters slide left and stay visible: green if correct, red with the key actually pressed underneath if wrong.

**Keyfall:**
- 8 lanes, one per finger (left pinky to right pinky, standard QWERTY touch typing), each labeled with its finger and keys.
- The current letter is in the bottom "NOW" row; the next 6 are stacked above it, each in its finger's lane. Read upward.
- Correct: a green ring. Wrong: the lane flashes red, and the key actually pressed appears in red in its own lane.

The header shows time, live bit rate and accuracy. Below 90% accuracy a "slow down" warning appears. The results screen shows the final bit rate, N, Sc, Si, the formula with the numbers filled in, and errors by finger. The full keystroke log can be downloaded as JSON.

## Parameters

| Parameter | Scored run | Practice |
|---|---|---|
| Alphabet | 26 letters A-Z (N = 26), or letters + digits 0-9 (N = 36) if chosen | 26 letters, 8 home-row keys, digits 0-9, or letters + digits |
| Display | Keystream (default) or Keyfall | Keystream or Keyfall |
| Letters ahead (read-ahead) | Keyfall 6, Keystream 8 | 0 to 10 |
| Duration | 60 s | 10 to 300 s |
| Clock start | First key press | First key press |
| Esc | Cancels the run (no result) | Ends the run and shows results |

| Other settings | Value |
|---|---|
| Bit rate display | Updated every 100 ms; shown as `--` during the first second |
| Slow-down warning | Accuracy below 90%, after at least 10 presses |
| Upcoming letter fade | 8% per step (every upcoming Keyfall row of a scored run keeps a contrast of 4.3:1 or better) |
| Keystream typed letters shown | Last 10 |
| Drop animation | Catches up to the real position in about 60 ms; never lags behind typing |
| Play screen size | Scales to the window, up to 1.6x on large monitors |

## Scoring

```
B = log2(N - 1) x max(Sc - Si, 0) / t      (bits per second)
```

- **N:** alphabet size: 26 for letters, 36 for letters + digits. Each correct key is worth log2(25) = 4.64 bits, or log2(35) = 5.13 bits with digits.
- **Sc / Si:** correct and incorrect key presses. Every press of a key in the alphabet counts as exactly one of them. Other keys and held-key auto-repeat are ignored.
- **t:** seconds since the first key press; 60 for the final score. Presses at or after 60.0 s are ignored.

The live bit rate uses the elapsed time so far. Since each wrong key cancels a correct one, the score equals bits per key x keys per second x (2 x accuracy - 1): at 90% accuracy a player keeps only 80% of their raw rate.

**Verification.** Every finished run is sent to the backend, which recounts Sc and Si from the individual key presses (`pressed == target`), takes N from its own alphabet list, and recomputes B. The results screen shows "score confirmed" when it matches. The downloaded keystroke log contains every press with its time, target and pressed key, so the score can also be recomputed by hand.

## Design choices

**Alphabet: 26 letters.** Bit rate is bits per selection times selections per second. Bits grow only logarithmically with N, while the time to find and hit a target grows quickly, so the best alphabet is the largest one players can hit without aiming or searching: the letters touch typists have practiced for years. Alternatives considered:
- Digits (N = 10): 3.17 bits per key, and top-row digits are slower than letters.
- Letters + digits (N = 36): about 10% more bits per key, but digits are slower and some glyphs are easy to confuse (0/O, 1/L). Still offered as an option for the scored run, for players who are fast on the number row.
- Picture grids or mouse targets: visual search and pointing take about a second per selection.
- Speech: slower than typing, and recognition errors make ground truth ambiguous.
- Words or word-like strings: predictable letters carry fewer real bits than the formula credits, and break the i.i.d. requirement.

**Input: the keyboard.** No aiming, no search, and the input device most people have practiced most. Keys are read on key-down, so fast overlapping typing works.

**Finger lanes.** Before a letter can be typed it has to be translated into a finger movement. Keyfall shows that movement directly: the lane is the finger. This shortens the path from target to action, reduces wrong-finger errors, and makes hand alternation (fast) and same-finger repeats (slow) visible ahead of time. It mirrors a principle from BCI decoding: present the target in the form closest to the motor command. The letter is always printed, so the lane is a cue, never the ground truth.

**Keystream, the default display.** Reading ahead along one straight line is what typists already do in a typing test, and needs less eye movement than following letters across lanes, so it is the default. Some players will be faster with the finger lanes instead, so both are offered with identical rules and scoring, and the History screen shows each player's best score per display. Because reading along a line is easier, a scored Keystream run shows 8 letters ahead instead of 6.

**Read-ahead.** Six (Keyfall) or eight (Keystream) upcoming targets are visible, so recognizing the next letter overlaps with typing the current one. This removes per-key reaction time, the main cost in reaction-style tasks. The sequence stays fully i.i.d.; it is only visible earlier.

**Self-paced.** The column drops one row per key press; nothing falls on a timer. A fixed tempo would either hold fast players back or push slow players into errors.

**Wrong presses still advance.** If the column waited for the correct key, one mistake would put every letter already read ahead out of step. Advancing keeps read-ahead aligned, and each press has exactly one unambiguous outcome.

**Clock starts on the first key press.** The score measures typing, not reaction to a start signal. The live bit rate is hidden for the first second, where a tiny t gives meaningless spikes.

**Uppercase display, case-insensitive input.** Capitals match the keycaps and are easier to tell apart than b/d/p/q; Shift or Caps Lock never cause errors.

**One meaning per color.** Yellow: type this now. Green: correct. Red: wrong. Purple, orange, pink, blue: pinky, ring, middle, index finger (mirrored between hands).

**Feedback that protects accuracy.** Each wrong key costs as much as a correct key earns, so the game shows which finger slipped, warns below 90% accuracy, and reports errors by finger at the end.

**Randomness.** Targets come from `crypto.getRandomValues` with rejection sampling, so every letter has probability exactly 1/26, independent of all previous letters. Repeats such as `AA` occur at their natural rate. Lane position is a fixed function of the letter and adds no structure.

**Fixed scored run.** 60 s for everyone, 26 letters (or letters + digits, if the player ticks the option), with 6 letters ahead in Keyfall and 8 in Keystream; practice mode lets players try other alphabets and read-ahead depths during warm-up. The display and alphabet are saved with every run, and the leaderboard ranks each display and alphabet separately, so letter-only and letters + digits scores are never compared directly.

**No layout movement.** Letters move only with CSS transforms, and every Keystream letter has the same box size (the current one is only scaled up), so nothing on the page shifts while typing; measured layout shift during a scored run is 0 in both displays.

**Architecture.** All gameplay runs in the browser (plain HTML, CSS and JavaScript, no build step), so key presses are judged instantly with no network delay. A small FastAPI backend serves the page, verifies and stores runs in SQLite, and provides a History screen (leaderboard of best scored runs per display and alphabet, recent runs, averages per alphabet and rows-ahead setting). If the backend is unreachable, the game still plays; only saving and history stop.

## Project layout

```
static/              browser code
  index.html         screens
  style.css          layout and colors
  engine.js          rules: alphabets, finger lanes, random targets, scoring, keystroke log
  board.js           Keyfall display: lanes, falling letters, animation, feedback
  stream.js          Keystream display: one moving line of letters
  game.js            screens, keyboard, game loop, saving, history
  engine.test.js     engine tests
  board.test.js      Keyfall display tests (browser)
  stream.test.js     Keystream display tests (browser)
  test.html          runs the browser tests
server.py            FastAPI backend and SQLite storage
tests/               backend tests
images/              screenshots for this README
run.sh, run.bat      setup and start (macOS / Linux, Windows)
open_browser.py      opens the browser once the server answers
```

## Tests

| Tests | Command |
|---|---|
| Engine (rules, randomness, scoring) | `node static/engine.test.js` |
| Engine and board in the browser | start the game, open `http://localhost:8000/test.html` |
| Backend | `.venv/bin/python -m pip install -r requirements-dev.txt`, then `.venv/bin/python -m pytest` (Windows: `.venv\Scripts\python` instead of `.venv/bin/python`) |
