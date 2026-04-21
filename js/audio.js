(function (Arcade) {
  function AudioManager(store) {
    this.store = store;
    this.context = null;
  }

  AudioManager.prototype.ensureContext = function ensureContext() {
    if (!this.context) {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioContextCtor) {
        this.context = new AudioContextCtor();
      }
    }
    if (this.context && this.context.state === "suspended") {
      this.context.resume();
    }
    return this.context;
  };

  AudioManager.prototype.canPlay = function canPlay() {
    const profile = this.store.getActiveProfile();
    return Boolean(profile && profile.settings.audioEnabled);
  };

  AudioManager.prototype.masterVolume = function masterVolume() {
    const profile = this.store.getActiveProfile();
    return profile ? profile.settings.masterVolume : Arcade.DEFAULT_SETTINGS.masterVolume;
  };

  AudioManager.prototype.playTone = function playTone(config) {
    if (!this.canPlay()) {
      return;
    }

    const context = this.ensureContext();
    if (!context) {
      return;
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const duration = config.duration || 0.12;
    const baseVolume = (config.volume || 0.15) * this.masterVolume();

    oscillator.type = config.type || "triangle";
    oscillator.frequency.setValueAtTime(config.frequency || 440, now);
    if (config.slideTo) {
      oscillator.frequency.linearRampToValueAtTime(config.slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(baseVolume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
  };

  AudioManager.prototype.play = function play(name) {
    const cues = {
      navigate: { frequency: 420, slideTo: 560, duration: 0.09, volume: 0.12 },
      start: { frequency: 320, slideTo: 760, duration: 0.16, volume: 0.2 },
      coin: { frequency: 680, slideTo: 920, duration: 0.12, volume: 0.15 },
      move: { frequency: 260, slideTo: 300, duration: 0.07, volume: 0.08, type: "square" },
      select: { frequency: 520, slideTo: 640, duration: 0.08, volume: 0.09 },
      capture: { frequency: 240, slideTo: 120, duration: 0.18, volume: 0.18, type: "sawtooth" },
      line: { frequency: 700, slideTo: 930, duration: 0.12, volume: 0.16 },
      crash: { frequency: 110, slideTo: 60, duration: 0.28, volume: 0.22, type: "sawtooth" },
      win: { frequency: 440, slideTo: 880, duration: 0.24, volume: 0.18 },
      lose: { frequency: 300, slideTo: 120, duration: 0.24, volume: 0.14 }
    };

    this.playTone(cues[name] || cues.navigate);
  };

  Arcade.AudioManager = AudioManager;
}(window.OfflineArcade));
