(function (Arcade) {
  function makeContext(options) {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 640;
    return {
      options: options || {},
      canvas: canvas,
      ctx: canvas.getContext("2d"),
      dom: document.createElement("div"),
      sidebar: document.createElement("div"),
      overlay: document.createElement("div"),
      ui: Arcade.UI,
      audio: { play() {} },
      store: {
        getActiveProfile() {
          return { records: { racing: { trackBestTimes: {}, medals: {}, championshipBest: null } } };
        }
      },
      setTouchControls() {},
      clearTouchControls() {},
      prefersTouch() {
        return false;
      },
      updateSidebar() {},
      requestAutosave() {},
      finish(result) {
        this.lastResult = result;
      }
    };
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  function defaultOptionsFor(gameId) {
    const game = Arcade.games[gameId];
    const config = game && game.getLaunchConfig ? game.getLaunchConfig() : { fields: [] };
    const options = {};
    (config.fields || []).forEach(function (field) {
      options[field.key] = field.defaultValue;
    });
    return options;
  }

  function runTests() {
    const results = [];
    function test(name, fn) {
      try {
        fn();
        results.push({ name: name, pass: true });
      } catch (error) {
        results.push({ name: name, pass: false, error: error.message });
      }
    }

    test("Registers the full arcade library", function () {
      const gameIds = Object.keys(Arcade.games);
      ["snake", "chess", "checkers", "racing", "blockstacker", "pong", "breakout", "minesweeper", "connectfour", "reversi"].forEach(function (gameId) {
        assert(gameIds.indexOf(gameId) >= 0, `Expected ${gameId} to be registered.`);
      });
      assert(gameIds.length >= 10, "Expected at least 10 registered games.");
    });

    test("Every game session starts cleanly", function () {
      Object.keys(Arcade.games).forEach(function (gameId) {
        const context = makeContext(defaultOptionsFor(gameId));
        const session = Arcade.games[gameId].createSession(context);
        if (session.start) {
          session.start();
        }
        if (session.dispose) {
          session.dispose();
        }
      });
    });

    test("Every game session can serialize and restore", function () {
      Object.keys(Arcade.games).forEach(function (gameId) {
        const options = defaultOptionsFor(gameId);
        const context = makeContext(options);
        const session = Arcade.games[gameId].createSession(context);
        if (session.start) {
          session.start();
        }
        const payload = session.serialize ? session.serialize() : null;
        const restored = Arcade.games[gameId].createSession(makeContext(options));
        if (payload && restored.restore) {
          restored.restore(payload);
        }
        if (restored.start) {
          restored.start();
        }
        if (session.dispose) {
          session.dispose();
        }
        if (restored.dispose) {
          restored.dispose();
        }
      });
    });

    test("Snake score increases after eating food", function () {
      const context = makeContext({ difficulty: "normal" });
      const session = Arcade.games.snake.createSession(context);
      session.state.food = { x: 11, y: 10 };
      session.step();
      assert(session.state.score === 1, "Snake should score after eating food.");
    });

    test("Chess initial move count is 20", function () {
      const moves = Arcade.logic.chess.generateLegalMoves(Arcade.logic.chess.createInitialState(), "w");
      assert(moves.length === 20, "Expected 20 opening legal moves.");
    });

    test("Chess en passant becomes legal after a double-step response", function () {
      let state = Arcade.logic.chess.createInitialState();
      state = Arcade.logic.chess.applyMove(state, { fromX: 4, fromY: 6, toX: 4, toY: 4, doubleStep: true });
      state = Arcade.logic.chess.applyMove(state, { fromX: 0, fromY: 1, toX: 0, toY: 2 });
      state = Arcade.logic.chess.applyMove(state, { fromX: 4, fromY: 4, toX: 4, toY: 3 });
      state = Arcade.logic.chess.applyMove(state, { fromX: 3, fromY: 1, toX: 3, toY: 3, doubleStep: true });
      const moves = Arcade.logic.chess.generateLegalMoves(state, "w");
      assert(moves.some(function (move) {
        return move.fromX === 4 && move.fromY === 3 && move.toX === 3 && move.toY === 2 && move.enPassant;
      }), "Expected en passant capture to be legal.");
    });

    test("Chess allows castling when path is clear and safe", function () {
      const state = {
        board: [
          ["bR", null, null, null, "bK", null, null, "bR"],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          ["wR", null, null, null, "wK", null, null, "wR"]
        ],
        turn: "w",
        castling: { wK: true, wQ: true, bK: true, bQ: true },
        enPassant: null,
        halfmove: 0,
        fullmove: 1
      };
      const moves = Arcade.logic.chess.generateLegalMoves(state, "w");
      assert(moves.some(function (move) {
        return move.fromX === 4 && move.fromY === 7 && move.toX === 6 && move.toY === 7 && move.castle === "K";
      }), "Expected white king-side castling to be legal.");
      assert(moves.some(function (move) {
        return move.fromX === 4 && move.fromY === 7 && move.toX === 2 && move.toY === 7 && move.castle === "Q";
      }), "Expected white queen-side castling to be legal.");
    });

    test("Chess detects a simple checkmate position", function () {
      const state = {
        board: [
          [null, null, null, null, null, null, null, "bK"],
          [null, null, null, null, null, null, "wQ", null],
          [null, null, null, null, null, "wK", null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null]
        ],
        turn: "b",
        castling: { wK: false, wQ: false, bK: false, bQ: false },
        enPassant: null,
        halfmove: 0,
        fullmove: 1
      };
      const result = Arcade.logic.chess.getResult(state);
      assert(result.finished && result.winner === "w" && result.reason === "checkmate", "Expected black to be checkmated.");
    });

    test("Chess promotes pawns into the chosen piece", function () {
      const state = {
        board: [
          [null, null, null, null, "bK", null, null, null],
          ["wP", null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, "wK", null, null, null]
        ],
        turn: "w",
        castling: { wK: false, wQ: false, bK: false, bQ: false },
        enPassant: null,
        halfmove: 0,
        fullmove: 1
      };
      const moves = Arcade.logic.chess.generateLegalMoves(state, "w");
      const promoteToQueen = moves.find(function (move) {
        return move.fromX === 0 && move.fromY === 1 && move.toX === 0 && move.toY === 0 && move.promotion === "Q";
      });
      assert(Boolean(promoteToQueen), "Expected queen promotion move to be generated.");
      const next = Arcade.logic.chess.applyMove(state, promoteToQueen);
      assert(next.board[0][0] === "wQ", "Expected promoted pawn to become a queen.");
    });

    test("Checkers forces captures when available", function () {
      const state = {
        board: [
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, "b", null, null, null, null],
          [null, null, "w", null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null]
        ],
        turn: "w",
        noProgress: 0
      };
      const moves = Arcade.logic.checkers.generateMoves(state, "w");
      assert(moves.length === 1 && moves[0].captures.length === 1, "Expected forced capture sequence.");
    });

    test("Checkers can generate a multi-jump sequence", function () {
      const state = {
        board: [
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, "b", null, null, null, null, null],
          [null, null, null, "w", null, null, null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, "w", null, null],
          [null, null, null, null, null, null, null, null],
          [null, null, null, null, null, null, null, null]
        ],
        turn: "b",
        noProgress: 0
      };
      const moves = Arcade.logic.checkers.generateMoves(state, "b");
      assert(moves[0].captures.length === 2, "Expected a two-capture sequence.");
    });

    test("Minesweeper first click is safe", function () {
      const context = makeContext({ preset: "beginner" });
      const session = Arcade.games.minesweeper.createSession(context);
      session.reveal(0, 0);
      assert(session.state.cells[0][0].mine === false, "First click should never hit a mine.");
    });

    test("Minesweeper touch flag mode toggles flags on mobile", function () {
      const context = makeContext({ preset: "beginner" });
      const session = Arcade.games.minesweeper.createSession(context);
      session.start();
      session.handleInput({ type: "touchcontrol", control: "flag", state: true });
      session.handleBoardClick({ target: session.cellButtons[0][0] });
      assert(session.state.cells[0][0].flagged === true, "Expected touch flag mode to place a flag.");
    });

    test("Block Stacker spawns an active piece and preview queue", function () {
      const context = makeContext({ startLevel: 1 });
      const session = Arcade.games.blockstacker.createSession(context);
      session.start();
      assert(Boolean(session.state.active), "Expected an active falling piece.");
      assert(session.state.nextQueue.length === 3, "Expected a three-piece preview queue.");
    });

    test("Pong awards a point and keeps score", function () {
      const context = makeContext({ mode: "ai", targetScore: 7, difficulty: "easy" });
      const session = Arcade.games.pong.createSession(context);
      session.start();
      session.afterPoint(1);
      assert(session.state.left.score === 0 && session.state.right.score === 0, "afterPoint should reset ball only.");
      session.state.right.score = 7;
      session.afterPoint(-1);
      assert(context.lastResult && context.lastResult.win === false, "Expected match finish when AI reaches target.");
    });

    test("Breakout loads bricks across the first stage", function () {
      const context = makeContext({});
      const session = Arcade.games.breakout.createSession(context);
      session.start();
      assert(session.state.bricks.length > 0, "Expected bricks to be created.");
    });

    test("Racing time trial starts with only the player car", function () {
      const context = makeContext({ mode: "timeTrial", track: "meadow", difficulty: "normal" });
      const session = Arcade.games.racing.createSession(context);
      session.start();
      assert(session.state.cars.length === 1, "Expected a solo time trial car.");
      assert(session.state.track.id === "meadow", "Expected selected track to load.");
    });

    test("Connect Four detects a horizontal win", function () {
      let state = Arcade.logic.connectfour.createInitialState();
      [0, 0, 1, 1, 2, 2, 3].forEach(function (column) {
        state = Arcade.logic.connectfour.dropDisc(state, column);
      });
      assert(state.winner === "R", "Expected red to win horizontally.");
      assert(state.winningCells.length === 4, "Expected four winning cells.");
    });

    test("Reversi starts with four legal opening moves", function () {
      const state = Arcade.logic.reversi.createInitialState();
      const moves = Arcade.logic.reversi.generateMoves(state, "B");
      assert(moves.length === 4, "Expected four legal opening moves.");
    });

    return results;
  }

  function renderResults(results) {
    const root = document.getElementById("test-results");
    if (!root) {
      return;
    }
    Arcade.utils.empty(root);
    const summary = results.filter(function (item) { return item.pass; }).length;
    const header = Arcade.utils.createElement("div", "test-result pass");
    header.innerHTML = `<strong>${summary}/${results.length} tests passed</strong>`;
    root.appendChild(header);
    results.forEach(function (result) {
      const card = Arcade.utils.createElement("div", `test-result ${result.pass ? "pass" : "fail"}`);
      card.innerHTML = `<strong>${result.name}</strong>${result.pass ? "" : `<p>${result.error}</p>`}`;
      root.appendChild(card);
    });
  }

  function boot() {
    if (!document.getElementById("test-results")) {
      return;
    }
    const run = function () {
      renderResults(runTests());
    };
    const button = document.getElementById("rerun-tests");
    if (button) {
      button.addEventListener("click", run);
    }
    run();
  }

  window.addEventListener("DOMContentLoaded", boot);
}(window.OfflineArcade));
