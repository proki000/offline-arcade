(function (Arcade) {
  const AI_SETTINGS = {
    easy: { speed: 320, error: 70 },
    normal: { speed: 420, error: 36 },
    hard: { speed: 560, error: 14 }
  };

  function PongSession(context) {
    this.context = context;
    this.options = context.options;
    this.elapsed = 0;
    this.isPaused = false;
    this.keys = {};
    this.state = {
      mode: this.options.mode || "ai",
      difficulty: this.options.difficulty || "normal",
      targetScore: Number(this.options.targetScore || 7),
      left: { y: 250, score: 0 },
      right: { y: 250, score: 0 },
      ball: { x: 480, y: 320, vx: 280, vy: 170, speedScale: 1 },
      winner: null
    };
  }

  PongSession.prototype.start = function start() {
    this.resetBall(Math.random() > 0.5 ? 1 : -1);
    this.context.setTouchControls({
      groups: [
        {
          layout: "actions",
          buttons: [
            { id: "up", label: "Up" },
            { id: "down", label: "Down" }
          ]
        }
      ]
    });
    this.renderSidebar();
  };

  PongSession.prototype.resetBall = function resetBall(direction) {
    this.state.ball = {
      x: 480,
      y: 320,
      vx: 280 * direction,
      vy: Arcade.utils.randInt(-210, 210),
      speedScale: 1
    };
  };

  PongSession.prototype.renderSidebar = function renderSidebar() {
    const controls = this.state.mode === "local" ? "Left paddle: W/S. Right paddle: Arrow Up/Down." : "Move with W/S or Arrow Up/Down. Right paddle is AI.";
    this.context.updateSidebar(`
      <div class="sidebar-section">
        <div class="eyebrow">Pong</div>
        <h4>Match</h4>
        <ul class="status-list">
          <li>Mode: ${this.state.mode === "local" ? "Local Versus" : "Solo vs AI"}</li>
          <li>Score: ${this.state.left.score} - ${this.state.right.score}</li>
          <li>Target: ${this.state.targetScore}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>${controls}</li>
          <li>Pause with P.</li>
        </ul>
      </div>
    `);
  };

  PongSession.prototype.update = function update(dt) {
    if (this.state.winner) {
      return;
    }
    this.elapsed += dt;
    const paddleSpeed = 520;
    if (this.keys.w || (this.state.mode !== "local" && this.keys.arrowup)) {
      this.state.left.y -= paddleSpeed * dt;
    }
    if (this.keys.s || (this.state.mode !== "local" && this.keys.arrowdown)) {
      this.state.left.y += paddleSpeed * dt;
    }
    if (this.state.mode === "local") {
      if (this.keys.arrowup) {
        this.state.right.y -= paddleSpeed * dt;
      }
      if (this.keys.arrowdown) {
        this.state.right.y += paddleSpeed * dt;
      }
    } else {
      this.updateAI(dt);
    }

    this.state.left.y = Arcade.utils.clamp(this.state.left.y, 65, 575);
    this.state.right.y = Arcade.utils.clamp(this.state.right.y, 65, 575);
    this.updateBall(dt);
  };

  PongSession.prototype.updateAI = function updateAI(dt) {
    const settings = AI_SETTINGS[this.state.difficulty];
    const target = this.state.ball.y + Math.sin(this.elapsed * 1.8) * settings.error;
    if (target < this.state.right.y - 10) {
      this.state.right.y -= settings.speed * dt;
    } else if (target > this.state.right.y + 10) {
      this.state.right.y += settings.speed * dt;
    }
  };

  PongSession.prototype.updateBall = function updateBall(dt) {
    const ball = this.state.ball;
    ball.x += ball.vx * ball.speedScale * dt;
    ball.y += ball.vy * ball.speedScale * dt;
    if (ball.y <= 20 || ball.y >= 620) {
      ball.vy *= -1;
      this.context.audio.play("move");
    }

    this.handlePaddleCollision(40, this.state.left, 1);
    this.handlePaddleCollision(900, this.state.right, -1);

    if (ball.x < -20) {
      this.state.right.score += 1;
      this.renderSidebar();
      this.afterPoint(-1);
    } else if (ball.x > 980) {
      this.state.left.score += 1;
      this.renderSidebar();
      this.afterPoint(1);
    }
  };

  PongSession.prototype.handlePaddleCollision = function handlePaddleCollision(x, paddle, direction) {
    const ball = this.state.ball;
    const width = 18;
    const height = 112;
    const withinY = ball.y > paddle.y - height / 2 && ball.y < paddle.y + height / 2;
    const withinX = direction === 1 ? ball.x < x + width && ball.x > x : ball.x > x - width && ball.x < x;
    if (withinX && withinY && Math.sign(ball.vx) === direction) {
      const offset = (ball.y - paddle.y) / (height / 2);
      ball.vx *= -1;
      ball.vy = 280 * offset;
      ball.speedScale = Math.min(2.2, ball.speedScale + 0.08);
      this.context.audio.play("move");
    }
  };

  PongSession.prototype.afterPoint = function afterPoint(direction) {
    if (this.state.left.score >= this.state.targetScore || this.state.right.score >= this.state.targetScore) {
      const win = this.state.left.score > this.state.right.score;
      this.state.winner = win ? "left" : "right";
      this.context.finish({
        win: win,
        duration: this.elapsed,
        score: this.state.left.score,
        summaryHtml: `<p>Final score: <strong>${this.state.left.score} - ${this.state.right.score}</strong></p>`,
        extras: { conceded: this.state.right.score }
      });
      return;
    }
    this.resetBall(direction);
    this.context.requestAutosave();
  };

  PongSession.prototype.render = function render() {
    const ctx = this.context.ctx;
    ctx.clearRect(0, 0, 960, 640);
    ctx.fillStyle = "#07111d";
    ctx.fillRect(0, 0, 960, 640);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.setLineDash([16, 18]);
    ctx.beginPath();
    ctx.moveTo(480, 20);
    ctx.lineTo(480, 620);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#ecf4ff";
    ctx.font = "700 62px 'Segoe UI Variable', sans-serif";
    ctx.fillText(String(this.state.left.score), 350, 90);
    ctx.fillText(String(this.state.right.score), 560, 90);

    ctx.fillStyle = "#56e39f";
    ctx.fillRect(40, this.state.left.y - 56, 18, 112);
    ctx.fillStyle = "#ffb84d";
    ctx.fillRect(902, this.state.right.y - 56, 18, 112);

    ctx.fillStyle = "#f2f8ff";
    ctx.beginPath();
    ctx.arc(this.state.ball.x, this.state.ball.y, 10, 0, Math.PI * 2);
    ctx.fill();
  };

  PongSession.prototype.handleInput = function handleInput(input) {
    if (input.type === "pointermove" || input.type === "pointerdown") {
      if (this.state.mode !== "local") {
        this.state.left.y = Arcade.utils.clamp(input.y, 65, 575);
      }
      return;
    }
    if (input.type === "touchcontrol") {
      this.keys[input.control] = input.state;
      return;
    }
    const key = input.key.toLowerCase();
    if (input.type === "keydown") {
      this.keys[key] = true;
    } else if (input.type === "keyup") {
      this.keys[key] = false;
    }
  };

  PongSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      elapsed: this.elapsed
    });
  };

  PongSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.elapsed = payload.elapsed || 0;
    this.renderSidebar();
  };

  PongSession.prototype.dispose = function dispose() {
    this.keys = {};
  };

  Arcade.registerGame({
    id: "pong",
    title: "Pong",
    description: "Arcade paddle duel with local multiplayer and three AI levels.",
    inputMode: "Keyboard",
    supportsAI: true,
    supportsLocalMultiplayer: true,
    surface: "canvas",
    getLaunchConfig() {
      return {
        description: "Classic paddle play with either local versus or solo AI matches.",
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
            key: "difficulty",
            label: "AI Difficulty",
            type: "select",
            defaultValue: "normal",
            options: [
              { value: "easy", label: "Easy" },
              { value: "normal", label: "Normal" },
              { value: "hard", label: "Hard" }
            ]
          },
          {
            key: "targetScore",
            label: "Target Score",
            type: "number",
            defaultValue: 7,
            min: 3,
            max: 15
          }
        ]
      };
    },
    createSession(context) {
      return new PongSession(context);
    }
  });
}(window.OfflineArcade));
