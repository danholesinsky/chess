import assert from 'node:assert/strict';
import {
  Chess,
  createFreestyleBoard,
  getFreestylePiece,
  moveFreestylePiece,
  evaluateFreestylePosition,
  evaluateGameState,
  getCapturedSquare,
  getCastlingRookMove,
  explainInvalidMove,
  formatMoveCs,
  formatHistoryMoveCs,
} from '../js/engine.js';
import { AI_DIFFICULTIES, chooseComputerMove } from '../js/ai.js';
import { computeAnimationDuration } from '../js/animator.js';
import { PIECE_SVGS, PIECE_NAMES_CS } from '../js/pieces.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test('Regression FEN 1: checkmate with bishop on b2', () => {
  const chess = new Chess('8/5Q2/2P5/2PP1k1p/1R3ppP/8/PB1P4/5K2 b - - 0 1');
  const gs = evaluateGameState(chess);
  assert.equal(gs.inCheck, true);
  assert.equal(chess.moves().length, 0);
  assert.equal(gs.over, true);
  assert.equal(gs.status, 'checkmate');
  assert.equal(gs.winner, 'w');
  assert.equal(gs.checkedKingSquare, 'f5');
});

test('Regression FEN 2: NOT checkmate without bishop on b2 (Ke5 is legal)', () => {
  const chess = new Chess('8/5Q2/2P5/2PP1k1p/1R3ppP/8/P2P4/5K2 b - - 0 1');
  const gs = evaluateGameState(chess);
  assert.equal(gs.inCheck, true);
  assert.equal(gs.over, false);
  assert.equal(gs.status, 'check');
  assert.equal(gs.winner, null);
  const moves = chess.moves();
  assert.ok(moves.includes('Ke5'), `Expected Ke5 in legal moves, got: ${moves.join(', ')}`);
});

test('Stalemate is strictly stalemate (draw), NEVER checkmate', () => {
  const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const gs = evaluateGameState(chess);
  assert.equal(gs.over, true);
  assert.equal(gs.inCheck, false);
  assert.equal(gs.status, 'stalemate');
  assert.notEqual(gs.status, 'checkmate');
  assert.equal(gs.winner, null);
});

test('Insufficient material detected as draw', () => {
  const chess = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  const gs = evaluateGameState(chess);
  assert.equal(gs.over, true);
  assert.equal(gs.status, 'draw');
  assert.equal(gs.winner, null);
});

test('En passant captured square points to actual captured pawn square', () => {
  const chess = new Chess('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3');
  const epMove = chess.moves({ square: 'e5', verbose: true }).find((m) => m.to === 'd6');
  assert.ok(epMove, 'En passant move e5xd6 should be legal');
  assert.equal(getCapturedSquare(epMove), 'd5');
  assert.match(formatMoveCs(epMove), /mimochodem/);
});

test('Castling rook moves resolved for both kingside and queenside', () => {
  const chess = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const moves = chess.moves({ square: 'e1', verbose: true });
  const oo = moves.find((m) => m.to === 'g1');
  const ooo = moves.find((m) => m.to === 'c1');
  assert.deepEqual(getCastlingRookMove(oo), { from: 'h1', to: 'f1', side: 'k' });
  assert.deepEqual(getCastlingRookMove(ooo), { from: 'a1', to: 'd1', side: 'q' });
});

test('Pawn promotion offers all 4 standard pieces (q, r, b, n)', () => {
  const chess = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  const promos = chess.moves({ square: 'a7', verbose: true }).filter((m) => m.to === 'a8');
  const types = promos.map((m) => m.promotion).sort();
  assert.deepEqual(types, ['b', 'n', 'q', 'r']);
});

test('Invalid move explanations handle check, pin, and illegal geometry', () => {
  // King in check
  const checkChess = new Chess('4k3/8/8/8/8/8/4r3/4K2R w - - 0 1');
  const msgCheck = explainInvalidMove(checkChess, 'h1', 'h2');
  assert.match(msgCheck, /šachu/i);

  // Pinned rook on e2 blocking black rook on e8 from white king on e1
  const pinChess = new Chess('4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1');
  const msgPin = explainInvalidMove(pinChess, 'e2', 'd2');
  assert.match(msgPin, /šachu/i);

  // Normal illegal geometry
  const startChess = new Chess();
  const msgGeom = explainInvalidMove(startChess, 'e2', 'e5');
  assert.match(msgGeom, /nemůže/i);
});

