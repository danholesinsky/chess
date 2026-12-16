import { Chess } from '../vendor/chess.js';
import { PIECE_NAMES_CS, PIECE_NAMES_ACC_CS } from './pieces.js';

export { Chess };

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToIndices(sq) {
  if (typeof sq !== 'string' || sq.length !== 2) return null;
  const col = FILES.indexOf(sq[0]);
  const row = RANKS.indexOf(sq[1]);
  if (col === -1 || row === -1) return null;
  return { row, col };
}

export function createFreestyleBoard() {
  return new Chess().board().map((row) =>
    row.map((cell) => (cell ? { square: cell.square, type: cell.type, color: cell.color } : null)),
  );
}

export function getFreestylePiece(board, sq) {
  const pos = squareToIndices(sq);
  if (!pos) return null;
  return board[pos.row][pos.col];
}

export function moveFreestylePiece(board, from, to) {
  const fromPos = squareToIndices(from);
  const toPos = squareToIndices(to);
  if (!fromPos || !toPos || from === to) return null;

  const piece = board[fromPos.row][fromPos.col];
  if (!piece) return null;

  const target = board[toPos.row][toPos.col];
  board[fromPos.row][fromPos.col] = null;
  board[toPos.row][toPos.col] = { square: to, type: piece.type, color: piece.color };

  return {
    from,
    to,
    piece: piece.type,
    color: piece.color,
    captured: target ? target.type : undefined,
  };
}

const STARTING_PLACEMENT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

export function boardToPlacementFen(board) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += cell.color === 'w' ? cell.type.toUpperCase() : cell.type.toLowerCase();
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }
  return rows.join('/');
}

function collectFreestyleLegalityIssues(board, placementFen) {
  const issues = [];
  const kings = { w: [], b: [] };
  const pawns = { w: [], b: [] };
  const bishops = { w: [], b: [] };
  const invalidPawnSquares = [];
  let totalPieces = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      totalPieces += 1;
      if (cell.type === 'k') kings[cell.color].push({ ...cell, r, c });
      if (cell.type === 'p') {
        pawns[cell.color].push({ ...cell, r, c });
        if (r === 0 || r === 7) invalidPawnSquares.push(cell.square);
      }
      if (cell.type === 'b') bishops[cell.color].push({ ...cell, r, c, sqColor: (r + c) % 2 });
    }
  }

  if (kings.w.length !== 1) {
    issues.push(
      kings.w.length === 0
        ? 'Chybí bílý král — v opravdových šachách musí být na šachovnici oba králové.'
        : 'Na šachovnici je více bílých králů — v šachách má každý hráč jen jednoho.'
    );
  }
  if (kings.b.length !== 1) {
    issues.push(
      kings.b.length === 0
        ? 'Chybí černý král — v opravdových šachách musí být na šachovnici oba králové.'
        : 'Na šachovnici je více černých králů — v šachách má každý hráč jen jednoho.'
    );
  }

  if (invalidPawnSquares.length > 0) {
    issues.push(
      `Pěšec nemůže stát na 1. ani 8. řadě (${invalidPawnSquares.join(', ')}) — na konci šachovnice se vždy promění.`
    );
  }

  for (const color of ['w', 'b']) {
    if (bishops[color].length === 2 && pawns[color].length === 8) {
      if (bishops[color][0].sqColor === bishops[color][1].sqColor) {
        const label = color === 'w' ? 'Bílý' : 'Černý';
        issues.push(
          `${label} má oba střelce na polích stejné barvy a nechybí mu žádný pěšec — střelec barvu pole nikdy nezmění.`
        );
      }
    }
  }

  const whiteKing = kings.w.length === 1 ? kings.w[0] : null;
  const blackKing = kings.b.length === 1 ? kings.b[0] : null;
  if (whiteKing && blackKing) {
    if (Math.abs(whiteKing.r - blackKing.r) <= 1 && Math.abs(whiteKing.c - blackKing.c) <= 1) {
      issues.push('Králové stojí hned vedle sebe — v šachách král nesmí vstoupit do šachu.');
    }
  }

  let probe = null;
  let whiteAttackers = [];
  let blackAttackers = [];
  if (whiteKing && blackKing) {
    probe = new Chess();
    try {
      probe.load(`${placementFen} w - - 0 1`, { skipValidation: true });
      whiteAttackers = probe.attackers(whiteKing.square, 'b');
      blackAttackers = probe.attackers(blackKing.square, 'w');
    } catch {
      probe = null;
    }
  }

  if (whiteAttackers.length > 0 && blackAttackers.length > 0) {
    issues.push('Oba králové jsou v šachu najednou — v opravdové partii může být v šachu vždy jen jeden.');
  }

  for (const [attackers, kingLabel] of [
    [whiteAttackers, 'bílého'],
    [blackAttackers, 'černého'],
  ]) {
    if (attackers.length > 2) {
      issues.push(`Na ${kingLabel} krále útočí víc než dvě figurky najednou — v opravdové partii je možný nejvýš dvojitý šach.`);
    } else if (attackers.length === 2 && probe) {
      const hasSlider = attackers.some((sq) => {
        const p = probe.get(sq);
        return p && (p.type === 'q' || p.type === 'r' || p.type === 'b');
      });
      if (!hasSlider) {
        issues.push(`Na ${kingLabel} krále dávají šach dvě figurky, které nemohou vytvořit dvojitý šach najednou.`);
      }
    }
  }

  return { issues, whiteKing, blackKing, whiteAttackers, blackAttackers, probe, totalPieces };
}

