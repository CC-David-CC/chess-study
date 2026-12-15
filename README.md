# Chess Study — desktop integration

Chess Study is a single-player chess board backed by `chess.js` 1.4.0. The
desktop app supports playing either side against three bounded local search
levels, undo, hints, four promotion choices, eight tactical exercises, keyboard
shortcuts and a touch board.

Each instance owns its board state, Canvas renderer, audio context and AI
worker. AI requests carry a position revision and deadline; undo, pause, load,
new game and disposal invalidate late replies by terminating the owned worker.

A fresh game is ready for your first move. Signed-in players save and open
games in My files. Guests use temporary files in the current tab. Download a
copy from Files before leaving. Changing sessions invalidates file access
for the open board. Reopen Chess Study to use the new session.

Files retain the
initial FEN, complete move history, selected side, difficulty, exercise state,
RNG state and revision, reproduce and verify the current FEN, and reopen paused.
Conflicting or changed files produce an explicit notice.

## Evidence

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
```

The source model tests cover legal castling/underpromotion rules, stale AI
replies, complete-pair undo, exercise solutions and save reconstruction.

Save and Open serialize file actions, pause the board, capture the logical
snapshot and destination before storage work, and reject stale operations after
confirmation. A save in progress keeps the desktop close guard active, while
later edits remain unsaved. Moving or closing the desktop window, changing
workspace, browser blur and page visibility loss pause the board and require
Resume. The workspace tests use an in-memory desktop fixture to check
guest and signed-in save, reopen, resume and session isolation.

## Browser compatibility check

A guest played a turn, cancelled a reset, undid the turn, saved a replacement
line and reopened it beside Files in 1366 × 810 Chromium. Both the NVIDIA RTX
PRO 6000 and SwiftShader runs passed. Software rendering sufficed for this
workflow. An isolated signed-in session also saved and reopened a study and
matched the downloaded file against the server copy. Hosted and physical
touchscreen checks remain open.
