(function () {
  const Arcade = {
    version: "1.0.0",
    constants: {
      storageKey: "offlineArcade.v1",
      navItems: [
        { id: "home", label: "Hub" },
        { id: "stats", label: "Stats" },
        { id: "achievements", label: "Achievements" },
        { id: "settings", label: "Settings" }
      ]
    },
    games: {},
    logic: {},
    tests: [],
    achievements: [
      { id: "first_launch", title: "Arcade Opened", description: "Create your first local profile.", gameId: "meta" },
      { id: "first_victory", title: "First Victory", description: "Win any arcade game.", gameId: "meta" },
      { id: "variety_pack", title: "Variety Pack", description: "Play four different games.", gameId: "meta" },
      { id: "full_collection", title: "Full Collection", description: "Play every game in the current arcade library.", gameId: "meta" },
      { id: "snake_30", title: "Serpent Surge", description: "Score 30 or more in Snake.", gameId: "snake" },
      { id: "chess_win", title: "Checkmate", description: "Win a Chess match.", gameId: "chess" },
      { id: "checkers_combo", title: "Combo Capture", description: "Chain three captures in one Checkers turn.", gameId: "checkers" },
      { id: "racing_gold", title: "Golden Line", description: "Earn a gold medal in Racing time trial or championship.", gameId: "racing" },
      { id: "blocks_5000", title: "Skyline", description: "Reach 5000 points in Block Stacker.", gameId: "blockstacker" },
      { id: "pong_shutout", title: "Shutout", description: "Win Pong without conceding a point.", gameId: "pong" },
      { id: "breakout_clear", title: "Brickstorm", description: "Clear all Breakout stages.", gameId: "breakout" },
      { id: "minesweeper_expert", title: "Bomb Squad", description: "Win an expert Minesweeper board.", gameId: "minesweeper" }
    ]
  };

  Arcade.registerGame = function registerGame(definition) {
    if (!definition || !definition.id) {
      throw new Error("Game definitions must have an id.");
    }
    Arcade.games[definition.id] = definition;
  };

  Arcade.registerTest = function registerTest(name, run) {
    Arcade.tests.push({ name: name, run: run });
  };

  Arcade.utils = {
    clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    },
    lerp(a, b, t) {
      return a + (b - a) * t;
    },
    randInt(min, max) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    },
    choice(items) {
      return items[Math.floor(Math.random() * items.length)];
    },
    shuffle(items) {
      const clone = items.slice();
      for (let i = clone.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [clone[i], clone[j]] = [clone[j], clone[i]];
      }
      return clone;
    },
    deepClone(value) {
      return JSON.parse(JSON.stringify(value));
    },
    uid(prefix) {
      return `${prefix || "id"}-${Math.random().toString(36).slice(2, 10)}`;
    },
    formatTime(totalSeconds) {
      const seconds = Math.max(0, Math.floor(totalSeconds || 0));
      const minutes = Math.floor(seconds / 60);
      const remainder = seconds % 60;
      return `${minutes}:${String(remainder).padStart(2, "0")}`;
    },
    formatMs(ms) {
      const total = Math.max(0, Math.floor(ms || 0));
      const minutes = Math.floor(total / 60000);
      const seconds = Math.floor((total % 60000) / 1000);
      const hundredths = Math.floor((total % 1000) / 10);
      return `${minutes}:${String(seconds).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
    },
    capitalize(value) {
      if (!value) {
        return "";
      }
      return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
    },
    createElement(tag, className, text) {
      const element = document.createElement(tag);
      if (className) {
        element.className = className;
      }
      if (typeof text === "string") {
        element.textContent = text;
      }
      return element;
    },
    empty(node) {
      while (node.firstChild) {
        node.removeChild(node.firstChild);
      }
    },
    distance(a, b) {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      return Math.sqrt(dx * dx + dy * dy);
    },
    segmentProjection(point, a, b) {
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const apx = point.x - a.x;
      const apy = point.y - a.y;
      const ab2 = abx * abx + aby * aby || 1;
      const t = Arcade.utils.clamp((apx * abx + apy * aby) / ab2, 0, 1);
      return {
        x: a.x + abx * t,
        y: a.y + aby * t,
        t: t
      };
    },
    saveBlob(filename, text) {
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    },
    now() {
      return Date.now();
    }
  };

  window.OfflineArcade = Arcade;
}());
