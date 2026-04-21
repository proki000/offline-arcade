(function (Arcade) {
  const ROWS = 6;
  const COLS = 7;
  const AI_DEPTH = { easy: 2, normal: 4, hard: 5 };

  function createInitialState() {
    return {
      board: Array.from({ length: ROWS }, function () { return new Array(COLS).fill(null); }),
      turn: "R",
      winner: null,
      winningCells: [],
      moves: 0
    };
  }

  function cloneState(state) {
    return Arcade.utils.deepClone(state);
  }

  function nextColor(color) {
    return color === "R" ? "Y" : "R";
  }

  function findDropRow(board, column) {
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      if (!board[row][column]) {
        return row;
      }
    }
    return -1;
  }

  function winnerFromCell(board, row, column, color) {
    const directions = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let i = 0; i < directions.length; i += 1) {
      const dir = directions[i];
      const cells = [{ row: row, column: column }];
      let x = column + dir[0];
      let y = row + dir[1];
      while (x >= 0 && x < COLS && y >= 0 && y < ROWS && board[y][x] === color) {
        cells.push({ row: y, column: x });
        x += dir[0];
        y += dir[1];
      }
      x = column - dir[0];
      y = row - dir[1];
      while (x >= 0 && x < COLS && y >= 0 && y < ROWS && board[y][x] === color) {
        cells.unshift({ row: y, column: x });
        x -= dir[0];
        y -= dir[1];
      }
      if (cells.length >= 4) {
        return cells.slice(0, 4);
      }
    }
    return null;
  }

  function availableMoves(state) {
    const moves = [];
    for (let column = 0; column < COLS; column += 1) {
      if (findDropRow(state.board, column) >= 0) {
        moves.push(column);
      }
    }
    return moves;
  }

  function dropDisc(state, column) {
    const row = findDropRow(state.board, column);
    if (row < 0 || state.winner) {
      return null;
    }
    const next = cloneState(state);
    next.board[row][column] = state.turn;
    next.moves += 1;
    const winCells = winnerFromCell(next.board, row, column, state.turn);
    if (winCells) {
      next.winner = state.turn;
      next.winningCells = winCells;
      return next;
    }
    if (next.moves >= ROWS * COLS) {
      next.winner = "draw";
      return next;
    }
    next.turn = nextColor(state.turn);
    return next;
  }

  function evaluateWindow(windowCells, color) {
    const enemy = nextColor(color);
    const own = windowCells.filter(function (cell) { return cell === color; }).length;
    const opp = windowCells.filter(function (cell) { return cell === enemy; }).length;
    const empty = windowCells.filter(function (cell) { return !cell; }).length;
    if (own === 4) { return 1000; }
    if (own === 3 && empty === 1) { return 32; }
    if (own === 2 && empty === 2) { return 8; }
    if (opp === 3 && empty === 1) { return -28; }
    if (opp === 4) { return -1000; }
    return 0;
  }

  function evaluate(state, color) {
    if (state.winner === color) { return 50000; }
    if (state.winner === nextColor(color)) { return -50000; }
    if (state.winner === "draw") { return 0; }
    let score = 0;
    for (let row = 0; row < ROWS; row += 1) {
      if (state.board[row][3] === color) {
        score += 6;
      } else if (state.board[row][3] === nextColor(color)) {
        score -= 6;
      }
    }
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLS; column += 1) {
        if (column <= COLS - 4) {
          score += evaluateWindow([0, 1, 2, 3].map(function (offset) { return state.board[row][column + offset]; }), color);
        }
        if (row <= ROWS - 4) {
          score += evaluateWindow([0, 1, 2, 3].map(function (offset) { return state.board[row + offset][column]; }), color);
        }
        if (row <= ROWS - 4 && column <= COLS - 4) {
          score += evaluateWindow([0, 1, 2, 3].map(function (offset) { return state.board[row + offset][column + offset]; }), color);
        }
        if (row >= 3 && column <= COLS - 4) {
          score += evaluateWindow([0, 1, 2, 3].map(function (offset) { return state.board[row - offset][column + offset]; }), color);
        }
      }
    }
    return score;
  }

  function minimax(state, depth, alpha, beta, maximizingColor) {
    const moves = availableMoves(state);
    if (!moves.length || depth === 0 || state.winner) {
      return { score: evaluate(state, maximizingColor), column: moves[0] || 0 };
    }
    let bestColumn = moves[0];
    if (state.turn === maximizingColor) {
      let bestScore = -Infinity;
      for (let i = 0; i < moves.length; i += 1) {
        const next = dropDisc(state, moves[i]);
        const score = minimax(next, depth - 1, alpha, beta, maximizingColor).score;
        if (score > bestScore) {
          bestScore = score;
          bestColumn = moves[i];
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) { break; }
      }
      return { score: bestScore, column: bestColumn };
    }
    let bestScore = Infinity;
    for (let i = 0; i < moves.length; i += 1) {
      const next = dropDisc(state, moves[i]);
      const score = minimax(next, depth - 1, alpha, beta, maximizingColor).score;
      if (score < bestScore) {
        bestScore = score;
        bestColumn = moves[i];
      }
      beta = Math.min(beta, bestScore);
      if (beta <= alpha) { break; }
    }
    return { score: bestScore, column: bestColumn };
  }

  Arcade.logic.connectfour = {
    createInitialState: createInitialState,
    availableMoves: availableMoves,
    dropDisc: dropDisc
  };

  function ConnectFourSession(context) {
    this.context = context;
    this.options = context.options;
    this.state = createInitialState();
    this.playerColor = this.options.playerColor || "R";
    this.elapsed = 0;
    this.history = [];
    this.boardEl = null;
    this.pendingAi = null;
    this.boundBoardClick = this.handleBoardClick.bind(this);
  }

  ConnectFourSession.prototype.start = function start() {
    this.context.dom.classList.remove("hidden");
    this.buildBoard();
    this.renderSidebar();
    this.renderBoard();
    this.scheduleAiIfNeeded();
  };

  ConnectFourSession.prototype.buildBoard = function buildBoard() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    Arcade.utils.empty(this.context.dom);
    const shell = Arcade.utils.createElement("div", "strategy-shell");
    const board = Arcade.utils.createElement("div", "board-grid connectfour-board");
    board.style.gridTemplateColumns = "repeat(7, minmax(0, 1fr))";
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLS; column += 1) {
        const cell = Arcade.utils.createElement("button", "board-cell connectfour-cell");
        cell.dataset.row = row;
        cell.dataset.column = column;
        board.appendChild(cell);
      }
    }
    board.addEventListener("click", this.boundBoardClick);
    this.boardEl = board;
    shell.appendChild(board);
    this.context.dom.appendChild(shell);
  };

  ConnectFourSession.prototype.renderSidebar = function renderSidebar() {
    const wrapper = Arcade.utils.createElement("div");
    wrapper.innerHTML = `
      <div class="sidebar-section">
        <div class="eyebrow">Connect Four</div>
        <h4>Match State</h4>
        <ul class="status-list">
          <li>Mode: ${this.options.mode === "local" ? "Local 2 Player" : `Solo vs AI (${Arcade.utils.capitalize(this.options.difficulty || "normal")})`}</li>
          <li>Turn: ${this.state.turn === "R" ? "Red" : "Gold"}</li>
          <li>Moves: ${this.state.moves}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Tap any column to drop a disc.</li>
          <li>Undo rewinds one round in AI games or one move locally.</li>
        </ul>
      </div>
    `;
    const controls = Arcade.utils.createElement("div", "sidebar-section");
    const undoButton = Arcade.utils.createElement("button", "ghost-button", "Undo");
    undoButton.disabled = !this.history.length;
    undoButton.addEventListener("click", this.undo.bind(this));
    controls.appendChild(undoButton);
    wrapper.appendChild(controls);
    this.context.updateSidebar(wrapper);
  };

  ConnectFourSession.prototype.renderBoard = function renderBoard() {
    if (!this.boardEl) {
      return;
    }
    const winLookup = {};
    this.state.winningCells.forEach(function (cell) {
      winLookup[`${cell.row}:${cell.column}`] = true;
    });
    Array.from(this.boardEl.children).forEach(function (cell) {
      const row = Number(cell.dataset.row);
      const column = Number(cell.dataset.column);
      const value = this.state.board[row][column];
      cell.className = "board-cell connectfour-cell";
      cell.innerHTML = "<span class='connectfour-slot'></span>";
      if (value) {
        const disc = Arcade.utils.createElement("div", `connectfour-piece ${value === "R" ? "red" : "gold"}${winLookup[`${row}:${column}`] ? " winning" : ""}`);
        cell.appendChild(disc);
      }
    }, this);
  };

  ConnectFourSession.prototype.isHumanTurn = function isHumanTurn() {
    return this.options.mode === "local" || this.state.turn === this.playerColor;
  };

  ConnectFourSession.prototype.handleBoardClick = function handleBoardClick(event) {
    const target = event.target.closest(".connectfour-cell");
    if (!target || !this.isHumanTurn() || this.state.winner) {
      return;
    }
    this.commitMove(Number(target.dataset.column));
  };

  ConnectFourSession.prototype.commitMove = function commitMove(column) {
    const next = dropDisc(this.state, column);
    if (!next) {
      return;
    }
    this.history.push(cloneState(this.state));
    this.state = next;
    this.context.audio.play("move");
    this.renderBoard();
    this.renderSidebar();
    this.context.requestAutosave();
    if (this.state.winner) {
      this.finishMatch();
      return;
    }
    this.scheduleAiIfNeeded();
  };

  ConnectFourSession.prototype.scheduleAiIfNeeded = function scheduleAiIfNeeded() {
    if (this.options.mode === "local" || this.state.turn === this.playerColor || this.state.winner) {
      return;
    }
    const session = this;
    window.clearTimeout(this.pendingAi);
    this.pendingAi = window.setTimeout(function () {
      const depth = AI_DEPTH[session.options.difficulty || "normal"] || 4;
      const pick = minimax(session.state, depth, -Infinity, Infinity, session.state.turn);
      session.commitMove(pick.column);
    }, 260);
  };

  ConnectFourSession.prototype.undo = function undo() {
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
    this.state = previous;
    this.renderBoard();
    this.renderSidebar();
  };

  ConnectFourSession.prototype.finishMatch = function finishMatch() {
    const playerWon = this.state.winner !== "draw" && (this.options.mode === "local" || this.state.winner === this.playerColor);
    this.context.finish({
      win: playerWon,
      completed: true,
      duration: this.elapsed,
      summaryHtml: `<p>${this.state.winner === "draw" ? "Board filled with no winner." : `${this.state.winner === "R" ? "Red" : "Gold"} connected four.`}</p>`
    });
  };

  ConnectFourSession.prototype.update = function update(dt) {
    this.elapsed += dt;
  };

  ConnectFourSession.prototype.render = function render() {};

  ConnectFourSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      history: this.history,
      elapsed: this.elapsed
    });
  };

  ConnectFourSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.history = payload.history || [];
    this.elapsed = payload.elapsed || 0;
  };

  ConnectFourSession.prototype.dispose = function dispose() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    window.clearTimeout(this.pendingAi);
  };

  Arcade.registerGame({
    id: "connectfour",
    title: "Connect Four",
    description: "Drop-matching strategy with local play, undo, and a search-based AI.",
    inputMode: "Tap / Mouse",
    supportsAI: true,
    supportsLocalMultiplayer: true,
    surface: "dom",
    getLaunchConfig() {
      return {
        description: "Play local Connect Four or face the arcade AI on three difficulty levels.",
        fields: [
          { key: "mode", label: "Mode", type: "select", defaultValue: "ai", options: [{ value: "ai", label: "Solo vs AI" }, { value: "local", label: "Local 2 Player" }] },
          { key: "playerColor", label: "Your Color", type: "select", defaultValue: "R", options: [{ value: "R", label: "Red" }, { value: "Y", label: "Gold" }] },
          { key: "difficulty", label: "AI Difficulty", type: "select", defaultValue: "normal", options: [{ value: "easy", label: "Easy" }, { value: "normal", label: "Normal" }, { value: "hard", label: "Hard" }] }
        ]
      };
    },
    createSession(context) {
      return new ConnectFourSession(context);
    }
  });
}(window.OfflineArcade));
