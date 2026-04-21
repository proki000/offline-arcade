(function (Arcade) {
  const PIECES = {
    I: { color: "#56e39f", cells: [[[0, 1], [1, 1], [2, 1], [3, 1]], [[2, 0], [2, 1], [2, 2], [2, 3]], [[0, 2], [1, 2], [2, 2], [3, 2]], [[1, 0], [1, 1], [1, 2], [1, 3]]] },
    O: { color: "#ffda6b", cells: [[[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]]] },
    T: { color: "#d691ff", cells: [[[1, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [1, 1], [2, 1], [1, 2]], [[0, 1], [1, 1], [2, 1], [1, 2]], [[1, 0], [0, 1], [1, 1], [1, 2]]] },
    L: { color: "#ff9d5c", cells: [[[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [1, 1], [1, 2], [2, 2]], [[0, 1], [1, 1], [2, 1], [0, 2]], [[0, 0], [1, 0], [1, 1], [1, 2]]] },
    J: { color: "#7cb0ff", cells: [[[0, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [1, 2]], [[0, 1], [1, 1], [2, 1], [2, 2]], [[1, 0], [1, 1], [0, 2], [1, 2]]] },
    S: { color: "#91f47c", cells: [[[1, 0], [2, 0], [0, 1], [1, 1]], [[1, 0], [1, 1], [2, 1], [2, 2]], [[1, 1], [2, 1], [0, 2], [1, 2]], [[0, 0], [0, 1], [1, 1], [1, 2]]] },
    Z: { color: "#ff7d94", cells: [[[0, 0], [1, 0], [1, 1], [2, 1]], [[2, 0], [1, 1], [2, 1], [1, 2]], [[0, 1], [1, 1], [1, 2], [2, 2]], [[1, 0], [0, 1], [1, 1], [0, 2]]] }
  };

  const PIECE_ORDER = Object.keys(PIECES);

  function createBoard() {
    const board = [];
    for (let y = 0; y < 20; y += 1) {
      board.push(new Array(10).fill(null));
    }
    return board;
  }

  function refillBag(state) {
    if (!state.bag.length) {
      state.bag = Arcade.utils.shuffle(PIECE_ORDER);
    }
  }

  function createPiece(type) {
    return {
      type: type,
      rotation: 0,
      x: 3,
      y: 0
    };
  }

  function cloneCells(piece, x, y, rotation) {
    const def = PIECES[piece.type];
    return def.cells[rotation].map(function (cell) {
      return { x: x + cell[0], y: y + cell[1] };
    });
  }

  function validPosition(board, piece, x, y, rotation) {
    return cloneCells(piece, x, y, rotation).every(function (cell) {
      return cell.x >= 0 && cell.x < 10 && cell.y < 20 && (cell.y < 0 || board[cell.y][cell.x] === null);
    });
  }

  function BlockStackerSession(context) {
    this.context = context;
    this.options = context.options;
    this.elapsed = 0;
    this.isPaused = false;
    this.keys = {};
    this.state = {
      board: createBoard(),
      bag: [],
      nextQueue: [],
      hold: null,
      canHold: true,
      score: 0,
      lines: 0,
      level: Number(this.options.startLevel || 1),
      dropTimer: 0,
      over: false,
      active: null
    };
  }

  BlockStackerSession.prototype.start = function start() {
    while (this.state.nextQueue.length < 3) {
      this.state.nextQueue.push(this.takeType());
    }
    this.spawnPiece();
    this.context.setTouchControls({
      groups: [
        {
          layout: "actions",
          buttons: [
            { id: "left", label: "Left", hold: false },
            { id: "right", label: "Right", hold: false },
            { id: "rotate", label: "Rotate", hold: false }
          ]
        },
        {
          layout: "actions",
          buttons: [
            { id: "down", label: "Down", hold: false },
            { id: "drop", label: "Drop", hold: false },
            { id: "hold", label: "Hold", hold: false }
          ]
        }
      ]
    });
    this.renderSidebar();
  };

  BlockStackerSession.prototype.takeType = function takeType() {
    refillBag(this.state);
    return this.state.bag.pop();
  };

  BlockStackerSession.prototype.spawnPiece = function spawnPiece() {
    const type = this.state.nextQueue.shift();
    this.state.nextQueue.push(this.takeType());
    this.state.active = createPiece(type);
    this.state.canHold = true;
    if (!validPosition(this.state.board, this.state.active, this.state.active.x, this.state.active.y, this.state.active.rotation)) {
      this.state.over = true;
      this.context.finish({
        win: false,
        duration: this.elapsed,
        score: this.state.score,
        summaryHtml: `<p>Lines cleared: <strong>${this.state.lines}</strong></p>`
      });
    }
  };

  BlockStackerSession.prototype.renderSidebar = function renderSidebar() {
    const next = this.state.nextQueue.join(", ");
    this.context.updateSidebar(`
      <div class="sidebar-section">
        <div class="eyebrow">Block Stacker</div>
        <h4>Run Data</h4>
        <ul class="status-list">
          <li>Score: ${this.state.score}</li>
          <li>Lines: ${this.state.lines}</li>
          <li>Level: ${this.state.level}</li>
          <li>Hold: ${this.state.hold || "—"}</li>
          <li>Next: ${next}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Move with Arrow Keys or A/D.</li>
          <li>Rotate with Arrow Up or W.</li>
          <li>Soft drop with Arrow Down/S.</li>
          <li>Hard drop with Space. Hold with C.</li>
        </ul>
      </div>
    `);
  };

  BlockStackerSession.prototype.update = function update(dt) {
    if (this.state.over) {
      return;
    }
    this.elapsed += dt;
    this.state.dropTimer += dt;
    const interval = Math.max(0.08, 0.9 - (this.state.level - 1) * 0.08);
    if (this.state.dropTimer >= interval) {
      this.state.dropTimer = 0;
      if (!this.tryMove(0, 1)) {
        this.lockPiece();
      }
    }
  };

  BlockStackerSession.prototype.tryMove = function tryMove(dx, dy) {
    const piece = this.state.active;
    const nx = piece.x + dx;
    const ny = piece.y + dy;
    if (validPosition(this.state.board, piece, nx, ny, piece.rotation)) {
      piece.x = nx;
      piece.y = ny;
      return true;
    }
    return false;
  };

  BlockStackerSession.prototype.tryRotate = function tryRotate() {
    const piece = this.state.active;
    const nextRotation = (piece.rotation + 1) % 4;
    const kicks = [0, -1, 1, -2, 2];
    for (let i = 0; i < kicks.length; i += 1) {
      const nx = piece.x + kicks[i];
      if (validPosition(this.state.board, piece, nx, piece.y, nextRotation)) {
        piece.x = nx;
        piece.rotation = nextRotation;
        return true;
      }
    }
    return false;
  };

  BlockStackerSession.prototype.holdPiece = function holdPiece() {
    if (!this.state.canHold) {
      return;
    }
    const currentType = this.state.active.type;
    if (this.state.hold) {
      this.state.active = createPiece(this.state.hold);
      this.state.hold = currentType;
    } else {
      this.state.hold = currentType;
      this.spawnPiece();
    }
    this.state.canHold = false;
    this.renderSidebar();
  };

  BlockStackerSession.prototype.lockPiece = function lockPiece() {
    const piece = this.state.active;
    cloneCells(piece, piece.x, piece.y, piece.rotation).forEach(function (cell) {
      if (cell.y >= 0) {
        this.state.board[cell.y][cell.x] = piece.type;
      }
    }, this);
    this.clearLines();
    this.spawnPiece();
    this.context.requestAutosave();
    this.renderSidebar();
  };

  BlockStackerSession.prototype.clearLines = function clearLines() {
    let cleared = 0;
    for (let y = this.state.board.length - 1; y >= 0; y -= 1) {
      if (this.state.board[y].every(function (cell) { return cell !== null; })) {
        this.state.board.splice(y, 1);
        this.state.board.unshift(new Array(10).fill(null));
        cleared += 1;
        y += 1;
      }
    }
    if (!cleared) {
      return;
    }
    this.state.lines += cleared;
    this.state.level = Math.max(this.state.level, 1 + Math.floor(this.state.lines / 10));
    this.state.score += [0, 120, 320, 520, 900][cleared] * this.state.level;
    this.context.audio.play("line");
  };

  BlockStackerSession.prototype.hardDrop = function hardDrop() {
    let distance = 0;
    while (this.tryMove(0, 1)) {
      distance += 1;
    }
    this.state.score += distance * 2;
    this.lockPiece();
  };

  BlockStackerSession.prototype.ghostY = function ghostY() {
    const piece = this.state.active;
    let y = piece.y;
    while (validPosition(this.state.board, piece, piece.x, y + 1, piece.rotation)) {
      y += 1;
    }
    return y;
  };

  BlockStackerSession.prototype.render = function render() {
    const ctx = this.context.ctx;
    const board = this.state.board;
    const active = this.state.active;
    const originX = 270;
    const originY = 40;
    const cell = 28;
    ctx.clearRect(0, 0, 960, 640);
    ctx.fillStyle = "#07111d";
    ctx.fillRect(0, 0, 960, 640);

    ctx.fillStyle = "#101f31";
    ctx.fillRect(originX, originY, cell * 10, cell * 20);
    for (let y = 0; y < 20; y += 1) {
      for (let x = 0; x < 10; x += 1) {
        ctx.strokeStyle = "rgba(255,255,255,0.05)";
        ctx.strokeRect(originX + x * cell, originY + y * cell, cell, cell);
        const type = board[y][x];
        if (type) {
          ctx.fillStyle = PIECES[type].color;
          ctx.fillRect(originX + x * cell + 2, originY + y * cell + 2, cell - 4, cell - 4);
        }
      }
    }

    if (active) {
      const ghostY = this.ghostY();
      ctx.globalAlpha = 0.2;
      cloneCells(active, active.x, ghostY, active.rotation).forEach(function (cellPos) {
        if (cellPos.y >= 0) {
          ctx.fillStyle = PIECES[active.type].color;
          ctx.fillRect(originX + cellPos.x * cell + 2, originY + cellPos.y * cell + 2, cell - 4, cell - 4);
        }
      });
      ctx.globalAlpha = 1;
      cloneCells(active, active.x, active.y, active.rotation).forEach(function (cellPos) {
        if (cellPos.y >= 0) {
          ctx.fillStyle = PIECES[active.type].color;
          ctx.fillRect(originX + cellPos.x * cell + 2, originY + cellPos.y * cell + 2, cell - 4, cell - 4);
        }
      });
    }

    ctx.fillStyle = "#ecf4ff";
    ctx.font = "700 28px 'Segoe UI Variable', sans-serif";
    ctx.fillText("Block Stacker", 34, 42);
    ctx.font = "600 18px 'Segoe UI Variable', sans-serif";
    ctx.fillText(`Score ${this.state.score}`, 34, 84);
    ctx.fillText(`Lines ${this.state.lines}`, 34, 110);
    ctx.fillText(`Level ${this.state.level}`, 34, 136);
  };

  BlockStackerSession.prototype.handleInput = function handleInput(input) {
    if (input.type === "touchcontrol") {
      if (!input.state) {
        return;
      }
      const keyMap = {
        left: "arrowleft",
        right: "arrowright",
        rotate: "arrowup",
        down: "arrowdown",
        drop: " ",
        hold: "c"
      };
      input = { type: "keydown", key: keyMap[input.control], originalEvent: { preventDefault() {} } };
    }
    if (input.type !== "keydown") {
      return;
    }
    const key = input.key.toLowerCase();
    if (key === "arrowleft" || key === "a") {
      this.tryMove(-1, 0);
    } else if (key === "arrowright" || key === "d") {
      this.tryMove(1, 0);
    } else if (key === "arrowdown" || key === "s") {
      if (!this.tryMove(0, 1)) {
        this.lockPiece();
      }
    } else if (key === "arrowup" || key === "w") {
      this.tryRotate();
    } else if (key === " ") {
      input.originalEvent.preventDefault();
      this.hardDrop();
    } else if (key === "c") {
      this.holdPiece();
    }
    this.renderSidebar();
  };

  BlockStackerSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      elapsed: this.elapsed
    });
  };

  BlockStackerSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.elapsed = payload.elapsed || 0;
    this.renderSidebar();
  };

  BlockStackerSession.prototype.dispose = function dispose() {};

  Arcade.registerGame({
    id: "blockstacker",
    title: "Block Stacker",
    description: "Falling block puzzle with 7-bag randomizer, hold, ghost, and scoring.",
    inputMode: "Keyboard",
    supportsAI: false,
    supportsLocalMultiplayer: false,
    surface: "canvas",
    getLaunchConfig() {
      return {
        description: "A polished falling-block run with hold, ghost previews, and resume support.",
        fields: [
          {
            key: "startLevel",
            label: "Start Level",
            type: "number",
            defaultValue: 1,
            min: 1,
            max: 10
          }
        ]
      };
    },
    createSession(context) {
      return new BlockStackerSession(context);
    }
  });
}(window.OfflineArcade));