function detectFreestyleTags(board, probe, whiteAttackers, blackAttackers, totalPieces) {
  const tags = [];
  const pieceAt = (sq) => getFreestylePiece(board, sq);
  const hasPiece = (sq, color, type) => {
    const p = pieceAt(sq);
    return Boolean(p && p.color === color && p.type === type);
  };

  if (hasPiece('g1', 'w', 'k') && hasPiece('f1', 'w', 'r')) tags.push('Malá rošáda (bílý)');
  if (hasPiece('c1', 'w', 'k') && hasPiece('d1', 'w', 'r')) tags.push('Velká rošáda (bílý)');
  if (hasPiece('g8', 'b', 'k') && hasPiece('f8', 'b', 'r')) tags.push('Malá rošáda (černý)');
  if (hasPiece('c8', 'b', 'k') && hasPiece('d8', 'b', 'r')) tags.push('Velká rošáda (černý)');

  if (probe) {
    const canCastlePath = (enemy, squares) => squares.every((sq) => !probe.isAttacked(sq, enemy));
    if (
      whiteAttackers.length === 0 &&
      hasPiece('e1', 'w', 'k') &&
      hasPiece('h1', 'w', 'r') &&
      !pieceAt('f1') &&
      !pieceAt('g1') &&
      canCastlePath('b', ['f1', 'g1'])
    ) {
      tags.push('Bílý může udělat malou rošádu');
    }
    if (
      whiteAttackers.length === 0 &&
      hasPiece('e1', 'w', 'k') &&
      hasPiece('a1', 'w', 'r') &&
      !pieceAt('b1') &&
      !pieceAt('c1') &&
      !pieceAt('d1') &&
      canCastlePath('b', ['c1', 'd1'])
    ) {
      tags.push('Bílý může udělat velkou rošádu');
    }
    if (
      blackAttackers.length === 0 &&
      hasPiece('e8', 'b', 'k') &&
      hasPiece('h8', 'b', 'r') &&
      !pieceAt('f8') &&
      !pieceAt('g8') &&
      canCastlePath('w', ['f8', 'g8'])
    ) {
      tags.push('Černý může udělat malou rošádu');
    }
    if (
      blackAttackers.length === 0 &&
      hasPiece('e8', 'b', 'k') &&
      hasPiece('a8', 'b', 'r') &&
      !pieceAt('b8') &&
      !pieceAt('c8') &&
      !pieceAt('d8') &&
      canCastlePath('w', ['c8', 'd8'])
    ) {
      tags.push('Černý může udělat velkou rošádu');
    }
  }

  let whiteNearPromo = false;
  let blackNearPromo = false;
  for (let c = 0; c < 8; c++) {
    const r7 = board[1][c];
    if (r7 && r7.color === 'w' && r7.type === 'p') whiteNearPromo = true;
    const r2 = board[6][c];
    if (r2 && r2.color === 'b' && r2.type === 'p') blackNearPromo = true;
  }
  if (whiteNearPromo) tags.push('Bílý pěšec před proměnou');
  if (blackNearPromo) tags.push('Černý pěšec před proměnou');

  if (totalPieces <= 6) {
    tags.push('Koncovka');
  }

  return tags;
}

