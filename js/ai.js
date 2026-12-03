const CAPTURE_VALUE_BONUS = {
  p: 0.25,
  n: 0.45,
  b: 0.45,
  r: 0.65,
  q: 0.9,
  k: 0,
};

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PIECE_SQUARE_TABLES = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

const KING_ENDGAME_TABLE = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

const SEARCH_PROFILES = {
  medium: { maxDepth: 2, qDepth: 0, noiseCp: 70, defaultTimeLimitMs: 180 },
  hard: { maxDepth: 3, qDepth: 2, noiseCp: 12, defaultTimeLimitMs: 250 },
};

const MATE_SCORE = 100000;
const INFINITY_SCORE = 1000000;

export const AI_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

function chooseEasyMove(moves, rng) {
  let totalWeight = 0;
  const weighted = moves.map((move) => {
    let weight = 1.0;

    if (move.captured) {
      weight += 1.5 + (CAPTURE_VALUE_BONUS[move.captured] || 0);
    }
    if (move.promotion) {
      weight += move.promotion === 'q' ? 1.4 : 0.3;
    }
    if (move.san && move.san.includes('+')) {
      weight += 0.35;
    }

    totalWeight += weight;
    return { move, weight };
  });

  let roll = rng() * totalWeight;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll <= 0) {
      return entry.move;
    }
  }

  return weighted[weighted.length - 1].move;
}

function evaluatePosition(chess) {
  const board = chess.board();
  let score = 0;
  let hasQueen = false;
  let whiteKing = null;
  let blackKing = null;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      if (piece.type === 'k') {
        if (piece.color === 'w') whiteKing = [r, f];
        else blackKing = [r, f];
        continue;
      }
      if (piece.type === 'q') hasQueen = true;
      const idx = piece.color === 'w' ? r * 8 + f : (7 - r) * 8 + f;
      const value = PIECE_VALUES[piece.type] + PIECE_SQUARE_TABLES[piece.type][idx];
      score += piece.color === 'w' ? value : -value;
    }
  }

  const kingTable = hasQueen ? PIECE_SQUARE_TABLES.k : KING_ENDGAME_TABLE;
  if (whiteKing) {
    score += PIECE_VALUES.k + kingTable[whiteKing[0] * 8 + whiteKing[1]];
  }
  if (blackKing) {
    score -= PIECE_VALUES.k + kingTable[(7 - blackKing[0]) * 8 + blackKing[1]];
  }

  return chess.turn() === 'w' ? score : -score;
}

function scoreSanMove(san, pvSan) {
  if (san === pvSan) return 10000;
  let priority = 0;
  if (san.endsWith('#')) priority += 5000;
  if (san.includes('x')) {
    priority += /^[a-h]x/.test(san) ? 250 : 200;
  }
  if (san.includes('=Q')) priority += 180;
  else if (san.includes('=')) priority += 120;
  if (san.endsWith('+')) priority += 40;
  return priority;
}

function orderSanMoves(moves, pvSan = null) {
  return moves.sort((a, b) => scoreSanMove(b, pvSan) - scoreSanMove(a, pvSan));
}

function checkSearchTimeout(ctx) {
  ctx.nodes += 1;
  if (ctx.canAbort && (ctx.nodes & 63) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
  }
  return ctx.aborted;
}

