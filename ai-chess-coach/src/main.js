import { Chess } from 'chess.js';
import { EngineManager } from './chess/engine.js';
import { classifyMove, makeCoachComment, MOVE_LABELS, formatEval } from './chess/coach.js';
import { saveGame, getGames, saveSettings, getSettings, saveExercise, getExercises } from './storage.js';
import './style.css';

const PIECES = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};
const DIFFICULTIES = {
  beginner: { label: 'Beginner', depth: 1, description: 'Tập trung làm quen và thực hành nguyên tắc cơ bản.' },
  easy: { label: 'Easy', depth: 2, description: 'Đối thủ nhẹ nhàng, phù hợp để luyện khai cuộc và tránh mất quân.' },
  medium: { label: 'Medium', depth: 3, description: 'Cân bằng giữa tốc độ và chất lượng tìm kiếm.' },
  advanced: { label: 'Advanced', depth: 4, description: 'Tìm kiếm sâu hơn và tận dụng các sai sót rõ ràng.' },
  expert: { label: 'Expert', depth: 4, description: 'Dùng ngân sách tìm kiếm lớn hơn.' },
  master: { label: 'Master', depth: 5, description: 'Mức tìm kiếm cao nhất của engine nội bộ; không đại diện Elo đã hiệu chuẩn.' }
};
const COACH_LEVELS = {
  beginner: 'Beginner · Giải thích đơn giản',
  intermediate: 'Intermediate · Chiến thuật và biến thể',
  advanced: 'Advanced · Phân tích chuyên sâu'
};

const defaults = { difficulty: 'medium', playerColor: 'w', coachLevel: 'beginner', engineMode: 'local', boardOrientation: 'w' };
let settings = { ...defaults };
let engine = new EngineManager('local');
let chess = new Chess();
let moveRecords = [];
let games = [];
let exercises = [];
let currentGameId = createId();
let startedAt = Date.now();
let activePage = 'play';
let selectedSquare = null;
let legalMoves = [];
let flipped = false;
let aiThinking = false;
let analysisBusy = false;
let generation = 0;
let hintMove = null;
let latestEvaluation = { score: 0, depth: 0 };
let reviewIndex = null;
let reviewFen = null;
let activeExercise = null;
let puzzleFeedback = '';
let promotionRequest = null;
let dragFrom = null;
let gameNotice = '';

