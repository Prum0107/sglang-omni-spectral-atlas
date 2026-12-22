/**
 * Zero-dependency Web Audio API Generative Optical Ambient Soundscape + Tactile Optical Foley.
 *
 * When enabled via `♪`:
 * - Continuous serene museum ambient pad (warm low harmonic drone + slow breathing filter + rare glass sparkles)
 * - Bespoke, restrained tactile foley for every key UI & 3D interaction:
 *   band focus, contributor spectral chord, 3D formation morph, DISPERSE wavefront shutter,
 *   3D card flip, HD PNG camera shutter, random draw shimmer, modal & subtle precision switch clicks.
 */
window.OmniOpticalAudio = (() => {
  let ctx = null;
  let enabled = true;
  let ambientNodes = null;
  let shimmerTimer = null;
  let noiseBuf = null;
  let unlockBound = false;

  const SCALE = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    if (!noiseBuf) {
      // Reusable 0.5s soft white-noise buffer for subtle air/paper/shutter transients
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  function startAmbientBed() {
    if (ambientNodes) return;
    const ac = ensureContext();
    const now = ac.currentTime;

    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.042, now + 2.0);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(480, now);
    filter.Q.setValueAtTime(0.7, now);

    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.08, now);
    lfoGain.gain.setValueAtTime(210, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    filter.connect(master);
    master.connect(ac.destination);

    // Warm A-open-fifth optical drone (A2, E3, A3, E4)
    const freqs = [110.0, 164.81, 220.0, 329.63];
    const oscs = freqs.map((f, idx) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = idx === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(f * (1 + (idx - 1.5) * 0.0012), now);
      g.gain.setValueAtTime(idx === 0 ? 0.42 : 0.15 / (idx + 0.4), now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      return osc;
    });

    ambientNodes = { master, filter, lfo, oscs };

    // Occasional distant crystalline glass sparkle
    shimmerTimer = setInterval(() => {
      if (!enabled || !ctx) return;
      const note = SCALE[Math.floor(Math.random() * SCALE.length)] * 2;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(note, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.011, t + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 2.9);
    }, 3600);
  }

  function stopAmbientBed() {
    if (shimmerTimer) {
      clearInterval(shimmerTimer);
      shimmerTimer = null;
    }
    if (!ambientNodes || !ctx) return;
    const { master, lfo, oscs } = ambientNodes;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    setTimeout(() => {
      try {
        lfo.stop();
        oscs.forEach((o) => o.stop());
      } catch {}
    }, 650);
    ambientNodes = null;
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (enabled) {
      ensureContext();
      startAmbientBed();
    } else {
      stopAmbientBed();
    }
  }

  /**
   * Default-on initializer that respects browser autoplay policies:
   * tries to start immediately, and if suspended by the browser, smoothly unlocks
   * on the user's very first pointerdown or keydown anywhere outside the mute toggle.
   */
  function initDefaultOn() {
    enabled = true;
    try {
      const ac = ensureContext();
      if (ac.state === "running") {
        startAmbientBed();
        return;
      }
    } catch {}

    if (unlockBound) return;
    unlockBound = true;

    const unlock = (e) => {
      if (!enabled) {
        cleanup();
        return;
      }
      if (e.target && e.target.closest && e.target.closest("#btn-audio")) {
        cleanup();
        return;
      }
      const ac = ensureContext();
      ac.resume().then(() => {
        if (enabled) startAmbientBed();
      }).catch(() => {});
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      unlockBound = false;
    };

    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
  }

  function isEnabled() {
    return enabled;
  }

  /** Play a single pure crystalline ping helper */
  function tone(freq, startOffset, dur, peakGain, type = "sine", glideTo = null) {
    const ac = ensureContext();
    const t0 = ac.currentTime + startOffset;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) {
      osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur * 0.75);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peakGain, t0 + Math.min(0.025, dur * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Filtered soft air/mechanical transient helper */
  function filteredNoise(startOffset, dur, freqStart, freqEnd, peakGain, q = 2.2) {
    const ac = ensureContext();
    const t0 = ac.currentTime + startOffset;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(q, t0);
    bp.frequency.setValueAtTime(freqStart, t0);
    bp.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peakGain, t0 + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** Contributor spectral signature chord */
  function playSpecimenChord(person, bands) {
    if (!enabled || !person) return;
    const total = person.bandTouches.reduce((a, b) => a + b, 0) || 1;
    const weighted = bands
      .map((b, i) => ({ freq: b.freq, weight: person.bandTouches[i] / total }))
      .filter((x) => x.weight > 0.02)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);

    if (!weighted.length) return;
    weighted.forEach((item, idx) => {
      const freq = item.freq * (idx === 0 ? 1 : 2);
      const peak = (0.018 + item.weight * 0.028) / (idx * 0.35 + 1);
      tone(freq, idx * 0.032, 0.95, peak, idx === 0 ? "triangle" : "sine");
    });
  }

  /** Band isolate tuning-fork crystal chime (or warm reset bloom for All 8 Bands) */
  function playBandTick(freq) {
    if (!enabled) return;
    if (freq == null) {
      tone(220.0, 0, 0.5, 0.022, "triangle");
      tone(329.63, 0.035, 0.55, 0.018, "sine");
      return;
    }
    tone(freq * 2, 0, 0.36, 0.028, "sine");
    tone(freq * 3, 0.018, 0.22, 0.01, "sine");
  }

  /** 3D Formation morph: PRISM FAN / INTENSITY / 3D RING */
  function playFormationMorph(mode) {
    if (!enabled) return;
    if (mode === "ring") {
      filteredNoise(0, 0.42, 650, 2100, 0.018, 3.0);
      tone(220.0, 0, 0.85, 0.026, "triangle", 329.63);
      tone(440.0, 0.06, 0.9, 0.02, "sine", 659.25);
      tone(880.0, 0.14, 0.75, 0.011, "sine");
    } else if (mode === "intensity") {
      filteredNoise(0, 0.28, 1500, 900, 0.014, 2.8);
      tone(392.0, 0, 0.48, 0.022, "triangle", 440.0);
      tone(587.33, 0.05, 0.45, 0.015, "sine");
    } else {
      filteredNoise(0, 0.28, 1200, 620, 0.014, 2.6);
      tone(329.63, 0, 0.5, 0.022, "triangle", 220.0);
      tone(659.25, 0.04, 0.42, 0.013, "sine");
    }
  }

  /** DISPERSE optical wavefront replay start / stop */
  function playDisperse(starting) {
    if (!enabled) return;
    if (starting) {
      filteredNoise(0, 0.45, 420, 2600, 0.022, 2.5);
      [440.0, 523.25, 659.25, 880.0].forEach((f, idx) => {
        tone(f, idx * 0.055, 0.65, 0.02 - idx * 0.002, "sine");
      });
    } else {
      filteredNoise(0, 0.22, 1600, 480, 0.014, 2.4);
      tone(523.25, 0, 0.35, 0.018, "sine", 329.63);
    }
  }

  /** 3D Specimen Card Flip tactile paper-glass whoosh */
  function playCardFlip(toBack) {
    if (!enabled) return;
    filteredNoise(0, 0.14, toBack ? 900 : 1800, toBack ? 2200 : 800, 0.024, 2.2);
    tone(toBack ? 587.33 : 440.0, 0.02, 0.18, 0.018, "sine", toBack ? 659.25 : 392.0);
  }

  /** Random contributor draw sparkle */
  function playRandomDraw() {
    if (!enabled) return;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      tone(f, idx * 0.038, 0.22, 0.016, "sine");
    });
  }

  /** Precision optical camera double-click shutter for PNG export */
  function playShutterExport() {
    if (!enabled) return;
    filteredNoise(0, 0.045, 2400, 1200, 0.032, 1.8);
    filteredNoise(0.065, 0.055, 1900, 900, 0.024, 1.8);
    tone(880.0, 0.08, 0.45, 0.018, "sine");
    tone(1318.5, 0.12, 0.42, 0.012, "sine");
  }

  /** Crisp precision optical UI micro-click (toggles, modal, copy link, drawer, reset) */
  function playUiClick(variant = "tap") {
    if (!enabled) return;
    if (variant === "open") {
      filteredNoise(0, 0.12, 700, 1600, 0.015, 2.5);
      tone(440.0, 0, 0.22, 0.017, "sine", 587.33);
    } else if (variant === "close") {
      filteredNoise(0, 0.1, 1400, 600, 0.013, 2.5);
      tone(493.88, 0, 0.18, 0.015, "sine", 392.0);
    } else if (variant === "confirm") {
      tone(659.25, 0, 0.14, 0.018, "sine");
      tone(880.0, 0.05, 0.24, 0.018, "sine");
    } else {
      // Subtle Leica-like glass micro-tap
      filteredNoise(0, 0.03, 2600, 1400, 0.018, 3.0);
      tone(740.0, 0, 0.075, 0.014, "sine");
    }
  }

  return {
    initDefaultOn,
    setEnabled,
    isEnabled,
    playSpecimenChord,
    playBandTick,
    playFormationMorph,
    playDisperse,
    playCardFlip,
    playRandomDraw,
    playShutterExport,
    playUiClick,
  };
})();
