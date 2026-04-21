(function (Arcade) {
  const TRACKS = [
    {
      id: "meadow",
      title: "Meadow Ring",
      width: 104,
      laps: 3,
      medalTimes: { gold: 110000, silver: 128000, bronze: 145000 },
      points: [
        { x: 180, y: 170 }, { x: 300, y: 120 }, { x: 470, y: 110 }, { x: 670, y: 150 },
        { x: 780, y: 270 }, { x: 800, y: 420 }, { x: 710, y: 530 }, { x: 520, y: 560 },
        { x: 360, y: 540 }, { x: 210, y: 470 }, { x: 140, y: 340 }, { x: 150, y: 230 }
      ]
    },
    {
      id: "harbor",
      title: "Harbor Arc",
      width: 98,
      laps: 3,
      medalTimes: { gold: 116000, silver: 135000, bronze: 152000 },
      points: [
        { x: 160, y: 140 }, { x: 330, y: 120 }, { x: 560, y: 120 }, { x: 760, y: 190 },
        { x: 820, y: 310 }, { x: 760, y: 470 }, { x: 620, y: 540 }, { x: 420, y: 520 },
        { x: 280, y: 450 }, { x: 220, y: 360 }, { x: 300, y: 300 }, { x: 470, y: 300 },
        { x: 620, y: 320 }, { x: 660, y: 380 }, { x: 600, y: 420 }, { x: 430, y: 410 },
        { x: 270, y: 360 }, { x: 150, y: 250 }
      ]
    },
    {
      id: "summit",
      title: "Summit Sprint",
      width: 94,
      laps: 3,
      medalTimes: { gold: 121000, silver: 140000, bronze: 158000 },
      points: [
        { x: 160, y: 190 }, { x: 260, y: 120 }, { x: 450, y: 110 }, { x: 620, y: 140 },
        { x: 780, y: 240 }, { x: 800, y: 360 }, { x: 740, y: 470 }, { x: 620, y: 540 },
        { x: 460, y: 560 }, { x: 320, y: 520 }, { x: 210, y: 450 }, { x: 180, y: 360 },
        { x: 260, y: 320 }, { x: 420, y: 340 }, { x: 560, y: 380 }, { x: 600, y: 450 },
        { x: 520, y: 500 }, { x: 390, y: 470 }, { x: 260, y: 380 }, { x: 160, y: 280 }
      ]
    }
  ];

  const AI_DIFF = {
    easy: { speed: 230, turn: 2.1 },
    normal: { speed: 260, turn: 2.45 },
    hard: { speed: 290, turn: 2.75 }
  };

  function normalizeAngle(angle) {
    while (angle > Math.PI) {
      angle -= Math.PI * 2;
    }
    while (angle < -Math.PI) {
      angle += Math.PI * 2;
    }
    return angle;
  }

  function distanceToTrack(track, point) {
    let minDistance = Infinity;
    for (let i = 0; i < track.points.length; i += 1) {
      const a = track.points[i];
      const b = track.points[(i + 1) % track.points.length];
      const projection = Arcade.utils.segmentProjection(point, a, b);
      const dx = point.x - projection.x;
      const dy = point.y - projection.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      minDistance = Math.min(minDistance, distance);
    }
    return minDistance;
  }

  function startingCar(track, index, isPlayer) {
    const start = track.points[0];
    const next = track.points[1];
    const angle = Math.atan2(next.y - start.y, next.x - start.x);
    const offset = index * 34;
    return {
      id: isPlayer ? "player" : `ai-${index}`,
      name: isPlayer ? "Player" : `AI ${index}`,
      x: start.x - Math.cos(angle) * offset,
      y: start.y - Math.sin(angle) * offset + (index % 2 === 0 ? -14 : 14),
      angle: angle,
      speed: 0,
      lap: 0,
      nextCheckpoint: 1,
      checkpointsPassed: 0,
      finished: false,
      finishTime: null,
      isPlayer: isPlayer,
      color: isPlayer ? "#56e39f" : ["#ffb84d", "#ff6f61", "#7cb0ff", "#d691ff"][index % 4]
    };
  }

  function RacingSession(context) {
    this.context = context;
    this.options = context.options;
    this.elapsed = 0;
    this.isPaused = false;
    this.keys = {};
    this.state = {
      mode: this.options.mode || "race",
      difficulty: this.options.difficulty || "normal",
      selectedTrack: this.options.track || "meadow",
      trackIndex: 0,
      track: null,
      cars: [],
      message: "",
      standings: { player: 0, "ai-1": 0, "ai-2": 0, "ai-3": 0 },
      postFinishTimer: 0,
      raceResolved: false,
      transitionTimer: 0
    };
  }

  RacingSession.prototype.start = function start() {
    this.context.setTouchControls({
      groups: [
        {
          layout: "actions",
          buttons: [
            { id: "left", label: "Left" },
            { id: "brake", label: "Brake" },
            { id: "right", label: "Right" }
          ]
        },
        {
          layout: "actions",
          buttons: [
            { id: "accelerate", label: "Gas" }
          ]
        }
      ]
    });
    if (this.state.mode === "championship") {
      this.state.trackIndex = 0;
      this.setupRace(TRACKS[0].id);
    } else {
      this.setupRace(this.state.selectedTrack);
    }
  };

  RacingSession.prototype.setupRace = function setupRace(trackId) {
    this.state.track = TRACKS.find(function (track) { return track.id === trackId; });
    this.state.cars = [startingCar(this.state.track, 0, true)];
    if (this.state.mode !== "timeTrial") {
      this.state.cars.push(startingCar(this.state.track, 1, false));
      this.state.cars.push(startingCar(this.state.track, 2, false));
      this.state.cars.push(startingCar(this.state.track, 3, false));
    }
    this.state.message = `${this.state.track.title} ready`;
    this.state.postFinishTimer = 0;
    this.state.raceResolved = false;
    this.context.requestAutosave();
    this.renderSidebar();
  };

  RacingSession.prototype.renderSidebar = function renderSidebar() {
    const track = this.state.track;
    const player = this.state.cars.find(function (car) { return car.isPlayer; });
    const standings = this.state.cars.slice().sort(function (a, b) {
      if (a.finished && b.finished) {
        return a.finishTime - b.finishTime;
      }
      if (a.finished) {
        return -1;
      }
      if (b.finished) {
        return 1;
      }
      return b.checkpointsPassed - a.checkpointsPassed;
    });
    this.context.updateSidebar(`
      <div class="sidebar-section">
        <div class="eyebrow">Racing</div>
        <h4>Race Data</h4>
        <ul class="status-list">
          <li>Mode: ${Arcade.utils.capitalize(this.state.mode)}</li>
          <li>Track: ${track.title}</li>
          <li>Lap: ${Math.min(track.laps, player.lap + 1)}/${track.laps}</li>
          <li>Time: ${Arcade.utils.formatTime(this.elapsed)}</li>
          <li>Top Speed: ${Math.round(player.speed)}</li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h4>Standings</h4>
        <ol class="status-list">${standings.map(function (car) {
          return `<li>${car.name}${car.finished ? ` · ${Arcade.utils.formatMs(car.finishTime * 1000)}` : ""}</li>`;
        }).join("")}</ol>
      </div>
      <div class="sidebar-section">
        <h4>Controls</h4>
        <ul class="status-list">
          <li>Accelerate with Arrow Up/W.</li>
          <li>Brake with Arrow Down/S.</li>
          <li>Steer with Arrow Left/Right or A/D.</li>
          <li>Stay on the racing line to keep speed.</li>
        </ul>
      </div>
    `);
  };

  RacingSession.prototype.update = function update(dt) {
    this.elapsed += dt;
    if (this.state.transitionTimer > 0) {
      this.state.transitionTimer -= dt;
      if (this.state.transitionTimer <= 0) {
        this.state.trackIndex += 1;
        this.setupRace(TRACKS[this.state.trackIndex].id);
      }
      return;
    }
    this.updateCars(dt);
    this.handleCarCollisions();
    this.renderSidebar();
    this.maybeResolveRace(dt);
  };

  RacingSession.prototype.updateCars = function updateCars(dt) {
    const aiConfig = AI_DIFF[this.state.difficulty];
    this.state.cars.forEach(function (car) {
      if (car.finished) {
        return;
      }
      const onTrack = distanceToTrack(this.state.track, car) <= this.state.track.width / 2;
      const maxSpeed = onTrack ? (car.isPlayer ? 330 : aiConfig.speed) : 180;
      if (car.isPlayer) {
        if (this.keys.arrowup || this.keys.w) {
          car.speed += 320 * dt;
        } else if (this.keys.arrowdown || this.keys.s) {
          car.speed -= 380 * dt;
        } else {
          car.speed *= 0.985;
        }
        car.speed = Arcade.utils.clamp(car.speed, -80, maxSpeed);
        const steerInput = (this.keys.arrowleft || this.keys.a ? -1 : 0) + (this.keys.arrowright || this.keys.d ? 1 : 0);
        car.angle += steerInput * 2.55 * dt * (Math.abs(car.speed) / Math.max(80, maxSpeed));
      } else {
        const target = this.state.track.points[car.nextCheckpoint];
        const desired = Math.atan2(target.y - car.y, target.x - car.x);
        const diff = normalizeAngle(desired - car.angle);
        car.angle += Arcade.utils.clamp(diff, -aiConfig.turn * dt, aiConfig.turn * dt);
        car.speed = Arcade.utils.lerp(car.speed, maxSpeed, 1.6 * dt);
      }
      car.x += Math.cos(car.angle) * car.speed * dt;
      car.y += Math.sin(car.angle) * car.speed * dt;
      car.speed *= onTrack ? 0.995 : 0.96;
      this.advanceCheckpoint(car);
    }, this);
  };

  RacingSession.prototype.advanceCheckpoint = function advanceCheckpoint(car) {
    const target = this.state.track.points[car.nextCheckpoint];
    if (Arcade.utils.distance(car, target) < 42) {
      car.nextCheckpoint = (car.nextCheckpoint + 1) % this.state.track.points.length;
      car.checkpointsPassed += 1;
      if (car.nextCheckpoint === 0) {
        car.lap += 1;
        this.context.requestAutosave();
        if (car.lap >= this.state.track.laps) {
          car.finished = true;
          car.finishTime = this.elapsed;
          this.context.audio.play(car.isPlayer ? "coin" : "move");
        }
      }
    }
  };

  RacingSession.prototype.handleCarCollisions = function handleCarCollisions() {
    for (let i = 0; i < this.state.cars.length; i += 1) {
      for (let j = i + 1; j < this.state.cars.length; j += 1) {
        const a = this.state.cars[i];
        const b = this.state.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > 26 || distance === 0) {
          continue;
        }
        const overlap = 26 - distance;
        const nx = dx / distance;
        const ny = dy / distance;
        a.x -= nx * overlap * 0.5;
        a.y -= ny * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.y += ny * overlap * 0.5;
        a.speed *= 0.97;
        b.speed *= 0.97;
      }
    }
  };

  RacingSession.prototype.maybeResolveRace = function maybeResolveRace(dt) {
    const player = this.state.cars[0];
    if (player.finished) {
      this.state.postFinishTimer += dt;
    }
    if (this.state.raceResolved || !player.finished) {
      return;
    }
    const allFinished = this.state.cars.every(function (car) { return car.finished; });
    if (!allFinished && this.state.postFinishTimer < 4) {
      return;
    }
    this.state.raceResolved = true;
    const placements = this.state.cars.slice().sort(function (a, b) {
      if (a.finished && b.finished) {
        return a.finishTime - b.finishTime;
      }
      if (a.finished) {
        return -1;
      }
      if (b.finished) {
        return 1;
      }
      return b.checkpointsPassed - a.checkpointsPassed;
    });
    if (this.state.mode === "championship") {
      const points = [10, 7, 5, 3];
      placements.forEach(function (car, index) {
        const key = car.isPlayer ? "player" : car.id;
        this.state.standings[key] = (this.state.standings[key] || 0) + points[index];
      }, this);
      if (this.state.trackIndex < TRACKS.length - 1) {
        this.state.transitionTimer = 2;
        this.state.message = `${placements[0].name} wins ${this.state.track.title}. Next race loading...`;
        this.context.requestAutosave();
      } else {
        const finals = Object.keys(this.state.standings).map(function (key) {
          return { key: key, points: this.state.standings[key] };
        }, this).sort(function (a, b) {
          return b.points - a.points;
        });
        const playerPlacement = finals.findIndex(function (entry) { return entry.key === "player"; }) + 1;
        const medal = playerPlacement === 1 ? "gold" : (playerPlacement === 2 ? "silver" : "bronze");
        this.finishChampionship(playerPlacement, medal);
      }
      return;
    }
    if (this.state.mode === "timeTrial") {
      this.finishTimeTrial(player.finishTime * 1000);
      return;
    }
    const position = placements.findIndex(function (car) { return car.isPlayer; }) + 1;
    this.context.finish({
      win: position === 1,
      duration: this.elapsed,
      timeMs: Math.floor(player.finishTime * 1000),
      summaryHtml: `<p>${this.state.track.title} finished in position <strong>${position}</strong>.</p>`,
      extras: { position: position, medal: position === 1 ? "gold" : "none" }
    });
  };

  RacingSession.prototype.finishTimeTrial = function finishTimeTrial(timeMs) {
    const medals = this.state.track.medalTimes;
    let medal = "none";
    if (timeMs <= medals.gold) {
      medal = "gold";
    } else if (timeMs <= medals.silver) {
      medal = "silver";
    } else if (timeMs <= medals.bronze) {
      medal = "bronze";
    }
    const racingRecord = this.context.store.getActiveProfile().records.racing;
    const bestTimes = Object.assign({}, racingRecord.trackBestTimes);
    const medalsByTrack = Object.assign({}, racingRecord.medals);
    bestTimes[this.state.track.id] = bestTimes[this.state.track.id] ? Math.min(bestTimes[this.state.track.id], timeMs) : timeMs;
    if (!medalsByTrack[this.state.track.id] || ["bronze", "silver", "gold"].indexOf(medal) > ["bronze", "silver", "gold"].indexOf(medalsByTrack[this.state.track.id])) {
      medalsByTrack[this.state.track.id] = medal;
    }
    this.context.finish({
      win: true,
      duration: this.elapsed,
      timeMs: Math.floor(timeMs),
      summaryHtml: `<p>${this.state.track.title} completed in <strong>${Arcade.utils.formatMs(timeMs)}</strong>.</p><p>Medal earned: <strong>${Arcade.utils.capitalize(medal)}</strong></p>`,
      extras: { medal: medal },
      recordPatch: {
        key: "racing",
        value: {
          trackBestTimes: bestTimes,
          medals: medalsByTrack,
          championshipBest: racingRecord.championshipBest
        }
      }
    });
  };

  RacingSession.prototype.finishChampionship = function finishChampionship(placement, medal) {
    const racingRecord = this.context.store.getActiveProfile().records.racing;
    this.context.finish({
      win: placement === 1,
      duration: this.elapsed,
      summaryHtml: `<p>Championship complete. Final placement: <strong>${placement}</strong>.</p><p>Medal: <strong>${Arcade.utils.capitalize(medal)}</strong></p>`,
      extras: { medal: medal, position: placement },
      recordPatch: {
        key: "racing",
        value: {
          trackBestTimes: racingRecord.trackBestTimes,
          medals: racingRecord.medals,
          championshipBest: racingRecord.championshipBest === null ? placement : Math.min(racingRecord.championshipBest, placement)
        }
      }
    });
  };

  RacingSession.prototype.renderTrack = function renderTrack(ctx) {
    ctx.strokeStyle = "#18334e";
    ctx.lineWidth = this.state.track.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    this.state.track.points.forEach(function (point, index) {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = "#0b1523";
    ctx.lineWidth = this.state.track.width - 20;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.setLineDash([18, 16]);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);

    const start = this.state.track.points[0];
    const next = this.state.track.points[1];
    const angle = Math.atan2(next.y - start.y, next.x - start.x) + Math.PI / 2;
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(angle);
    ctx.fillStyle = "#f7fbff";
    ctx.fillRect(-6, -50, 12, 100);
    ctx.restore();
  };

  RacingSession.prototype.render = function render() {
    const ctx = this.context.ctx;
    ctx.clearRect(0, 0, 960, 640);
    ctx.fillStyle = "#08111d";
    ctx.fillRect(0, 0, 960, 640);
    this.renderTrack(ctx);

    this.state.cars.forEach(function (car) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      ctx.fillStyle = car.color;
      ctx.fillRect(-16, -10, 32, 20);
      ctx.fillStyle = "#09131f";
      ctx.fillRect(0, -8, 10, 16);
      ctx.restore();
    });

    ctx.fillStyle = "#ecf4ff";
    ctx.font = "700 28px 'Segoe UI Variable', sans-serif";
    ctx.fillText(`Racing  ${this.state.track.title}`, 24, 34);
    ctx.font = "600 18px 'Segoe UI Variable', sans-serif";
    ctx.fillText(this.state.message || "", 24, 62);
  };

  RacingSession.prototype.handleInput = function handleInput(input) {
    if (input.type === "touchcontrol") {
      const map = {
        left: "arrowleft",
        right: "arrowright",
        accelerate: "arrowup",
        brake: "arrowdown"
      };
      this.keys[map[input.control]] = input.state;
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

  RacingSession.prototype.serialize = function serialize() {
    return Arcade.utils.deepClone({
      state: this.state,
      elapsed: this.elapsed
    });
  };

  RacingSession.prototype.restore = function restore(payload) {
    this.state = payload.state;
    this.elapsed = payload.elapsed || 0;
    if (!this.state.track) {
      this.setupRace(this.state.selectedTrack);
    } else {
      this.renderSidebar();
    }
  };

  RacingSession.prototype.dispose = function dispose() {
    this.keys = {};
  };

  Arcade.registerGame({
    id: "racing",
    title: "Racing",
    description: "Top-down circuit racing with AI opponents, time trials, and a three-race championship.",
    inputMode: "Keyboard",
    supportsAI: true,
    supportsLocalMultiplayer: false,
    surface: "canvas",
    getLaunchConfig() {
      return {
        description: "Choose a single race, time trial, or a full three-track championship series.",
        fields: [
          {
            key: "mode",
            label: "Mode",
            type: "select",
            defaultValue: "race",
            options: [
              { value: "race", label: "Single Race" },
              { value: "timeTrial", label: "Time Trial" },
              { value: "championship", label: "Championship" }
            ]
          },
          {
            key: "track",
            label: "Track",
            type: "select",
            defaultValue: "meadow",
            options: TRACKS.map(function (track) {
              return { value: track.id, label: track.title };
            })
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
      return new RacingSession(context);
    }
  });
}(window.OfflineArcade));