function searchQuiescence(chess, alpha, beta, qDepth, ctx) {
  if (checkSearchTimeout(ctx)) return alpha;

  const inCheck = chess.inCheck();
  let moves;

  if (inCheck) {
    if (qDepth <= 0) {
      return chess.moves().length === 0 ? -MATE_SCORE : evaluatePosition(chess);
    }
    moves = orderSanMoves(chess.moves());
    if (moves.length === 0) return -MATE_SCORE;
  } else {
    const standPat = evaluatePosition(chess);
    if (standPat >= beta) return beta;
    if (standPat + 950 < alpha) return alpha;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;
    moves = orderSanMoves(chess.moves().filter((san) => san.includes('x') || san.includes('=')));
  }

  for (const san of moves) {
    if (san.endsWith('#')) return MATE_SCORE;
    chess.move(san);
    let score;
    try {
      score = -searchQuiescence(chess, -beta, -alpha, qDepth - 1, ctx);
    } finally {
      chess.undo();
    }
    if (ctx.aborted) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function searchNegamax(chess, depth, alpha, beta, qDepth, ctx) {
  if (checkSearchTimeout(ctx)) return alpha;

  if (chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves() || chess.isInsufficientMaterial()) {
    return 0;
  }

  if (depth === 0) {
    return qDepth > 0 ? searchQuiescence(chess, alpha, beta, qDepth, ctx) : evaluatePosition(chess);
  }

  const moves = orderSanMoves(chess.moves());
  if (moves.length === 0) {
    return chess.inCheck() ? -(MATE_SCORE + depth) : 0;
  }

  for (const san of moves) {
    if (san.endsWith('#')) return MATE_SCORE + depth;
    chess.move(san);
    let score;
    try {
      score = -searchNegamax(chess, depth - 1, -beta, -alpha, qDepth, ctx);
    } finally {
      chess.undo();
    }
    if (ctx.aborted) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function searchRootAtDepth(chess, rootSans, depth, qDepth, noiseCp, pvSan, ctx) {
  const ordered = orderSanMoves([...rootSans], pvSan);
  const scoredMoves = [];
  let bestRawScore = -INFINITY_SCORE;

  for (const san of ordered) {
    if (san.endsWith('#')) {
      return [{ san, score: MATE_SCORE + depth }];
    }

    const effectiveNoise = Math.abs(bestRawScore) >= MATE_SCORE - 1000 ? 0 : noiseCp;
    const childBeta = bestRawScore === -INFINITY_SCORE
      ? INFINITY_SCORE
      : -(bestRawScore - effectiveNoise - 1);

    chess.move(san);
    let score;
    try {
      score = -searchNegamax(chess, depth - 1, -INFINITY_SCORE, childBeta, qDepth, ctx);
    } finally {
      chess.undo();
    }

    if (ctx.aborted) return null;

    scoredMoves.push({ san, score });
    if (score > bestRawScore) {
      bestRawScore = score;
    }
  }

  return scoredMoves;
}

function pickFromScoredMoves(scoredMoves, noiseCp, rng) {
  let bestScore = -INFINITY_SCORE;
  for (const entry of scoredMoves) {
    if (entry.score > bestScore) {
      bestScore = entry.score;
    }
  }

  if (Math.abs(bestScore) >= MATE_SCORE - 1000 || noiseCp <= 0) {
    const topMoves = scoredMoves.filter((entry) => entry.score === bestScore);
    const idx = Math.min(topMoves.length - 1, Math.floor(rng() * topMoves.length));
    return topMoves[idx].san;
  }

  const candidates = scoredMoves.filter((entry) => entry.score >= bestScore - noiseCp);
  let chosen = candidates[0];
  let bestNoisy = -INFINITY_SCORE;

  for (const entry of candidates) {
    const noisy = entry.score + (rng() - 0.5) * noiseCp;
    if (noisy > bestNoisy) {
      bestNoisy = noisy;
      chosen = entry;
    }
  }

  return chosen.san;
}

function chooseSearchMove(chess, verboseMoves, { difficulty, rng, timeLimitMs }) {
  const profile = SEARCH_PROFILES[difficulty];
  const limitMs = Number.isFinite(timeLimitMs) && timeLimitMs > 0
    ? timeLimitMs
    : profile.defaultTimeLimitMs;
  const ctx = {
    nodes: 0,
    deadline: Date.now() + limitMs,
    canAbort: false,
    aborted: false,
  };

  const rootSans = verboseMoves.map((move) => move.san);
  let completedScored = null;
  let pvSan = null;

  for (let depth = 1; depth <= profile.maxDepth; depth++) {
    ctx.canAbort = depth > 1;
    ctx.aborted = false;
    const result = searchRootAtDepth(
      chess,
      rootSans,
      depth,
      profile.qDepth,
      profile.noiseCp,
      pvSan,
      ctx,
    );
    if (!result) break;

    completedScored = result;
    let bestEntry = result[0];
    for (const entry of result) {
      if (entry.score > bestEntry.score) bestEntry = entry;
    }
    pvSan = bestEntry.san;
    if (bestEntry.score >= MATE_SCORE - 1000) break;
  }

  return pickFromScoredMoves(completedScored, profile.noiseCp, rng);
}

/**
 * Picks a legal move for the computer opponent.
 * @param {import('../vendor/chess.js').Chess} chess
 * @param {{ difficulty?: 'easy'|'medium'|'hard', rng?: () => number, timeLimitMs?: number } | (() => number)} [optionsOrRng]
 * @returns {object|null} Verbose chess.js move object or null if no legal moves
 */
export function chooseComputerMove(chess, optionsOrRng = {}) {
  const options = typeof optionsOrRng === 'function'
    ? { difficulty: 'easy', rng: optionsOrRng }
    : optionsOrRng || {};
  const difficulty = AI_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;

  const verboseMoves = chess.moves({ verbose: true });
  if (!verboseMoves.length) return null;
  if (verboseMoves.length === 1) return verboseMoves[0];

  if (difficulty === 'easy') {
    return chooseEasyMove(verboseMoves, rng);
  }

  const mateMove = verboseMoves.find((move) => move.san && move.san.endsWith('#'));
  if (mateMove) return mateMove;

  const bestSan = chooseSearchMove(chess, verboseMoves, {
    difficulty,
    rng,
    timeLimitMs: options.timeLimitMs,
  });
  return verboseMoves.find((move) => move.san === bestSan) || verboseMoves[0];
}
