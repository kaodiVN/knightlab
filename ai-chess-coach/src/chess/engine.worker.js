import { Chess } from 'chess.js';

const VALUES = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
const MATE = 100000;

function evaluateWhite(chess) {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -MATE : MATE;
  if (chess.isDraw()) return 0;

  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      const piece = board[r][f];
      if (!piece) continue;
      const sign = piece.color === 'w' ? 1 : -1;
      const type = piece.type;
      const advance = piece.color === 'w' ? 6 - r : r - 1;
      const centerDistance = Math.abs(3.5 - f) + Math.abs(3.5 - r);
      let positional = 0;

      if (type === 'p') positional += Math.max(0, advance) * 7 + (3.5 - Math.abs(3.5 - f)) * 2;
      if (type === 'n') positional += (7 - centerDistance) * 8;
      if (type === 'b') positional += (7 - centerDistance) * 4;
      if (type === 'q') positional += (7 - centerDistance) * 1.5;
      if (type === 'r') positional += advance * 1.5;
      if (type === 'k') positional += chess.isGameOver() ? 0 : (centerDistance - 3.5) * 1.2;

      score += sign * (VALUES[type] + positional);
      if (type === 'b') {
        if (piece.color === 'w') whiteBishops += 1;
        else blackBishops += 1;
      }
    }
  }

  if (whiteBishops >= 2) score += 28;
  if (blackBishops >= 2) score -= 28;
  return score;
}

function moveOrderScore(move) {
  let score = 0;
  if (move.captured) score += 10 * VALUES[move.captured] - VALUES[move.piece];
  if (move.promotion) score += VALUES[move.promotion] + 800;
  if (move.san?.includes('+')) score += 35;
  if (move.san?.includes('#')) score += 100000;
  return score;
}

function terminalScore(chess, ply) {
  if (chess.isCheckmate()) return -MATE + ply;
  if (chess.isDraw()) return 0;
  return null;
}

function negamax(chess, depth, alpha, beta, ply, state) {
  state.nodes += 1;
  if (state.nodes >= state.nodeLimit) return chess.turn() === 'w' ? evaluateWhite(chess) : -evaluateWhite(chess);

  const terminal = terminalScore(chess, ply);
  if (terminal !== null) return terminal;
  if (depth <= 0) {
    const whiteScore = evaluateWhite(chess);
    return chess.turn() === 'w' ? whiteScore : -whiteScore;
  }

  const moves = chess.moves({ verbose: true }).sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  let best = -Infinity;
  for (const move of moves) {
    const child = new Chess(chess.fen());
    child.move({ from: move.from, to: move.to, promotion: move.promotion });
    const score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, state);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta || state.nodes >= state.nodeLimit) break;
  }
  return best;
}

function search(fen, maxDepth = 3, nodeLimit = 26000) {
  const chess = new Chess(fen);
  const rootMoves = chess.moves({ verbose: true }).sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  if (!rootMoves.length) {
    const whiteScore = evaluateWhite(chess);
    return { bestMove: null, score: whiteScore, depth: 0, nodes: 1, mate: chess.isCheckmate() };
  }

  const state = { nodes: 0, nodeLimit };
  let bestMove = rootMoves[0];
  let bestScore = -Infinity;
  let completedDepth = 0;
  let previousBest = bestMove;

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const ordered = [...rootMoves].sort((a, b) => {
      if (a.from === previousBest.from && a.to === previousBest.to && a.promotion === previousBest.promotion) return -1;
      if (b.from === previousBest.from && b.to === previousBest.to && b.promotion === previousBest.promotion) return 1;
      return moveOrderScore(b) - moveOrderScore(a);
    });
    let alpha = -Infinity;
    let depthBest = ordered[0];
    let depthBestScore = -Infinity;

    for (const move of ordered) {
      const child = new Chess(fen);
      child.move({ from: move.from, to: move.to, promotion: move.promotion });
      const score = -negamax(child, depth - 1, -Infinity, -alpha, 1, state);
      if (score > depthBestScore) {
        depthBestScore = score;
        depthBest = move;
      }
      if (score > alpha) alpha = score;
      if (state.nodes >= nodeLimit) break;
    }
    if (depthBest) {
      bestMove = depthBest;
      bestScore = depthBestScore;
      previousBest = depthBest;
      completedDepth = depth;
    }
    if (state.nodes >= nodeLimit || Math.abs(bestScore) > MATE - 1000) break;
  }

  const child = new Chess(fen);
  child.move({ from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion });
  const mate = child.isCheckmate();
  const scoreWhite = chess.turn() === 'w' ? bestScore : -bestScore;
  return {
    bestMove: { from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion || null, san: bestMove.san },
    score: scoreWhite,
    depth: completedDepth,
    nodes: state.nodes,
    mate: mate ? (chess.turn() === 'w' ? 1 : -1) : null
  };
}

self.onmessage = (event) => {
  const { id, fen, depth, nodeLimit } = event.data || {};
  try {
    const result = search(fen, depth || 3, nodeLimit || 26000);
    self.postMessage({ id, ...result });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
