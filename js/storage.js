(function (Arcade) {
  const DEFAULT_SETTINGS = {
    audioEnabled: true,
    masterVolume: 0.55,
    showHints: true,
    motionEffects: true,
    autosave: true,
    theme: "deep",
    density: "comfortable",
    uiScale: 100,
    sidebarPosition: "left",
    boardSize: "standard",
    touchLayout: "center",
    chessBoardTheme: "onyx",
    chessPieceStyle: "classic",
    chessPerspective: 16
  };

  function createBlankProfile(name) {
    return {
      id: Arcade.utils.uid("profile"),
      name: name || "Player One",
      createdAt: Arcade.utils.now(),
      lastPlayedAt: Arcade.utils.now(),
      settings: Arcade.utils.deepClone(DEFAULT_SETTINGS),
      achievements: {},
      saves: {},
      stats: {
        totalSessions: 0,
        totalWins: 0,
        totalPlayTime: 0,
        games: {}
      },
      records: {
        racing: {
          trackBestTimes: {},
          medals: {},
          championshipBest: null
        }
      }
    };
  }

  function ensureGameStats(profile, gameId) {
    if (!profile.stats.games[gameId]) {
      profile.stats.games[gameId] = {
        sessions: 0,
        wins: 0,
        losses: 0,
        totalPlayTime: 0,
        bestScore: null,
        bestTimeMs: null,
        lastResult: null,
        extras: {}
      };
    }
    return profile.stats.games[gameId];
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== "object") {
      return {
        version: 1,
        activeProfileId: null,
        profiles: []
      };
    }

    const state = {
      version: 1,
      activeProfileId: raw.activeProfileId || null,
      profiles: Array.isArray(raw.profiles) ? raw.profiles : []
    };

    state.profiles = state.profiles.map(function (profile) {
      const normalized = createBlankProfile(profile.name);
      normalized.id = profile.id || normalized.id;
      normalized.createdAt = profile.createdAt || normalized.createdAt;
      normalized.lastPlayedAt = profile.lastPlayedAt || normalized.lastPlayedAt;
      normalized.settings = Object.assign({}, DEFAULT_SETTINGS, profile.settings || {});
      normalized.achievements = profile.achievements || {};
      normalized.saves = profile.saves || {};
      normalized.stats = profile.stats || normalized.stats;
      normalized.stats.games = normalized.stats.games || {};
      normalized.records = profile.records || normalized.records;
      normalized.records.racing = Object.assign({
        trackBestTimes: {},
        medals: {},
        championshipBest: null
      }, normalized.records.racing || {});
      return normalized;
    });

    if (!state.activeProfileId && state.profiles[0]) {
      state.activeProfileId = state.profiles[0].id;
    }

    return state;
  }

  function PersistenceStore() {
    this.state = normalizeState(this.load());
    this.save();
  }

  PersistenceStore.prototype.load = function load() {
    try {
      const raw = localStorage.getItem(Arcade.constants.storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      console.error("Failed to load arcade data.", error);
      return null;
    }
  };

  PersistenceStore.prototype.save = function save() {
    localStorage.setItem(Arcade.constants.storageKey, JSON.stringify(this.state));
  };

  PersistenceStore.prototype.export = function exportData() {
    return JSON.stringify(this.state, null, 2);
  };

  PersistenceStore.prototype.import = function importData(text) {
    this.state = normalizeState(JSON.parse(text));
    this.save();
    return this.state;
  };

  PersistenceStore.prototype.getProfiles = function getProfiles() {
    return this.state.profiles.slice();
  };

  PersistenceStore.prototype.getActiveProfile = function getActiveProfile() {
    return this.state.profiles.find(function (profile) {
      return profile.id === this.state.activeProfileId;
    }, this) || null;
  };

  PersistenceStore.prototype.ensureProfile = function ensureProfile(name) {
    if (!this.state.profiles.length) {
      const profile = createBlankProfile(name || "Player One");
      this.state.profiles.push(profile);
      this.state.activeProfileId = profile.id;
      this.save();
      return profile;
    }
    return this.getActiveProfile();
  };

  PersistenceStore.prototype.createProfile = function createProfile(name) {
    const trimmed = String(name || "").trim();
    const profile = createBlankProfile(trimmed || `Player ${this.state.profiles.length + 1}`);
    this.state.profiles.push(profile);
    this.state.activeProfileId = profile.id;
    this.save();
    return profile;
  };

  PersistenceStore.prototype.removeProfile = function removeProfile(profileId) {
    this.state.profiles = this.state.profiles.filter(function (profile) {
      return profile.id !== profileId;
    });
    if (!this.state.profiles.length) {
      this.ensureProfile();
    } else if (this.state.activeProfileId === profileId) {
      this.state.activeProfileId = this.state.profiles[0].id;
    }
    this.save();
  };

  PersistenceStore.prototype.setActiveProfile = function setActiveProfile(profileId) {
    if (this.state.profiles.some(function (profile) { return profile.id === profileId; })) {
      this.state.activeProfileId = profileId;
      this.save();
    }
  };

  PersistenceStore.prototype.updateProfile = function updateProfile(mutator) {
    const profile = this.getActiveProfile();
    if (!profile) {
      return null;
    }
    mutator(profile);
    profile.lastPlayedAt = Arcade.utils.now();
    this.save();
    return profile;
  };

  PersistenceStore.prototype.recordSession = function recordSession(gameId, result) {
    this.updateProfile(function (profile) {
      const gameStats = ensureGameStats(profile, gameId);
      const duration = Math.max(0, Math.floor(result.duration || 0));
      profile.stats.totalSessions += 1;
      profile.stats.totalPlayTime += duration;
      gameStats.sessions += 1;
      gameStats.totalPlayTime += duration;
      gameStats.lastResult = result;

      if (result.win) {
        profile.stats.totalWins += 1;
        gameStats.wins += 1;
      } else if (result.completed) {
        gameStats.losses += 1;
      }

      if (typeof result.score === "number") {
        gameStats.bestScore = gameStats.bestScore === null ? result.score : Math.max(gameStats.bestScore, result.score);
      }

      if (typeof result.timeMs === "number") {
        gameStats.bestTimeMs = gameStats.bestTimeMs === null ? result.timeMs : Math.min(gameStats.bestTimeMs, result.timeMs);
      }

      if (result.recordPatch && typeof result.recordPatch === "object") {
        profile.records[result.recordPatch.key] = Object.assign({}, profile.records[result.recordPatch.key] || {}, result.recordPatch.value);
      }

      if (result.extras && typeof result.extras === "object") {
        Object.keys(result.extras).forEach(function (key) {
          const value = result.extras[key];
          if (typeof value === "number") {
            gameStats.extras[key] = Math.max(gameStats.extras[key] || 0, value);
          } else {
            gameStats.extras[key] = value;
          }
        });
      }
    });
  };

  PersistenceStore.prototype.saveSession = function saveSession(gameId, saveData) {
    this.updateProfile(function (profile) {
      profile.saves[gameId] = {
        updatedAt: Arcade.utils.now(),
        data: saveData
      };
    });
  };

  PersistenceStore.prototype.clearSession = function clearSession(gameId) {
    this.updateProfile(function (profile) {
      delete profile.saves[gameId];
    });
  };

  PersistenceStore.prototype.getSavedSession = function getSavedSession(gameId) {
    const profile = this.getActiveProfile();
    return profile && profile.saves ? profile.saves[gameId] || null : null;
  };

  PersistenceStore.prototype.updateSettings = function updateSettings(patch) {
    return this.updateProfile(function (profile) {
      profile.settings = Object.assign({}, profile.settings, patch);
    });
  };

  PersistenceStore.prototype.unlockAchievement = function unlockAchievement(achievementId, meta) {
    let unlocked = false;
    this.updateProfile(function (profile) {
      if (!profile.achievements[achievementId]) {
        profile.achievements[achievementId] = {
          unlockedAt: Arcade.utils.now(),
          meta: meta || {}
        };
        unlocked = true;
      }
    });
    return unlocked;
  };

  PersistenceStore.prototype.getGameStats = function getGameStats(gameId) {
    const profile = this.getActiveProfile();
    if (!profile) {
      return ensureGameStats(createBlankProfile("temp"), gameId);
    }
    return ensureGameStats(profile, gameId);
  };

  Arcade.PersistenceStore = PersistenceStore;
  Arcade.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
}(window.OfflineArcade));
