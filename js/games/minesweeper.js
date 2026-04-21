(function (Arcade) {
  const PRESETS = {
    beginner: { width: 9, height: 9, mines: 10 },
    intermediate: { width: 16, height: 16, mines: 40 },
    expert: { width: 30, height: 16, mines: 99 }
  };

  function createCells(width, height) {
    const cells = [];
    for (let y = 0; y < height; y += 1) {
      const row = [];
      for (let x = 0; x < width; x += 1) {
        row.push({ mine: false, revealed: false, flagged: false, adjacent: 0 });
      }
      cells.push(row);
    }
    return cells;
  }

  function forEachNeighbor(state, x, y, callback) {
    for (let ny = y - 1; ny <= y + 1; ny += 1) {
      for (let nx = x - 1; nx <= x + 1; nx += 1) {
        if ((nx !== x || ny !== y) && nx >= 0 && ny >= 0 && nx < state.width && ny < state.height) {
          callback(nx, ny, state.cells[ny][nx]);
        }
      }
    }
  }

  function generateMines(state, safeX, safeY) {
    const forbidden = {};
    forEachNeighbor(state, safeX, safeY, function (nx, ny) {
      forbidden[`${nx},${ny}`] = true;
    });
    forbidden[`${safeX},${safeY}`] = true;
    let placed = 0;
    while (placed < state.mines) {
      const x = Arcade.utils.randInt(0, state.width - 1);
      const y = Arcade.utils.randInt(0, state.height - 1);
      if (forbidden[`${x},${y}`] || state.cells[y][x].mine) {
        continue;
      }
      state.cells[y][x].mine = true;
      placed += 1;
    }
    for (let y = 0; y < state.height; y += 1) {
      for (let x = 0; x < state.width; x += 1) {
        let count = 0;
        forEachNeighbor(state, x, y, function (nx, ny, cell) {
          if (cell.mine) {
            count += 1;
          }
        });
        state.cells[y][x].adjacent = count;
      }
    }
  }

  function countFlagsAround(state, x, y) {
    let flags = 0;
    forEachNeighbor(state, x, y, function (nx, ny, cell) {
      if (cell.flagged) {
        flags += 1;
      }
    });
    return flags;
  }

  function MinesweeperSession(context) {
    this.context = context;
    this.options = context.options;
    const presetId = this.options.preset || "beginner";
    const preset = PRESETS[presetId];
    this.state = {
      preset: presetId,
      width: preset.width,
      height: preset.height,
      mines: preset.mines,
      cells: createCells(preset.width, preset.height),
      started: false,
      over: false,
      won: false
    };
    this.elapsed = 0;
    this.isPaused = false;
    this.flagMode = false;
    this.cellButtons = [];
    this.boundClick = this.handleBoardClick.bind(this);
    this.boundContext = this.handleBoardContext.bind(this);
  }

  MinesweeperSession.prototype.start = function start() {
    this.context.dom.classList.remove("hidden");
    if (typeof this.context.setTouchControls === "function") {
      this.context.setTouchControls({
        groups: [
          {
            layout: "actions",
            buttons: [
              { id: "reveal", label: "Reveal", hold: false },
              { id: "flag", label: this.flagMode ? "Flag On" : "Flag Mode", hold: false }
            ]
          }
        ]
      });
    }
    this.buildBoard();
    this.renderSidebar();
    this.renderBoard();
  };

  MinesweeperSession.prototype.buildBoard = function buildBoard() {
    Arcade.utils.empty(this.context.dom);
    const wrap = Arcade.utils.createElement("div", "mine-shell");
    const board = Arcade.utils.createElement("div", "mine-grid");
    board.style.gridTemplateColumns = `repeat(${this.state.width}, minmax(0, 1fr))`;
    board.style.minWidth = `${this.state.width * (this.context.prefersTouch && this.context.prefersTouch() ? 28 : 34)}px`;
    this.cellButtons = [];
    for (let y = 0; y < this.state.height; y += 1) {
      const row = [];
      for (let x = 0; x < this.state.width; x += 1) {
        const button = Arcade.utils.createElement("button", "mine-cell");
        button.dataset.x = x;
        button.dataset.y = y;
        board.appendChild(button);
        row.push(button);
      }
      this.cellButtons.push(row);
    }
    board.addEventListener("click", this.boundClick);
    board.addEventListener("contextmenu", this.boundContext);
    this.boardElement = board;
    wrap.appendChild(board);
    this.context.dom.appendChild(wrap);
  };

  MinesweeperSession.prototype.renderSidebar = function renderSidebar() {
    let flags = 0;
    let revealed = 0;
    this.state.cells.forEach(function (row) {
      row.forEach(function (cell) {
        if (cell.flagged) {
          flags += 1;
        }
        if (cell.revealed) {
          revealed += 1;
        }
      });
    });
    this.context.updateSidebar(`
      <div class="sidebar-section">
        <div class="eyebrow">Minesweeper</div>
        <h4>Board Data</h4>
        <ul class="status-list">
          <li>Preset: ${Arcade.utils.capitalize(this.state.preset)}</li>
          <li>Mines: ${this.state.mines}</li>
          <li>Flags: ${flags}</li>
          <li>Revealed: ${revealed}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Left click to reveal.</li>
          <li>Right click to flag on desktop.</li>
          <li>Phone mode: ${this.flagMode ? "Flagging" : "Reveal / chord"}.</li>
          <li>Click a revealed number to chord nearby tiles.</li>
        </ul>
      </div>
    `);
  };

  MinesweeperSession.prototype.update = function update(dt) {
    if (this.state.started && !this.state.over) {
      this.elapsed += dt;
      if (Math.floor(this.elapsed * 10) % 10 === 0) {
        this.renderSidebar();
      }
    }
  };

  MinesweeperSession.prototype.handleBoardClick = function handleBoardClick(event) {
    const target = event.target.closest(".mine-cell");
    if (!target || this.state.over) {
      return;
    }
    const x = Number(target.dataset.x);
    const y = Number(target.dataset.y);
    const cell = this.state.cells[y][x];
    if (this.flagMode && !cell.revealed) {
      this.toggleFlag(x, y);
    } else if (cell.revealed) {
      this.chord(x, y);
    } else {
      this.reveal(x, y);
    }
    this.renderBoard();
    this.renderSidebar();
  };

  MinesweeperSession.prototype.handleBoardContext = function handleBoardContext(event) {
    event.preventDefault();
    const target = event.target.closest(".mine-cell");
    if (!target || this.state.over) {
      return;
    }
    const x = Number(target.dataset.x);
    const y = Number(target.dataset.y);
    const cell = this.state.cells[y][x];
    if (!cell.revealed) {
      cell.flagged = !cell.flagged;
      this.context.audio.play("select");
      this.renderBoard();
      this.renderSidebar();
      this.context.requestAutosave();
    }
  };

  MinesweeperSession.prototype.toggleFlag = function toggleFlag(x, y) {
    const cell = this.state.cells[y][x];
    if (cell.revealed) {
      return;
    }
    cell.flagged = !cell.flagged;
    this.context.audio.play("select");
    this.context.requestAutosave();
  };

  MinesweeperSession.prototype.reveal = function reveal(x, y) {
    const cell = this.state.cells[y][x];
    if (cell.flagged || cell.revealed) {
      return;
    }
    if (!this.state.started) {
      generateMines(this.state, x, y);
      this.state.started = true;
    }
    if (cell.mine) {
      cell.revealed = true;
      this.state.over = true;
      this.revealAllMines();
      this.context.finish({
        win: false,
        duration: this.elapsed,
        timeMs: Math.floor(this.elapsed * 1000),
        summaryHtml: "<p>You hit a mine.</p>",
        extras: { preset: this.state.preset }
      });
      return;
    }

    const stack = [[x, y]];
    while (stack.length) {
      const next = stack.pop();
      const current = this.state.cells[next[1]][next[0]];
      if (current.revealed || current.flagged) {
        continue;
      }
      current.revealed = true;
      if (current.adjacent === 0) {
        forEachNeighbor(this.state, next[0], next[1], function (nx, ny, neighbor) {
          if (!neighbor.revealed && !neighbor.mine) {
            stack.push([nx, ny]);
          }
        });
      }
    }
    this.context.audio.play("move");
    this.checkWin();
    this.context.requestAutosave();
  };

  MinesweeperSession.prototype.chord = function chord(x, y) {
    const cell = this.state.cells[y][x];
    if (!cell.revealed || cell.adjacent === 0) {
      return;
    }
    if (countFlagsAround(this.state, x, y) !== cell.adjacent) {
      return;
    }
    const toReveal = [];
    forEachNeighbor(this.state, x, y, function (nx, ny, neighbor) {
      if (!neighbor.flagged && !neighbor.revealed) {
        toReveal.push([nx, ny]);
      }
    });
    toReveal.forEach(function (coords) {
      this.reveal(coords[0], coords[1]);
    }, this);
  };

  MinesweeperSession.prototype.checkWin = function checkWin() {
    let safeCells = 0;
    let revealed = 0;
    this.state.cells.forEach(function (row) {
      row.forEach(function (cell) {
        if (!cell.mine) {
          safeCells += 1;
          if (cell.revealed) {
            revealed += 1;
          }
        }
      });
    });
    if (revealed === safeCells) {
      this.state.over = true;
      this.state.won = true;
      this.context.finish({
        win: true,
        duration: this.elapsed,
        timeMs: Math.floor(this.elapsed * 1000),
        summaryHtml: `<p>Board cleared in <strong>${Arcade.utils.formatTime(this.elapsed)}</strong>.</p>`,
        extras: { preset: this.state.preset }
      });
    }
  };

  MinesweeperSession.prototype.revealAllMines = function revealAllMines() {
    this.state.cells.forEach(function (row) {
      row.forEach(function (cell) {
        if (cell.mine) {
          cell.revealed = true;
        }
      });
    });
  };

  MinesweeperSession.prototype.renderBoard = function renderBoard() {
    for (let y = 0; y < this.state.height; y += 1) {
      for (let x = 0; x < this.state.width; x += 1) {
        const button = this.cellButtons[y][x];
        const cell = this.state.cells[y][x];
        button.className = "mine-cell";
        button.textContent = "";
        if (cell.revealed) {
          button.classList.add("revealed");
          if (cell.mine) {
            button.classList.add("mine");
            button.textContent = "*";
          } else if (cell.adjacent > 0) {
            button.textContent = String(cell.adjacent);
          }
        } else if (cell.flagged) {
          button.classList.add("flagged");
          button.textContent = "F";
        }
      }
    }
  };

  MinesweeperSession.prototype.render = function render() {};

  MinesweeperSession.prototype.handleInput = function handleInput(input) {
    if (input.type !== "touchcontrol" || !input.state) {
      return;
    }
    if (input.control === "flag") {
      this.flagMode = !this.flagMode;
    } else if (input.control === "reveal") {
      this.flagMode = false;
    } else {
      return;
    }
    if (typeof this.context.setTouchControls === "function") {
      this.context.setTouchControls({
        groups: [
          {
            layout: "actions",
            buttons: [
              { id: "reveal", label: this.flagMode ? "Reveal Mode" : "Reveal", hold: false },
              { id: "flag", label: this.flagMode ? "Flag On" : "Flag Mode", hold: false }
            ]
          }
        ]
      });
    }
    this.renderSidebar();
  };

  MinesweeperSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      elapsed: this.elapsed,
      flagMode: this.flagMode
    });
  };

  MinesweeperSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.elapsed = payload.elapsed || 0;
    this.flagMode = Boolean(payload.flagMode);
  };

  MinesweeperSession.prototype.dispose = function dispose() {
    if (this.boardElement) {
      this.boardElement.removeEventListener("click", this.boundClick);
      this.boardElement.removeEventListener("contextmenu", this.boundContext);
    }
  };

  Arcade.registerGame({
    id: "minesweeper",
    title: "Minesweeper",
    description: "Offline minesweeper with first-click safety, chording, and timed presets.",
    inputMode: "Mouse",
    supportsAI: false,
    supportsLocalMultiplayer: false,
    surface: "dom",
    getLaunchConfig() {
      return {
        description: "Classic minesweeper with beginner, intermediate, and expert presets.",
        fields: [
          {
            key: "preset",
            label: "Board Preset",
            type: "select",
            defaultValue: "beginner",
            options: [
              { value: "beginner", label: "Beginner" },
              { value: "intermediate", label: "Intermediate" },
              { value: "expert", label: "Expert" }
            ]
          }
        ]
      };
    },
    createSession(context) {
      return new MinesweeperSession(context);
    }
  });
}(window.OfflineArcade));