const app = document.querySelector('#app');
app.innerHTML = `
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark">♞</div><div><strong>KNIGHT<span>LAB</span></strong><small>AI CHESS COACH</small></div></div>
      <div class="side-caption">WORKSPACE</div>
      <nav class="main-nav" aria-label="Điều hướng chính">
        <button class="nav-item active" data-page="play"><span class="nav-icon">▦</span><span>Play & Coach</span><kbd>01</kbd></button>
        <button class="nav-item" data-page="training"><span class="nav-icon">◎</span><span>Training</span><kbd>02</kbd></button>
        <button class="nav-item" data-page="history"><span class="nav-icon">◷</span><span>Game History</span><kbd>03</kbd></button>
        <button class="nav-item" data-page="stats"><span class="nav-icon">▥</span><span>Statistics</span><kbd>04</kbd></button>
      </nav>
      <div class="sidebar-bottom">
        <div class="sidebar-tip"><div class="tip-icon">✦</div><strong>Learn by playing</strong><p>Mỗi nước đi là một cơ hội để hiểu sâu hơn về cờ vua.</p></div>
        <button class="nav-item" data-page="settings"><span class="nav-icon">⚙</span><span>Settings</span></button>
        <div class="profile"><div class="avatar">♙</div><div><strong>Player</strong><small>Local profile</small></div><span class="profile-dot"></span></div>
      </div>
    </aside>

    <div class="main-area">
      <header class="topbar">
        <div class="crumb"><span>KNIGHTLAB</span><i>/</i><strong id="page-heading">PLAY & COACH</strong></div>
        <div class="top-actions"><span class="engine-indicator"><i></i><span id="engine-status">Local engine ready</span></span><button class="icon-button" id="top-new-game" title="Ván mới">＋</button></div>
      </header>

      <main class="content">
        <section class="page active" id="page-play">
          <div class="page-intro"><div><div class="eyebrow">YOUR PERSONAL CHESS STUDIO</div><h1>Play. Understand. <em>Improve.</em></h1><p>Chơi cờ với máy và hiểu điều gì đang diễn ra sau mỗi nước đi.</p></div><div class="intro-tags"><span class="live-tag"><i></i> LIVE ANALYSIS</span><span class="soft-tag" id="game-mode-tag">vs AI · Medium</span></div></div>

          <div class="play-layout">
            <div class="game-column">
              <div class="game-toolbar card-surface">
                <div class="toolbar-group"><span class="toolbar-label">OPPONENT</span><select id="difficulty-select" aria-label="Độ khó AI"><option value="beginner">Beginner</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="advanced">Advanced</option><option value="expert">Expert</option><option value="master">Master</option></select></div>
                <div class="toolbar-divider"></div>
                <div class="toolbar-group"><span class="toolbar-label">YOUR SIDE</span><select id="color-select" aria-label="Màu quân"><option value="w">White</option><option value="b">Black</option></select></div>
                <button class="primary-button small" id="new-game">New game <span>↗</span></button>
              </div>

              <div class="board-stage">
                <div class="board-column">
                  <div class="player-row opponent-row" id="opponent-card"><div class="player-avatar ai-avatar">♚</div><div class="player-meta"><strong>KNIGHTLAB AI</strong><small id="opponent-subtitle">Computer · Medium</small></div><div class="player-chip">ENGINE</div><div class="captured-pieces" id="opponent-captured"></div></div>
                  <div class="board-and-eval">
                    <div class="eval-column"><div class="eval-numbers"><span id="eval-black-label">−0.0</span><span id="eval-white-label">+0.0</span></div><div class="eval-bar"><div class="eval-black"></div><div class="eval-white" id="eval-white-fill"></div><div class="eval-center"></div></div></div>
                    <div class="board-wrap"><div id="board" class="chessboard" role="grid" aria-label="Bàn cờ vua"></div><div class="board-footer"><span id="turn-label">WHITE TO MOVE</span><span id="fen-indicator">START POSITION</span></div></div>
                  </div>
                  <div class="player-row human-row" id="human-card"><div class="player-avatar human-avatar">♙</div><div class="player-meta"><strong>YOU</strong><small id="human-subtitle">Player · White</small></div><div class="player-chip human-chip">YOU</div><div class="captured-pieces" id="human-captured"></div></div>
                </div>

                <aside class="coach-column">
                  <div class="position-card card-surface"><div class="card-heading"><div><span class="section-kicker">POSITION EVALUATION</span><h3>Evaluation</h3></div><span class="eval-badge" id="eval-badge">0.0</span></div><div class="eval-summary" id="eval-summary">Thế cờ đang cân bằng tương đối.</div><div class="eval-meta"><span>ENGINE DEPTH</span><strong id="eval-depth">—</strong><span>BEST MOVE</span><strong id="best-move">—</strong></div></div>
                  <div class="coach-card card-surface"><div class="coach-card-head"><div class="coach-symbol">✦</div><div><span class="section-kicker">AI CHESS COACH</span><h3>Move insights</h3></div><button class="text-icon-button" id="coach-level-shortcut" title="Đổi cấp độ giải thích">···</button></div><div id="coach-content" class="coach-content"><div class="coach-empty"><div class="coach-empty-icon">♘</div><strong>Sẵn sàng phân tích</strong><p>Thực hiện một nước đi để nhận đánh giá, phương án thay thế và lời giải thích.</p></div></div><div class="coach-foot"><span class="coach-status-dot"></span><span id="coach-status">Waiting for your move</span></div></div>
                  <div class="hint-card"><div class="hint-icon">✧</div><div><strong>Need a hint?</strong><p>Để engine gợi ý nước đi tốt nhất ở vị trí hiện tại.</p><button id="hint-button" class="link-button">Get a hint <span>→</span></button></div></div>
                </aside>
              </div>

              <div class="under-board-grid">
                <div class="move-history card-surface"><div class="panel-heading"><div><span class="section-kicker">GAME RECORD</span><h3>Move history</h3></div><span class="move-count" id="move-count">0 plies</span></div><div class="move-list" id="move-list"><div class="empty-moves">Các nước đi sẽ xuất hiện tại đây.</div></div></div>
                <div class="board-controls card-surface"><div class="panel-heading"><div><span class="section-kicker">QUICK ACTIONS</span><h3>Game controls</h3></div></div><div class="control-grid"><button id="undo-button" class="control-button"><span>↶</span>Undo</button><button id="flip-button" class="control-button"><span>⇅</span>Flip board</button><button id="analyze-button" class="control-button"><span>⌕</span>Analyze</button><button id="export-button" class="control-button"><span>↓</span>Export PGN</button></div><div class="game-message" id="game-message">Chọn một quân cờ để bắt đầu.</div></div>
              </div>
              <div id="postgame-report" class="postgame-report card-surface hidden"></div>
            </div>
          </div>
        </section>

        <section class="page" id="page-training">
          <div class="page-intro compact-intro"><div><div class="eyebrow">PERSONAL TRAINING PLAN</div><h1>Train your <em>weaknesses.</em></h1><p>Bài tập được tạo từ những vị trí và sai lầm đã lưu trong ván đấu.</p></div></div>
          <div class="training-overview" id="training-overview"></div>
          <div class="section-title-row"><div><span class="section-kicker">YOUR EXERCISES</span><h2>Practice library</h2></div><span class="soft-tag" id="exercise-total">0 exercises</span></div>
          <div class="exercise-grid" id="exercise-list"></div>
        </section>

        <section class="page" id="page-history">
          <div class="page-intro compact-intro"><div><div class="eyebrow">YOUR CHESS JOURNEY</div><h1>Game <em>history.</em></h1><p>Tất cả ván đấu được lưu trên thiết bị này.</p></div><button class="outline-button" id="import-pgn-trigger">↑ Import PGN</button></div>
          <input id="pgn-file-input" type="file" accept=".pgn,text/plain" hidden />
          <div class="history-summary" id="history-summary"></div>
          <div class="history-table-wrap card-surface"><div class="panel-heading"><div><span class="section-kicker">SAVED GAMES</span><h3>Recent games</h3></div><span class="move-count" id="history-count">0 games</span></div><div id="history-list" class="history-list"></div></div>
        </section>

        <section class="page" id="page-stats">
          <div class="page-intro compact-intro"><div><div class="eyebrow">MEASURE YOUR PROGRESS</div><h1>Player <em>statistics.</em></h1><p>Thống kê được tính từ các ván cờ đã lưu, không phải xếp hạng Elo.</p></div></div>
          <div class="stats-grid" id="stats-kpis"></div>
          <div class="stats-panels"><div class="card-surface stats-panel"><div class="panel-heading"><div><span class="section-kicker">MOVE QUALITY</span><h3>Move classification</h3></div></div><div id="move-quality-chart" class="quality-chart"></div></div><div class="card-surface stats-panel"><div class="panel-heading"><div><span class="section-kicker">RECENT PERFORMANCE</span><h3>Game results</h3></div></div><div id="result-chart" class="result-chart"></div><p class="chart-note">Kết quả tính theo màu quân người chơi chọn trong từng ván.</p></div></div>
          <div class="card-surface insight-panel"><div class="panel-heading"><div><span class="section-kicker">LEARNING SIGNALS</span><h3>What to work on</h3></div></div><div id="learning-signals"></div></div>
        </section>

        <section class="page" id="page-settings">
          <div class="page-intro compact-intro"><div><div class="eyebrow">MAKE IT YOUR OWN</div><h1>Coach <em>settings.</em></h1><p>Tùy chỉnh cách chơi và cách huấn luyện.</p></div></div>
          <div class="settings-layout"><div class="card-surface settings-card"><div class="panel-heading"><div><span class="section-kicker">PLAY PREFERENCES</span><h3>Game defaults</h3></div></div><label class="setting-row"><span><strong>AI difficulty</strong><small>Độ sâu tìm kiếm của engine khi chọn nước cho đối thủ.</small></span><select id="setting-difficulty"><option value="beginner">Beginner</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="advanced">Advanced</option><option value="expert">Expert</option><option value="master">Master</option></select></label><label class="setting-row"><span><strong>Play as</strong><small>Màu quân mặc định cho ván đấu mới.</small></span><select id="setting-color"><option value="w">White</option><option value="b">Black</option></select></label><label class="setting-row"><span><strong>Coach explanation</strong><small>Mức độ chi tiết của phần hướng dẫn.</small></span><select id="setting-coach"><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label></div>
          <div class="card-surface settings-card"><div class="panel-heading"><div><span class="section-kicker">ANALYSIS ENGINE</span><h3>Engine configuration</h3></div><span class="local-pill">NO API KEY</span></div><label class="setting-row"><span><strong>Engine source</strong><small>Local engine chạy tại trình duyệt hoặc Stockfish UCI.</small></span><select id="setting-engine"><option value="local">Built-in search engine</option><option value="stockfish">Stockfish WebAssembly</option></select></label><div class="engine-note"><strong>Stockfish setup</strong><p>Để dùng Stockfish, đặt bản single-thread WebAssembly tương thích UCI tại <code>public/engine/stockfish.js</code> cùng các tệp WASM mà bản build yêu cầu, sau đó chọn Stockfish ở đây. Nếu không tải được, hệ thống tự chuyển về engine nội bộ.</p></div><div class="engine-note subdued"><strong>About built-in engine</strong><p>Engine nội bộ dùng tìm kiếm negamax + alpha-beta và đánh giá vật chất/vị trí. Đây là engine nền tảng cho bản MVP, không có Elo được hiệu chuẩn và không tương đương Stockfish.</p></div><button class="primary-button" id="save-settings">Save preferences <span>✓</span></button></div></div>
        </section>
      </main>
      <footer class="app-footer"><span>KNIGHTLAB © 2026</span><span>Built for curious players <i>·</i> Analysis is engine-assisted</span></footer>
    </div>
  </div>
  <div class="modal-backdrop hidden" id="promotion-modal"><div class="promotion-dialog"><span class="section-kicker">PAWN PROMOTION</span><h3>Chọn quân phong cấp</h3><div class="promotion-options"><button data-promotion="q">♕<small>Hậu</small></button><button data-promotion="r">♖<small>Xe</small></button><button data-promotion="b">♗<small>Tượng</small></button><button data-promotion="n">♘<small>Mã</small></button></div><button class="cancel-modal" id="cancel-promotion">Hủy</button></div></div>
  <div class="toast" id="toast" role="status"></div>
`;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const boardEl = $('#board');