export function evaluateFreestylePosition(board) {
  const placementFen = boardToPlacementFen(board);
  const { issues, whiteKing, blackKing, whiteAttackers, blackAttackers, probe, totalPieces } =
    collectFreestyleLegalityIssues(board, placementFen);

  if (issues.length > 0) {
    return {
      isReal: false,
      tone: 'danger',
      situation: 'Nereálná pozice',
      detail: 'Takové rozestavení nemůže v opravdové šachové partii vzniknout.',
      issues,
      tags: [],
      checkedKingSquare: null,
    };
  }

  if (placementFen === STARTING_PLACEMENT_FEN) {
    return {
      isReal: true,
      tone: 'normal',
      situation: 'Základní postavení',
      detail: 'Všechny figurky jsou na svých startovních polích, partie může začít.',
      issues: [],
      tags: [],
      checkedKingSquare: null,
    };
  }

  const tags = detectFreestyleTags(board, probe, whiteAttackers, blackAttackers, totalPieces);
  const evalForTurn = (turn) => {
    const chess = new Chess();
    try {
      chess.load(`${placementFen} ${turn} - - 0 1`);
      return evaluateGameState(chess);
    } catch {
      return null;
    }
  };

  if (whiteAttackers.length > 0 || blackAttackers.length > 0) {
    const checkedColor = whiteAttackers.length > 0 ? 'w' : 'b';
    const attackers = checkedColor === 'w' ? whiteAttackers : blackAttackers;
    const gs = evalForTurn(checkedColor);
    const checkedKingSq = checkedColor === 'w' ? whiteKing.square : blackKing.square;

    if (gs && gs.status === 'checkmate') {
      const winnerLabel = gs.winner === 'w' ? 'bílý' : 'černý';
      const loserLabel = checkedColor === 'w' ? 'Bílý' : 'Černý';
      return {
        isReal: true,
        tone: 'success',
        situation: `Šachmat! Vyhrává ${winnerLabel}`,
        detail: `${loserLabel} král je v šachu a nemá žádný únik.`,
        issues: [],
        tags,
        checkedKingSquare: checkedKingSq,
      };
    }

    const checkedLabel = checkedColor === 'w' ? 'Bílý' : 'Černý';
    if (attackers.length === 2) {
      return {
        isReal: true,
        tone: 'danger',
        situation: `Dvojitý šach (${checkedLabel.toLowerCase()} král)`,
        detail: `${checkedLabel} král je pod útokem dvou figurek najednou — jediná obrana je uhnout králem.`,
        issues: [],
        tags,
        checkedKingSquare: checkedKingSq,
      };
    }

    return {
      isReal: true,
      tone: 'danger',
      situation: `Šach (${checkedLabel.toLowerCase()} král)`,
      detail: `${checkedLabel} král je v šachu, ale má ještě jak uniknout nebo šach zakrýt.`,
      issues: [],
      tags,
      checkedKingSquare: checkedKingSq,
    };
  }

  const whiteGs = evalForTurn('w');
  const blackGs = evalForTurn('b');

  if ((whiteGs && whiteGs.status === 'draw') || (blackGs && blackGs.status === 'draw')) {
    return {
      isReal: true,
      tone: 'warning',
      situation: 'Remíza – nedostatek materiálu',
      detail: 'Na šachovnici už není dostatek figurek pro šachmat.',
      issues: [],
      tags: tags.filter((t) => t !== 'Koncovka'),
      checkedKingSquare: null,
    };
  }

  const whiteStale = Boolean(whiteGs && whiteGs.status === 'stalemate');
  const blackStale = Boolean(blackGs && blackGs.status === 'stalemate');
  if (whiteStale || blackStale) {
    if (whiteStale && blackStale) {
      return {
        isReal: true,
        tone: 'warning',
        situation: 'Pat (remíza)',
        detail: 'Ani jeden hráč nemá žádný legální tah a žádný král není v šachu.',
        issues: [],
        tags,
        checkedKingSquare: null,
      };
    }
    const staleWho = whiteStale ? 'bílý' : 'černý';
    const staleCap = whiteStale ? 'Bílý' : 'Černý';
    return {
      isReal: true,
      tone: 'warning',
      situation: `Pat (pokud je na tahu ${staleWho})`,
      detail: `${staleCap} nemá žádný legální tah a král není v šachu – byla by to remíza.`,
      issues: [],
      tags,
      checkedKingSquare: null,
    };
  }

  return {
    isReal: true,
    tone: 'success',
    situation: 'Běžná herní pozice',
    detail: 'Taková pozice může v opravdové partii vzniknout a hra může pokračovat.',
    issues: [],
    tags,
    checkedKingSquare: null,
  };
}

