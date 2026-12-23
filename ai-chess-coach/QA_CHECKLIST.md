# Manual QA checklist

Run `npm install` and `npm run dev`, then verify in a desktop browser and a narrow mobile viewport.

## Chess rules and controls

- [ ] Select and move a piece by clicking a source square and a legal destination.
- [ ] Drag a piece to a legal destination on desktop.
- [ ] Confirm illegal moves are rejected and legal destinations are highlighted.
- [ ] Test castling on both sides, en passant, and each of the four promotion choices.
- [ ] Verify check, checkmate, stalemate/draw messaging.
- [ ] Switch player color and start a new game; confirm board orientation.
- [ ] Undo a complete human/AI turn; confirm position and move record are restored.

## Engine and coach

- [ ] Make a human move and confirm the Coach reports the move after analysis.
- [ ] Confirm the AI replies with a legal move and its move is analyzed too.
- [ ] Confirm analysis depth is independent from the selected AI difficulty.
- [ ] Use Hint and Analyze; confirm the board remains responsive.
- [ ] Configure Stockfish files and check UCI mode; remove/rename them and confirm fallback to the local engine.

## Data and review

- [ ] Reload the page and confirm the current saved game appears in Game History.
- [ ] Export a PGN and import it into a new session.
- [ ] Analyze an imported PGN and confirm all pending moves receive classifications.
- [ ] Open a saved game and click several move-history entries.
- [ ] Finish a game with a Mistake/Blunder by the human side and confirm a corresponding training exercise is created.
- [ ] Complete and retry a training exercise.
- [ ] Confirm Statistics counts human-side move classifications and does not show a fabricated Elo/Accuracy.
