export class EngineManager {
  constructor(mode = 'local') {
    this.mode = mode;
    this.localWorker = null;
    this.stockfishWorker = null;
    this.sequence = 0;
    this.localPending = new Map();
    this.stockfishReady = null;
    this.stockfishPending = null;
    this.stockfishInfo = null;
  }

  async search(fen, options = {}) {
    const depth = options.depth || 3;
    if (this.mode === 'stockfish') {
      try {
        return await this.searchStockfish(fen, depth);
      } catch (error) {
        this.mode = 'local';
        return { ...(await this.searchLocal(fen, depth)), fallback: true, fallbackReason: error.message };
      }
    }
    return this.searchLocal(fen, depth);
  }

  searchLocal(fen, depth) {
    if (!this.localWorker) {
      this.localWorker = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' });
      this.localWorker.onmessage = (event) => {
        const { id, error, ...result } = event.data || {};
        const pending = this.localPending.get(id);
        if (!pending) return;
        this.localPending.delete(id);
        if (error) pending.reject(new Error(error));
        else pending.resolve(result);
      };
      this.localWorker.onerror = () => {
        for (const pending of this.localPending.values()) pending.reject(new Error('Không thể khởi chạy engine nội bộ.'));
        this.localPending.clear();
      };
    }
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      this.localPending.set(id, { resolve, reject });
      this.localWorker.postMessage({ id, fen, depth, nodeLimit: depth >= 4 ? 42000 : 24000 });
    });
  }

  async ensureStockfish() {
    if (this.stockfishReady) return this.stockfishReady;
    this.stockfishReady = new Promise((resolve, reject) => {
      let settled = false;
      try {
        this.stockfishWorker = new Worker('/engine/stockfish.js');
      } catch (error) {
        reject(new Error('Chưa tìm thấy public/engine/stockfish.js.'));
        return;
      }
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('Stockfish không phản hồi. Hãy kiểm tra file engine và WASM.'));
      }, 7000);
      this.stockfishWorker.onmessage = (event) => {
        const line = typeof event.data === 'string' ? event.data : String(event.data);
        if (line.includes('uciok')) this.stockfishWorker.postMessage('isready');
        if (line.includes('readyok') && !settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(true);
        }
        this.handleStockfishLine(line);
      };
      this.stockfishWorker.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error('Không tải được Stockfish. Kiểm tra các file .js/.wasm.'));
        }
      };
      this.stockfishWorker.postMessage('uci');
    });
    return this.stockfishReady;
  }

  handleStockfishLine(line) {
    const pending = this.stockfishPending;
    if (!pending) return;
    if (line.startsWith('info ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      if (cpMatch || mateMatch) {
        const depth = depthMatch ? Number(depthMatch[1]) : 0;
        if (!this.stockfishInfo || depth >= this.stockfishInfo.depth) {
          this.stockfishInfo = {
            depth,
            score: cpMatch ? Number(cpMatch[1]) : (Number(mateMatch[1]) > 0 ? 100000 - Number(mateMatch[1]) : -100000 - Number(mateMatch[1])),
            mate: mateMatch ? Number(mateMatch[1]) : null
          };
        }
      }
    }
    if (line.startsWith('bestmove')) {
      const parts = line.trim().split(/\s+/);
      const uci = parts[1];
      const bestMove = uci && uci !== '(none)' && uci !== 'none'
        ? { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || null }
        : null;
      let score = this.stockfishInfo?.score ?? 0;
      if (pending.turn === 'b') score *= -1;
      const result = {
        bestMove,
        score,
        depth: this.stockfishInfo?.depth || pending.depth,
        nodes: null,
        mate: this.stockfishInfo?.mate ?? null
      };
      const resolve = pending.resolve;
      this.stockfishPending = null;
      this.stockfishInfo = null;
      resolve(result);
    }
  }

  async searchStockfish(fen, depth) {
    await this.ensureStockfish();
    if (this.stockfishPending) {
      this.stockfishWorker.postMessage('stop');
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    const turn = fen.split(' ')[1] || 'w';
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (this.stockfishPending) {
          this.stockfishPending = null;
          reject(new Error('Stockfish quá thời gian phản hồi.'));
        }
      }, 25000);
      this.stockfishPending = {
        turn,
        depth,
        resolve: (value) => { clearTimeout(timeout); resolve(value); },
        reject: (error) => { clearTimeout(timeout); reject(error); }
      };
      this.stockfishInfo = null;
      this.stockfishWorker.postMessage(`position fen ${fen}`);
      this.stockfishWorker.postMessage(`go depth ${depth}`);
    });
  }

  terminate() {
    const stopped = new Error('Engine search cancelled.');
    for (const pending of this.localPending.values()) pending.reject(stopped);
    this.localPending.clear();
    if (this.stockfishPending?.reject) this.stockfishPending.reject(stopped);
    this.stockfishPending = null;
    this.localWorker?.terminate();
    this.stockfishWorker?.terminate();
    this.localWorker = null;
    this.stockfishWorker = null;
    this.stockfishReady = null;
  }
}
