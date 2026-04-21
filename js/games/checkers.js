(function (Arcade) {
  const AI_DEPTH = { easy: 2, normal: 4, hard: 6 };

  function initialBoard() {
    const board = [];
    for (let y = 0; y < 8; y += 1) {
      board.push(new Array(8).fill(null));
    }
    for (let y = 0; y < 3; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        if ((x + y) % 2 === 1) {
          board[y][x] = "b";
        }
      }
    }
    for (let y = 5; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        if ((x + y) % 2 === 1) {
          board[y][x] = "w";
        }
      }
    }
    return board;
  }

  function cloneState(state) {
    return Arcade.utils.deepClone(state);
  }

  function colorOf(piece) {
    return piece ? piece.charAt(0) : null;
  }

  function isKing(piece) {
    return piece && piece.length > 1;
  }

  function movementDirs(piece) {
    if (isKing(piece)) {
      return [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    }
    return colorOf(piece) === "w" ? [[-1, -1], [1, -1]] : [[-1, 1], [1, 1]];
  }

  function inBounds(x, y) {
    return x >= 0 && x < 8 && y >= 0 && y < 8;
  }

  function promote(piece, y) {
    if (piece === "w" && y === 0) {
      return "wk";
    }
    if (piece === "b" && y === 7) {
      return "bk";
    }
    return piece;
  }

  function simpleMovesForPiece(board, x, y) {
    const piece = board[y][x];
    const moves = [];
    movementDirs(piece).forEach(function (dir) {
      const nx = x + dir[0];
      const ny = y + dir[1];
      if (inBounds(nx, ny) && !board[ny][nx]) {
        moves.push({ fromX: x, fromY: y, path: [{ x: nx, y: ny }], captures: [] });
      }
    });
    return moves;
  }

  function captureMovesForPiece(board, x, y) {
    const piece = board[y][x];
    const sequences = [];

    function recurse(currentBoard, cx, cy, currentPiece, path, captures) {
      let found = false;
      movementDirs(currentPiece).forEach(function (dir) {
        const mx = cx + dir[0];
        const my = cy + dir[1];
        const lx = cx + dir[0] * 2;
        const ly = cy + dir[1] * 2;
        if (!inBounds(lx, ly) || !inBounds(mx, my)) {
          return;
        }
        const jumped = currentBoard[my][mx];
        if (jumped && colorOf(jumped) !== colorOf(currentPiece) && !currentBoard[ly][lx]) {
          found = true;
          const nextBoard = currentBoard.map(function (row) { return row.slice(); });
          nextBoard[cy][cx] = null;
          nextBoard[my][mx] = null;
          const promoted = promote(currentPiece, ly);
          nextBoard[ly][lx] = promoted;
          const nextPath = path.concat([{ x: lx, y: ly }]);
          const nextCaptures = captures.concat([{ x: mx, y: my }]);
          if (!isKing(currentPiece) && isKing(promoted)) {
            sequences.push({ fromX: x, fromY: y, path: nextPath, captures: nextCaptures });
          } else {
            recurse(nextBoard, lx, ly, promoted, nextPath, nextCaptures);
          }
        }
      });
      if (!found && captures.length) {
        sequences.push({ fromX: x, fromY: y, path: path, captures: captures });
      }
    }

    recurse(board, x, y, piece, [], []);
    return sequences;
  }

  function generateMoves(state, color) {
    const captures = [];
    const moves = [];
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const piece = state.board[y][x];
        if (piece && colorOf(piece) === color) {
          captures.push.apply(captures, captureMovesForPiece(state.board, x, y));
          moves.push.apply(moves, simpleMovesForPiece(state.board, x, y));
        }
      }
    }
    return captures.length ? captures : moves;
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const piece = next.board[move.fromY][move.fromX];
    next.board[move.fromY][move.fromX] = null;
    move.captures.forEach(function (capture) {
      next.board[capture.y][capture.x] = null;
    });
    const end = move.path[move.path.length - 1];
    const movedPiece = promote(piece, end.y);
    next.board[end.y][end.x] = movedPiece;
    next.turn = next.turn === "w" ? "b" : "w";
    next.noProgress = move.captures.length || movedPiece !== piece ? 0 : next.noProgress + 1;
    return next;
  }

  function scorePosition(state) {
    let score = 0;
    state.board.forEach(function (row, y) {
      row.forEach(function (piece) {
        if (!piece) {
          return;
        }
        const base = isKing(piece) ? 175 : 100;
        const advance = colorOf(piece) === "w" ? (7 - y) * 4 : y * 4;
        score += colorOf(piece) === "w" ? base + advance : -(base + advance);
      });
    });
    return score;
  }

  function getResult(state) {
    let whitePieces = 0;
    let blackPieces = 0;
    state.board.forEach(function (row) {
      row.forEach(function (piece) {
        if (piece) {
          if (colorOf(piece) === "w") { whitePieces += 1; } else { blackPieces += 1; }
        }
      });
    });
    if (!whitePieces) {
      return { finished: true, winner: "b", reason: "all white pieces captured" };
    }
    if (!blackPieces) {
      return { finished: true, winner: "w", reason: "all black pieces captured" };
    }
    const legal = generateMoves(state, state.turn);
    if (!legal.length) {
      return { finished: true, winner: state.turn === "w" ? "b" : "w", reason: "no legal moves" };
    }
    if (state.noProgress >= 80) {
      return { finished: true, winner: null, reason: "draw by no progress" };
    }
    return { finished: false };
  }

  function minimax(state, depth, alpha, beta, maximizingColor) {
    const result = getResult(state);
    if (depth === 0 || result.finished) {
      if (result.finished && result.winner) {
        return { score: result.winner === maximizingColor ? 20000 : -20000 };
      }
      if (result.finished) {
        return { score: 0 };
      }
      return { score: maximizingColor === "w" ? scorePosition(state) : -scorePosition(state) };
    }
    const moves = generateMoves(state, state.turn);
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
        if (beta <= alpha) { break; }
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
      if (beta <= alpha) { break; }
    }
    return { score: bestScore, move: bestMove };
  }

  Arcade.logic.checkers = {
    initialBoard: initialBoard,
    generateMoves: generateMoves,
    applyMove: applyMove,
    getResult: getResult
  };

  function CheckersSession(context) {
    this.context = context;
    this.options = context.options;
    this.state = {
      board: initialBoard(),
      turn: "w",
      noProgress: 0
    };
    this.elapsed = 0;
    this.history = [];
    this.selected = null;
    this.moves = generateMoves(this.state, this.state.turn);
    this.playerColor = this.options.playerColor || "w";
    this.maxChain = 0;
    this.pendingAi = null;
    this.boardEl = null;
    this.boundBoardClick = this.handleBoardClick.bind(this);
  }

  CheckersSession.prototype.start = function start() {
    this.context.dom.classList.remove("hidden");
    this.buildBoard();
    this.renderSidebar();
    this.renderBoard();
    this.scheduleAiIfNeeded();
  };

  CheckersSession.prototype.buildBoard = function buildBoard() {
    Arcade.utils.empty(this.context.dom);
    const board = Arcade.utils.createElement("div", "board-grid");
    board.style.gridTemplateColumns = "repeat(8, minmax(0, 1fr))";
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const cell = Arcade.utils.createElement("button", `board-cell ${(x + y) % 2 === 0 ? "light" : "dark"}`);
        cell.dataset.x = x;
        cell.dataset.y = y;
        board.appendChild(cell);
      }
    }
    board.addEventListener("click", this.boundBoardClick);
    this.boardEl = board;
    this.context.dom.appendChild(board);
  };

  CheckersSession.prototype.isHumanTurn = function isHumanTurn() {
    return this.options.mode === "local" || this.state.turn === this.playerColor;
  };

  CheckersSession.prototype.renderSidebar = function renderSidebar() {
    const wrapper = Arcade.utils.createElement("div");
    wrapper.innerHTML = `
      <div class="sidebar-section">
        <div class="eyebrow">Checkers</div>
        <h4>Match State</h4>
        <ul class="status-list">
          <li>Mode: ${this.options.mode === "local" ? "Local 2 Player" : `Solo vs AI (${Arcade.utils.capitalize(this.options.difficulty || "normal")})`}</li>
          <li>Turn: ${this.state.turn === "w" ? "White" : "Black"}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
          <li>Mandatory Capture: ${this.moves.some(function (move) { return move.captures.length; }) ? "Yes" : "No"}</li>
        </ul>
      </div>
    `;
    const undoWrap = Arcade.utils.createElement("div", "sidebar-section");
    const undoButton = Arcade.utils.createElement("button", "ghost-button", "Undo Move");
    undoButton.disabled = !this.history.length;
    undoButton.addEventListener("click", this.undo.bind(this));
    undoWrap.appendChild(undoButton);
    const moveList = Arcade.utils.createElement("ol", "move-list");
    this.history.slice(-16).forEach(function (entry) {
      moveList.appendChild(Arcade.utils.createElement("li", null, entry.notation));
    });
    undoWrap.appendChild(moveList);
    wrapper.appendChild(undoWrap);
    this.context.updateSidebar(wrapper);
  };

  CheckersSession.prototype.renderBoard = function renderBoard() {
    const cells = this.boardEl.children;
    const selectedMoves = this.selected ? this.moves.filter(function (move) {
      return move.fromX === this.selected.x && move.fromY === this.selected.y;
    }, this) : [];
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const cell = cells[y * 8 + x];
        const piece = this.state.board[y][x];
        cell.className = `board-cell ${(x + y) % 2 === 0 ? "light" : "dark"}`;
        if (this.selected && this.selected.x === x && this.selected.y === y) {
          cell.classList.add("selected");
        }
        const matchingMove = selectedMoves.find(function (move) {
          const end = move.path[move.path.length - 1];
          return end.x === x && end.y === y;
        });
        if (matchingMove) {
          cell.classList.add(matchingMove.captures.length ? "capture-target" : "move-target");
        }
        cell.innerHTML = "";
        if (piece) {
          const token = Arcade.utils.createElement("div", `piece ${colorOf(piece) === "w" ? "white" : "black"} ${isKing(piece) ? "king" : ""}`);
          cell.appendChild(token);
        }
      }
    }
  };

  CheckersSession.prototype.handleBoardClick = function handleBoardClick(event) {
    const target = event.target.closest(".board-cell");
    if (!target || !this.isHumanTurn()) {
      return;
    }
    const x = Number(target.dataset.x);
    const y = Number(target.dataset.y);
    const piece = this.state.board[y][x];
    const move = this.selected ? this.moves.find(function (candidate) {
      const end = candidate.path[candidate.path.length - 1];
      return candidate.fromX === this.selected.x && candidate.fromY === this.selected.y && end.x === x && end.y === y;
    }, this) : null;
    if (move) {
      this.commitMove(move);
      return;
    }
    if (piece && colorOf(piece) === this.state.turn) {
      this.selected = { x: x, y: y };
      this.renderBoard();
    }
  };

  CheckersSession.prototype.commitMove = function commitMove(move) {
    const end = move.path[move.path.length - 1];
    const notation = `${String.fromCharCode(97 + move.fromX)}${8 - move.fromY}${move.captures.length ? "x" : "-"}${String.fromCharCode(97 + end.x)}${8 - end.y}`;
    this.history.push({ state: cloneState(this.state), notation: notation });
    this.maxChain = Math.max(this.maxChain, move.captures.length);
    this.state = applyMove(this.state, move);
    this.moves = generateMoves(this.state, this.state.turn);
    this.selected = null;
    this.context.audio.play(move.captures.length ? "capture" : "move");
    this.renderSidebar();
    this.renderBoard();
    this.context.requestAutosave();
    const result = getResult(this.state);
    if (result.finished) {
      const win = result.winner ? (this.options.mode === "local" ? true : result.winner === this.playerColor) : false;
      this.context.finish({
        win: win,
        duration: this.elapsed,
        summaryHtml: `<p>Game ended by <strong>${result.reason}</strong>.</p>`,
        extras: { maxChain: this.maxChain }
      });
      return;
    }
    this.scheduleAiIfNeeded();
  };

  CheckersSession.prototype.scheduleAiIfNeeded = function scheduleAiIfNeeded() {
    if (this.options.mode === "local" || this.state.turn === this.playerColor) {
      return;
    }
    const session = this;
    window.clearTimeout(this.pendingAi);
    this.pendingAi = window.setTimeout(function () {
      const search = minimax(session.state, AI_DEPTH[session.options.difficulty || "normal"], -Infinity, Infinity, session.state.turn);
      if (search.move) {
        session.commitMove(search.move);
      }
    }, 220);
  };

  CheckersSession.prototype.update = function update(dt) {
    this.elapsed += dt;
  };

  CheckersSession.prototype.undo = function undo() {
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
    this.state = previous.state;
    this.moves = generateMoves(this.state, this.state.turn);
    this.selected = null;
    this.renderSidebar();
    this.renderBoard();
  };

  CheckersSession.prototype.render = function render() {};

  CheckersSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      history: this.history,
      elapsed: this.elapsed,
      maxChain: this.maxChain
    });
  };

  CheckersSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.history = payload.history || [];
    this.elapsed = payload.elapsed || 0;
    this.maxChain = payload.maxChain || 0;
    this.moves = generateMoves(this.state, this.state.turn);
  };

  CheckersSession.prototype.dispose = function dispose() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    window.clearTimeout(this.pendingAi);
  };

  Arcade.registerGame({
    id: "checkers",
    title: "Checkers",
    description: "American checkers with forced captures, multi-jumps, kinging, undo, and AI.",
    inputMode: "Mouse",
    supportsAI: true,
    supportsLocalMultiplayer: true,
    surface: "dom",
    getLaunchConfig() {
      return {
        description: "Play local checkers or challenge the built-in AI.",
        fields: [
          {
            key: "mode",
            label: "Mode",
            type: "select",
            defaultValue: "ai",
            options: [
              { value: "ai", label: "Solo vs AI" },
              { value: "local", label: "Local 2 Player" }
            ]
          },
          {
            key: "playerColor",
            label: "Your Color",
            type: "select",
            defaultValue: "w",
            options: [
              { value: "w", label: "White" },
              { value: "b", label: "Black" }
            ]
          },
          {
            key: "difficulty",
            label: "AI Difficulty",
            type: "select",
            defaultValue: "normal",
            options: [
              { value: "easy", label: "Easy" },
              { value: "normal", label: "Normal" },
              { value: "hard", label: "Hard" }
            ]
          }
        ]
      };
    },
    createSession(context) {
      return new CheckersSession(context);
    }
  });
}(window.OfflineArcade));