test('Kid-friendly AI picks legal moves with randomness and mild capture preference', () => {
  // Position where Black has a capture (d5xe4) and many quiet moves
  const chess = new Chess('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2');
  let captures = 0;
  let quiet = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    const move = chooseComputerMove(chess, () => (i + 0.5) / N);
    assert.ok(move);
    if (move.captured) captures += 1;
    else quiet += 1;
  }
  assert.ok(captures > 0, 'AI should sometimes capture');
  assert.ok(quiet > 0, 'AI should also play non-captures (high randomness)');
  assert.ok(captures / N < 0.5, 'AI should not deterministically always capture');
});

test('Animation duration stays within 420-650 ms (normal) and 130-160 ms (reduced)', () => {
  const shortMove = { from: 'e2', to: 'e3', piece: 'p' };
  const knightMove = { from: 'g1', to: 'f3', piece: 'n' };
  const longMove = { from: 'a1', to: 'h8', piece: 'q' };

  for (const m of [shortMove, knightMove, longMove]) {
    const dNormal = computeAnimationDuration(m, false);
    const dReduced = computeAnimationDuration(m, true);
    assert.ok(dNormal >= 420 && dNormal <= 650, `Normal duration ${dNormal} out of range`);
    assert.ok(dReduced >= 130 && dReduced <= 160, `Reduced duration ${dReduced} out of range`);
  }
});

test('All 12 chess pieces have valid SVG data URIs and Czech names', () => {
  const expectedCodes = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'];
  for (const code of expectedCodes) {
    assert.ok(PIECE_SVGS[code]?.startsWith('data:image/svg+xml;charset=utf-8,'), `Missing SVG for ${code}`);
  }
  for (const t of ['p', 'n', 'b', 'r', 'q', 'k']) {
    assert.ok(typeof PIECE_NAMES_CS[t] === 'string' && PIECE_NAMES_CS[t].length > 0);
  }
});

test('AI_DIFFICULTIES defines easy, medium, hard and unknown difficulty falls back safely', () => {
  assert.deepEqual(AI_DIFFICULTIES, ['easy', 'medium', 'hard']);
  const chess = new Chess();
  const move = chooseComputerMove(chess, { difficulty: 'nonexistent', rng: () => 0.5 });
  assert.ok(move && chess.moves().includes(move.san));
});

test('Medium and hard AI find mate-in-1 immediately', () => {
  for (const difficulty of ['medium', 'hard']) {
    const chess = new Chess('3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1');
    const move = chooseComputerMove(chess, { difficulty, rng: () => 0.5 });
    assert.ok(move, `Expected a move for ${difficulty}`);
    assert.equal(move.from, 'd8');
    assert.equal(move.to, 'd1');
    assert.equal(move.san, 'Rd1#');
  }
});

test('Medium and hard AI capture an undefended queen', () => {
  for (const difficulty of ['medium', 'hard']) {
    const chess = new Chess('3rk3/8/8/8/3Q4/8/8/4K3 b - - 0 1');
    const move = chooseComputerMove(chess, { difficulty, rng: () => 0.5 });
    assert.ok(move, `Expected a move for ${difficulty}`);
    assert.equal(move.san, 'Rxd4');
  }
});

test('Medium and hard AI avoid hanging the queen on e4', () => {
  for (const difficulty of ['medium', 'hard']) {
    const chess = new Chess('r1b1kbnr/pppp1ppp/2n5/4q3/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 0 4');
    const move = chooseComputerMove(chess, { difficulty, rng: () => 0.5 });
    assert.ok(move, `Expected a move for ${difficulty}`);
    assert.notEqual(move.san, 'Qxe4+');
    assert.notEqual(move.san, 'Qxe4');
  }
});

