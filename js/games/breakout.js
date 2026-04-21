(function (Arcade) {
  const LEVELS = [
    { rows: 5, cols: 10, strength: 1 },
    { rows: 6, cols: 10, strength: 2 },
    { rows: 7, cols: 10, strength: 2 }
  ];

  function createBricks(levelIndex) {
    const config = LEVELS[levelIndex];
    const bricks = [];
    for (let row = 0; row < config.rows; row += 1) {
      for (let col = 0; col < config.cols; col += 1) {
        bricks.push({
          x: 60 + col * 84,
          y: 70 + row * 34,
          width: 72,
          height: 22,
          hits: 1 + ((row + col) % config.strength),
          active: true
        });
      }
    }
    return bricks;
  }

  function BreakoutSession(context) {
    this.context = context;
    this.options = context.options;
    this.elapsed = 0;
    this.isPaused = false;
    this.keys = {};
    this.state = {
      level: 0,
      lives: 3,
      score: 0,
      combo: 0,
      paddle: { x: 430, width: 120 },
      balls: [],
      bricks: createBricks(0),
      powerups: []
    };
  }

  BreakoutSession.prototype.start = function start() {
    this.resetBall();
    this.context.setTouchControls({
      groups: [
        {
          layout: "actions",
          buttons: [
            { id: "left", label: "Left" },
            { id: "right", label: "Right" }
          ]
        }
      ]
    });
    this.renderSidebar();
  };

  BreakoutSession.prototype.resetBall = function resetBall() {
    this.state.balls = [{
      x: this.state.paddle.x + this.state.paddle.width / 2,
      y: 520,
      vx: Arcade.utils.choice([-1, 1]) * 220,
      vy: -260,
      radius: 9
    }];
  };

  BreakoutSession.prototype.renderSidebar = function renderSidebar() {
    this.context.updateSidebar(`
      <div class="sidebar-section">
        <div class="eyebrow">Breakout</div>
        <h4>Run Data</h4>
        <ul class="status-list">
          <li>Level: ${this.state.level + 1}/${LEVELS.length}</li>
          <li>Lives: ${this.state.lives}</li>
          <li>Score: ${this.state.score}</li>
          <li>Combo: x${Math.max(1, this.state.combo)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Move paddle with Arrow Left/Right or A/D.</li>
          <li>Clear every brick across three stages.</li>
          <li>Powerups widen the paddle or split the ball.</li>
        </ul>
      </div>
    `);
  };

  BreakoutSession.prototype.update = function update(dt) {
    this.elapsed += dt;
    const speed = 540;
    if (this.keys.arrowleft || this.keys.a) {
      this.state.paddle.x -= speed * dt;
    }
    if (this.keys.arrowright || this.keys.d) {
      this.state.paddle.x += speed * dt;
    }
    this.state.paddle.x = Arcade.utils.clamp(this.state.paddle.x, 20, 940 - this.state.paddle.width);
    this.updateBalls(dt);
    this.updatePowerups(dt);
  };

  BreakoutSession.prototype.updatePowerups = function updatePowerups(dt) {
    const paddle = this.state.paddle;
    for (let i = this.state.powerups.length - 1; i >= 0; i -= 1) {
      const powerup = this.state.powerups[i];
      powerup.y += 180 * dt;
      if (powerup.y > 660) {
        this.state.powerups.splice(i, 1);
        continue;
      }
      if (powerup.y > 560 && powerup.x > paddle.x && powerup.x < paddle.x + paddle.width) {
        if (powerup.type === "wide") {
          paddle.width = Math.min(180, paddle.width + 28);
        } else if (powerup.type === "split" && this.state.balls.length === 1) {
          const ball = this.state.balls[0];
          this.state.balls.push({ x: ball.x, y: ball.y, vx: -ball.vx, vy: ball.vy, radius: ball.radius });
        }
        this.state.powerups.splice(i, 1);
        this.context.audio.play("coin");
      }
    }
  };

  BreakoutSession.prototype.updateBalls = function updateBalls(dt) {
    for (let i = this.state.balls.length - 1; i >= 0; i -= 1) {
      const ball = this.state.balls[i];
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      if (ball.x < 16 || ball.x > 944) {
        ball.vx *= -1;
      }
      if (ball.y < 16) {
        ball.vy *= -1;
      }

      if (ball.y > 656) {
        this.state.balls.splice(i, 1);
        continue;
      }

      const paddleTop = 570;
      if (ball.y + ball.radius > paddleTop && ball.y - ball.radius < paddleTop + 18 && ball.x > this.state.paddle.x && ball.x < this.state.paddle.x + this.state.paddle.width && ball.vy > 0) {
        const offset = (ball.x - (this.state.paddle.x + this.state.paddle.width / 2)) / (this.state.paddle.width / 2);
        ball.vy = -Math.abs(ball.vy);
        ball.vx = offset * 320;
      }

      for (let brickIndex = 0; brickIndex < this.state.bricks.length; brickIndex += 1) {
        const brick = this.state.bricks[brickIndex];
        if (!brick.active) {
          continue;
        }
        if (ball.x + ball.radius > brick.x && ball.x - ball.radius < brick.x + brick.width && ball.y + ball.radius > brick.y && ball.y - ball.radius < brick.y + brick.height) {
          brick.hits -= 1;
          if (brick.hits <= 0) {
            brick.active = false;
            this.state.score += 100 + this.state.combo * 12;
            this.state.combo += 1;
            if (Math.random() < 0.18) {
              this.state.powerups.push({ x: brick.x + brick.width / 2, y: brick.y + brick.height / 2, type: Math.random() > 0.5 ? "wide" : "split" });
            }
          }
          ball.vy *= -1;
          this.context.audio.play("move");
          this.renderSidebar();
          this.checkLevelClear();
          break;
        }
      }
    }

    if (!this.state.balls.length) {
      this.state.lives -= 1;
      this.state.combo = 0;
      this.state.paddle.width = 120;
      if (this.state.lives <= 0) {
        this.context.finish({
          win: false,
          duration: this.elapsed,
          score: this.state.score,
          summaryHtml: `<p>Reached level <strong>${this.state.level + 1}</strong></p>`
        });
      } else {
        this.resetBall();
      }
      this.renderSidebar();
    }
  };

  BreakoutSession.prototype.checkLevelClear = function checkLevelClear() {
    if (this.state.bricks.some(function (brick) { return brick.active; })) {
      return;
    }
    this.state.level += 1;
    if (this.state.level >= LEVELS.length) {
      this.context.finish({
        win: true,
        duration: this.elapsed,
        score: this.state.score,
        summaryHtml: `<p>All three breakout stages cleared.</p>`
      });
      return;
    }
    this.state.bricks = createBricks(this.state.level);
    this.state.powerups = [];
    this.state.paddle.width = 120;
    this.resetBall();
    this.context.requestAutosave();
    this.renderSidebar();
  };

  BreakoutSession.prototype.render = function render() {
    const ctx = this.context.ctx;
    ctx.clearRect(0, 0, 960, 640);
    ctx.fillStyle = "#08111d";
    ctx.fillRect(0, 0, 960, 640);

    this.state.bricks.forEach(function (brick) {
      if (!brick.active) {
        return;
      }
      ctx.fillStyle = brick.hits > 1 ? "#ffb84d" : "#56e39f";
      ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
    });

    this.state.powerups.forEach(function (powerup) {
      ctx.fillStyle = powerup.type === "wide" ? "#56e39f" : "#ff6f61";
      ctx.beginPath();
      ctx.arc(powerup.x, powerup.y, 11, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = "#f7fbff";
    ctx.fillRect(this.state.paddle.x, 570, this.state.paddle.width, 18);

    this.state.balls.forEach(function (ball) {
      ctx.fillStyle = "#ffb84d";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = "#ecf4ff";
    ctx.font = "700 24px 'Segoe UI Variable', sans-serif";
    ctx.fillText(`Breakout  Score ${this.state.score}`, 26, 30);
  };

  BreakoutSession.prototype.handleInput = function handleInput(input) {
    if (input.type === "pointermove" || input.type === "pointerdown") {
      this.state.paddle.x = Arcade.utils.clamp(input.x - this.state.paddle.width / 2, 20, 940 - this.state.paddle.width);
      return;
    }
    if (input.type === "touchcontrol") {
      this.keys[input.control] = input.state;
      return;
    }
    const key = input.key && input.key.toLowerCase();
    if (!key) {
      return;
    }
    if (input.type === "keydown") {
      this.keys[key] = true;
    } else if (input.type === "keyup") {
      this.keys[key] = false;
    }
  };

  BreakoutSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      elapsed: this.elapsed
    });
  };

  BreakoutSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.elapsed = payload.elapsed || 0;
    this.renderSidebar();
  };

  BreakoutSession.prototype.dispose = function dispose() {
    this.keys = {};
  };

  Arcade.registerGame({
    id: "breakout",
    title: "Breakout",
    description: "Three-stage brick breaker with combos, lives, and light powerups.",
    inputMode: "Keyboard",
    supportsAI: false,
    supportsLocalMultiplayer: false,
    surface: "canvas",
    getLaunchConfig() {
      return {
        description: "A classic brick breaker run with three handcrafted stages.",
        fields: []
      };
    },
    createSession(context) {
      return new BreakoutSession(context);
    }
  });
}(window.OfflineArcade));
