(function (Arcade) {
  const SIZE = 8;
  const AI_DEPTH = { easy: 2, normal: 3, hard: 4 };
  const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

  function createInitialState() {
    const board = Array.from({ length: SIZE }, function () { return new Array(SIZE).fill(null); });
    board[3][3] = "W";
    board[3][4] = "B";
    board[4][3] = "B";
    board[4][4] = "W";
    return {
      board: board,
      turn: "B",
      winner: null,
      lastMove: null,
      passCount: 0
    };
  }

  function cloneState(state) {
    return Arcade.utils.deepClone(state);
  }

  function nextColor(color) {
    return color === "B" ? "W" : "B";
  }

  function inBounds(x, y) {
    return x >= 0 && y >= 0 && x < SIZE && y < SIZE;
  }

  function getFlips(board, x, y, color) {
    if (!inBounds(x, y) || board[y][x]) {
      return [];
    }
    const enemy = nextColor(color);
    const flips = [];
    for (let i = 0; i < DIRS.length; i += 1) {
      const dir = DIRS[i];
      const line = [];
      let nx = x + dir[0];
      let ny = y + dir[1];
      while (inBounds(nx, ny) && board[ny][nx] === enemy) {
        line.push({ x: nx, y: ny });
        nx += dir[0];
        ny += dir[1];
      }
      if (line.length && inBounds(nx, ny) && board[ny][nx] === color) {
        flips.push.apply(flips, line);
      }
    }
    return flips;
  }

  function generateMoves(state, color) {
    const moves = [];
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const flips = getFlips(state.board, x, y, color);
        if (flips.length) {
          moves.push({ x: x, y: y, flips: flips });
        }
      }
    }
    return moves;
  }

  function counts(board) {
    let black = 0;
    let white = 0;
    board.forEach(function (row) {
      row.forEach(function (cell) {
        if (cell === "B") { black += 1; }
        if (cell === "W") { white += 1; }
      });
    });
    return { black: black, white: white };
  }

  function finalizeState(state) {
    const score = counts(state.board);
    if (score.black === score.white) {
      state.winner = "draw";
    } else {
      state.winner = score.black > score.white ? "B" : "W";
    }
    return state;
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const color = state.turn;
    next.board[move.y][move.x] = color;
    move.flips.forEach(function (cell) {
      next.board[cell.y][cell.x] = color;
    });
    next.lastMove = { x: move.x, y: move.y };
    next.turn = nextColor(color);
    next.passCount = 0;
    const nextMoves = generateMoves(next, next.turn);
    if (!nextMoves.length) {
      next.turn = color;
      next.passCount = 1;
      if (!generateMoves(next, next.turn).length) {
        finalizeState(next);
      }
    }
    return next;
  }

  function evaluate(state, color) {
    if (state.winner === color) { return 50000; }
    if (state.winner === nextColor(color)) { return -50000; }
    if (state.winner === "draw") { return 0; }
    const score = counts(state.board);
    const corners = [[0, 0], [7, 0], [0, 7], [7, 7]];
    let cornerScore = 0;
    corners.forEach(function (corner) {
      const value = state.board[corner[1]][corner[0]];
      if (value === color) { cornerScore += 30; }
      if (value === nextColor(color)) { cornerScore -= 30; }
    });
    const discScore = color === "B" ? score.black - score.white : score.white - score.black;
    const mobilityScore = generateMoves(state, color).length - generateMoves(state, nextColor(color)).length;
    return discScore * 2 + mobilityScore * 7 + cornerScore;
  }

  function minimax(state, depth, alpha, beta, maximizingColor) {
    const moves = generateMoves(state, state.turn);
    if (depth === 0 || state.winner) {
      return { score: evaluate(state, maximizingColor), move: moves[0] || null };
    }
    if (!moves.length) {
      const passed = cloneState(state);
      passed.turn = nextColor(state.turn);
      passed.passCount += 1;
      if (passed.passCount >= 2) {
        finalizeState(passed);
      }
      return minimax(passed, depth - 1, alpha, beta, maximizingColor);
    }
    let bestMove = moves[0];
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

  Arcade.logic.reversi = {
    createInitialState: createInitialState,
    generateMoves: generateMoves,
    applyMove: applyMove
  };

  function ReversiSession(context) {
    this.context = context;
    this.options = context.options;
    this.state = createInitialState();
    this.playerColor = this.options.playerColor || "B";
    this.elapsed = 0;
    this.history = [];
    this.boardEl = null;
    this.pendingAi = null;
    this.boundBoardClick = this.handleBoardClick.bind(this);
  }

  ReversiSession.prototype.start = function start() {
    this.context.dom.classList.remove("hidden");
    this.buildBoard();
    this.renderSidebar();
    this.renderBoard();
    this.scheduleAiIfNeeded();
  };

  ReversiSession.prototype.buildBoard = function buildBoard() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    Arcade.utils.empty(this.context.dom);
    const shell = Arcade.utils.createElement("div", "strategy-shell");
    const board = Arcade.utils.createElement("div", "board-grid reversi-board");
    board.style.gridTemplateColumns = "repeat(8, minmax(0, 1fr))";
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const cell = Arcade.utils.createElement("button", "board-cell reversi-cell");
        cell.dataset.x = x;
        cell.dataset.y = y;
        board.appendChild(cell);
      }
    }
    board.addEventListener("click", this.boundBoardClick);
    this.boardEl = board;
    shell.appendChild(board);
    this.context.dom.appendChild(shell);
  };

  ReversiSession.prototype.currentMoves = function currentMoves() {
    return generateMoves(this.state, this.state.turn);
  };

  ReversiSession.prototype.renderSidebar = function renderSidebar() {
    const score = counts(this.state.board);
    const currentMoves = this.currentMoves();
    const wrapper = Arcade.utils.createElement("div");
    wrapper.innerHTML = `
      <div class="sidebar-section">
        <div class="eyebrow">Reversi</div>
        <h4>Board State</h4>
        <ul class="status-list">
          <li>Mode: ${this.options.mode === "local" ? "Local 2 Player" : `Solo vs AI (${Arcade.utils.capitalize(this.options.difficulty || "normal")})`}</li>
          <li>Turn: ${this.state.turn === "B" ? "Black" : "White"}</li>
          <li>Black: ${score.black}</li>
          <li>White: ${score.white}</li>
          <li>Legal moves: ${currentMoves.length}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Tap a highlighted square to place a disc.</li>
          <li>Turns pass automatically if the opponent has no legal move.</li>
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

  ReversiSession.prototype.renderBoard = function renderBoard() {
    const legal = {};
    this.currentMoves().forEach(function (move) {
      legal[`${move.x}:${move.y}`] = move;
    });
    Array.from(this.boardEl.children).forEach(function (cell) {
      const x = Number(cell.dataset.x);
      const y = Number(cell.dataset.y);
      const value = this.state.board[y][x];
      cell.className = "board-cell reversi-cell";
      cell.innerHTML = "";
      if (this.state.lastMove && this.state.lastMove.x === x && this.state.lastMove.y === y) {
        cell.classList.add("last-move");
      }
      if (legal[`${x}:${y}`] && !value) {
        cell.classList.add("move-target");
      }
      if (value) {
        const disc = Arcade.utils.createElement("div", `reversi-piece ${value === "B" ? "black" : "white"}`);
        cell.appendChild(disc);
      }
    }, this);
  };

  ReversiSession.prototype.isHumanTurn = function isHumanTurn() {
    return this.options.mode === "local" || this.state.turn === this.playerColor;
  };

  ReversiSession.prototype.handleBoardClick = function handleBoardClick(event) {
    const target = event.target.closest(".reversi-cell");
    if (!target || !this.isHumanTurn() || this.state.winner) {
      return;
    }
    const x = Number(target.dataset.x);
    const y = Number(target.dataset.y);
    const move = this.currentMoves().find(function (candidate) {
      return candidate.x === x && candidate.y === y;
    });
    if (move) {
      this.commitMove(move);
    }
  };

  ReversiSession.prototype.commitMove = function commitMove(move) {
    this.history.push(cloneState(this.state));
    this.state = applyMove(this.state, move);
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

  ReversiSession.prototype.scheduleAiIfNeeded = function scheduleAiIfNeeded() {
    if (this.options.mode === "local" || this.state.turn === this.playerColor || this.state.winner) {
      return;
    }
    const session = this;
    window.clearTimeout(this.pendingAi);
    this.pendingAi = window.setTimeout(function () {
      const depth = AI_DEPTH[session.options.difficulty || "normal"] || 3;
      const best = minimax(session.state, depth, -Infinity, Infinity, session.state.turn);
      if (best.move) {
        session.commitMove(best.move);
      }
    }, 260);
  };

  ReversiSession.prototype.undo = function undo() {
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

  ReversiSession.prototype.finishMatch = function finishMatch() {
    const score = counts(this.state.board);
    const playerWon = this.state.winner !== "draw" && (this.options.mode === "local" || this.state.winner === this.playerColor);
    this.context.finish({
      win: playerWon,
      completed: true,
      duration: this.elapsed,
      summaryHtml: `<p>Final count: <strong>${score.black}</strong> black / <strong>${score.white}</strong> white.</p><p>${this.state.winner === "draw" ? "The board ends in a draw." : `${this.state.winner === "B" ? "Black" : "White"} controls the board.`}</p>`
    });
  };

  ReversiSession.prototype.update = function update(dt) {
    this.elapsed += dt;
  };

  ReversiSession.prototype.render = function render() {};

  ReversiSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      history: this.history,
      elapsed: this.elapsed
    });
  };

  ReversiSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.history = payload.history || [];
    this.elapsed = payload.elapsed || 0;
  };

  ReversiSession.prototype.dispose = function dispose() {
    if (this.boardEl) {
      this.boardEl.removeEventListener("click", this.boundBoardClick);
    }
    window.clearTimeout(this.pendingAi);
  };

  Arcade.registerGame({
    id: "reversi",
    title: "Reversi",
    description: "Advanced Othello-style control play with disc flipping, pass turns, undo, and AI.",
    inputMode: "Tap / Mouse",
    supportsAI: true,
    supportsLocalMultiplayer: true,
    surface: "dom",
    getLaunchConfig() {
      return {
        description: "Face a local opponent or challenge the built-in Reversi AI.",
        fields: [
          { key: "mode", label: "Mode", type: "select", defaultValue: "ai", options: [{ value: "ai", label: "Solo vs AI" }, { value: "local", label: "Local 2 Player" }] },
          { key: "playerColor", label: "Your Color", type: "select", defaultValue: "B", options: [{ value: "B", label: "Black" }, { value: "W", label: "White" }] },
          { key: "difficulty", label: "AI Difficulty", type: "select", defaultValue: "normal", options: [{ value: "easy", label: "Easy" }, { value: "normal", label: "Normal" }, { value: "hard", label: "Hard" }] }
        ]
      };
    },
    createSession(context) {
      return new ReversiSession(context);
    }
  });
}(window.OfflineArcade));
