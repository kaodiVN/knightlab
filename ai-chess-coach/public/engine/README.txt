OPTIONAL STOCKFISH FILES

To enable Stockfish UCI mode, place a compatible single-thread Stockfish.js WebAssembly distribution in this folder:

  public/engine/stockfish.js
  public/engine/<matching wasm/runtime files required by that build>

Do not rename runtime files if the worker refers to them by a fixed relative path.
Then open Settings > Engine source > Stockfish WebAssembly.

The application falls back to its built-in worker-based search engine if Stockfish cannot be loaded.
Stockfish is GPL-licensed; comply with the license of the exact build you redistribute.