async function init() {
  settings = { ...defaults, ...(await getSettings()) };
  engine = new EngineManager(settings.engineMode);
  games = await getGames();
  exercises = await getExercises();
  applySettingsToControls();
  flipped = settings.playerColor === 'b';
  bindEvents();
  renderAll();
  if (settings.playerColor === 'b') await makeAiMove(generation);
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `game-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function applySettingsToControls() {
  $('#difficulty-select').value = settings.difficulty;
  $('#color-select').value = settings.playerColor;
  $('#setting-difficulty').value = settings.difficulty;
  $('#setting-color').value = settings.playerColor;
  $('#setting-coach').value = settings.coachLevel;
  $('#setting-engine').value = settings.engineMode;
  $('#game-mode-tag').textContent = `vs AI · ${DIFFICULTIES[settings.difficulty].label}`;
  $('#opponent-subtitle').textContent = `Computer · ${DIFFICULTIES[settings.difficulty].label}`;
  $('#human-subtitle').textContent = `Player · ${settings.playerColor === 'w' ? 'White' : 'Black'}`;
}

function bindEvents() {
  $$('.nav-item[data-page]').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.page)));
  $('#new-game').addEventListener('click', startNewGame);
  $('#top-new-game').addEventListener('click', startNewGame);
  $('#difficulty-select').addEventListener('change', (event) => {
    settings.difficulty = event.target.value;
    applySettingsToControls();
    saveSettings(settings);
    toast(`Độ khó mới: ${DIFFICULTIES[settings.difficulty].label}. Áp dụng từ lượt AI tiếp theo.`);
  });
  $('#color-select').addEventListener('change', (event) => {
    if (moveRecords.length > 0) {
      event.target.value = settings.playerColor;
      toast('Hãy kết thúc ván hiện tại hoặc mở ván mới trước khi đổi màu quân.');
      return;
    }
    settings.playerColor = event.target.value;
    applySettingsToControls();
    saveSettings(settings);
    startNewGame();
  });
  $('#undo-button').addEventListener('click', undoTurn);
  $('#flip-button').addEventListener('click', () => { flipped = !flipped; renderBoard(); });
  $('#hint-button').addEventListener('click', getHint);
  $('#analyze-button').addEventListener('click', analyzeCurrentPosition);
  $('#export-button').addEventListener('click', exportCurrentPgn);
  $('#import-pgn-trigger').addEventListener('click', () => $('#pgn-file-input').click());
  $('#pgn-file-input').addEventListener('change', importPgnFile);
  $('#save-settings').addEventListener('click', savePreferences);
  $('#coach-level-shortcut').addEventListener('click', () => { navigate('settings'); $('#setting-coach').focus(); });
  $('#cancel-promotion').addEventListener('click', closePromotion);
  $$('.promotion-options button').forEach((button) => button.addEventListener('click', () => {
    const request = promotionRequest;
    closePromotion();
    if (request) completeMove(request.from, request.to, button.dataset.promotion);
  }));
  boardEl.addEventListener('click', onBoardClick);
  boardEl.addEventListener('dragstart', onDragStart);
  boardEl.addEventListener('dragover', (event) => { if (event.target.closest('.square')) event.preventDefault(); });
  boardEl.addEventListener('drop', onDrop);
  $('#move-list').addEventListener('click', (event) => {
    const item = event.target.closest('[data-move-index]');
    if (item) showReviewMove(Number(item.dataset.moveIndex));
  });
  $('#history-list').addEventListener('click', onHistoryAction);
  $('#exercise-list').addEventListener('click', onExerciseAction);
}

function navigate(page) {
  activePage = page;
  $$('.page').forEach((section) => section.classList.toggle('active', section.id === `page-${page}`));
  $$('.nav-item[data-page]').forEach((button) => button.classList.toggle('active', button.dataset.page === page));
  const names = { play: 'PLAY & COACH', training: 'TRAINING', history: 'GAME HISTORY', stats: 'STATISTICS', settings: 'SETTINGS' };
  $('#page-heading').textContent = names[page] || 'PLAY & COACH';
  if (page === 'history') renderHistory();
  if (page === 'stats') renderStats();
  if (page === 'training') renderTraining();
}

async function startNewGame() {
  if (moveRecords.length) await persistCurrentGame();
  generation += 1;
  engine.terminate();
  engine = new EngineManager(settings.engineMode);
  chess = new Chess();
  moveRecords = [];
  currentGameId = createId();
  startedAt = Date.now();
  selectedSquare = null;
  legalMoves = [];
  hintMove = null;
  latestEvaluation = { score: 0, depth: 0 };
  reviewIndex = null;
  reviewFen = null;
  activeExercise = null;
  puzzleFeedback = '';
  aiThinking = false;
  analysisBusy = false;
  flipped = settings.playerColor === 'b';
  gameNotice = settings.playerColor === 'b' ? 'AI đang khai cuộc với quân Trắng.' : 'Đến lượt bạn. Hãy chọn một quân cờ.';
  navigate('play');
  renderAll();
  if (settings.playerColor === 'b') await makeAiMove(generation);
}

function onBoardClick(event) {
  const squareEl = event.target.closest('.square');
  if (!squareEl || aiThinking || analysisBusy || reviewFen || chess.isGameOver()) return;
  const square = squareEl.dataset.square;
  const piece = chess.get(square);
  if (selectedSquare) {
    const targetMove = legalMoves.find((move) => move.to === square);
    if (targetMove) {
      requestMove(selectedSquare, square, targetMove);
      return;
    }
  }
  if (piece && piece.color === settings.playerColor && chess.turn() === settings.playerColor) {
    selectedSquare = square;
    legalMoves = chess.moves({ square, verbose: true });
  } else {
    selectedSquare = null;
    legalMoves = [];
  }
  renderBoard();
}

function onDragStart(event) {
  const squareEl = event.target.closest('.square');
  if (!squareEl || aiThinking || analysisBusy || reviewFen || chess.isGameOver()) { event.preventDefault(); return; }
  const square = squareEl.dataset.square;
  const piece = chess.get(square);
  if (!piece || piece.color !== settings.playerColor || chess.turn() !== settings.playerColor) { event.preventDefault(); return; }
  dragFrom = square;
  selectedSquare = square;
  legalMoves = chess.moves({ square, verbose: true });
  event.dataTransfer?.setData('text/plain', square);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onDrop(event) {
  event.preventDefault();
  const target = event.target.closest('.square');
  const from = dragFrom || event.dataTransfer?.getData('text/plain');
  dragFrom = null;
  if (!target || !from) return;
  const to = target.dataset.square;
  const targetMove = legalMoves.find((move) => move.to === to);
  if (targetMove) requestMove(from, to, targetMove);
}

function requestMove(from, to, move) {
  if (move.promotion) {
    promotionRequest = { from, to };
    $('#promotion-modal').classList.remove('hidden');
  } else completeMove(from, to, 'q');
}

function closePromotion() {
  promotionRequest = null;
  $('#promotion-modal').classList.add('hidden');
}

async function completeMove(from, to, promotion = 'q') {
  if (aiThinking || analysisBusy || reviewFen) return;
  const beforeFen = chess.fen();
  let move;
  try { move = chess.move({ from, to, promotion }); }
  catch { return; }
  if (!move) return;
  selectedSquare = null;
  legalMoves = [];
  hintMove = null;
  puzzleFeedback = '';

  if (activeExercise) {
    if (activeExercise.solved) { toast('Bài tập này đã được giải. Hãy tải lại bài để luyện lại.'); chess.undo(); return; }
    const expected = activeExercise.bestMove;
    const correct = expected && expected.from === from && expected.to === to && (expected.promotion || null) === (move.promotion || null);
    if (correct) {
      puzzleFeedback = 'Chính xác! Bạn đã tìm được nước đi engine đề xuất.';
      activeExercise.solved = true;
      activeExercise.attempts = (activeExercise.attempts || 0) + 1;
      await saveExercise(activeExercise);
      exercises = await getExercises();
      toast('Giải đúng bài tập!');
    } else {
      puzzleFeedback = 'Chưa chính xác. Hãy xem gợi ý hoặc thử lại vị trí này.';
      chess.undo();
      toast('Chưa đúng — vị trí đã được khôi phục.');
    }
    renderAll();
    return;
  }

  const record = createMoveRecord(move, beforeFen, chess.fen());
  moveRecords.push(record);
  reviewIndex = null;
  renderAll();
  await analyzeRecord(record, generation);
  if (generation !== currentGeneration() || chess.isGameOver()) return;
  await makeAiMove(generation);
}

function createMoveRecord(move, beforeFen, afterFen) {
  return {
    index: moveRecords.length,
    color: move.color,
    from: move.from,
    to: move.to,
    san: move.san,
    piece: move.piece,
    captured: move.captured || null,
    promotion: move.promotion || null,
    flags: move.flags,
    beforeFen,
    afterFen,
    createdAt: Date.now(),
    status: 'analyzing',
    analysis: null,
    quality: null,
    coach: ''
  };
}

function currentGeneration() { return generation; }

async function analyzeRecord(record, token) {
  analysisBusy = true;
  $('#coach-status').textContent = `Analyzing ${record.san}…`;
  renderCoach(record);
  try {
    const depth = settings.engineMode === 'stockfish' ? 13 : 3;
    const before = await engine.search(record.beforeFen, { depth });
    handleEngineFallback(before);
    const after = await engine.search(record.afterFen, { depth });
    handleEngineFallback(after);
    if (token !== generation) return;
    attachMoveAnalysis(record, before, after);
    latestEvaluation = { score: after.score, depth: after.depth, mate: after.mate };
    gameNotice = `${record.color === 'w' ? 'Trắng' : 'Đen'} vừa đi ${record.san} · ${record.quality?.title || 'đã phân tích'}`;
  } catch (error) {
    if (token !== generation) return;
    record.status = 'error';
    record.coach = `Không thể hoàn tất phân tích: ${error.message}`;
    gameNotice = 'Engine gặp lỗi trong quá trình phân tích.';
  } finally {
    if (token === generation) {
      analysisBusy = false;
      renderAll();
      await persistCurrentGame();
      if (chess.isGameOver()) await finishGame();
    }
  }
}

async function makeAiMove(token) {
  if (token !== generation || chess.isGameOver() || chess.turn() === settings.playerColor) return;
  aiThinking = true;
  selectedSquare = null;
  legalMoves = [];
  gameNotice = 'AI đang suy nghĩ…';
  $('#coach-status').textContent = 'AI is thinking';
  renderAll();
  try {
    const result = await engine.search(chess.fen(), { depth: DIFFICULTIES[settings.difficulty].depth });
    handleEngineFallback(result);
    if (token !== generation || chess.isGameOver()) return;
    if (!result.bestMove) return;
    const beforeFen = chess.fen();
    const move = chess.move({ from: result.bestMove.from, to: result.bestMove.to, promotion: result.bestMove.promotion || 'q' });
    if (!move) throw new Error('Engine trả về nước đi không hợp lệ.');
    const record = createMoveRecord(move, beforeFen, chess.fen());
    moveRecords.push(record);
    aiThinking = false;
    renderAll();
    await analyzeRecord(record, token);
  } catch (error) {
    if (token === generation) {
      aiThinking = false;
      gameNotice = `Không thể thực hiện nước đi AI: ${error.message}`;
      renderAll();
    }
  } finally {
    aiThinking = false;
    if (token === generation) renderAll();
  }
}

async function undoTurn() {
  if (aiThinking || analysisBusy || activeExercise || moveRecords.length === 0) return;
  generation += 1;
  engine.terminate();
  engine = new EngineManager(settings.engineMode);
  const count = moveRecords.length >= 2 ? 2 : 1;
  for (let i = 0; i < count; i += 1) {
    chess.undo();
    moveRecords.pop();
  }
  selectedSquare = null;
  legalMoves = [];
  hintMove = null;
  reviewFen = null;
  reviewIndex = null;
  latestEvaluation = moveRecords.at(-1)?.analysis?.after || { score: 0, depth: 0 };
  gameNotice = 'Đã hoàn tác lượt gần nhất.';
  renderAll();
  await persistCurrentGame();
  if (!chess.isGameOver() && chess.turn() !== settings.playerColor) await makeAiMove(generation);
}

async function getHint() {
  if (aiThinking || analysisBusy || chess.isGameOver() || reviewFen) return;
  const token = generation;
  analysisBusy = true;
  gameNotice = 'Engine đang tìm gợi ý…';
  renderAll();
  try {
    const result = await engine.search(chess.fen(), { depth: settings.engineMode === 'stockfish' ? 15 : 4 });
    handleEngineFallback(result);
    if (token !== generation || !result.bestMove) return;
    hintMove = result.bestMove;
    const san = bestMoveSan(chess.fen(), result.bestMove);
    gameNotice = `Gợi ý: ${san || result.bestMove.from + '–' + result.bestMove.to}`;
    renderBoard();
    $('#game-message').textContent = gameNotice;
    $('#coach-content').innerHTML = `<div class="hint-result"><span class="insight-label best-label">ENGINE HINT</span><strong>${escapeHtml(san || `${result.bestMove.from} → ${result.bestMove.to}`)}</strong><p>Đây là nước đi đứng đầu trong lần tìm kiếm hiện tại (depth ${result.depth || '—'}). Hãy tự cân nhắc ý tưởng trước khi đi.</p></div>`;
  } catch (error) { if (token === generation) toast(error.message); }
  finally {
    if (token === generation) {
      analysisBusy = false;
      renderBoard();
      $('#hint-button').disabled = aiThinking || chess.isGameOver() || Boolean(reviewFen);
      $('#analyze-button').disabled = aiThinking;
    }
  }
}

async function analyzeCurrentPosition() {
  if (aiThinking || analysisBusy) return;
  if (moveRecords.some((record) => record.status === 'pending')) return analyzePendingMoves();
  const token = generation;
  analysisBusy = true;
  gameNotice = 'Đang phân tích vị trí hiện tại…';
  $('#coach-status').textContent = 'Position analysis running';
  renderAll();
  try {
    const result = await engine.search(reviewFen || chess.fen(), { depth: settings.engineMode === 'stockfish' ? 16 : 4 });
    handleEngineFallback(result);
    if (token !== generation) return;
    latestEvaluation = { score: result.score, depth: result.depth, mate: result.mate };
    const san = bestMoveSan(reviewFen || chess.fen(), result.bestMove);
    $('#coach-content').innerHTML = `<div class="analysis-result"><span class="insight-label best-label">POSITION ANALYSIS</span><div class="analysis-best">${escapeHtml(san || 'Không có nước đi hợp lệ')}</div><p>Engine đánh giá ${evaluationDescription(result.score)}. Độ sâu tìm kiếm: ${result.depth || '—'}.</p><p>Đây là đánh giá từ engine nội bộ, chưa phải phân tích chiến lược bằng mô hình ngôn ngữ.</p></div>`;
    gameNotice = `Đã phân tích vị trí · ${displayEvaluation(latestEvaluation)}`;
  } catch (error) { toast(error.message); }
  finally { if (token === generation) { analysisBusy = false; renderBoard(); renderEval(); $('#game-message').textContent = gameNotice; $('#coach-status').textContent = 'Analysis complete'; $('#hint-button').disabled = chess.isGameOver() || Boolean(reviewFen); $('#analyze-button').disabled = false; } }
}

function attachMoveAnalysis(record, before, after) {
  const quality = classifyMove({ move: record, before, after, playerColor: record.color });
  const responseSan = bestMoveSan(record.afterFen, after.bestMove);
  record.analysis = { before, after, responseSan };
  record.quality = quality;
  record.coach = makeCoachComment({ move: record, quality, before, after, opponentReplySan: responseSan });
  record.status = 'done';
}

async function analyzePendingMoves() {
  const token = generation;
  const pending = moveRecords.filter((record) => record.status === 'pending');
  if (!pending.length) return;
  analysisBusy = true;
  gameNotice = `Đang phân tích ${pending.length} nước đi đã nhập…`;
  renderAll();
  try {
    for (let index = 0; index < pending.length; index += 1) {
      if (token !== generation) return;
      const record = pending[index];
      gameNotice = `Đang phân tích ${index + 1}/${pending.length}: ${record.san}`;
      $('#game-message').textContent = gameNotice;
      const depth = settings.engineMode === 'stockfish' ? 13 : 3;
      const before = await engine.search(record.beforeFen, { depth });
      handleEngineFallback(before);
      const after = await engine.search(record.afterFen, { depth });
      handleEngineFallback(after);
      if (token !== generation) return;
      attachMoveAnalysis(record, before, after);
      latestEvaluation = { score: after.score, depth: after.depth, mate: after.mate };
      renderMoveList();
      if (reviewIndex === record.index || (reviewIndex === null && index === pending.length - 1)) renderCurrentCoach();
      renderEval();
    }
    await persistCurrentGame();
    if (chess.isGameOver()) await finishGame();
    toast(`Đã phân tích ${pending.length} nước đi.`);
  } catch (error) {
    if (token === generation) toast(`Phân tích chưa hoàn tất: ${error.message}`);
  } finally {
    if (token === generation) {
      analysisBusy = false;
      gameNotice = 'Đã hoàn tất phân tích các nước đi có trong PGN.';
      renderAll();
    }
  }
}


function handleEngineFallback(result) {
  if (!result?.fallback) return;
  settings.engineMode = 'local';
  $('#setting-engine').value = 'local';
  saveSettings(settings);
  $('#engine-status').textContent = 'Local fallback engine';
  toast(`Không tải được Stockfish (${result.fallbackReason || 'engine unavailable'}). Đã tự chuyển về engine nội bộ.`);
}

function bestMoveSan(fen, bestMove) {
  if (!fen || !bestMove) return null;
  try {
    const position = new Chess(fen);
    return position.move({ from: bestMove.from, to: bestMove.to, promotion: bestMove.promotion || 'q' })?.san || null;
  } catch { return null; }
}

function showReviewMove(index) {
  const record = moveRecords[index];
  if (!record) return;
  reviewIndex = index;
  reviewFen = record.afterFen;
  latestEvaluation = record.analysis?.after || { score: 0, depth: 0 };
  selectedSquare = null;
  hintMove = null;
  renderAll();
}

function exitReview() {
  reviewIndex = null;
  reviewFen = null;
  latestEvaluation = moveRecords.at(-1)?.analysis?.after || { score: 0, depth: 0 };
}

function renderAll() {
  renderBoard();
  renderEval();
  renderMoveList();
  renderCurrentCoach();
  renderPostGameReport();
  $('#game-message').textContent = gameNotice || getGameStatus();
  $('#move-count').textContent = `${moveRecords.length} plies`;
  $('#turn-label').textContent = reviewFen ? 'REVIEW MODE' : chess.isGameOver() ? 'GAME FINISHED' : `${chess.turn() === 'w' ? 'WHITE' : 'BLACK'} TO MOVE`;
  $('#fen-indicator').textContent = reviewFen ? 'REVIEW POSITION' : chess.history().length === 0 ? 'START POSITION' : `MOVE ${Math.ceil(chess.history().length / 2)}`;
  $('#undo-button').disabled = moveRecords.length === 0 || aiThinking || analysisBusy || Boolean(activeExercise);
  $('#hint-button').disabled = aiThinking || analysisBusy || chess.isGameOver() || Boolean(reviewFen);
  $('#analyze-button').disabled = aiThinking || analysisBusy;
  $('#game-mode-tag').textContent = activeExercise ? 'TRAINING POSITION' : `vs AI · ${DIFFICULTIES[settings.difficulty].label}`;
  $('#engine-status').textContent = settings.engineMode === 'stockfish' ? 'Stockfish / UCI' : 'Local engine ready';
  $('#opponent-card').classList.toggle('thinking', aiThinking);
  $('#human-card').classList.toggle('your-turn', !aiThinking && !analysisBusy && !chess.isGameOver() && chess.turn() === settings.playerColor);
}

function renderBoard() {
  const position = new Chess(reviewFen || chess.fen());
  const board = position.board();
  const ranks = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const files = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const lastMove = reviewIndex !== null ? moveRecords[reviewIndex] : moveRecords.at(-1);
  const legalDestinations = new Set(legalMoves.map((move) => move.to));
  const bestFrom = hintMove?.from;
  const bestTo = hintMove?.to;
  let html = '';
  ranks.forEach((rankIndex, row) => {
    files.forEach((fileIndex, col) => {
      const file = 'abcdefgh'[fileIndex];
      const rank = 8 - rankIndex;
      const square = `${file}${rank}`;
      const piece = board[rankIndex][fileIndex];
      const isLight = (rankIndex + fileIndex) % 2 === 0;
      const classes = ['square', isLight ? 'light-square' : 'dark-square'];
      if (selectedSquare === square) classes.push('selected');
      if (lastMove && (lastMove.from === square || lastMove.to === square)) classes.push('last-move');
      if (bestFrom === square || bestTo === square) classes.push('hint-square');
      if (legalDestinations.has(square)) classes.push(piece ? 'legal-capture' : 'legal-target');
      if (reviewFen) classes.push('review-square');
      const coordinate = col === 0 ? `<span class="rank-coordinate">${rank}</span>` : '';
      const fileCoordinate = (flipped ? row === 7 : row === 7) ? `<span class="file-coordinate">${file}</span>` : '';
      const pieceHtml = piece ? `<span class="piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}" ${!reviewFen && piece.color === settings.playerColor && chess.turn() === settings.playerColor && !aiThinking && !analysisBusy ? 'draggable="true"' : ''}>${PIECES[piece.color][piece.type]}</span>` : '';
      html += `<button class="${classes.join(' ')}" data-square="${square}" role="gridcell" aria-label="${square}${piece ? ' ' + piece.type : ''}">${coordinate}${pieceHtml}${legalDestinations.has(square) && !piece ? '<span class="legal-dot"></span>' : ''}${fileCoordinate}</button>`;
    });
  });
  boardEl.innerHTML = html;
  renderCapturedPieces();
}

function renderCapturedPieces() {
  const capturedByWhite = [];
  const capturedByBlack = [];
  moveRecords.forEach((move) => {
    if (!move.captured) return;
    const glyph = PIECES[move.color === 'w' ? 'b' : 'w'][move.captured];
    (move.color === 'w' ? capturedByWhite : capturedByBlack).push(glyph);
  });
  $('#human-captured').textContent = settings.playerColor === 'w' ? capturedByWhite.join(' ') : capturedByBlack.join(' ');
  $('#opponent-captured').textContent = settings.playerColor === 'w' ? capturedByBlack.join(' ') : capturedByWhite.join(' ');
}

function renderEval() {
  const score = latestEvaluation.score || 0;
  const fraction = Math.max(5, Math.min(95, 50 + score / 20));
  $('#eval-white-fill').style.height = `${fraction}%`;
  const scoreLabel = displayEvaluation(latestEvaluation);
  $('#eval-badge').textContent = scoreLabel;
  $('#eval-white-label').textContent = score >= 0 ? scoreLabel : '0.0';
  $('#eval-black-label').textContent = score < 0 ? scoreLabel : '0.0';
  $('#eval-summary').textContent = evaluationDescription(score);
  $('#eval-depth').textContent = latestEvaluation.depth || '—';
  const record = reviewIndex !== null ? moveRecords[reviewIndex] : moveRecords.at(-1);
  const best = record?.analysis?.after?.bestMove;
  $('#best-move').textContent = best ? bestMoveSan(record.afterFen, best) || `${best.from}–${best.to}` : '—';
}

function displayEvaluation(evaluation) {
  if (evaluation?.mate !== null && evaluation?.mate !== undefined) {
    const mate = Math.abs(Number(evaluation.mate));
    const sign = (evaluation.score || 0) >= 0 ? '+' : '−';
    return `${sign}M${mate}`;
  }
  if (Math.abs(evaluation?.score || 0) > 99000) return (evaluation.score > 0 ? '+' : '−') + 'M1';
  return formatEval(evaluation?.score || 0);
}

function evaluationDescription(score) {
  if (Math.abs(score) > 99000) return score > 0 ? 'Trắng có chiếu hết theo kết quả engine.' : 'Đen có chiếu hết theo kết quả engine.';
  if (score > 150) return 'Trắng đang có lợi thế đáng kể.';
  if (score > 45) return 'Trắng hơi có ưu thế.';
  if (score < -150) return 'Đen đang có lợi thế đáng kể.';
  if (score < -45) return 'Đen hơi có ưu thế.';
  return 'Thế cờ đang cân bằng tương đối.';
}

function renderMoveList() {
  if (!moveRecords.length) {
    $('#move-list').innerHTML = '<div class="empty-moves">Các nước đi sẽ xuất hiện tại đây.</div>';
    return;
  }
  let html = '';
  for (let i = 0; i < moveRecords.length; i += 2) {
    const white = moveRecords[i];
    const black = moveRecords[i + 1];
    html += `<div class="move-row"><span class="move-number">${Math.floor(i / 2) + 1}.</span><button class="move-san ${white.quality ? `label-${white.quality.key}` : ''} ${reviewIndex === i ? 'active' : ''}" data-move-index="${i}">${escapeHtml(white.san)}${white.quality ? `<small>${white.quality.title}</small>` : ''}</button>${black ? `<button class="move-san ${black.quality ? `label-${black.quality.key}` : ''} ${reviewIndex === i + 1 ? 'active' : ''}" data-move-index="${i + 1}">${escapeHtml(black.san)}${black.quality ? `<small>${black.quality.title}</small>` : ''}</button>` : '<span class="move-pending">…</span>'}</div>`;
  }
  if (reviewFen) html = `<button class="exit-review" id="exit-review">← Return to current position</button>${html}`;
  $('#move-list').innerHTML = html;
  $('#exit-review')?.addEventListener('click', () => { exitReview(); renderAll(); });
}

function renderCurrentCoach() {
  if (activeExercise) {
    $('#coach-content').innerHTML = `<div class="puzzle-feedback ${puzzleFeedback.startsWith('Chính xác') ? 'success' : ''}"><span class="insight-label">TRAINING MODE</span><strong>${escapeHtml(activeExercise.title || 'Tactical exercise')}</strong><p>${escapeHtml(activeExercise.prompt || 'Tìm nước đi tốt nhất trong vị trí này.')}</p>${puzzleFeedback ? `<p class="feedback-text">${escapeHtml(puzzleFeedback)}</p>` : ''}<p class="coach-muted">${activeExercise.solved ? 'Đã hoàn thành bài tập.' : 'Chọn nước đi trực tiếp trên bàn cờ.'}</p></div>`;
    $('#coach-status').textContent = 'Training exercise';
    return;
  }
  const record = reviewIndex !== null ? moveRecords[reviewIndex] : moveRecords.at(-1);
  renderCoach(record);
}

function renderCoach(record) {
  if (!record) {
    $('#coach-content').innerHTML = '<div class="coach-empty"><div class="coach-empty-icon">♘</div><strong>Sẵn sàng phân tích</strong><p>Thực hiện một nước đi để nhận đánh giá, phương án thay thế và lời giải thích.</p></div>';
    $('#coach-status').textContent = 'Waiting for your move';
    return;
  }
  if (record.status === 'analyzing') {
    $('#coach-content').innerHTML = `<div class="coach-loading"><div class="loader"></div><strong>Đang phân tích ${escapeHtml(record.san)}</strong><p>So sánh nước đi với phương án engine và cập nhật đánh giá thế cờ.</p></div>`;
    $('#coach-status').textContent = 'Engine analysis running';
    return;
  }
  if (record.status === 'error') {
    $('#coach-content').innerHTML = `<div class="coach-error">${escapeHtml(record.coach)}</div>`;
    $('#coach-status').textContent = 'Analysis unavailable';
    return;
  }
  if (record.status === 'pending') {
    $('#coach-content').innerHTML = `<div class="coach-empty"><div class="coach-empty-icon">⌕</div><strong>Chưa phân tích nước đi này</strong><p>Nhấn Analyze để engine lần lượt đánh giá các nước đi trong PGN đã nhập.</p></div>`;
    $('#coach-status').textContent = 'Analysis pending';
    return;
  }
  if (record.quality && record.analysis) {
    const quality = record.quality;
    const bestSan = bestMoveSan(record.beforeFen, record.analysis.before.bestMove);
    const reply = record.analysis.responseSan;
    const levelHint = settings.coachLevel === 'beginner'
      ? 'Hãy chú ý xem quân nào được bảo vệ và ô nào vừa bị bỏ trống.'
      : settings.coachLevel === 'intermediate'
        ? 'So sánh nước đã đi với phương án engine, sau đó kiểm tra phản hồi tốt nhất của đối thủ.'
        : 'Đánh giá chênh lệch centipawn là chỉ báo thực dụng; cần kiểm tra thêm biến thể và yếu tố chiến lược trước khi kết luận toàn diện.';
    $('#coach-content').innerHTML = `<div class="move-insight"><div class="insight-top"><span class="insight-label">${record.color === 'w' ? 'WHITE MOVE' : 'BLACK MOVE'} · ${Math.floor(record.index / 2) + 1}.${record.color === 'w' ? '' : '…'}</span><span class="quality-pill ${quality.color}">${quality.title}</span></div><div class="played-move">${escapeHtml(record.san)}</div><p class="coach-explanation">${escapeHtml(record.coach)}</p><div class="coach-comparison"><div><span>BEST BEFORE</span><strong>${escapeHtml(bestSan || '—')}</strong></div><div><span>ENGINE REPLY</span><strong>${escapeHtml(reply || '—')}</strong></div></div><div class="coach-tip"><span>COACH NOTE</span><p>${escapeHtml(levelHint)}</p></div><button id="show-label-meaning" class="label-explain">What does ${quality.title} mean? <span>↗</span></button></div>`;
    $('#show-label-meaning')?.addEventListener('click', () => toast(MOVE_LABELS[quality.key].detail));
    $('#coach-status').textContent = `Analysis complete · depth ${record.analysis.after.depth || '—'}`;
  }
}

async function persistCurrentGame() {
  if (!moveRecords.length) return;
  const record = {
    id: currentGameId,
    startedAt,
    updatedAt: Date.now(),
    playerColor: settings.playerColor,
    difficulty: settings.difficulty,
    result: getResultForPlayer(chess, settings.playerColor),
    status: chess.isGameOver() ? 'finished' : 'in-progress',
    pgn: chess.pgn(),
    fen: chess.fen(),
    sanMoves: chess.history(),
    moves: moveRecords
  };
  await saveGame(record);
  games = await getGames();
}

function renderPostGameReport() {
  const panel = $('#postgame-report');
  if (!chess.isGameOver() || activeExercise || moveRecords.some((record) => record.status === 'pending' || record.status === 'analyzing')) {
    panel.classList.add('hidden');
    return;
  }
  const result = getResultForPlayer(chess, settings.playerColor);
  const playerMoves = moveRecords.filter((move) => move.color === settings.playerColor && move.quality);
  const strongMoves = playerMoves.filter((move) => ['best', 'excellent'].includes(move.quality.key));
  const errors = playerMoves.filter((move) => ['mistake', 'blunder'].includes(move.quality.key)).sort((a, b) => b.quality.cpLoss - a.quality.cpLoss);
  const turningPoints = moveRecords.filter((move) => move.quality && move.quality.cpLoss >= 65).sort((a, b) => b.quality.cpLoss - a.quality.cpLoss).slice(0, 3);
  const finalEval = moveRecords.at(-1)?.analysis?.after || latestEvaluation;
  const lessons = errors.slice(0, 3).map((move) => {
    const alternative = bestMoveSan(move.beforeFen, move.analysis?.before?.bestMove);
    return `<li><strong>${escapeHtml(move.san)}</strong> — engine ưu tiên <strong>${escapeHtml(alternative || 'một phương án khác')}</strong>. Xem lại nước đi và phản hồi đối thủ ở vị trí này.</li>`;
  });
  if (!lessons.length && strongMoves.length) {
    strongMoves.slice(0, 3).forEach((move) => lessons.push(`<li><strong>${escapeHtml(move.san)}</strong> được engine đánh giá ${escapeHtml(move.quality.title)}. Hãy xem điều gì khiến lựa chọn này giữ được chất lượng thế cờ.</li>`));
  }
  if (!lessons.length) lessons.push('<li>Chưa có đủ nước đi được phân tích để rút ra bài học cụ thể. Hãy phân tích PGN đầy đủ rồi xem lại các vị trí quan trọng.</li>');
  const bestList = strongMoves.slice(0, 4).map((move) => `<span class="report-move good">${escapeHtml(move.san)} <small>${escapeHtml(move.quality.title)}</small></span>`).join('') || '<span class="report-muted">Chưa có nước đi nổi bật được phân loại.</span>';
  const errorList = errors.slice(0, 4).map((move) => `<span class="report-move bad">${escapeHtml(move.san)} <small>${escapeHtml(move.quality.title)}</small></span>`).join('') || '<span class="report-muted">Không phát hiện Mistake/Blunder ở các nước đã phân tích của bạn.</span>';
  const turningList = turningPoints.map((move) => `<div class="turning-point"><span>${Math.floor(move.index / 2) + 1}.${move.color === 'b' ? '…' : ''}</span><strong>${escapeHtml(move.san)}</strong><small>${escapeHtml(move.quality.title)} · ${move.quality.cpLoss} cp</small></div>`).join('') || '<div class="report-muted">Không có thay đổi đánh giá lớn theo ngưỡng hiện tại.</div>';
  panel.classList.remove('hidden');
  panel.innerHTML = `<div class="report-header"><div><span class="section-kicker">POST-GAME REVIEW</span><h3>Game report</h3><p>${resultLabel(result)} · ${moveRecords.length} plies · Engine evaluation ${displayEvaluation(finalEval)}</p></div><span class="report-result ${result}">${resultLabel(result)}</span></div><div class="report-columns"><div class="report-block"><span class="section-kicker">YOUR BEST MOVES</span><div class="report-moves">${bestList}</div></div><div class="report-block"><span class="section-kicker">YOUR MISTAKES</span><div class="report-moves">${errorList}</div></div></div><div class="report-block report-turning"><span class="section-kicker">KEY TURNING POINTS · BOTH SIDES</span>${turningList}</div><div class="report-block report-lessons"><span class="section-kicker">LESSONS TO REVIEW</span><ol>${lessons.join('')}</ol></div><div class="report-footer">${errors.length ? `${errors.length} vị trí sai lầm của bạn đã được xem xét; ${exercises.filter((exercise) => exercise.gameId === currentGameId).length} bài tập liên quan được lưu trong Training.` : 'Báo cáo chỉ dựa trên các nước đi đã được engine phân tích. Centipawn loss và phân loại có tính ước lượng.'}</div></div>`;
}

function getGameStatus() {
  if (activeExercise) return activeExercise.solved ? 'Bài tập đã hoàn thành.' : 'Tìm nước đi tốt nhất cho bên đang đến lượt.';
  if (aiThinking) return 'AI đang suy nghĩ…';
  if (analysisBusy) return 'Engine đang phân tích…';
  if (chess.isCheckmate()) return `Chiếu hết — ${chess.turn() === 'w' ? 'Đen' : 'Trắng'} thắng.`;
  if (chess.isDraw()) return 'Ván đấu kết thúc hòa.';
  if (chess.isCheck()) return `Vua ${chess.turn() === 'w' ? 'Trắng' : 'Đen'} đang bị chiếu.`;
  return chess.turn() === settings.playerColor ? 'Đến lượt bạn. Hãy chọn một quân cờ.' : 'Đang chờ đối thủ AI.';
}

function getResultForPlayer(position, playerColor) {
  if (!position.isGameOver()) return 'in-progress';
  if (position.isDraw()) return 'draw';
  const winner = position.turn() === 'w' ? 'b' : 'w';
  return winner === playerColor ? 'win' : 'loss';
}

async function finishGame() {
  await persistCurrentGame();
  const mistakes = moveRecords.filter((move) => move.color === settings.playerColor && ['mistake', 'blunder'].includes(move.quality?.key) && move.analysis?.before?.bestMove);
  for (const [index, move] of mistakes.entries()) {
    const exercise = {
      id: `${currentGameId}-exercise-${index}`,
      gameId: currentGameId,
      createdAt: Date.now(),
      title: move.quality.key === 'blunder' ? 'Find the saving move' : 'Find the stronger continuation',
      type: 'missed-best-move',
      prompt: `Trong vị trí trước nước ${move.san}, hãy tìm phương án tốt hơn.`,
      fen: move.beforeFen,
      bestMove: move.analysis.before.bestMove,
      targetSan: bestMoveSan(move.beforeFen, move.analysis.before.bestMove),
      quality: move.quality.key,
      solved: false,
      attempts: 0
    };
    await saveExercise(exercise);
  }
  exercises = await getExercises();
  toast('Ván đấu đã lưu. Bài tập được tạo từ các sai lầm đã xác định.');
  gameNotice = chess.isCheckmate() ? `Chiếu hết — ${chess.turn() === 'w' ? 'Đen' : 'Trắng'} thắng.` : 'Ván đấu kết thúc hòa.';
  renderAll();
}

async function savePreferences() {
  settings.difficulty = $('#setting-difficulty').value;
  settings.playerColor = $('#setting-color').value;
  settings.coachLevel = $('#setting-coach').value;
  settings.engineMode = $('#setting-engine').value;
  await saveSettings(settings);
  applySettingsToControls();
  engine.terminate();
  engine = new EngineManager(settings.engineMode);
  toast('Đã lưu thiết lập.');
  renderAll();
}

function renderHistory() {
  games = games.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  $('#history-count').textContent = `${games.length} games`;
  const completed = games.filter((game) => game.status === 'finished');
  $('#history-summary').innerHTML = `<div class="summary-tile"><span>TOTAL GAMES</span><strong>${games.length}</strong></div><div class="summary-tile"><span>COMPLETED</span><strong>${completed.length}</strong></div><div class="summary-tile"><span>RECENT RESULT</span><strong>${games[0] ? resultLabel(games[0].result) : '—'}</strong></div>`;
  if (!games.length) {
    $('#history-list').innerHTML = '<div class="empty-state"><div>♙</div><strong>Chưa có ván đấu nào</strong><p>Bắt đầu chơi để lịch sử và báo cáo xuất hiện tại đây.</p><button class="primary-button" id="history-start">Start your first game ↗</button></div>';
    $('#history-start')?.addEventListener('click', () => { navigate('play'); startNewGame(); });
    return;
  }
  $('#history-list').innerHTML = games.map((game) => `<div class="history-row"><div class="history-result ${game.result}">${game.result === 'win' ? 'W' : game.result === 'loss' ? 'L' : game.result === 'draw' ? 'D' : '·'}</div><div class="history-game-info"><strong>${escapeHtml(DIFFICULTIES[game.difficulty]?.label || game.difficulty || 'AI game')} <span>· ${game.playerColor === 'w' ? 'White' : 'Black'}</span></strong><small>${new Date(game.startedAt).toLocaleString('vi-VN')} · ${(game.sanMoves || []).length} plies</small></div><div class="history-game-result">${resultLabel(game.result)}</div><button class="table-action" data-history-action="open" data-game-id="${game.id}">Review ↗</button><button class="table-action subtle-action" data-history-action="export" data-game-id="${game.id}">PGN ↓</button></div>`).join('');
}

async function onHistoryAction(event) {
  const button = event.target.closest('[data-history-action]');
  if (!button) return;
  const saved = games.find((game) => game.id === button.dataset.gameId);
  if (!saved) return;
  if (button.dataset.historyAction === 'export') return downloadText(saved.pgn || '', `knightlab-${saved.id}.pgn`, 'application/x-chess-pgn');
  try {
    generation += 1;
    engine.terminate();
    engine = new EngineManager(settings.engineMode);
    chess = new Chess();
    chess.loadPgn(saved.pgn || '');
    moveRecords = saved.moves || [];
    currentGameId = saved.id;
    startedAt = saved.startedAt;
    settings.playerColor = saved.playerColor || 'w';
    settings.difficulty = saved.difficulty || 'medium';
    activeExercise = null;
    reviewIndex = null;
    reviewFen = null;
    flipped = settings.playerColor === 'b';
    latestEvaluation = moveRecords.at(-1)?.analysis?.after || { score: 0, depth: 0 };
    gameNotice = 'Đang xem lại ván cờ đã lưu.';
    applySettingsToControls();
    navigate('play');
    renderAll();
  } catch (error) { toast(`Không thể mở PGN: ${error.message}`); }
}

function renderTraining() {
  const solved = exercises.filter((exercise) => exercise.solved).length;
  $('#training-overview').innerHTML = `<div class="training-stat"><span>EXERCISES</span><strong>${exercises.length}</strong><small>Các vị trí từ ván đấu</small></div><div class="training-stat"><span>COMPLETED</span><strong>${solved}</strong><small>Đã giải đúng</small></div><div class="training-stat"><span>COMPLETION</span><strong>${exercises.length ? Math.round((solved / exercises.length) * 100) : 0}%</strong><small>Tiến độ luyện tập</small></div>`;
  $('#exercise-total').textContent = `${exercises.length} exercises`;
  if (!exercises.length) {
    $('#exercise-list').innerHTML = '<div class="empty-state"><div>♘</div><strong>Chưa có bài tập cá nhân</strong><p>Bài tập sẽ xuất hiện sau khi hệ thống phát hiện Mistake hoặc Blunder trong ván đấu của bạn.</p><button class="outline-button" id="training-play">Play a game ↗</button></div>';
    $('#training-play')?.addEventListener('click', () => navigate('play'));
    return;
  }
  $('#exercise-list').innerHTML = exercises.slice().sort((a, b) => b.createdAt - a.createdAt).map((exercise) => `<article class="exercise-card"><div class="exercise-top"><span class="exercise-type">TACTICAL REVIEW</span><span class="exercise-state ${exercise.solved ? 'solved' : ''}">${exercise.solved ? 'COMPLETED' : 'TO DO'}</span></div><div class="exercise-icon">♟</div><h3>${escapeHtml(exercise.title)}</h3><p>${escapeHtml(exercise.prompt)}</p><div class="exercise-meta"><span>From game ${escapeHtml(exercise.gameId.slice(0, 8))}</span><span>${exercise.attempts || 0} attempts</span></div><button data-exercise-id="${exercise.id}" class="${exercise.solved ? 'outline-button' : 'primary-button'}">${exercise.solved ? 'Practice again' : 'Solve exercise'} ↗</button></article>`).join('');
}

async function onExerciseAction(event) {
  const button = event.target.closest('[data-exercise-id]');
  if (!button) return;
  const exercise = exercises.find((item) => item.id === button.dataset.exerciseId);
  if (!exercise) return;
  try {
    chess = new Chess(exercise.fen);
    settings.playerColor = chess.turn();
    activeExercise = exercise;
    puzzleFeedback = '';
    moveRecords = [];
    currentGameId = exercise.gameId;
    reviewFen = null;
    reviewIndex = null;
    flipped = settings.playerColor === 'b';
    gameNotice = 'Tìm nước đi tốt nhất cho bên đang đến lượt.';
    navigate('play');
    applySettingsToControls();
    renderAll();
  } catch (error) { toast(`Bài tập không hợp lệ: ${error.message}`); }
}

function renderStats() {
  const finished = games.filter((game) => game.status === 'finished');
  const wins = finished.filter((game) => game.result === 'win').length;
  const draws = finished.filter((game) => game.result === 'draw').length;
  const losses = finished.filter((game) => game.result === 'loss').length;
  const moves = games.flatMap((game) => (game.moves || []).filter((move) => move.color === game.playerColor));
  const counts = Object.fromEntries(Object.keys(MOVE_LABELS).map((key) => [key, moves.filter((move) => move.quality?.key === key).length]));
  const avgLosses = moves.filter((move) => move.quality).map((move) => move.quality.cpLoss);
  const averageLoss = avgLosses.length ? Math.round(avgLosses.reduce((a, b) => a + b, 0) / avgLosses.length) : null;
  $('#stats-kpis').innerHTML = `<div class="stat-card"><span>GAMES PLAYED</span><strong>${games.length}</strong><small>${finished.length} completed</small></div><div class="stat-card"><span>WIN RATE</span><strong>${finished.length ? Math.round((wins / finished.length) * 100) : 0}%</strong><small>Excluding draws</small></div><div class="stat-card"><span>BEST MOVES</span><strong>${counts.best + counts.excellent}</strong><small>Best + Excellent</small></div><div class="stat-card"><span>AVG. MOVE LOSS</span><strong>${averageLoss === null ? '—' : averageLoss}</strong><small>Centipawn · estimated</small></div>`;
  const qualityKeys = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];
  const max = Math.max(1, ...qualityKeys.map((key) => counts[key]));
  $('#move-quality-chart').innerHTML = qualityKeys.map((key) => `<div class="quality-row"><span>${MOVE_LABELS[key].title}</span><div class="quality-track"><i class="quality-fill ${key}" style="width:${(counts[key] / max) * 100}%"></i></div><strong>${counts[key]}</strong></div>`).join('');
  const total = Math.max(1, wins + draws + losses);
  $('#result-chart').innerHTML = finished.length ? `<div class="result-ring" style="--win:${wins / total * 100}%;--draw:${draws / total * 100}%;--loss:${losses / total * 100}%"><div><strong>${finished.length}</strong><small>GAMES</small></div></div><div class="result-legend"><span><i class="win-dot"></i>Wins <strong>${wins}</strong></span><span><i class="draw-dot"></i>Draws <strong>${draws}</strong></span><span><i class="loss-dot"></i>Losses <strong>${losses}</strong></span></div>` : '<div class="empty-insight">Chưa có ván nào kết thúc để thống kê kết quả.</div>';
  const errors = moves.filter((move) => ['mistake', 'blunder'].includes(move.quality?.key));
  const signals = errors.length
    ? `<div class="signal-row"><span class="signal-mark">!</span><div><strong>${errors.length} sai lầm đáng chú ý</strong><p>Hãy xem lại các vị trí Mistake và Blunder trong Game History hoặc Training.</p></div></div><div class="signal-row"><span class="signal-mark">↗</span><div><strong>Ưu tiên tính an toàn của quân</strong><p>Trước khi đi, kiểm tra quân nào đang bị tấn công và quân nào đang bảo vệ nó.</p></div></div>`
    : '<div class="empty-insight">Chưa đủ dữ liệu để nhận diện xu hướng. Hãy chơi thêm vài ván để hệ thống tổng hợp các tín hiệu học tập.</div>';
  $('#learning-signals').innerHTML = signals;
}

function resultLabel(result) {
  return ({ win: 'Victory', loss: 'Defeat', draw: 'Draw', 'in-progress': 'In progress' })[result] || '—';
}

function exportCurrentPgn() {
  const pgn = chess.pgn();
  if (!pgn.trim()) return toast('Ván đấu chưa có nước đi để xuất.');
  downloadText(pgn, `knightlab-${currentGameId}.pgn`, 'application/x-chess-pgn');
}

async function importPgnFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const pgn = await file.text();
    const imported = new Chess();
    imported.loadPgn(pgn);
    if (!imported.history().length) throw new Error('PGN không chứa nước đi hợp lệ.');
    generation += 1;
    engine.terminate();
    engine = new EngineManager(settings.engineMode);
    chess = imported;
    moveRecords = [];
    const replay = new Chess();
    for (const san of imported.history()) {
      const beforeFen = replay.fen();
      const move = replay.move(san);
      const record = createMoveRecord(move, beforeFen, replay.fen());
      record.status = 'pending';
      moveRecords.push(record);
    }
    currentGameId = createId();
    startedAt = Date.now();
    settings.playerColor = 'w';
    flipped = false;
    reviewFen = null;
    reviewIndex = null;
    gameNotice = 'PGN đã nhập. Nhấn Analyze để phân tích vị trí, hoặc xem lại từng nước.';
    navigate('play');
    renderAll();
    await persistCurrentGame();
    toast('Đã nhập PGN. Các nước đi được lưu; có thể phân tích vị trí từng nước.');
  } catch (error) { toast(`Không thể nhập PGN: ${error.message}`); }
  finally { event.target.value = ''; }
}

function downloadText(text, filename, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('visible'), 3600);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

init().catch((error) => {
  console.error(error);
  toast(`Không thể khởi tạo ứng dụng: ${error.message}`);
});
