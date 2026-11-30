const STORAGE_KEY = 'boongood_audio_prefs_v1';

/* global __HAS_CUSTOM_BGM_MP3__ */
const HAS_CUSTOM_MP3 =
  typeof __HAS_CUSTOM_BGM_MP3__ !== 'undefined' ? Boolean(__HAS_CUSTOM_BGM_MP3__) : false;

// Cozy Central Perk coffeehouse acoustic progression: Cmaj7 -> Am7 -> Fmaj7 -> G6 (warm low-pass)
const LOFI_CHORDS = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
];

/**
 * Dual-Channel Audio Manager (BGM + Procedural SFX — 0 AI tokens, iOS/iPadOS Safari Autoplay safe).
 *
 * - Channel 1 (BGM): Smooth looping playback of `public/audio/bgm/central_perk.mp3` when present,
 *   automatically falling back to a cozy Web Audio acoustic-lofi café guitar progression with 0 HTTP 404s.
 * - Channel 2 (SFX): Lightweight synthesized wooden pops, zone signature sounds, distance-attenuated
 *   footsteps (followed character / mid_joiner only), and warm approval/Drive-save chimes.
 * - Milestone 6 Ready: Exposes `speakCharacterLine(agentId, text)` placeholder hook for future TTS.
 */
export class AudioManager {
  constructor() {
    const saved = this._loadPrefs();
    this.bgmEnabled = saved.bgmEnabled;
    this.sfxEnabled = saved.sfxEnabled;
    this.bgmVolume = saved.bgmVolume;
    this.sfxVolume = saved.sfxVolume;

    this.ctx = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.unlocked = false;
    this.unlockedAtMs = 0;

    // BGM state (MP3 element or acoustic lofi Web Audio scheduler)
    this._audioEl = null;
    this._mediaSource = null;
    this._usingCustomMp3 = false;
    this._synthTimer = null;
    this._synthStep = 0;
    this._bgmPlaying = false;
    this._listeners = new Set();

    // Global iOS/iPadOS Safari autoplay unlock on first touch/pointer/key gesture
    this._unlockHandler = () => {
      this.unlockFromUserGesture();
    };
    window.addEventListener('pointerdown', this._unlockHandler, { passive: true });
    window.addEventListener('touchstart', this._unlockHandler, { passive: true });
    window.addEventListener('keydown', this._unlockHandler, { passive: true });
  }