test('Medium and hard AI defend against immediate Scholar\'s mate threat', () => {
  for (const difficulty of ['medium', 'hard']) {
    const chess = new Chess('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 4');
    const move = chooseComputerMove(chess, { difficulty, rng: () => 0.5 });
    assert.ok(move, `Expected a move for ${difficulty}`);
    chess.move(move);
    assert.equal(
      chess.moves().includes('Qxf7#'),
      false,
      `${difficulty} played ${move.san}, leaving Qxf7# open`,
    );
  }
});

test('chooseComputerMove preserves chess FEN and move history across all difficulties', () => {
  for (const difficulty of AI_DIFFICULTIES) {
    const chess = new Chess();
    chess.move('e4');
    chess.move('e5');
    chess.move('Nf3');
    const beforeFen = chess.fen();
    const beforeHistory = chess.history();

    const move = chooseComputerMove(chess, { difficulty, rng: () => 0.5 });
    assert.ok(move);
    assert.equal(chess.fen(), beforeFen);
    assert.deepEqual(chess.history(), beforeHistory);
  }
});

test('Hard AI completes middlegame search well under 1000 ms', () => {
  const chess = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R b KQkq - 0 5');
  const startMs = performance.now();
  const move = chooseComputerMove(chess, { difficulty: 'hard', rng: () => 0.5 });
  const elapsedMs = performance.now() - startMs;
  assert.ok(move && chess.moves().includes(move.san));
  assert.ok(elapsedMs < 1000, `Hard AI took ${elapsedMs.toFixed(1)} ms`);
});

test('Freestyle board allows arbitrary moves without rule validation', () => {
  const board = createFreestyleBoard();
  assert.deepEqual(getFreestylePiece(board, 'a1'), { square: 'a1', type: 'r', color: 'w' });
  assert.equal(getFreestylePiece(board, 'e4'), null);

  // Move white rook directly over pieces onto empty square
  const m1 = moveFreestylePiece(board, 'a1', 'e4');
  assert.deepEqual(m1, { from: 'a1', to: 'e4', piece: 'r', color: 'w', captured: undefined });
  assert.equal(getFreestylePiece(board, 'a1'), null);
  assert.deepEqual(getFreestylePiece(board, 'e4'), { square: 'e4', type: 'r', color: 'w' });

  // Move black pawn backwards / onto white king (capture)
  const m2 = moveFreestylePiece(board, 'd7', 'e1');
  assert.deepEqual(m2, { from: 'd7', to: 'e1', piece: 'p', color: 'b', captured: 'k' });
  assert.deepEqual(getFreestylePiece(board, 'e1'), { square: 'e1', type: 'p', color: 'b' });
  assert.equal(formatHistoryMoveCs(m2), 'Pěšec d7 × e1');

  // Same square or empty origin returns null
  assert.equal(moveFreestylePiece(board, 'e4', 'e4'), null);
  assert.equal(moveFreestylePiece(board, 'a1', 'a2'), null);
});

test('Freestyle evaluation recognizes starting position as real', () => {
  const board = createFreestyleBoard();
  const ev = evaluateFreestylePosition(board);
  assert.equal(ev.isReal, true);
  assert.equal(ev.situation, 'Základní postavení');
  assert.deepEqual(ev.issues, []);
});

