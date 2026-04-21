(function (Arcade) {
  function ArcadeApp() {
    this.store = new Arcade.PersistenceStore();
    this.audio = new Arcade.AudioManager(this.store);
    this.ui = Arcade.UI;
    this.currentView = "home";
    this.activeSession = null;
    this.activeGame = null;
    this.loopHandle = 0;
    this.lastFrame = 0;
    this.accumulator = 0;
    this.fixedStep = 1 / 60;
    this.elements = {};
  }

  ArcadeApp.prototype.init = function init() {
    this.store.ensureProfile();
    this.ui.init();
    this.cacheElements();
    this.applySettings();
    this.unlockAchievement("first_launch");
    this.bindStaticEvents();
    this.renderAllViews();
    this.registerInstallSupport();
    this.startLoop();
    this.showView("home");
    window.addEventListener("beforeunload", this.handleBeforeUnload.bind(this));
  };

  ArcadeApp.prototype.cacheElements = function cacheElements() {
    this.elements.navList = document.getElementById("nav-list");
    this.elements.topbarTitle = document.getElementById("topbar-title");
    this.elements.sidebarProfile = document.getElementById("sidebar-profile");
    this.elements.sidebarTips = document.getElementById("sidebar-tips");
    this.elements.quickResumeBtn = document.getElementById("quick-resume-btn");
    this.elements.switchProfileBtn = document.getElementById("switch-profile-btn");
    this.elements.homeView = document.getElementById("home-view");
    this.elements.statsView = document.getElementById("stats-view");
    this.elements.achievementsView = document.getElementById("achievements-view");
    this.elements.settingsView = document.getElementById("settings-view");
    this.elements.gameView = document.getElementById("game-view");
    this.elements.gameTitle = document.getElementById("game-title");
    this.elements.pauseGameBtn = document.getElementById("pause-game-btn");
    this.elements.resumeGameBtn = document.getElementById("resume-game-btn");
    this.elements.saveExitBtn = document.getElementById("save-exit-btn");
    this.elements.abandonGameBtn = document.getElementById("abandon-game-btn");
    this.elements.gameCanvas = document.getElementById("game-canvas");
    this.elements.gameDom = document.getElementById("game-dom");
    this.elements.gameOverlay = document.getElementById("game-overlay");
    this.elements.gameSidebar = document.getElementById("game-sidebar");
    this.elements.touchControls = document.getElementById("touch-controls");
  };

  ArcadeApp.prototype.registerInstallSupport = function registerInstallSupport() {
    if (location.protocol !== "file:" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function (error) {
        console.error("Service worker registration failed.", error);
      });
    }
  };

  ArcadeApp.prototype.bindStaticEvents = function bindStaticEvents() {
    const app = this;
    this.elements.switchProfileBtn.addEventListener("click", function () { app.openProfileManager(); });
    this.elements.quickResumeBtn.addEventListener("click", function () { app.quickResume(); });
    this.elements.pauseGameBtn.addEventListener("click", function () { app.pauseActiveGame(); });
    this.elements.resumeGameBtn.addEventListener("click", function () { app.resumeActiveGame(); });
    this.elements.saveExitBtn.addEventListener("click", function () { app.exitGame({ save: true }); });
    this.elements.abandonGameBtn.addEventListener("click", function () { app.confirmAbandonGame(); });

    window.addEventListener("keydown", function (event) {
      if (app.activeSession && app.activeSession.handleInput) {
        app.activeSession.handleInput({ type: "keydown", key: event.key, originalEvent: event });
      }
      if (app.activeSession && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (app.activeSession.isPaused) {
          app.resumeActiveGame();
        } else {
          app.pauseActiveGame();
        }
      }
    });

    window.addEventListener("keyup", function (event) {
      if (app.activeSession && app.activeSession.handleInput) {
        app.activeSession.handleInput({ type: "keyup", key: event.key, originalEvent: event });
      }
    });

    this.elements.gameCanvas.addEventListener("mousemove", function (event) {
      if (app.activeSession && app.activeSession.handleInput) {
        app.activeSession.handleInput({ type: "mousemove", x: event.offsetX, y: event.offsetY, originalEvent: event });
      }
    });

    this.elements.gameCanvas.addEventListener("mousedown", function (event) {
      if (app.activeSession && app.activeSession.handleInput) {
        app.activeSession.handleInput({ type: "mousedown", x: event.offsetX, y: event.offsetY, button: event.button, originalEvent: event });
      }
    });

    ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (type) {
      app.elements.gameCanvas.addEventListener(type, function (event) {
        if (!app.activeSession || !app.activeSession.handleInput) {
          return;
        }
        const rect = app.elements.gameCanvas.getBoundingClientRect();
        const scaleX = app.elements.gameCanvas.width / rect.width;
        const scaleY = app.elements.gameCanvas.height / rect.height;
        const payload = {
          type: type,
          x: (event.clientX - rect.left) * scaleX,
          y: (event.clientY - rect.top) * scaleY,
          pointerType: event.pointerType,
          button: event.button,
          originalEvent: event
        };
        if (event.pointerType === "touch") {
          event.preventDefault();
        }
        app.activeSession.handleInput(payload);
      }, { passive: false });
    });
  };

  ArcadeApp.prototype.handleBeforeUnload = function handleBeforeUnload() {
    const profile = this.store.getActiveProfile();
    if (profile && profile.settings.autosave) {
      this.saveCurrentSession();
    }
  };

  ArcadeApp.prototype.startLoop = function startLoop() {
    const app = this;
    function frame(timestamp) {
      if (!app.lastFrame) {
        app.lastFrame = timestamp;
      }
      const dt = Math.min(0.05, (timestamp - app.lastFrame) / 1000);
      app.lastFrame = timestamp;
      app.accumulator += dt;
      while (app.accumulator >= app.fixedStep) {
        app.update(app.fixedStep);
        app.accumulator -= app.fixedStep;
      }
      app.render();
      app.loopHandle = window.requestAnimationFrame(frame);
    }
    this.loopHandle = window.requestAnimationFrame(frame);
  };

  ArcadeApp.prototype.update = function update(dt) {
    if (this.activeSession && this.activeSession.update && !this.activeSession.isPaused) {
      this.activeSession.update(dt);
      if (this.activeSession.shouldAutosave && this.store.getActiveProfile().settings.autosave) {
        this.saveCurrentSession();
        this.activeSession.shouldAutosave = false;
      }
    }
  };

  ArcadeApp.prototype.render = function render() {
    if (this.activeSession && this.activeSession.render) {
      this.activeSession.render();
    }
  };

  ArcadeApp.prototype.showView = function showView(viewId) {
    this.currentView = viewId;
    const views = {
      home: this.elements.homeView,
      stats: this.elements.statsView,
      achievements: this.elements.achievementsView,
      settings: this.elements.settingsView,
      game: this.elements.gameView
    };
    Object.keys(views).forEach(function (key) {
      views[key].classList.toggle("hidden", key !== viewId);
    });
    this.elements.topbarTitle.textContent = viewId === "game" && this.activeGame ? this.activeGame.title : `${Arcade.utils.capitalize(viewId)}${viewId === "home" ? " Hub" : ""}`;
    this.renderSidebar();
  };

  ArcadeApp.prototype.renderSidebar = function renderSidebar() {
    const app = this;
    Arcade.utils.empty(this.elements.navList);
    Arcade.constants.navItems.forEach(function (item) {
      const button = Arcade.utils.createElement("button", `nav-button ${app.currentView === item.id ? "active" : ""}`, item.label);
      button.addEventListener("click", function () { app.showView(item.id); });
      app.elements.navList.appendChild(button);
    });
    this.renderSidebarProfile();
    this.renderSidebarTips();
    this.refreshQuickResumeButton();
  };

  ArcadeApp.prototype.renderSidebarProfile = function renderSidebarProfile() {
    const profile = this.store.getActiveProfile();
    this.elements.sidebarProfile.innerHTML = `
      <div class="eyebrow">Active Profile</div>
      <h3>${profile.name}</h3>
      <div class="metric-grid">
        <div class="metric"><span>Sessions</span><strong>${profile.stats.totalSessions}</strong></div>
        <div class="metric"><span>Wins</span><strong>${profile.stats.totalWins}</strong></div>
      </div>
    `;
  };

  ArcadeApp.prototype.renderSidebarTips = function renderSidebarTips() {
    this.elements.sidebarTips.innerHTML = `
      <div class="eyebrow">Vault Notes</div>
      <ul class="tip-list">
        <li>Every game saves locally and supports resume.</li>
        <li>Press <span class="kbd">P</span> during real-time games to pause.</li>
        <li>Open <span class="kbd">test.html</span> from settings to run logic checks.</li>
        <li>Themes, layout density, board size, and chess visuals are profile-specific.</li>
      </ul>
    `;
  };

  ArcadeApp.prototype.refreshQuickResumeButton = function refreshQuickResumeButton() {
    const profile = this.store.getActiveProfile();
    const hasSave = profile && Object.keys(profile.saves).length > 0;
    this.elements.quickResumeBtn.disabled = !hasSave;
  };

  ArcadeApp.prototype.renderAllViews = function renderAllViews() {
    this.applySettings();
    this.renderHomeView();
    this.renderStatsView();
    this.renderAchievementsView();
    this.renderSettingsView();
    this.renderSidebar();
  };

  ArcadeApp.prototype.applySettings = function applySettings() {
    const profile = this.store.getActiveProfile();
    const settings = profile ? profile.settings : Arcade.DEFAULT_SETTINGS;
    document.body.dataset.theme = settings.theme || "deep";
    document.body.dataset.density = settings.density || "comfortable";
    document.body.dataset.sidebar = settings.sidebarPosition || "left";
    document.body.dataset.motion = settings.motionEffects === false ? "off" : "on";
    document.body.dataset.boardSize = settings.boardSize || "standard";
    document.body.dataset.touchLayout = settings.touchLayout || "center";
    document.body.dataset.chessTheme = settings.chessBoardTheme || "onyx";
    document.body.dataset.chessPieceStyle = settings.chessPieceStyle || "classic";
    document.documentElement.style.setProperty("--ui-scale", String((settings.uiScale || 100) / 100));
    document.documentElement.style.setProperty("--chess-tilt", `${settings.chessPerspective || 16}deg`);
  };

  ArcadeApp.prototype.renderHomeView = function renderHomeView() {
    const profile = this.store.getActiveProfile();
    const app = this;
    const home = this.elements.homeView;
    Arcade.utils.empty(home);

    const wrapper = Arcade.utils.createElement("div", "dashboard-grid");
    const main = Arcade.utils.createElement("div");
    const side = Arcade.utils.createElement("div", "side-stack");

    const hero = Arcade.utils.createElement("section", "panel hero-panel");
    hero.innerHTML = `
      <div class="eyebrow">Arcade Hub</div>
      <h2>${profile.name}, your offline collection is ready.</h2>
      <p>Launch a fresh session, pick up an autosave, or chase local records across the full arcade.</p>
      <div class="inline-stat-row">
        <div class="inline-stat"><span>Games</span><strong>${Object.keys(Arcade.games).length}</strong></div>
        <div class="inline-stat"><span>Achievements</span><strong>${Object.keys(profile.achievements).length}/${Arcade.achievements.length}</strong></div>
        <div class="inline-stat"><span>Play Time</span><strong>${Arcade.utils.formatTime(profile.stats.totalPlayTime)}</strong></div>
      </div>
    `;
    const heroActions = Arcade.utils.createElement("div", "hero-actions");
    const profileButton = Arcade.utils.createElement("button", "ghost-button", "Manage Profiles");
    profileButton.addEventListener("click", function () { app.openProfileManager(); });
    const exportButton = Arcade.utils.createElement("button", "ghost-button", "Export Save");
    exportButton.addEventListener("click", function () {
      Arcade.utils.saveBlob("offline-arcade-save.json", app.store.export());
      app.ui.showToast("Save export downloaded.");
    });
    heroActions.appendChild(profileButton);
    heroActions.appendChild(exportButton);
    hero.appendChild(heroActions);
    main.appendChild(hero);

    const library = Arcade.utils.createElement("section", "panel profile-panel");
    library.innerHTML = `<div class="eyebrow">Game Library</div><h3>Playable Collection</h3>`;
    const grid = Arcade.utils.createElement("div", "game-grid");
    Object.keys(Arcade.games).forEach(function (gameId) {
      const game = Arcade.games[gameId];
      const stats = app.store.getGameStats(gameId);
      const save = app.store.getSavedSession(gameId);
      const card = Arcade.utils.createElement("article", "game-card");
      card.innerHTML = `
        <div class="card-top">
          <div>
            <div class="eyebrow">${game.inputMode}</div>
            <h3>${game.title}</h3>
            <p>${game.description}</p>
          </div>
          <div class="card-tag">${[game.supportsAI ? "AI" : null, game.supportsLocalMultiplayer ? "Local 2P" : null].filter(Boolean).join(" / ") || "Solo"}</div>
        </div>
        <div class="inline-stat-row">
          <div class="inline-stat"><span>Sessions</span><strong>${stats.sessions}</strong></div>
          <div class="inline-stat"><span>Best Score</span><strong>${stats.bestScore === null ? "--" : stats.bestScore}</strong></div>
          <div class="inline-stat"><span>Best Time</span><strong>${stats.bestTimeMs === null ? "--" : Arcade.utils.formatMs(stats.bestTimeMs)}</strong></div>
        </div>
      `;
      const actions = Arcade.utils.createElement("div", "launch-row");
      const launch = Arcade.utils.createElement("button", "launch-button", "Play");
      launch.addEventListener("click", function () { app.openLaunchModal(gameId); });
      actions.appendChild(launch);
      if (save) {
        const resume = Arcade.utils.createElement("button", "ghost-button", "Resume Save");
        resume.addEventListener("click", function () { app.resumeSavedGame(gameId); });
        actions.appendChild(resume);
      }
      card.appendChild(actions);
      grid.appendChild(card);
    });
    library.appendChild(grid);
    main.appendChild(library);

    const snapshot = Arcade.utils.createElement("section", "panel profile-panel");
    snapshot.innerHTML = `
      <div class="eyebrow">Profile Snapshot</div>
      <h3>${profile.name}</h3>
      <div class="metric-grid">
        <div class="metric"><span>Wins</span><strong>${profile.stats.totalWins}</strong></div>
        <div class="metric"><span>Saved Games</span><strong>${Object.keys(profile.saves).length}</strong></div>
        <div class="metric"><span>Achievements</span><strong>${Object.keys(profile.achievements).length}</strong></div>
      </div>
    `;
    side.appendChild(snapshot);

    const recent = Arcade.utils.createElement("section", "panel profile-panel");
    recent.innerHTML = `<div class="eyebrow">Latest Unlocks</div><h3>Recent Achievements</h3>`;
    const latest = Object.keys(profile.achievements).slice(-3).reverse();
    if (!latest.length) {
      recent.appendChild(this.ui.createEmptyState("No unlocks yet", "Play a few rounds to start filling the trophy shelf."));
    } else {
      latest.forEach(function (id) {
        const item = Arcade.achievements.find(function (achievement) { return achievement.id === id; });
        const card = Arcade.utils.createElement("div", "achievement-card unlocked");
        card.innerHTML = `<div class="achievement-pill">Unlocked</div><h3>${item.title}</h3><p>${item.description}</p>`;
        recent.appendChild(card);
      });
    }
    side.appendChild(recent);

    wrapper.appendChild(main);
    wrapper.appendChild(side);
    home.appendChild(wrapper);
  };

  ArcadeApp.prototype.renderStatsView = function renderStatsView() {
    const profile = this.store.getActiveProfile();
    const view = this.elements.statsView;
    Arcade.utils.empty(view);
    const panel = Arcade.utils.createElement("section", "panel stats-panel");
    panel.innerHTML = `
      <div class="eyebrow">Stats</div>
      <h3>Lifetime Records</h3>
      <div class="metric-grid">
        <div class="metric"><span>Total Sessions</span><strong>${profile.stats.totalSessions}</strong></div>
        <div class="metric"><span>Total Wins</span><strong>${profile.stats.totalWins}</strong></div>
        <div class="metric"><span>Total Play Time</span><strong>${Arcade.utils.formatTime(profile.stats.totalPlayTime)}</strong></div>
      </div>
    `;
    const grid = Arcade.utils.createElement("div", "game-grid");
    Object.keys(Arcade.games).forEach(function (gameId) {
      const game = Arcade.games[gameId];
      const stats = profile.stats.games[gameId] || { sessions: 0, wins: 0, losses: 0, totalPlayTime: 0, bestScore: null, bestTimeMs: null };
      const card = Arcade.utils.createElement("div", "leader-card");
      card.innerHTML = `
        <div class="eyebrow">${game.title}</div>
        <div class="leader-value">${stats.sessions}</div>
        <p>Sessions</p>
        <div class="two-column">
          <div><strong>${stats.wins || 0}</strong><span>Wins</span></div>
          <div><strong>${Arcade.utils.formatTime(stats.totalPlayTime || 0)}</strong><span>Time</span></div>
          <div><strong>${stats.bestScore === null ? "--" : stats.bestScore}</strong><span>Best Score</span></div>
          <div><strong>${stats.bestTimeMs === null ? "--" : Arcade.utils.formatMs(stats.bestTimeMs)}</strong><span>Best Time</span></div>
        </div>
      `;
      grid.appendChild(card);
    });
    panel.appendChild(grid);
    view.appendChild(panel);
  };

  ArcadeApp.prototype.renderAchievementsView = function renderAchievementsView() {
    const profile = this.store.getActiveProfile();
    const view = this.elements.achievementsView;
    Arcade.utils.empty(view);
    const panel = Arcade.utils.createElement("section", "panel achievements-panel");
    panel.innerHTML = `<div class="eyebrow">Achievements</div><h3>Trophy Shelf</h3>`;
    const grid = Arcade.utils.createElement("div", "game-grid");
    Arcade.achievements.forEach(function (achievement) {
      const unlocked = Boolean(profile.achievements[achievement.id]);
      const card = Arcade.utils.createElement("div", `achievement-card ${unlocked ? "unlocked" : "locked"}`);
      card.innerHTML = `
        <div class="achievement-pill">${unlocked ? "Unlocked" : "Locked"}</div>
        <h3>${achievement.title}</h3>
        <p>${achievement.description}</p>
        <p>${achievement.gameId === "meta" ? "Arcade-wide" : Arcade.games[achievement.gameId].title}</p>
      `;
      grid.appendChild(card);
    });
    panel.appendChild(grid);
    view.appendChild(panel);
  };

  ArcadeApp.prototype.renderSettingsView = function renderSettingsView() {
    const profile = this.store.getActiveProfile();
    const view = this.elements.settingsView;
    const app = this;
    const settings = profile.settings;
    function updateSetting(patch) {
      app.store.updateSettings(patch);
      app.renderAllViews();
    }
    Arcade.utils.empty(view);
    const panel = Arcade.utils.createElement("section", "panel settings-panel");
    panel.innerHTML = `<div class="eyebrow">Settings</div><h3>Local Preferences</h3>`;
    const grid = Arcade.utils.createElement("div", "settings-grid");
    grid.appendChild(this.ui.createToggleCard("Audio", "Enable local synthesized sound cues.", settings.audioEnabled, function (value) {
      updateSetting({ audioEnabled: value });
    }));
    grid.appendChild(this.ui.createToggleCard("Autosave", "Save session state when leaving or closing the app.", settings.autosave, function (value) {
      updateSetting({ autosave: value });
    }));
    grid.appendChild(this.ui.createToggleCard("Hints", "Show setup tips and control notes in the shell and game sidebars.", settings.showHints, function (value) {
      updateSetting({ showHints: value });
    }));
    grid.appendChild(this.ui.createToggleCard("Motion", "Enable interface animations and transition effects.", settings.motionEffects, function (value) {
      updateSetting({ motionEffects: value });
    }));
    grid.appendChild(this.ui.createRangeCard("Master Volume", "Adjust the level for all synthesized sound effects.", Math.round(settings.masterVolume * 100), 0, 100, 1, function (value) {
      app.store.updateSettings({ masterVolume: value / 100 });
    }, function (value) {
      return `${value}%`;
    }));
    grid.appendChild(this.ui.createRangeCard("UI Scale", "Scale shell text, cards, and controls.", settings.uiScale || 100, 85, 120, 1, function (value) {
      updateSetting({ uiScale: value });
    }, function (value) {
      return `${value}%`;
    }));
    grid.appendChild(this.ui.createSelectCard("Theme", "Switch the overall arcade look and color system.", settings.theme, [
      { value: "deep", label: "Deep Ocean" },
      { value: "sunset", label: "Sunset Neon" },
      { value: "mint", label: "Mint Grid" },
      { value: "graphite", label: "Graphite Steel" }
    ], function (value) {
      updateSetting({ theme: value });
    }));
    grid.appendChild(this.ui.createSelectCard("Density", "Control spacing, radii, and panel weight.", settings.density, [
      { value: "compact", label: "Compact" },
      { value: "comfortable", label: "Comfortable" },
      { value: "spacious", label: "Spacious" }
    ], function (value) {
      updateSetting({ density: value });
    }));
    grid.appendChild(this.ui.createSelectCard("Sidebar Position", "Place the main profile sidebar on the left or right.", settings.sidebarPosition, [
      { value: "left", label: "Left" },
      { value: "right", label: "Right" }
    ], function (value) {
      updateSetting({ sidebarPosition: value });
    }));
    grid.appendChild(this.ui.createSelectCard("Board Size", "Resize board and grid-heavy games throughout the arcade.", settings.boardSize, [
      { value: "compact", label: "Compact" },
      { value: "standard", label: "Standard" },
      { value: "large", label: "Large" }
    ], function (value) {
      updateSetting({ boardSize: value });
    }));
    grid.appendChild(this.ui.createSelectCard("Touch Controls", "Shift the mobile control tray toward your thumb side.", settings.touchLayout, [
      { value: "center", label: "Centered" },
      { value: "left", label: "Left Thumb" },
      { value: "right", label: "Right Thumb" }
    ], function (value) {
      updateSetting({ touchLayout: value });
    }));
    grid.appendChild(this.ui.createSelectCard("Chess Board Theme", "Swap the chess board material and color palette.", settings.chessBoardTheme, [
      { value: "onyx", label: "Onyx Blue" },
      { value: "walnut", label: "Walnut Gold" },
      { value: "marble", label: "Marble Ivory" },
      { value: "ember", label: "Ember Red" }
    ], function (value) {
      updateSetting({ chessBoardTheme: value });
    }));
    grid.appendChild(this.ui.createSelectCard("Chess Piece Style", "Change the piece finish and silhouette treatment.", settings.chessPieceStyle, [
      { value: "classic", label: "Classic Metal" },
      { value: "glass", label: "Glass Glow" },
      { value: "royal", label: "Royal Stone" }
    ], function (value) {
      updateSetting({ chessPieceStyle: value });
    }));
    grid.appendChild(this.ui.createRangeCard("Chess Camera", "Increase or reduce the 3D chess board tilt.", settings.chessPerspective || 16, 6, 26, 1, function (value) {
      updateSetting({ chessPerspective: value });
    }, function (value) {
      return `${value} deg`;
    }));

    const importCard = Arcade.utils.createElement("div", "setting-card");
    importCard.innerHTML = `
      <strong>Import Save Data</strong>
      <p>Paste a previously exported JSON save file.</p>
      <textarea rows="6" placeholder="Paste exported save JSON here"></textarea>
    `;
    const importButton = Arcade.utils.createElement("button", "ghost-button", "Import Save");
    importButton.addEventListener("click", function () {
      const text = importCard.querySelector("textarea").value;
      try {
        app.store.import(text);
        app.ui.showToast("Save data imported.");
        app.renderAllViews();
      } catch (error) {
        app.ui.showToast("Import failed. Check the JSON text.", "danger");
      }
    });
    importCard.appendChild(importButton);
    grid.appendChild(importCard);

    const testCard = Arcade.utils.createElement("div", "setting-card");
    testCard.innerHTML = `
      <strong>Verification</strong>
      <p>Open the built-in self-test page to run logic checks directly in the browser.</p>
      <a class="ghost-button" style="display:inline-flex;text-decoration:none;justify-content:center;" href="./test.html" target="_blank" rel="noopener">Open Tests</a>
    `;
    grid.appendChild(testCard);

    const mobileCard = Arcade.utils.createElement("div", "setting-card");
    mobileCard.innerHTML = `
      <strong>Phone Install</strong>
      <p>This build supports the desktop folder, the single-file mobile build, the hosted PWA package, and the local Android debug APK in <code>dist</code>.</p>
    `;
    grid.appendChild(mobileCard);
    panel.appendChild(grid);
    view.appendChild(panel);
  };

  ArcadeApp.prototype.openProfileManager = function openProfileManager() {
    const app = this;
    const profiles = this.store.getProfiles();
    const content = Arcade.utils.createElement("div", "field-grid");
    profiles.forEach(function (profile) {
      const card = Arcade.utils.createElement("div", "leader-card");
      card.innerHTML = `<strong>${profile.name}</strong><p>Sessions ${profile.stats.totalSessions} / Wins ${profile.stats.totalWins}</p>`;
      const actions = Arcade.utils.createElement("div", "row-actions");
      const useButton = Arcade.utils.createElement("button", "ghost-button", profile.id === app.store.state.activeProfileId ? "Active" : "Use Profile");
      useButton.disabled = profile.id === app.store.state.activeProfileId;
      useButton.addEventListener("click", function () {
        app.store.setActiveProfile(profile.id);
        app.renderAllViews();
        app.ui.closeModal();
      });
      actions.appendChild(useButton);
      if (profiles.length > 1) {
        const deleteButton = Arcade.utils.createElement("button", "ghost-button danger", "Delete");
        deleteButton.addEventListener("click", function () {
          app.store.removeProfile(profile.id);
          app.renderAllViews();
          app.openProfileManager();
        });
        actions.appendChild(deleteButton);
      }
      card.appendChild(actions);
      content.appendChild(card);
    });

    const createLabel = Arcade.utils.createElement("label");
    createLabel.innerHTML = "<span>New profile name</span>";
    const nameInput = document.createElement("input");
    nameInput.placeholder = "Player name";
    createLabel.appendChild(nameInput);
    content.appendChild(createLabel);

    this.ui.showModal({
      eyebrow: "Profiles",
      title: "Manage Local Profiles",
      description: "Profiles keep separate saves, stats, settings, and achievements.",
      content: content,
      actions: [
        {
          label: "Create Profile",
          primary: true,
          keepOpen: true,
          onClick: function () {
            app.store.createProfile(nameInput.value || undefined);
            app.renderAllViews();
            app.openProfileManager();
          }
        },
        { label: "Close" }
      ]
    });
  };

  ArcadeApp.prototype.openLaunchModal = function openLaunchModal(gameId) {
    const app = this;
    const game = Arcade.games[gameId];
    const config = game.getLaunchConfig ? game.getLaunchConfig(this.store.getActiveProfile(), this.store.getSavedSession(gameId)) : { fields: [] };
    const content = Arcade.utils.createElement("div", "field-grid");
    const fieldElements = {};
    (config.fields || []).forEach(function (field) {
      const wrapper = Arcade.utils.createElement("label");
      wrapper.innerHTML = `<span>${field.label}</span>`;
      let input;
      if (field.type === "select") {
        input = document.createElement("select");
        field.options.forEach(function (option) {
          const element = document.createElement("option");
          element.value = option.value;
          element.textContent = option.label;
          if (option.value === field.defaultValue) {
            element.selected = true;
          }
          input.appendChild(element);
        });
      } else if (field.type === "number") {
        input = document.createElement("input");
        input.type = "number";
        input.min = field.min;
        input.max = field.max;
        input.value = field.defaultValue;
      } else {
        input = document.createElement("input");
        input.value = field.defaultValue || "";
      }
      wrapper.appendChild(input);
      if (field.help) {
        wrapper.appendChild(Arcade.utils.createElement("div", "field-help", field.help));
      }
      fieldElements[field.key] = input;
      content.appendChild(wrapper);
    });
    this.ui.showModal({
      eyebrow: "Launch",
      title: game.title,
      description: config.description || game.description,
      content: content,
      actions: [
        { label: "Cancel" },
        {
          label: "Start Game",
          primary: true,
          onClick: function () {
            const options = {};
            Object.keys(fieldElements).forEach(function (key) {
              const element = fieldElements[key];
              options[key] = element.type === "number" ? Number(element.value) : element.value;
            });
            app.startGame(gameId, options);
          }
        }
      ]
    });
  };

  ArcadeApp.prototype.buildSessionContext = function buildSessionContext(gameDef, options) {
    const app = this;
    return {
      app: this,
      game: gameDef,
      options: options,
      canvas: this.elements.gameCanvas,
      ctx: this.elements.gameCanvas.getContext("2d"),
      dom: this.elements.gameDom,
      sidebar: this.elements.gameSidebar,
      overlay: this.elements.gameOverlay,
      utils: Arcade.utils,
      ui: this.ui,
      audio: this.audio,
      store: this.store,
      finish(result) {
        app.completeSession(result);
      },
      requestAutosave() {
        if (app.activeSession) {
          app.activeSession.shouldAutosave = true;
        }
      },
      setTouchControls(config) {
        app.renderTouchControls(config);
      },
      clearTouchControls() {
        app.clearTouchControls();
      },
      updateSidebar(content) {
        Arcade.utils.empty(app.elements.gameSidebar);
        if (typeof content === "string") {
          app.elements.gameSidebar.innerHTML = content;
        } else if (content) {
          app.elements.gameSidebar.appendChild(content);
        }
      },
      showOverlay(title, description, actions) {
        app.elements.gameOverlay.classList.remove("hidden");
        app.elements.gameOverlay.innerHTML = "";
        const card = Arcade.utils.createElement("div", "overlay-card");
        card.innerHTML = `<div class="eyebrow">Paused</div><h3>${title}</h3><p>${description || ""}</p>`;
        const row = Arcade.utils.createElement("div", "row-actions");
        (actions || []).forEach(function (action) {
          const button = Arcade.utils.createElement("button", action.primary ? "primary-button" : "ghost-button", action.label);
          button.addEventListener("click", action.onClick);
          row.appendChild(button);
        });
        card.appendChild(row);
        app.elements.gameOverlay.appendChild(card);
      },
      hideOverlay() {
        app.elements.gameOverlay.classList.add("hidden");
        app.elements.gameOverlay.innerHTML = "";
      },
      prefersTouch() {
        return window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 900;
      }
    };
  };

  ArcadeApp.prototype.clearTouchControls = function clearTouchControls() {
    this.elements.touchControls.classList.add("hidden");
    this.elements.touchControls.classList.remove("active");
    Arcade.utils.empty(this.elements.touchControls);
  };

  ArcadeApp.prototype.renderTouchControls = function renderTouchControls(config) {
    const host = this.elements.touchControls;
    const settings = this.store.getActiveProfile().settings;
    this.clearTouchControls();
    if (!config || !config.groups || !(window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 900)) {
      return;
    }
    host.dataset.layout = settings.touchLayout || "center";
    const grid = Arcade.utils.createElement("div", "touch-controls-grid");
    const app = this;
    config.groups.forEach(function (group) {
      const groupEl = Arcade.utils.createElement("div", `touch-group ${group.layout || "actions"}`);
      group.buttons.forEach(function (buttonDef) {
        const button = Arcade.utils.createElement("button", `touch-button ${buttonDef.className || ""}`.trim(), buttonDef.label);
        const activate = function (state) {
          if (!app.activeSession || !app.activeSession.handleInput) {
            return;
          }
          button.classList.toggle("active", state);
          app.activeSession.handleInput({
            type: "touchcontrol",
            control: buttonDef.id,
            state: state,
            originalEvent: null
          });
        };
        button.addEventListener("pointerdown", function (event) {
          event.preventDefault();
          activate(true);
        });
        button.addEventListener("pointerup", function (event) {
          event.preventDefault();
          activate(false);
        });
        button.addEventListener("pointercancel", function () { activate(false); });
        button.addEventListener("pointerleave", function () {
          if (buttonDef.hold !== false) {
            activate(false);
          }
        });
        if (buttonDef.hold === false) {
          button.addEventListener("click", function (event) {
            event.preventDefault();
            activate(true);
            activate(false);
          });
        }
        groupEl.appendChild(button);
      });
      grid.appendChild(groupEl);
    });
    host.appendChild(grid);
    host.classList.remove("hidden");
    host.classList.add("active");
  };

  ArcadeApp.prototype.startGame = function startGame(gameId, options, resumeData) {
    if (this.activeSession) {
      this.teardownActiveGame(false);
    }
    const game = Arcade.games[gameId];
    const context = this.buildSessionContext(game, options || {});
    this.clearTouchControls();
    Arcade.utils.empty(this.elements.gameSidebar);
    Arcade.utils.empty(this.elements.gameDom);
    this.elements.gameCanvas.classList.toggle("hidden", game.surface === "dom");
    this.elements.gameDom.classList.toggle("hidden", game.surface === "canvas");
    this.elements.gameTitle.textContent = game.title;
    this.activeGame = game;
    this.activeSession = game.createSession(context);
    this.activeSession.context = context;
    this.activeSession.options = options || {};
    if (resumeData && this.activeSession.restore) {
      this.activeSession.restore(resumeData);
    }
    if (this.activeSession.start) {
      this.activeSession.start();
    }
    this.audio.play("start");
    this.elements.pauseGameBtn.classList.remove("hidden");
    this.elements.resumeGameBtn.classList.add("hidden");
    this.showView("game");
  };

  ArcadeApp.prototype.pauseActiveGame = function pauseActiveGame() {
    if (!this.activeSession || this.activeSession.isPaused) {
      return;
    }
    this.activeSession.isPaused = true;
    if (this.activeSession.pause) {
      this.activeSession.pause();
    }
    this.elements.pauseGameBtn.classList.add("hidden");
    this.elements.resumeGameBtn.classList.remove("hidden");
    if (this.activeSession.onPauseOverlay) {
      this.activeSession.onPauseOverlay();
    } else {
      this.activeSession.context.showOverlay("Game paused", "Resume to continue or save and leave this run.", [
        { label: "Resume", primary: true, onClick: this.resumeActiveGame.bind(this) },
        { label: "Save & Exit", onClick: this.exitGame.bind(this, { save: true }) }
      ]);
    }
  };

  ArcadeApp.prototype.resumeActiveGame = function resumeActiveGame() {
    if (!this.activeSession) {
      return;
    }
    this.activeSession.isPaused = false;
    this.activeSession.context.hideOverlay();
    if (this.activeSession.resume) {
      this.activeSession.resume();
    }
    this.elements.pauseGameBtn.classList.remove("hidden");
    this.elements.resumeGameBtn.classList.add("hidden");
  };

  ArcadeApp.prototype.confirmAbandonGame = function confirmAbandonGame() {
    const app = this;
    this.ui.confirm({
      title: "Abandon current game?",
      description: "This clears the active session without saving progress.",
      confirmLabel: "Abandon"
    }).then(function (confirmed) {
      if (confirmed) {
        app.exitGame({ save: false });
      }
    });
  };

  ArcadeApp.prototype.saveCurrentSession = function saveCurrentSession() {
    if (!this.activeSession || !this.activeSession.serialize || !this.activeGame) {
      return;
    }
    this.store.saveSession(this.activeGame.id, {
      options: this.activeSession.options || {},
      state: this.activeSession.serialize()
    });
    this.refreshQuickResumeButton();
  };

  ArcadeApp.prototype.teardownActiveGame = function teardownActiveGame(clearSave) {
    if (!this.activeSession || !this.activeGame) {
      return null;
    }
    const snapshot = { id: this.activeGame.id, title: this.activeGame.title, options: this.activeSession.options || {} };
    if (this.activeSession.dispose) {
      this.activeSession.dispose();
    }
    if (clearSave) {
      this.store.clearSession(this.activeGame.id);
    }
    this.activeSession = null;
    this.activeGame = null;
    Arcade.utils.empty(this.elements.gameSidebar);
    Arcade.utils.empty(this.elements.gameDom);
    this.elements.gameOverlay.classList.add("hidden");
    this.elements.gameOverlay.innerHTML = "";
    this.clearTouchControls();
    return snapshot;
  };

  ArcadeApp.prototype.exitGame = function exitGame(options) {
    if (!this.activeSession || !this.activeGame) {
      return;
    }
    if (options && options.save) {
      this.saveCurrentSession();
      this.ui.showToast(`${this.activeGame.title} saved.`);
    } else {
      this.store.clearSession(this.activeGame.id);
    }
    this.teardownActiveGame(false);
    this.renderAllViews();
    this.showView("home");
  };

  ArcadeApp.prototype.resumeSavedGame = function resumeSavedGame(gameId) {
    const save = this.store.getSavedSession(gameId);
    if (!save) {
      this.ui.showToast("No save found for that game.", "danger");
      return;
    }
    this.startGame(gameId, save.data.options || {}, save.data.state);
  };

  ArcadeApp.prototype.quickResume = function quickResume() {
    const profile = this.store.getActiveProfile();
    const saves = Object.keys(profile.saves).map(function (gameId) {
      return { gameId: gameId, updatedAt: profile.saves[gameId].updatedAt };
    }).sort(function (a, b) {
      return b.updatedAt - a.updatedAt;
    });
    if (!saves.length) {
      this.ui.showToast("No saved sessions available.", "danger");
      return;
    }
    this.resumeSavedGame(saves[0].gameId);
  };

  ArcadeApp.prototype.completeSession = function completeSession(result) {
    if (!this.activeSession || !this.activeGame) {
      return;
    }
    const gameInfo = { id: this.activeGame.id, title: this.activeGame.title, options: this.activeSession.options || {} };
    const sessionResult = Object.assign({
      completed: true,
      duration: Math.floor(result.duration || this.activeSession.elapsed || 0),
      score: null,
      timeMs: null,
      win: false
    }, result);
    this.store.recordSession(gameInfo.id, sessionResult);
    this.store.clearSession(gameInfo.id);
    this.checkAutomaticAchievements(gameInfo.id, sessionResult);
    this.audio.play(sessionResult.win ? "win" : "lose");
    this.teardownActiveGame(false);
    this.renderAllViews();
    this.showView("home");

    const app = this;
    const content = Arcade.utils.createElement("div");
    if (sessionResult.summaryHtml) {
      const block = Arcade.utils.createElement("div");
      block.innerHTML = sessionResult.summaryHtml;
      content.appendChild(block);
    }
    const resultList = Arcade.utils.createElement("ul", "result-list");
    Object.keys(sessionResult).forEach(function (key) {
      if (["completed", "recordPatch", "extras", "summaryHtml"].indexOf(key) >= 0) {
        return;
      }
      const value = sessionResult[key];
      if (value === null || typeof value === "object") {
        return;
      }
      resultList.appendChild(Arcade.utils.createElement("li", null, `${Arcade.utils.capitalize(key)}: ${value}`));
    });
    content.appendChild(resultList);

    this.ui.showModal({
      eyebrow: sessionResult.win ? "Victory" : "Result",
      title: `${gameInfo.title} complete`,
      description: sessionResult.win ? "Session cleared and stats updated." : "Progress logged to your profile.",
      content: content,
      actions: [
        {
          label: "Play Again",
          primary: true,
          onClick: function () { app.startGame(gameInfo.id, gameInfo.options); }
        },
        { label: "Return to Hub" }
      ]
    });
  };

  ArcadeApp.prototype.checkAutomaticAchievements = function checkAutomaticAchievements(gameId, result) {
    const profile = this.store.getActiveProfile();
    const playedGames = Object.keys(profile.stats.games).filter(function (id) {
      return (profile.stats.games[id] || {}).sessions > 0;
    });
    if (result.win) { this.unlockAchievement("first_victory"); }
    if (playedGames.length >= 4) { this.unlockAchievement("variety_pack"); }
    if (playedGames.length >= 8) { this.unlockAchievement("full_collection"); }
    if (gameId === "snake" && result.score >= 30) { this.unlockAchievement("snake_30"); }
    if (gameId === "chess" && result.win) { this.unlockAchievement("chess_win"); }
    if (gameId === "checkers" && result.extras && result.extras.maxChain >= 3) { this.unlockAchievement("checkers_combo"); }
    if (gameId === "racing" && result.extras && result.extras.medal === "gold") { this.unlockAchievement("racing_gold"); }
    if (gameId === "blockstacker" && result.score >= 5000) { this.unlockAchievement("blocks_5000"); }
    if (gameId === "pong" && result.win && result.extras && result.extras.conceded === 0) { this.unlockAchievement("pong_shutout"); }
    if (gameId === "breakout" && result.win) { this.unlockAchievement("breakout_clear"); }
    if (gameId === "minesweeper" && result.win && result.extras && result.extras.preset === "expert") { this.unlockAchievement("minesweeper_expert"); }
  };

  ArcadeApp.prototype.unlockAchievement = function unlockAchievement(achievementId, meta) {
    if (this.store.unlockAchievement(achievementId, meta)) {
      const achievement = Arcade.achievements.find(function (item) { return item.id === achievementId; });
      if (achievement) {
        this.ui.showToast(`Achievement unlocked: ${achievement.title}`);
      }
      this.audio.play("coin");
      this.renderAllViews();
    }
  };

  window.addEventListener("DOMContentLoaded", function () {
    if (!document.getElementById("app")) {
      return;
    }
    window.arcadeApp = new ArcadeApp();
    window.arcadeApp.init();
  });
}(window.OfflineArcade));