  _loadPrefs() {
    const defaults = {
      bgmEnabled: true,
      sfxEnabled: true,
      bgmVolume: 0.42,
      sfxVolume: 0.58,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : defaults.bgmEnabled,
        sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : defaults.sfxEnabled,
        bgmVolume:
          typeof parsed.bgmVolume === 'number'
            ? Math.max(0, Math.min(1, parsed.bgmVolume))
            : defaults.bgmVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? Math.max(0, Math.min(1, parsed.sfxVolume))
            : defaults.sfxVolume,
      };
    } catch {
      return defaults;
    }
  }

  _savePrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          bgmEnabled: this.bgmEnabled,
          sfxEnabled: this.sfxEnabled,
          bgmVolume: this.bgmVolume,
          sfxVolume: this.sfxVolume,
        })
      );
    } catch {
      // Ignore private browsing quota errors
    }
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    const state = this.getState();
    for (const fn of this._listeners) {
      fn(state);
    }
  }

  getState() {
    return {
      unlocked: this.unlocked,
      bgmEnabled: this.bgmEnabled,
      sfxEnabled: this.sfxEnabled,
      bgmVolume: this.bgmVolume,
      sfxVolume: this.sfxVolume,
      bgmSource: this._usingCustomMp3 ? 'mp3' : 'lofi_synth',
    };
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.0001;
    this.bgmGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0.0001;
    this.sfxGain.connect(this.ctx.destination);

    return this.ctx;
  }

  /**
   * Unlocks Web Audio on Safari iOS/iPadOS and modern browsers right on the first user touch/click.
   */
  unlockFromUserGesture() {
    const ctx = this._ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.unlockedAtMs = performance.now();
      window.removeEventListener('pointerdown', this._unlockHandler);
      window.removeEventListener('touchstart', this._unlockHandler);
      window.removeEventListener('keydown', this._unlockHandler);

      if (this.bgmEnabled) {
        this._startBgm();
      }
      window.setTimeout(() => this._emit(), 0);
    }
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    this._savePrefs();
    this.unlockFromUserGesture();

    if (this.bgmEnabled) {
      this._startBgm();
    } else {
      this._stopBgm(true);
    }
    this._emit();
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    this._savePrefs();
    this.unlockFromUserGesture();

    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0.0001, now, 0.04);
    }
    if (this.sfxEnabled) {
      this.playUiClick();
    }
    this._emit();
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this._savePrefs();
    if (this.ctx && this.bgmGain && this.bgmEnabled && this._bgmPlaying) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(Math.max(0.0001, this.bgmVolume * 0.55), now, 0.08);
    }
    this._emit();
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this._savePrefs();
    if (this.ctx && this.sfxGain && this.sfxEnabled) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(Math.max(0.0001, this.sfxVolume), now, 0.04);
    }
    this._emit();
  }

  _startBgm() {
    const ctx = this._ensureContext();
    if (!ctx || this._bgmPlaying) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    this._bgmPlaying = true;
    const now = ctx.currentTime;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(0.0001, now);
    this.bgmGain.gain.linearRampToValueAtTime(Math.max(0.001, this.bgmVolume * 0.55), now + 1.25);

    if (HAS_CUSTOM_MP3) {
      this._startCustomMp3Bgm();
    } else {
      this._startAcousticLofiSynth();
    }
  }

  _startCustomMp3Bgm() {
    if (!this._audioEl) {
      const audio = new Audio('./audio/bgm/central_perk.mp3');
      audio.loop = true;
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      audio.addEventListener('error', () => {
        // Fallback seamlessly to acoustic lofi synth if MP3 fails to decode
        this._usingCustomMp3 = false;
        if (this._bgmPlaying && this.bgmEnabled) {
          this._startAcousticLofiSynth();
          this._emit();
        }
      });
      this._audioEl = audio;
      try {
        this._mediaSource = this.ctx.createMediaElementSource(audio);
        this._mediaSource.connect(this.bgmGain);
      } catch {
        this._audioEl.volume = this.bgmVolume * 0.55;
      }
    }

    this._usingCustomMp3 = true;
    this._audioEl.play().catch(() => {
      this._usingCustomMp3 = false;
      this._startAcousticLofiSynth();
    });
  }

  /**
   * Warm procedural Central Perk acoustic-lofi chord & plucked guitar arpeggio loop (0 bytes).
   */
  _startAcousticLofiSynth() {
    this._usingCustomMp3 = false;
    if (this._synthTimer) return;

    const triggerBar = () => {
      if (!this._bgmPlaying || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const chord = LOFI_CHORDS[this._synthStep % LOFI_CHORDS.length];
      this._synthStep += 1;

      const now = this.ctx.currentTime;

      // Soft warm Rhodes/acoustic low-pass filter
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, now);
      filter.Q.setValueAtTime(0.8, now);
      filter.connect(this.bgmGain);

      // Gentle strummed acoustic guitar chord (staggered 4 notes)
      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.075);

        const t0 = now + idx * 0.075;
        noteGain.gain.setValueAtTime(0.0001, t0);
        noteGain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.085, t0 + 0.035);
        noteGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 2.75);

        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(t0);
        osc.stop(t0 + 2.85);
      });

      // Soft fingerpicked coffeehouse melody note on beat 2 & beat 3.5
      const melodyPattern = [chord[2] * 2, chord[3] * 2, chord[1] * 2];
      [0.85, 1.75, 2.45].forEach((offset, mIdx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const freq = melodyPattern[(this._synthStep + mIdx) % melodyPattern.length] * 0.5;
        osc.frequency.setValueAtTime(freq, now + offset);

        const t0 = now + offset;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.06, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.95);

        osc.connect(g);
        g.connect(filter);
        osc.start(t0);
        osc.stop(t0 + 1.0);
      });
    };

    triggerBar();
    this._synthTimer = window.setInterval(triggerBar, 3150);
  }

  _stopBgm(fadeOut = true) {
    if (!this._bgmPlaying) return;
    this._bgmPlaying = false;

    if (this._synthTimer) {
      window.clearInterval(this._synthTimer);
      this._synthTimer = null;
    }

    if (this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      if (fadeOut) {
        this.bgmGain.gain.setTargetAtTime(0.0001, now, 0.12);
      } else {
        this.bgmGain.gain.setValueAtTime(0.0001, now);
      }
    }

    if (this._audioEl) {
      window.setTimeout(() => {
        if (!this._bgmPlaying && this._audioEl) {
          this._audioEl.pause();
        }
      }, fadeOut ? 380 : 0);
    }
  }

  _canPlaySfx() {
    return this.unlocked && this.sfxEnabled && this.ctx && this.ctx.state === 'running';
  }

  // ---------------------------------------------------------------------------
  // Channel 2 — Procedural Web Audio SFX (0 bytes downloaded)
  // ---------------------------------------------------------------------------

  playUiClick() {
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.04);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /**
   * Soft wooden marimba-like pop when a 2D speech bubble appears.
   */
  playBubblePop() {
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(370, now);
    osc.frequency.exponentialRampToValueAtTime(610, now + 0.055);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /**
   * Distinct tactile sound effect per 3D office zone prop.
   */
  playZoneSfx(zoneId) {
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;

    if (zoneId === 'purple_door') {
      // Classic wooden double knock-knock!
      [0, 0.14].forEach((offset) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(175, now + offset);
        osc.frequency.exponentialRampToValueAtTime(82, now + offset + 0.07);
        g.gain.setValueAtTime(0.24, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.095);
      });
      return;
    }

    if (zoneId === 'monica_secret_closet') {
      // Metallic padlock rattle-clink!
      [0, 0.07, 0.15].forEach((offset, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(980 + i * 190, now + offset);
        g.gain.setValueAtTime(0.055, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.06);
      });
      return;
    }

    if (zoneId === 'foosball_table') {
      // Woody foosball click-clack rod spin
      [0, 0.08, 0.17].forEach((offset, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420 + i * 130, now + offset);
        osc.frequency.exponentialRampToValueAtTime(210, now + offset + 0.045);
        g.gain.setValueAtTime(0.15, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.06);
      });
      return;
    }

    if (zoneId === 'coffee_counter' || zoneId === 'orange_sofa') {
      // Delicate porcelain mug clink + warm brief espresso hiss
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1680, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.11);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);

      if (zoneId === 'coffee_counter') {
        const bufSize = Math.floor(this.ctx.sampleRate * 0.22);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i += 1) data[i] = (Math.random() * 2 - 1) * 0.4;
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600, now + 0.05);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now + 0.05);
        ng.gain.linearRampToValueAtTime(0.06, now + 0.1);
        ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        noise.start(now + 0.05);
      }
      return;
    }

    if (zoneId === 'chick_duck_corner') {
      // Playful tiny chick peep + soft duck quack!
      const peep = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      peep.type = 'sine';
      peep.frequency.setValueAtTime(1150, now);
      peep.frequency.exponentialRampToValueAtTime(1620, now + 0.07);
      pg.gain.setValueAtTime(0.09, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      peep.connect(pg);
      pg.connect(this.sfxGain);
      peep.start(now);
      peep.stop(now + 0.09);

      const quack = this.ctx.createOscillator();
      const qf = this.ctx.createBiquadFilter();
      const qg = this.ctx.createGain();
      quack.type = 'sawtooth';
      quack.frequency.setValueAtTime(340, now + 0.14);
      quack.frequency.exponentialRampToValueAtTime(235, now + 0.27);
      qf.type = 'bandpass';
      qf.frequency.setValueAtTime(860, now + 0.14);
      qf.Q.setValueAtTime(3.0, now + 0.14);
      qg.gain.setValueAtTime(0.11, now + 0.14);
      qg.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
      quack.connect(qf);
      qf.connect(qg);
      qg.connect(this.sfxGain);
      quack.start(now + 0.14);
      quack.stop(now + 0.3);
      return;
    }

    if (zoneId === 'desk_phoebe') {
      // Warm acoustic guitar open chord strum!
      [293.66, 369.99, 440.0, 587.33].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const t0 = now + idx * 0.038;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.09, t0);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.48);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t0);
        osc.stop(t0 + 0.5);
      });
      return;
    }

    // Default cozy wooden desk tap
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.055);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /**
   * Whisper-soft oak floor footstep attenuated by distance to camera.
   * Only fired for the followed/selected character or an incoming mid_joiner so 6 walkers never create noise.
   */
  playFootstep(distanceToCamera = 8) {
    if (!this._canPlaySfx()) return;
    const attenuation = Math.max(0.06, Math.min(1, 1 / (1 + Math.max(0, distanceToCamera - 3) * 0.26)));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 + Math.random() * 22, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.042);
    g.gain.setValueAtTime(0.055 * attenuation, now);
    g.gain.exponentialRampToValueAtTime(0.0006, now + 0.048);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Warm harmonic notification chime for WAITING_APPROVAL or Google Drive Save success.
   */
  playNotificationTing(kind = 'approval') {
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;
    const notes = kind === 'saved' ? [523.25, 659.25, 783.99] : [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.13, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.52);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.56);
    });
  }

  /**
   * Milestone 6 Voice / Text-to-Speech (TTS) Placeholder Hook.
   * Currently a clean 0-token no-op. In Milestone 6, connect ElevenLabs / Gemini TTS / Web Speech here
   * without changing LivingWorldEngine or ChatDrawer call sites.
   *
   * @param {string} _agentId - 'rachel' | 'monica' | 'chandler' | 'ross' | 'joey' | 'phoebe'
   * @param {string} _text - Dialogue line to synthesize
   */
  speakCharacterLine(_agentId, _text) {
    // Reserved for Milestone 6 TTS integration (intentionally silent in Milestone 4).
  }
}