test('Freestyle evaluation flags impossible positions with clear reasons', () => {
  // Missing king
  const noKing = createFreestyleBoard();
  moveFreestylePiece(noKing, 'd1', 'e8');
  const evNoKing = evaluateFreestylePosition(noKing);
  assert.equal(evNoKing.isReal, false);
  assert.ok(evNoKing.issues.some((m) => /Chybí černý král/.test(m)));

  // Adjacent kings
  const adjKings = createFreestyleBoard();
  moveFreestylePiece(adjKings, 'e1', 'e4');
  moveFreestylePiece(adjKings, 'e8', 'e5');
  const evAdj = evaluateFreestylePosition(adjKings);
  assert.equal(evAdj.isReal, false);
  assert.ok(evAdj.issues.some((m) => /vedle sebe/.test(m)));

  // Pawn on rank 8
  const pawn8 = createFreestyleBoard();
  moveFreestylePiece(pawn8, 'a8', 'a6');
  moveFreestylePiece(pawn8, 'a2', 'a8');
  const evPawn8 = evaluateFreestylePosition(pawn8);
  assert.equal(evPawn8.isReal, false);
  assert.ok(evPawn8.issues.some((m) => /1\. ani 8\. řadě/.test(m)));

  // Same-color bishops with all 8 pawns present
  const sameBishops = createFreestyleBoard();
  moveFreestylePiece(sameBishops, 'c1', 'd3'); // c1 is dark, d3 is light (same as f1)
  const evBishops = evaluateFreestylePosition(sameBishops);
  assert.equal(evBishops.isReal, false);
  assert.ok(evBishops.issues.some((m) => /oba střelce na polích stejné barvy/.test(m)));

  // Both kings in check simultaneously
  const bothCheck = new Chess('4k3/4R3/8/8/8/8/4r3/4K3 w - - 0 1', { skipValidation: true }).board();
  const evBoth = evaluateFreestylePosition(bothCheck);
  assert.equal(evBoth.isReal, false);
  assert.ok(evBoth.issues.some((m) => /Oba králové jsou v šachu/.test(m)));

  // Impossible double check by two knights
  const twoKnights = new Chess('4k3/8/3N1N2/8/8/8/8/4K3 w - - 0 1', { skipValidation: true }).board();
  const evKnights = evaluateFreestylePosition(twoKnights);
  assert.equal(evKnights.isReal, false);
  assert.ok(evKnights.issues.some((m) => /dvojitý šach/.test(m)));
});

test('Freestyle evaluation names checkmate, check, double check, stalemate, draw, and castling', () => {
  // Back-rank checkmate
  const mateBoard = new Chess('6k1/5ppp/8/8/8/8/8/3R2K1 b - - 0 1').board();
  moveFreestylePiece(mateBoard, 'd1', 'd8');
  const evMate = evaluateFreestylePosition(mateBoard);
  assert.equal(evMate.isReal, true);
  assert.match(evMate.situation, /Šachmat.*bílý/);
  assert.equal(evMate.checkedKingSquare, 'g8');

  // Double check (rook + knight)
  const dblCheck = new Chess('4k3/8/3N4/8/8/8/4R3/4K3 b - - 0 1').board();
  const evDbl = evaluateFreestylePosition(dblCheck);
  assert.equal(evDbl.isReal, true);
  assert.match(evDbl.situation, /Dvojitý šach/);
  assert.equal(evDbl.checkedKingSquare, 'e8');

  // Stalemate for black
  const staleBoard = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').board();
  const evStale = evaluateFreestylePosition(staleBoard);
  assert.equal(evStale.isReal, true);
  assert.match(evStale.situation, /Pat.*černý/);

  // Insufficient material
  const drawBoard = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1').board();
  const evDraw = evaluateFreestylePosition(drawBoard);
  assert.equal(evDraw.isReal, true);
  assert.match(evDraw.situation, /nedostatek materiálu/);

  // Castled white + castling-ready black + pawn near promotion
  const castleBoard = new Chess('r3k2r/P7/8/8/8/8/5P2/5RK1 w - - 0 1').board();
  const evCastle = evaluateFreestylePosition(castleBoard);
  assert.equal(evCastle.isReal, true);
  assert.ok(evCastle.tags.includes('Malá rošáda (bílý)'));
  assert.ok(evCastle.tags.includes('Černý může udělat malou rošádu'));
  assert.ok(evCastle.tags.includes('Černý může udělat velkou rošádu'));
  assert.ok(evCastle.tags.includes('Bílý pěšec před proměnou'));

  // Without f2 pawn, white rook on f1 attacks f8 so black cannot castle kingside
  const blockedCastleBoard = new Chess('r3k2r/P7/8/8/8/8/8/5RK1 w - - 0 1').board();
  const evBlocked = evaluateFreestylePosition(blockedCastleBoard);
  assert.equal(evBlocked.tags.includes('Černý může udělat malou rošádu'), false);
  assert.ok(evBlocked.tags.includes('Černý může udělat velkou rošádu'));
});

console.log(`\nAll ${passed} tests passed!`);
