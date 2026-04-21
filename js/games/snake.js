(function (Arcade) {
  const DIFFICULTIES = {
    easy: { label: "Easy", speed: 0.18 },
    normal: { label: "Normal", speed: 0.14 },
    hard: { label: "Hard", speed: 0.1 },
    expert: { label: "Expert", speed: 0.075 }
  };

  function createInitialState(options) {
    return {
      gridSize: 20,
      snake: [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
      ],
      direction: { x: 1, y: 0 },
      queuedDirection: { x: 1, y: 0 },
      food: { x: 14, y: 10 },
      score: 0,
      moveTimer: 0,
      difficulty: options.difficulty || "normal",
      over: false
    };
  }

  function spawnFood(state) {
    const occupied = {};
    state.snake.forEach(function (segment) {
      occupied[`${segment.x},${segment.y}`] = true;
    });
    let candidate;
    do {
      candidate = {
        x: Arcade.utils.randInt(0, state.gridSize - 1),
        y: Arcade.utils.randInt(0, state.gridSize - 1)
      };
    } while (occupied[`${candidate.x},${candidate.y}`]);
    state.food = candidate;
  }

  function SnakeSession(context) {
    this.context = context;
    this.options = context.options;
    this.state = createInitialState(this.options);
    this.elapsed = 0;
    this.isPaused = false;
  }

  SnakeSession.prototype.start = function start() {
    this.context.setTouchControls({
      groups: [
        {
          layout: "dpad",
          buttons: [
            { id: "up", label: "Up", className: "up", hold: false },
            { id: "left", label: "Left", className: "left", hold: false },
            { id: "down", label: "Down", className: "down", hold: false },
            { id: "right", label: "Right", className: "right", hold: false }
          ]
        }
      ]
    });
    this.renderSidebar();
    this.render();
  };

  SnakeSession.prototype.renderSidebar = function renderSidebar() {
    this.context.updateSidebar(`
      <div class="sidebar-section">
        <div class="eyebrow">Snake</div>
        <h4>Run Data</h4>
        <ul class="status-list">
          <li>Difficulty: ${Arcade.utils.capitalize(this.state.difficulty)}</li>
          <li>Score: ${this.state.score}</li>
          <li>Length: ${this.state.snake.length}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Move with Arrow Keys or WASD.</li>
          <li>Pause with P.</li>
          <li>Food speeds the snake up over time.</li>
        </ul>
      </div>
    `);
  };

  SnakeSession.prototype.update = function update(dt) {
    if (this.state.over) {
      return;
    }
    this.elapsed += dt;
    this.state.moveTimer += dt;
    const difficulty = DIFFICULTIES[this.state.difficulty];
    const interval = Math.max(0.05, difficulty.speed - this.state.score * 0.0025);

    while (this.state.moveTimer >= interval) {
      this.state.moveTimer -= interval;
      this.step();
    }
  };

  SnakeSession.prototype.step = function step() {
    const state = this.state;
    state.direction = { x: state.queuedDirection.x, y: state.queuedDirection.y };
    const head = state.snake[0];
    const next = {
      x: head.x + state.direction.x,
      y: head.y + state.direction.y
    };

    if (next.x < 0 || next.y < 0 || next.x >= state.gridSize || next.y >= state.gridSize || state.snake.some(function (segment) {
      return segment.x === next.x && segment.y === next.y;
    })) {
      state.over = true;
      this.context.finish({
        win: false,
        score: state.score,
        duration: this.elapsed,
        summaryHtml: `<p>Final snake length: <strong>${state.snake.length}</strong></p>`
      });
      return;
    }

    state.snake.unshift(next);
    if (next.x === state.food.x && next.y === state.food.y) {
      state.score += 1;
      spawnFood(state);
      this.context.audio.play("coin");
      this.context.requestAutosave();
    } else {
      state.snake.pop();
    }
    this.renderSidebar();
  };

  SnakeSession.prototype.render = function render() {
    const ctx = this.context.ctx;
    const canvas = this.context.canvas;
    const size = 560;
    const offsetX = (canvas.width - size) / 2;
    const offsetY = 42;
    const cell = size / this.state.gridSize;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#08111b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0d1c2f";
    ctx.fillRect(offsetX, offsetY, size, size);

    for (let i = 0; i < this.state.gridSize; i += 1) {
      for (let j = 0; j < this.state.gridSize; j += 1) {
        ctx.fillStyle = (i + j) % 2 === 0 ? "#11253a" : "#0d1d31";
        ctx.fillRect(offsetX + i * cell, offsetY + j * cell, cell - 1, cell - 1);
      }
    }

    ctx.fillStyle = "#ffb84d";
    ctx.beginPath();
    ctx.arc(offsetX + (this.state.food.x + 0.5) * cell, offsetY + (this.state.food.y + 0.5) * cell, cell * 0.33, 0, Math.PI * 2);
    ctx.fill();

    this.state.snake.forEach(function (segment, index) {
      ctx.fillStyle = index === 0 ? "#56e39f" : "#9ff1c7";
      ctx.fillRect(offsetX + segment.x * cell + 3, offsetY + segment.y * cell + 3, cell - 6, cell - 6);
    });

    ctx.fillStyle = "#ecf4ff";
    ctx.font = "700 28px 'Segoe UI Variable', sans-serif";
    ctx.fillText("Snake", offsetX, 28);
    ctx.font = "500 18px 'Segoe UI Variable', sans-serif";
    ctx.fillText(`Score ${this.state.score} / ${Arcade.utils.capitalize(this.state.difficulty)}`, offsetX + 100, 28);
  };

  SnakeSession.prototype.handleInput = function handleInput(input) {
    if (input.type !== "keydown" && input.type !== "touchcontrol") {
      return;
    }
    const key = input.type === "touchcontrol" ? input.control : input.key.toLowerCase();
    const map = {
      arrowup: { x: 0, y: -1 },
      w: { x: 0, y: -1 },
      up: { x: 0, y: -1 },
      arrowdown: { x: 0, y: 1 },
      s: { x: 0, y: 1 },
      down: { x: 0, y: 1 },
      arrowleft: { x: -1, y: 0 },
      a: { x: -1, y: 0 },
      left: { x: -1, y: 0 },
      arrowright: { x: 1, y: 0 },
      d: { x: 1, y: 0 },
      right: { x: 1, y: 0 }
    };
    const next = map[key];
    if (!next) {
      return;
    }
    if (next.x === -this.state.direction.x && next.y === -this.state.direction.y) {
      return;
    }
    this.state.queuedDirection = next;
  };

  SnakeSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      elapsed: this.elapsed
    });
  };

  SnakeSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.elapsed = payload.elapsed || 0;
    this.renderSidebar();
  };

  SnakeSession.prototype.dispose = function dispose() {};

  Arcade.registerGame({
    id: "snake",
    title: "Snake",
    description: "Classic arena snake with four difficulties and progressive speed.",
    inputMode: "Keyboard",
    supportsAI: false,
    supportsLocalMultiplayer: false,
    surface: "canvas",
    getLaunchConfig() {
      return {
        description: "Classic snake with local highscores and autosave support.",
        fields: [
          {
            key: "difficulty",
            label: "Difficulty",
            type: "select",
            defaultValue: "normal",
            options: Object.keys(DIFFICULTIES).map(function (id) {
              return { value: id, label: DIFFICULTIES[id].label };
            })
          }
        ]
      };
    },
    createSession(context) {
      return new SnakeSession(context);
    }
  });
}(window.OfflineArcade));