/**
 * Returns the square of the captured piece (handles en passant correctly).
 * @param {object} move Verbose chess.js move
 * @returns {string|null}
 */
export function getCapturedSquare(move) {
  if (!move || !move.captured) return null;
  if (move.flags && move.flags.includes('e')) {
    // En passant: captured pawn sits on destination file and origin rank
    return `${move.to[0]}${move.from[1]}`;
  }
  return move.to;
}

/**
 * Returns rook movement info if the move is castling, otherwise null.
 * @param {object} move Verbose chess.js move
 * @returns {{ from: string, to: string, side: 'k' | 'q' } | null}
 */
export function getCastlingRookMove(move) {
  if (!move || !move.flags) return null;
  const rank = move.color === 'w' ? '1' : '8';
  if (move.flags.includes('k')) {
    return { from: `h${rank}`, to: `f${rank}`, side: 'k' };
  }
  if (move.flags.includes('q')) {
    return { from: `a${rank}`, to: `d${rank}`, side: 'q' };
  }
  return null;
}

/**
 * Finds the square of the king of the given color ('w' or 'b').
 * @param {Chess} chess
 * @param {'w'|'b'} color
 * @returns {string|null}
 */
export function findKingSquare(chess, color) {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

/**
 * Evaluates full game state with strict checkmate vs stalemate separation.
 * Checkmate is ONLY declared when the king is in check AND there are 0 legal moves.
 * @param {Chess} chess
 * @returns {{
 *   over: boolean,
 *   status: 'playing' | 'check' | 'checkmate' | 'stalemate' | 'draw',
 *   winner: 'w' | 'b' | null,
 *   turn: 'w' | 'b',
 *   inCheck: boolean,
 *   checkedKingSquare: string | null,
 *   drawReason: string | null
 * }}
 */
export function evaluateGameState(chess) {
  const turn = chess.turn();
  const inCheck = chess.inCheck();
  const legalMoves = chess.moves();
  const checkedKingSquare = inCheck ? findKingSquare(chess, turn) : null;

  if (inCheck && legalMoves.length === 0 && chess.isCheckmate()) {
    return {
      over: true,
      status: 'checkmate',
      winner: turn === 'w' ? 'b' : 'w',
      turn,
      inCheck: true,
      checkedKingSquare,
      drawReason: null,
    };
  }

  if (!inCheck && legalMoves.length === 0 && chess.isStalemate()) {
    return {
      over: true,
      status: 'stalemate',
      winner: null,
      turn,
      inCheck: false,
      checkedKingSquare: null,
      drawReason: 'Pat – hráč na tahu nemá žádný legální tah a král není v šachu.',
    };
  }

  if (chess.isInsufficientMaterial()) {
    return {
      over: true,
      status: 'draw',
      winner: null,
      turn,
      inCheck: false,
      checkedKingSquare: null,
      drawReason: 'Remíza – na šachovnici už není dostatek figurek pro mat.',
    };
  }

  if (chess.isThreefoldRepetition()) {
    return {
      over: true,
      status: 'draw',
      winner: null,
      turn,
      inCheck: false,
      checkedKingSquare: null,
      drawReason: 'Remíza – stejná pozice se zopakovala třikrát.',
    };
  }

  if (chess.isDrawByFiftyMoves && chess.isDrawByFiftyMoves()) {
    return {
      over: true,
      status: 'draw',
      winner: null,
      turn,
      inCheck: false,
      checkedKingSquare: null,
      drawReason: 'Remíza – pravidlo 50 tahů bez braní a tahu pěšcem.',
    };
  }

  if (chess.isDraw()) {
    return {
      over: true,
      status: 'draw',
      winner: null,
      turn,
      inCheck: false,
      checkedKingSquare: null,
      drawReason: 'Remíza.',
    };
  }

  return {
    over: false,
    status: inCheck ? 'check' : 'playing',
    winner: null,
    turn,
    inCheck,
    checkedKingSquare,
    drawReason: null,
  };
}

/**
 * Formats a verbose move into kid-friendly Czech description.
 * @param {object} move
 * @returns {string}
 */
export function formatMoveCs(move) {
  if (!move) return '';
  const pieceName = PIECE_NAMES_CS[move.piece] || 'Figurka';

  if (move.flags && move.flags.includes('k')) {
    return `Malá rošáda (${move.from} → ${move.to})`;
  }
  if (move.flags && move.flags.includes('q')) {
    return `Velká rošáda (${move.from} → ${move.to})`;
  }

  let text = '';
  if (move.captured) {
    const capAcc = PIECE_NAMES_ACC_CS[move.captured] || 'figurku';
    if (move.flags && move.flags.includes('e')) {
      text = `${pieceName} ${move.from} × ${move.to} (bere ${capAcc} mimochodem)`;
    } else {
      text = `${pieceName} ${move.from} × ${move.to} (bere ${capAcc})`;
    }
  } else {
    text = `${pieceName} ${move.from} → ${move.to}`;
  }

  if (move.promotion) {
    const promoName = PIECE_NAMES_CS[move.promotion] || 'Dáma';
    text += ` → ${promoName}`;
  }

  return text;
}

/**
 * Formats a compact move label for move history list.
 * @param {object} move
 * @returns {string}
 */
export function formatHistoryMoveCs(move) {
  if (!move) return '';
  if (move.flags && move.flags.includes('k')) return '0-0 (malá rošáda)';
  if (move.flags && move.flags.includes('q')) return '0-0-0 (velká rošáda)';
  const pieceName = PIECE_NAMES_CS[move.piece] || '';
  const sep = move.captured ? ' × ' : ' → ';
  let suffix = '';
  if (move.promotion) {
    suffix += ` = ${PIECE_NAMES_CS[move.promotion]}`;
  }
  if (move.san && move.san.endsWith('#')) {
    suffix += ' #';
  } else if (move.san && move.san.endsWith('+')) {
    suffix += ' +';
  }
  return `${pieceName} ${move.from}${sep}${move.to}${suffix}`;
}

/**
 * Checks whether a piece on fromSquare could geometrically reach toSquare
 * (ignoring king-safety), used to give clearer Czech error feedback for pins / check.
 */
function isPseudoGeometricReach(chess, piece, from, to) {
  const fFile = from.charCodeAt(0) - 97;
  const fRank = parseInt(from[1], 10);
  const tFile = to.charCodeAt(0) - 97;
  const tRank = parseInt(to[1], 10);
  const df = tFile - fFile;
  const dr = tRank - fRank;
  const adf = Math.abs(df);
  const adr = Math.abs(dr);
  const targetPiece = chess.get(to);

  if (targetPiece && targetPiece.color === piece.color) return false;

  switch (piece.type) {
    case 'n':
      return (adf === 1 && adr === 2) || (adf === 2 && adr === 1);
    case 'k':
      return adf <= 1 && adr <= 1 && (adf > 0 || adr > 0);
    case 'p': {
      const dir = piece.color === 'w' ? 1 : -1;
      const startRank = piece.color === 'w' ? 2 : 7;
      if (df === 0 && !targetPiece) {
        if (dr === dir) return true;
        if (fRank === startRank && dr === 2 * dir) {
          const midSq = `${from[0]}${fRank + dir}`;
          return !chess.get(midSq);
        }
      }
      if (adf === 1 && dr === dir && targetPiece && targetPiece.color !== piece.color) {
        return true;
      }
      return false;
    }
    case 'r':
    case 'b':
    case 'q': {
      const straight = df === 0 || dr === 0;
      const diag = adf === adr;
      if (piece.type === 'r' && !straight) return false;
      if (piece.type === 'b' && !diag) return false;
      if (piece.type === 'q' && !straight && !diag) return false;
      const stepF = Math.sign(df);
      const stepR = Math.sign(dr);
      let cf = fFile + stepF;
      let cr = fRank + stepR;
      while (cf !== tFile || cr !== tRank) {
        const sq = `${String.fromCharCode(97 + cf)}${cr}`;
        if (chess.get(sq)) return false;
        cf += stepF;
        cr += stepR;
      }
      return true;
    }
    default:
      return false;
  }
}

/**
 * Returns a friendly Czech explanation for why a tapped move is invalid.
 * @param {Chess} chess
 * @param {string} from
 * @param {string} to
 * @returns {string}
 */
export function explainInvalidMove(chess, from, to) {
  const piece = chess.get(from);
  if (!piece) {
    return 'Nejprve vyber svou figurku.';
  }

  const pieceName = PIECE_NAMES_CS[piece.type] || 'Figurka';

  if (chess.inCheck()) {
    return `Král je v šachu! Tah ${pieceName.toLowerCase()} na ${to} šach neodstraní.`;
  }

  if (isPseudoGeometricReach(chess, piece, from, to)) {
    return `Na pole ${to} teď nemůžeš – tvůj král by zůstal v šachu.`;
  }

  return `${pieceName} z ${from} na ${to} nemůže. Zkus tlačítko Nápověda.`;
}
