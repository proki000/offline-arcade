(function (Arcade) {
  const FILES = "abcdefgh";
  const PIECE_ICONS = {
    wK: String.fromCharCode(9812),
    wQ: String.fromCharCode(9813),
    wR: String.fromCharCode(9814),
    wB: String.fromCharCode(9815),
    wN: String.fromCharCode(9816),
    wP: String.fromCharCode(9817),
    bK: String.fromCharCode(9818),
    bQ: String.fromCharCode(9819),
    bR: String.fromCharCode(9820),
    bB: String.fromCharCode(9821),
    bN: String.fromCharCode(9822),
    bP: String.fromCharCode(9823)
  };
  const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };
  const START_COUNTS = {
    wP: 8, wN: 2, wB: 2, wR: 2, wQ: 1, wK: 1,
    bP: 8, bN: 2, bB: 2, bR: 2, bQ: 1, bK: 1
  };
  const AI_DEPTH = { easy: 1, normal: 2, hard: 3 };

  function cloneState(state) {
    return Arcade.utils.deepClone(state);
  }

  function createInitialState() {
    return {
      board: [
        ["bR", "bN", "bB", "bQ", "bK", "bB", "bN", "bR"],
        ["bP", "bP", "bP", "bP", "bP", "bP", "bP", "bP"],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        ["wP", "wP", "wP", "wP", "wP", "wP", "wP", "wP"],
        ["wR", "wN", "wB", "wQ", "wK", "wB", "wN", "wR"]
      ],
      turn: "w",
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      enPassant: null,
      halfmove: 0,
      fullmove: 1
    };
  }

  function inBounds(x, y) {
    return x >= 0 && x < 8 && y >= 0 && y < 8;
  }

  function colorOf(piece) {
    return piece ? piece.charAt(0) : null;
  }

  function typeOf(piece) {
    return piece ? piece.charAt(1) : null;
  }

  function enemyOf(color) {
    return color === "w" ? "b" : "w";
  }

  function findKing(state, color) {
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        if (state.board[y][x] === `${color}K`) {
          return { x: x, y: y };
        }
      }
    }
    return null;
  }

  function isSquareAttacked(state, x, y, attackerColor) {
    const pawnDirection = attackerColor === "w" ? -1 : 1;
    const pawnY = y - pawnDirection;
    const pawnTargets = [[x - 1, pawnY], [x + 1, pawnY]];
    for (let i = 0; i < pawnTargets.length; i += 1) {
      const nx = pawnTargets[i][0];
      const ny = pawnTargets[i][1];
      if (inBounds(nx, ny) && state.board[ny][nx] === `${attackerColor}P`) {
        return true;
      }
    }
    const knightOffsets = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    for (let i = 0; i < knightOffsets.length; i += 1) {
      const nx = x + knightOffsets[i][0];
      const ny = y + knightOffsets[i][1];
      if (inBounds(nx, ny) && state.board[ny][nx] === `${attackerColor}N`) {
        return true;
      }
    }
    const sliders = [
      { dirs: [[1, 0], [-1, 0], [0, 1], [0, -1]], pieces: ["R", "Q"] },
      { dirs: [[1, 1], [1, -1], [-1, 1], [-1, -1]], pieces: ["B", "Q"] }
    ];
    for (let group = 0; group < sliders.length; group += 1) {
      for (let dirIndex = 0; dirIndex < sliders[group].dirs.length; dirIndex += 1) {
        const dir = sliders[group].dirs[dirIndex];
        let nx = x + dir[0];
        let ny = y + dir[1];
        while (inBounds(nx, ny)) {
          const piece = state.board[ny][nx];
          if (piece) {
            if (colorOf(piece) === attackerColor && sliders[group].pieces.indexOf(typeOf(piece)) >= 0) {
              return true;
            }
            break;
          }
          nx += dir[0];
          ny += dir[1];
        }
      }
    }
    for (let ny = y - 1; ny <= y + 1; ny += 1) {
      for (let nx = x - 1; nx <= x + 1; nx += 1) {
        if ((nx !== x || ny !== y) && inBounds(nx, ny) && state.board[ny][nx] === `${attackerColor}K`) {
          return true;
        }
      }
    }
    return false;
  }

  function inCheck(state, color) {
    const king = findKing(state, color);
    return Boolean(king) && isSquareAttacked(state, king.x, king.y, enemyOf(color));
  }

  function basicMove(fromX, fromY, toX, toY, extra) {
    return Object.assign({ fromX: fromX, fromY: fromY, toX: toX, toY: toY }, extra || {});
  }

  function hasRookForCastle(state, color, side) {
    if (color === "w" && side === "K") { return state.board[7][7] === "wR"; }
    if (color === "w" && side === "Q") { return state.board[7][0] === "wR"; }
    if (color === "b" && side === "K") { return state.board[0][7] === "bR"; }
    return state.board[0][0] === "bR";
  }

  function generatePseudoMoves(state, x, y) {
    const piece = state.board[y][x];
    if (!piece) {
      return [];
    }
    const color = colorOf(piece);
    const type = typeOf(piece);
    const moves = [];
    if (type === "P") {
      const direction = color === "w" ? -1 : 1;
      const startRow = color === "w" ? 6 : 1;
      const promoteRow = color === "w" ? 0 : 7;
      if (inBounds(x, y + direction) && !state.board[y + direction][x]) {
        if (y + direction === promoteRow) {
          ["Q", "R", "B", "N"].forEach(function (promotion) {
            moves.push(basicMove(x, y, x, y + direction, { promotion: promotion }));
          });
        } else {
          moves.push(basicMove(x, y, x, y + direction));
        }
        if (y === startRow && !state.board[y + direction * 2][x]) {
          moves.push(basicMove(x, y, x, y + direction * 2, { doubleStep: true }));
        }
      }
      [-1, 1].forEach(function (dx) {
        const nx = x + dx;
        const ny = y + direction;
        if (!inBounds(nx, ny)) {
          return;
        }
        const target = state.board[ny][nx];
        if (target && colorOf(target) !== color) {
          if (ny === promoteRow) {
            ["Q", "R", "B", "N"].forEach(function (promotion) {
              moves.push(basicMove(x, y, nx, ny, { capture: true, promotion: promotion }));
            });
          } else {
            moves.push(basicMove(x, y, nx, ny, { capture: true }));
          }
        } else if (state.enPassant && state.enPassant.x === nx && state.enPassant.y === ny) {
          moves.push(basicMove(x, y, nx, ny, { enPassant: true, capture: true }));
        }
      });
    } else if (type === "N") {
      [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].forEach(function (offset) {
        const nx = x + offset[0];
        const ny = y + offset[1];
        if (!inBounds(nx, ny)) {
          return;
        }
        const target = state.board[ny][nx];
        if (!target || colorOf(target) !== color) {
          moves.push(basicMove(x, y, nx, ny, { capture: Boolean(target) }));
        }
      });
    } else if (type === "B" || type === "R" || type === "Q") {
      const directions = [];
      if (type === "B" || type === "Q") {
        directions.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
      }
      if (type === "R" || type === "Q") {
        directions.push([1, 0], [-1, 0], [0, 1], [0, -1]);
      }
      directions.forEach(function (dir) {
        let nx = x + dir[0];
        let ny = y + dir[1];
        while (inBounds(nx, ny)) {
          const target = state.board[ny][nx];
          if (!target) {
            moves.push(basicMove(x, y, nx, ny));
          } else {
            if (colorOf(target) !== color) {
              moves.push(basicMove(x, y, nx, ny, { capture: true }));
            }
            break;
          }
          nx += dir[0];
          ny += dir[1];
        }
      });
    } else if (type === "K") {
      for (let ny = y - 1; ny <= y + 1; ny += 1) {
        for (let nx = x - 1; nx <= x + 1; nx += 1) {
          if ((nx !== x || ny !== y) && inBounds(nx, ny)) {
            const target = state.board[ny][nx];
            if (!target || colorOf(target) !== color) {
              moves.push(basicMove(x, y, nx, ny, { capture: Boolean(target) }));
            }
          }
        }
      }
      if (!inCheck(state, color)) {
        if (color === "w" && state.castling.wK && hasRookForCastle(state, "w", "K") && !state.board[7][5] && !state.board[7][6] && !isSquareAttacked(state, 5, 7, "b") && !isSquareAttacked(state, 6, 7, "b")) {
          moves.push(basicMove(4, 7, 6, 7, { castle: "K" }));
        }
        if (color === "w" && state.castling.wQ && hasRookForCastle(state, "w", "Q") && !state.board[7][1] && !state.board[7][2] && !state.board[7][3] && !isSquareAttacked(state, 3, 7, "b") && !isSquareAttacked(state, 2, 7, "b")) {
          moves.push(basicMove(4, 7, 2, 7, { castle: "Q" }));
        }
        if (color === "b" && state.castling.bK && hasRookForCastle(state, "b", "K") && !state.board[0][5] && !state.board[0][6] && !isSquareAttacked(state, 5, 0, "w") && !isSquareAttacked(state, 6, 0, "w")) {
          moves.push(basicMove(4, 0, 6, 0, { castle: "K" }));
        }
        if (color === "b" && state.castling.bQ && hasRookForCastle(state, "b", "Q") && !state.board[0][1] && !state.board[0][2] && !state.board[0][3] && !isSquareAttacked(state, 3, 0, "w") && !isSquareAttacked(state, 2, 0, "w")) {
          moves.push(basicMove(4, 0, 2, 0, { castle: "Q" }));
        }
      }
    }
    return moves;
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const piece = next.board[move.fromY][move.fromX];
    const color = colorOf(piece);
    const type = typeOf(piece);
    const target = next.board[move.toY][move.toX];
    next.board[move.fromY][move.fromX] = null;
    if (move.enPassant) {
      next.board[move.fromY][move.toX] = null;
    }
    if (move.castle === "K") {
      next.board[move.toY][move.toX] = piece;
      next.board[move.toY][5] = `${color}R`;
      next.board[move.toY][7] = null;
    } else if (move.castle === "Q") {
      next.board[move.toY][move.toX] = piece;
      next.board[move.toY][3] = `${color}R`;
      next.board[move.toY][0] = null;
    } else {
      next.board[move.toY][move.toX] = move.promotion ? `${color}${move.promotion}` : piece;
    }
    next.enPassant = null;
    if (type === "P" && Math.abs(move.toY - move.fromY) === 2) {
      next.enPassant = { x: move.fromX, y: (move.fromY + move.toY) / 2 };
    }
    if (piece === "wK") { next.castling.wK = false; next.castling.wQ = false; }
    if (piece === "bK") { next.castling.bK = false; next.castling.bQ = false; }
    if (piece === "wR" && move.fromX === 0 && move.fromY === 7) { next.castling.wQ = false; }
    if (piece === "wR" && move.fromX === 7 && move.fromY === 7) { next.castling.wK = false; }
    if (piece === "bR" && move.fromX === 0 && move.fromY === 0) { next.castling.bQ = false; }
    if (piece === "bR" && move.fromX === 7 && move.fromY === 0) { next.castling.bK = false; }
    if (target === "wR" && move.toX === 0 && move.toY === 7) { next.castling.wQ = false; }
    if (target === "wR" && move.toX === 7 && move.toY === 7) { next.castling.wK = false; }
    if (target === "bR" && move.toX === 0 && move.toY === 0) { next.castling.bQ = false; }
    if (target === "bR" && move.toX === 7 && move.toY === 0) { next.castling.bK = false; }
    next.halfmove = (type === "P" || target || move.enPassant) ? 0 : next.halfmove + 1;
    next.turn = enemyOf(color);
    if (color === "b") {
      next.fullmove += 1;
    }
    return next;
  }

  function generateLegalMoves(state, color) {
    const legal = [];
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const piece = state.board[y][x];
        if (piece && colorOf(piece) === color) {
          generatePseudoMoves(state, x, y).forEach(function (move) {
            const next = applyMove(state, move);
            if (!inCheck(next, color)) {
              legal.push(move);
            }
          });
        }
      }
    }
    return legal;
  }

  function insufficientMaterial(state) {
    const pieces = [];
    state.board.forEach(function (row) {
      row.forEach(function (piece) {
        if (piece) {
          pieces.push(piece);
        }
      });
    });
    const nonKings = pieces.filter(function (piece) { return typeOf(piece) !== "K"; });
    if (!nonKings.length) {
      return true;
    }
    if (nonKings.length === 1 && ["B", "N"].indexOf(typeOf(nonKings[0])) >= 0) {
      return true;
    }
    return false;
  }

  function getResult(state) {
    const legal = generateLegalMoves(state, state.turn);
    if (!legal.length) {
      if (inCheck(state, state.turn)) {
        return { finished: true, winner: enemyOf(state.turn), reason: "checkmate" };
      }
      return { finished: true, winner: null, reason: "stalemate" };
    }
    if (state.halfmove >= 100) {
      return { finished: true, winner: null, reason: "50-move draw" };
    }
    if (insufficientMaterial(state)) {
      return { finished: true, winner: null, reason: "insufficient material" };
    }
    return { finished: false };
  }

  function evaluate(state) {
    let score = 0;
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const piece = state.board[y][x];
        if (!piece) {
          continue;
        }
        const value = PIECE_VALUES[typeOf(piece)] + (typeOf(piece) === "P" ? (colorOf(piece) === "w" ? (6 - y) : (y - 1)) * 8 : 0);
        score += colorOf(piece) === "w" ? value : -value;
      }
    }
    return score + (generateLegalMoves(state, "w").length - generateLegalMoves(state, "b").length) * 2;
  }

  function scoreMove(state, move) {
    const target = state.board[move.toY][move.toX];
    let score = 0;
    if (target) {
      score += PIECE_VALUES[typeOf(target)] - PIECE_VALUES[typeOf(state.board[move.fromY][move.fromX])] / 10;
    }
    if (move.promotion) {
      score += PIECE_VALUES[move.promotion];
    }
    if (move.castle) {
      score += 40;
    }
    return score;
  }

  function minimax(state, depth, alpha, beta, maximizingColor) {
    const result = getResult(state);
    if (depth === 0 || result.finished) {
      if (result.finished && result.winner) {
        return { score: result.winner === maximizingColor ? 50000 : -50000 };
      }
      if (result.finished) {
        return { score: 0 };
      }
      return { score: maximizingColor === "w" ? evaluate(state) : -evaluate(state) };
    }

    const moves = generateLegalMoves(state, state.turn).sort(function (a, b) {
      return scoreMove(state, b) - scoreMove(state, a);
    });
    let bestMove = null;
    if (state.turn === maximizingColor) {
      let bestScore = -Infinity;
      for (let i = 0; i < moves.length; i += 1) {
        const score = minimax(applyMove(state, moves[i]), depth - 1, alpha, beta, maximizingColor).score;
        if (score > bestScore) {
          bestScore = score;
          bestMove = moves[i];
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) {
          break;
        }
      }
      return { score: bestScore, move: bestMove };
    }

    let bestScore = Infinity;
    for (let i = 0; i < moves.length; i += 1) {
      const score = minimax(applyMove(state, moves[i]), depth - 1, alpha, beta, maximizingColor).score;
      if (score < bestScore) {
        bestScore = score;
        bestMove = moves[i];
      }
      beta = Math.min(beta, bestScore);
      if (beta <= alpha) {
        break;
      }
    }
    return { score: bestScore, move: bestMove };
  }

  function notation(move, piece) {
    if (move.castle === "K") { return "O-O"; }
    if (move.castle === "Q") { return "O-O-O"; }
    const pieceType = typeOf(piece);
    if (pieceType === "P") {
      return `${move.capture ? `${FILES[move.fromX]}x` : ""}${FILES[move.toX]}${8 - move.toY}${move.promotion ? `=${move.promotion}` : ""}`;
    }
    return `${pieceType}${move.capture ? "x" : ""}${FILES[move.toX]}${8 - move.toY}`;
  }

  function positionSignature(state) {
    return JSON.stringify({
      board: state.board,
      turn: state.turn,
      castling: state.castling,
      enPassant: state.enPassant
    });
  }

  function capturedPieces(board) {
    const counts = {};
    Object.keys(START_COUNTS).forEach(function (key) {
      counts[key] = 0;
    });
    board.forEach(function (row) {
      row.forEach(function (piece) {
        if (piece) {
          counts[piece] = (counts[piece] || 0) + 1;
        }
      });
    });
    const captured = { w: [], b: [] };
    Object.keys(START_COUNTS).forEach(function (piece) {
      const missing = START_COUNTS[piece] - counts[piece];
      for (let i = 0; i < missing; i += 1) {
        captured[colorOf(piece)].push(piece);
      }
    });
    captured.w.sort();
    captured.b.sort();
    return captured;
  }

  function materialBalance(board) {
    let score = 0;
    board.forEach(function (row) {
      row.forEach(function (piece) {
        if (piece && typeOf(piece) !== "K") {
          score += colorOf(piece) === "w" ? PIECE_VALUES[typeOf(piece)] : -PIECE_VALUES[typeOf(piece)];
        }
      });
    });
    return score;
  }

  function squareLabel(x, y) {
    return `${FILES[x]}${8 - y}`;
  }

  Arcade.logic.chess = {
    createInitialState: createInitialState,
    generateLegalMoves: generateLegalMoves,
    applyMove: applyMove,
    inCheck: inCheck,
    getResult: getResult,
    positionSignature: positionSignature
  };

  function ChessSession(context) {
    this.context = context;
    this.options = context.options;
    const profile = context.store && context.store.getActiveProfile ? context.store.getActiveProfile() : null;
    const settings = profile && profile.settings ? profile.settings : Arcade.DEFAULT_SETTINGS;
    this.state = createInitialState();
    this.elapsed = 0;
    this.selected = null;
    this.legalMoves = generateLegalMoves(this.state, this.state.turn);
    this.history = [];
    this.positionCounts = {};
    this.pendingAi = null;
    this.aiThinking = false;
    this.playerColor = this.options.playerColor || "w";
    this.viewColor = this.options.mode === "local" ? "w" : this.playerColor;
    this.boardEl = null;
    this.topWhite = null;
    this.topBlack = null;
    this.bottomStatus = null;
    this.centerMeta = null;
    this.shellEl = null;
    this.visuals = {
      boardTheme: settings.chessBoardTheme || "onyx",
      pieceStyle: settings.chessPieceStyle || "classic",
      tilt: settings.chessPerspective || 16
    };
    this.boundBoardClick = this.handleBoardClick.bind(this);
  }

  ChessSession.prototype.start = function start() {
    this.context.dom.classList.remove("hidden");
    if (typeof this.context.setTouchControls === "function") {
      this.context.setTouchControls({
        groups: [
          {
            layout: "actions",
            buttons: [
              { id: "undo", label: "Undo", hold: false },
              { id: "flip", label: "Flip Board", hold: false }
            ]
          }
        ]
      });
    }
    this.recordPosition();
    this.buildBoard();
    this.renderSidebar();
    this.renderBoard();
    this.scheduleAiIfNeeded();
  };

  ChessSession.prototype.buildBoard = function buildBoard() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    Arcade.utils.empty(this.context.dom);
    const shell = Arcade.utils.createElement("div", "chess-shell");
    shell.dataset.boardTheme = this.visuals.boardTheme;
    shell.dataset.pieceStyle = this.visuals.pieceStyle;
    shell.style.setProperty("--board-tilt", `${this.visuals.tilt}deg`);
    this.shellEl = shell;
    if (this.context.prefersTouch && this.context.prefersTouch()) {
      shell.classList.add("touch-layout");
    }
    const topbar = Arcade.utils.createElement("div", "chess-topbar");
    this.topWhite = Arcade.utils.createElement("div", "chess-tray");
    this.topBlack = Arcade.utils.createElement("div", "chess-tray");
    const centerStatus = Arcade.utils.createElement("div", "chess-status-card");
    centerStatus.innerHTML = "<strong>Board View</strong><div class='chess-meta'></div>";
    this.centerMeta = centerStatus.querySelector(".chess-meta");
    topbar.appendChild(this.topWhite);
    topbar.appendChild(centerStatus);
    topbar.appendChild(this.topBlack);

    const frame = Arcade.utils.createElement("div", "chess-board-frame");
    const perspective = Arcade.utils.createElement("div", "chess-perspective");
    const board = Arcade.utils.createElement("div", "board-grid chess-board");
    board.style.gridTemplateColumns = "repeat(8, minmax(0, 1fr))";
    const displayRanks = this.viewColor === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    const displayFiles = this.viewColor === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    displayRanks.forEach(function (y, rowIndex) {
      displayFiles.forEach(function (x, colIndex) {
        const button = Arcade.utils.createElement("button", `board-cell ${(x + y) % 2 === 0 ? "light" : "dark"}`);
        button.dataset.x = x;
        button.dataset.y = y;
        if (rowIndex === 7) {
          button.dataset.fileLabel = FILES[x];
        }
        if (colIndex === 0) {
          button.dataset.rankLabel = String(8 - y);
        }
        board.appendChild(button);
      });
    });
    board.addEventListener("click", this.boundBoardClick);
    this.boardEl = board;
    perspective.appendChild(board);
    frame.appendChild(perspective);

    const bottombar = Arcade.utils.createElement("div", "chess-bottombar");
    this.bottomStatus = Arcade.utils.createElement("div", "chess-status-card");
    const legend = Arcade.utils.createElement("div", "chess-status-card");
    legend.innerHTML = "<strong>Move Hints</strong><div class='chess-meta'><span>Green = legal move</span><span>Red ring = capture</span></div>";
    const footer = Arcade.utils.createElement("div", "chess-status-card");
    footer.innerHTML = `<strong>3D Board</strong><div class='chess-meta'><span>${Arcade.utils.capitalize(this.visuals.boardTheme)} theme</span><span>${Arcade.utils.capitalize(this.visuals.pieceStyle)} pieces</span></div>`;
    bottombar.appendChild(this.bottomStatus);
    bottombar.appendChild(legend);
    bottombar.appendChild(footer);

    shell.appendChild(topbar);
    shell.appendChild(frame);
    shell.appendChild(bottombar);
    this.context.dom.appendChild(shell);
  };

  ChessSession.prototype.isHumanTurn = function isHumanTurn() {
    return this.options.mode === "local" || this.state.turn === this.playerColor;
  };

  ChessSession.prototype.recordPosition = function recordPosition() {
    const signature = positionSignature(this.state);
    this.positionCounts[signature] = (this.positionCounts[signature] || 0) + 1;
    return this.positionCounts[signature];
  };

  ChessSession.prototype.renderSidebar = function renderSidebar() {
    const lastEntry = this.history[this.history.length - 1];
    const material = materialBalance(this.state.board);
    const materialText = material === 0 ? "Even" : material > 0 ? `White +${Math.round(material / 100)}` : `Black +${Math.round(Math.abs(material) / 100)}`;
    const wrapper = Arcade.utils.createElement("div");
    wrapper.innerHTML = `
      <div class="sidebar-section">
        <div class="eyebrow">Chess</div>
        <h4>Match State</h4>
        <ul class="status-list">
          <li>Mode: ${this.options.mode === "local" ? "Local 2 Player" : `Solo vs AI (${Arcade.utils.capitalize(this.options.difficulty || "normal")})`}</li>
          <li>Turn: ${this.state.turn === "w" ? "White" : "Black"}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
          <li>Check: ${inCheck(this.state, this.state.turn) ? "Yes" : "No"}</li>
          <li>Material: ${materialText}</li>
          <li>AI: ${this.aiThinking ? "Thinking..." : "Ready"}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Tap a piece, then tap a highlighted square.</li>
          <li>Board rotates automatically if you play as Black.</li>
          <li>Mobile quick bar: Undo and Flip Board.</li>
          <li>Theme: ${Arcade.utils.capitalize(this.visuals.boardTheme)} / ${Arcade.utils.capitalize(this.visuals.pieceStyle)}.</li>
          <li>Undo, promotion, repetition tracking, and autosave are active.</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Last Move</h4>
        <ul class="status-list">
          <li>${lastEntry ? lastEntry.notation : "No moves yet."}</li>
        </ul>
      </div>
    `;
    const undoWrap = Arcade.utils.createElement("div", "sidebar-section");
    const undoButton = Arcade.utils.createElement("button", "ghost-button", "Undo Move");
    undoButton.disabled = !this.history.length;
    undoButton.addEventListener("click", this.undo.bind(this));
    undoWrap.appendChild(undoButton);
    const moveList = Arcade.utils.createElement("ol", "move-list");
    this.history.slice(-18).forEach(function (entry) {
      moveList.appendChild(Arcade.utils.createElement("li", null, entry.notation));
    });
    undoWrap.appendChild(moveList);
    wrapper.appendChild(undoWrap);
    this.context.updateSidebar(wrapper);
  };

  ChessSession.prototype.renderBoard = function renderBoard() {
    const cells = this.boardEl.children;
    const selectedMoves = this.selected ? this.legalMoves.filter(function (move) {
      return move.fromX === this.selected.x && move.fromY === this.selected.y;
    }, this) : [];
    const king = findKing(this.state, this.state.turn);
    const lastMove = this.history.length ? this.history[this.history.length - 1].move : null;

    for (let index = 0; index < cells.length; index += 1) {
      const button = cells[index];
      const x = Number(button.dataset.x);
      const y = Number(button.dataset.y);
      const piece = this.state.board[y][x];
      button.className = `board-cell ${(x + y) % 2 === 0 ? "light" : "dark"}`;
      if (this.selected && this.selected.x === x && this.selected.y === y) {
        button.classList.add("selected");
      }
      if (lastMove && ((lastMove.fromX === x && lastMove.fromY === y) || (lastMove.toX === x && lastMove.toY === y))) {
        button.classList.add("last-move");
      }
      if (king && king.x === x && king.y === y && inCheck(this.state, this.state.turn)) {
        button.classList.add("check-square");
      }
      const targetMove = selectedMoves.find(function (move) { return move.toX === x && move.toY === y; });
      if (targetMove) {
        button.classList.add(targetMove.capture ? "capture-target" : "move-target");
      }
      button.innerHTML = "";
      if (piece) {
        const token = Arcade.utils.createElement("div", `piece chess-piece ${colorOf(piece) === "w" ? "white" : "black"} ${typeOf(piece).toLowerCase()}`);
        const icon = Arcade.utils.createElement("span", "chess-icon", PIECE_ICONS[piece]);
        token.appendChild(icon);
        button.appendChild(token);
      }
    }

    const captured = capturedPieces(this.state.board);
    this.topWhite.innerHTML = `<strong>White Captured</strong><div class="chess-captured">${captured.w.length ? captured.w.map(function (piece) { return `<span class="captured-piece">${PIECE_ICONS[piece]}</span>`; }).join("") : "<span>None</span>"}</div>`;
    this.topBlack.innerHTML = `<strong>Black Captured</strong><div class="chess-captured">${captured.b.length ? captured.b.map(function (piece) { return `<span class="captured-piece">${PIECE_ICONS[piece]}</span>`; }).join("") : "<span>None</span>"}</div>`;
    this.centerMeta.innerHTML = `<span>${this.viewColor === "w" ? "White at bottom" : "Black at bottom"}</span><span>${this.state.turn === "w" ? "White to move" : "Black to move"}</span>`;
    this.bottomStatus.innerHTML = `<strong>Position</strong><div class="chess-meta"><span>${lastMove ? `${squareLabel(lastMove.fromX, lastMove.fromY)} -> ${squareLabel(lastMove.toX, lastMove.toY)}` : "Start position"}</span><span>Repetition count: ${this.positionCounts[positionSignature(this.state)] || 1}</span></div>`;
  };

  ChessSession.prototype.update = function update(dt) {
    this.elapsed += dt;
  };

  ChessSession.prototype.handleBoardClick = function handleBoardClick(event) {
    const target = event.target.closest(".board-cell");
    if (!target || !this.isHumanTurn()) {
      return;
    }
    const x = Number(target.dataset.x);
    const y = Number(target.dataset.y);
    const piece = this.state.board[y][x];
    const move = this.selected ? this.legalMoves.find(function (candidate) {
      return candidate.fromX === this.selected.x && candidate.fromY === this.selected.y && candidate.toX === x && candidate.toY === y;
    }, this) : null;
    if (move) {
      if (move.promotion && typeOf(this.state.board[move.fromY][move.fromX]) === "P") {
        this.promptPromotion(move);
      } else {
        this.commitMove(move);
      }
      return;
    }
    if (piece && colorOf(piece) === this.state.turn) {
      this.selected = { x: x, y: y };
      this.renderBoard();
    } else {
      this.selected = null;
      this.renderBoard();
    }
  };

  ChessSession.prototype.handleInput = function handleInput(input) {
    if (input.type !== "touchcontrol" || !input.state) {
      return;
    }
    if (input.control === "undo") {
      this.undo();
      return;
    }
    if (input.control === "flip") {
      this.togglePerspective();
    }
  };

  ChessSession.prototype.togglePerspective = function togglePerspective() {
    this.viewColor = this.viewColor === "w" ? "b" : "w";
    this.buildBoard();
    this.renderBoard();
    this.renderSidebar();
  };

  ChessSession.prototype.promptPromotion = function promptPromotion(baseMove) {
    const session = this;
    const content = Arcade.utils.createElement("div", "row-actions");
    ["Q", "R", "B", "N"].forEach(function (promotion) {
      const button = Arcade.utils.createElement("button", "ghost-button", `${promotion} ${PIECE_ICONS[`${session.state.turn}${promotion}`]}`);
      button.addEventListener("click", function () {
        session.context.ui.closeModal();
        session.commitMove(Object.assign({}, baseMove, { promotion: promotion }));
      });
      content.appendChild(button);
    });
    this.context.ui.showModal({
      eyebrow: "Promotion",
      title: "Choose promotion piece",
      description: "Select the piece for your pawn promotion.",
      content: content,
      actions: [{ label: "Cancel" }]
    });
  };

  ChessSession.prototype.commitMove = function commitMove(move) {
    const piece = this.state.board[move.fromY][move.fromX];
    this.history.push({ state: cloneState(this.state), notation: notation(move, piece), move: Arcade.utils.deepClone(move) });
    this.state = applyMove(this.state, move);
    this.selected = null;
    this.legalMoves = generateLegalMoves(this.state, this.state.turn);
    this.context.audio.play(move.capture ? "capture" : "move");
    this.recordPosition();
    this.renderSidebar();
    this.renderBoard();
    this.context.requestAutosave();
    if ((this.positionCounts[positionSignature(this.state)] || 0) >= 3) {
      this.context.finish({ win: false, duration: this.elapsed, summaryHtml: "<p>Game drawn by <strong>threefold repetition</strong>.</p>" });
      return;
    }
    const result = getResult(this.state);
    if (result.finished) {
      this.finishMatch(result);
    } else {
      this.scheduleAiIfNeeded();
    }
  };

  ChessSession.prototype.scheduleAiIfNeeded = function scheduleAiIfNeeded() {
    if (this.options.mode === "local" || this.state.turn === this.playerColor) {
      this.aiThinking = false;
      this.renderSidebar();
      return;
    }
    const session = this;
    this.aiThinking = true;
    this.renderSidebar();
    window.clearTimeout(this.pendingAi);
    this.pendingAi = window.setTimeout(function () {
      const depth = AI_DEPTH[session.options.difficulty || "normal"];
      const search = minimax(session.state, depth, -Infinity, Infinity, session.state.turn);
      session.aiThinking = false;
      if (search.move) {
        session.commitMove(search.move);
      } else {
        session.renderSidebar();
      }
    }, 280);
  };

  ChessSession.prototype.undo = function undo() {
    if (!this.history.length) {
      return;
    }
    if (this.options.mode !== "local" && this.history.length >= 2) {
      this.history.pop();
    }
    const previous = this.history.pop();
    if (!previous) {
      return;
    }
    window.clearTimeout(this.pendingAi);
    this.aiThinking = false;
    this.state = previous.state;
    this.positionCounts = {};
    this.recordPosition();
    this.history.forEach(function (entry) {
      const nextState = applyMove(entry.state, entry.move);
      const signature = positionSignature(nextState);
      this.positionCounts[signature] = (this.positionCounts[signature] || 0) + 1;
    }, this);
    this.selected = null;
    this.legalMoves = generateLegalMoves(this.state, this.state.turn);
    this.renderSidebar();
    this.renderBoard();
  };

  ChessSession.prototype.finishMatch = function finishMatch(result) {
    const playerWon = result.winner ? (this.options.mode === "local" ? true : result.winner === this.playerColor) : false;
    this.context.finish({
      win: playerWon,
      duration: this.elapsed,
      summaryHtml: `<p>Game ended by <strong>${result.reason}</strong>.</p><p>${result.winner ? `${result.winner === "w" ? "White" : "Black"} wins.` : "Draw."}</p>`
    });
  };

  ChessSession.prototype.render = function render() {};

  ChessSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      selected: this.selected,
      history: this.history,
      elapsed: this.elapsed,
      positionCounts: this.positionCounts
    });
  };

  ChessSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.selected = payload.selected;
    this.history = payload.history || [];
    this.elapsed = payload.elapsed || 0;
    this.positionCounts = payload.positionCounts || {};
    this.legalMoves = generateLegalMoves(this.state, this.state.turn);
  };

  ChessSession.prototype.dispose = function dispose() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    window.clearTimeout(this.pendingAi);
  };

  Arcade.registerGame({
    id: "chess",
    title: "Chess",
    description: "Full-rule chess with castling, en passant, promotion, undo, history, repetition tracking, and AI.",
    inputMode: "Tap / Mouse",
    supportsAI: true,
    supportsLocalMultiplayer: true,
    surface: "dom",
    getLaunchConfig() {
      return {
        description: "Play local chess or face the improved built-in AI with a framed 3D board.",
        fields: [
          { key: "mode", label: "Mode", type: "select", defaultValue: "ai", options: [{ value: "ai", label: "Solo vs AI" }, { value: "local", label: "Local 2 Player" }] },
          { key: "playerColor", label: "Your Color", type: "select", defaultValue: "w", options: [{ value: "w", label: "White" }, { value: "b", label: "Black" }] },
          { key: "difficulty", label: "AI Difficulty", type: "select", defaultValue: "normal", options: [{ value: "easy", label: "Easy" }, { value: "normal", label: "Normal" }, { value: "hard", label: "Hard" }] }
        ]
      };
    },
    createSession(context) {
      return new ChessSession(context);
    }
  });
}(window.OfflineArcade));
