(function () {
  'use strict';

  // =========================================================================
  // Constants & Connected Ship Graph
  // =========================================================================
  var MIN_FREQ = 10.0;
  var MAX_FREQ = 90.0;
  var INITIAL_FREQ = 21.4;
  var TARGET_FREQ = 47.4;
  var LOCK_TOLERANCE = 0.6;
  var MAX_DISTANCE = 30.0;

  var SHIP_GRAPH = {
    bridge: ['corridor'],
    corridor: ['bridge', 'quarters', 'engine', 'flooded'],
    quarters: ['corridor'],
    engine: ['corridor'],
    flooded: ['corridor']
  };

  var TRANSMISSION_LINES = [
    '"...IF ANYONE IS RECEIVING THIS..."',
    '"WE DID NOT LOSE CONTACT WITH THE SURFACE."',
    '"THE SURFACE STOPPED ANSWERING US."',
    '"...IT IS LISTENING NOW..."'
  ];

  var FRAGMENTS_FAR = [
    '░░░ ▒▒▒ ▓▓▓ ·· ░░░░░░░░░ ·· ▒▒▒',
    '▓▓ ·· ░░░░ ▒▒▒▒▒▒ ░░░ ▓▓▓ ·· ░░░░░',
    '▒▒▒ ░░░░░░ ·· ▓▓▓▓▓▓▓ ░░░ ▒▒▒ ··',
    '··· ░░░░ ▒▒▒ ▓▓ ·· ░░░░░ ▒▒▒'
  ];

  var FRAGMENTS_WEAK = [
    '"...IF ANYONE ██ █████████ THIS..."',
    '"WE ███ NOT LOSE ███████ WITH ███ SURFACE."',
    '"THE SURFACE ███████ █████████ US."',
    '"...IT IS █████████ NOW..."'
  ];

  var FRAGMENTS_NEAR = [
    '"...IF ANYONE IS RECEIVING ████..."',
    '"WE DID NOT LOSE CONTACT WITH ███ SURFACE."',
    '"THE SURFACE STOPPED ANSWERING ██."',
    '"...IT IS LISTENING ███..."'
  ];

  var THREAT_LABELS = [
    'Threat 0: Quiet',
    'Threat 1: Something Moved',
    'Threat 2: Contact',
    'Threat 3: Approach',
    'Threat 4: Breach'
  ];

  // Connected Ship Rooms
  var ROOMS = {
    bridge: {
      name: 'Deck 01 — The Bridge',
      bg: '/assets/ship-bridge.jpg',
      desc: 'Rain lashes the cracked bridge glass. A dead navigation console faces an emergency radio still drawing faint battery power.',
      exits: [
        { to: 'corridor', label: 'Main Corridor →' }
      ],
      actions: [
        { id: 'radio', label: 'Tune Receiver [E]', primary: true },
        { id: 'bridge-log', label: 'Examine Bridge Log' },
        { id: 'window', label: 'Check Port Window' },
        { id: 'escape', label: 'Launch Escape Skiff', requiresEscape: true }
      ]
    },
    corridor: {
      name: 'Deck 02 — Main Corridor',
      bg: '/assets/ship-corridor.jpg',
      desc: 'Water drips from rusted overhead pipes onto flooded steel grating. Long shadows stretch toward the aft bulkheads.',
      exits: [
        { to: 'bridge', label: '← The Bridge' },
        { to: 'quarters', label: 'Crew Quarters →' },
        { to: 'engine', label: 'Engine Room →' },
        { to: 'flooded', label: 'Flooded Lower Deck ↓' }
      ],
      actions: [
        { id: 'corridor-notice', label: 'Examine Bulkhead Notice [E]', primary: true },
        { id: 'seal-bulkhead', label: 'Seal Aft Bulkhead' },
        { id: 'hide', label: 'Hide in Shadows' }
      ]
    },
    quarters: {
      name: 'Deck 02 — Crew Quarters',
      bg: '/assets/ship-quarters.jpg',
      desc: 'Damp bunks and overturned lockers. Someone left in a hurry—personal logs remain scattered on the deck.',
      exits: [
        { to: 'corridor', label: '← Main Corridor' }
      ],
      actions: [
        { id: 'locker', label: 'Examine Crew Log [E]', primary: true },
        { id: 'bunks', label: 'Inspect Bunk Shadows' },
        { id: 'hide', label: 'Hide Behind Bunks' }
      ]
    },
    engine: {
      name: 'Deck 03 — Engine Room',
      bg: '/assets/ship-corridor.jpg',
      isEngine: true,
      desc: 'Heavy industrial turbines sit silent in crimson emergency light. Auxiliary breakers line the starboard bulkhead.',
      exits: [
        { to: 'corridor', label: '← Main Corridor' }
      ],
      actions: [
        { id: 'power', label: 'Restore Auxiliary Power [E]', primary: true },
        { id: 'engine-note', label: 'Examine Engineer Clipboard' }
      ]
    },
    flooded: {
      name: 'Deck 04 — Flooded Lower Deck',
      bg: '/assets/ship-flooded.jpg',
      desc: 'Dark, freezing seawater laps against the lower bulkhead. Beneath the surface, ripples spread near the relay hatch.',
      exits: [
        { to: 'corridor', label: '← Main Corridor' }
      ],
      actions: [
        { id: 'hatch', label: 'Access Relay Hatch [E]', primary: true }
      ]
    }
  };

  // =========================================================================
  // Game State
  // =========================================================================
  var state = {
    started: false,
    room: 'bridge',
    flashlight: true,
    hiding: false,
    bulkheadSealed: false,
    audioOn: false,
    threat: 0,
    powerRestored: false,
    escapeRecovered: false,
    escaped: false,
    cluesFound: {},
    freq: INITIAL_FREQ,
    locked: false,
    wrongTuneCount: 0,
    drifter: {
      room: 'flooded',
      stepsMoved: 0
    },
    watcherActive: false
  };

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wavePhase = 0;
  var waveRaf = null;

  // =========================================================================
  // DOM References
  // =========================================================================
  var viewport = document.getElementById('game-viewport');
  var sceneBg = document.getElementById('scene-bg');
  var emergencyWash = document.getElementById('emergency-wash');
  var creatureRig = document.getElementById('creature-rig');
  var creatureShadow = document.getElementById('creature-shadow');
  var doorframeOccluder = document.getElementById('doorframe-occluder');
  var flashlightLayer = document.getElementById('flashlight-layer');
  var missingPathEl = document.getElementById('missing-path');
  var pointerX = 50;
  var pointerY = 48;
  var creatureLeftPct = 50;
  var creaturePose = 'center';
  var sightingTimer = null;
  var encounterCooldown = 0;

  var hudRoomName = document.getElementById('hud-room-name');
  var diegeticObjective = document.getElementById('diegetic-objective');
  var threatIndicator = document.getElementById('threat-indicator');
  var flashlightBtn = document.getElementById('flashlight-btn');
  var audioToggle = document.getElementById('audio-toggle');
  var pauseBtn = document.getElementById('pause-btn');

  var entryScreen = document.getElementById('entry-screen');
  var boardBtn = document.getElementById('board-btn');
  var gameHud = document.getElementById('game-hud');
  var narrativeText = document.getElementById('narrative-text');
  var controlsHint = document.getElementById('controls-hint');
  var roomActionsEl = document.getElementById('room-actions');
  var roomExitsEl = document.getElementById('room-exits');

  var radioModal = document.getElementById('radio-modal');
  var radioConsole = document.getElementById('radio-console');
  var radioStatus = document.getElementById('radio-status');
  var freqReadout = document.getElementById('freq-readout');
  var strengthReadout = document.getElementById('strength-readout');
  var strengthFill = document.getElementById('strength-fill');
  var freqSlider = document.getElementById('freq-slider');
  var waveformPath = document.getElementById('waveform-path');
  var transmissionList = document.getElementById('transmission-lines');
  var secondarySignal = document.getElementById('secondary-signal');
  var decodeBtn = document.getElementById('decode-btn');
  var retryBtn = document.getElementById('retry-btn');
  var closeRadioBtn = document.getElementById('close-radio-btn');

  var noteModal = document.getElementById('note-modal');
  var noteTitle = document.getElementById('note-title');
  var noteBody = document.getElementById('note-body');
  var noteActions = document.getElementById('note-actions');
  var roomTransition = document.getElementById('room-transition');
  var transitionLabel = document.getElementById('transition-label');
  var endingScreen = document.getElementById('ending-screen');
  var endingStats = document.getElementById('ending-stats');
  var restartBtn = document.getElementById('restart-btn');
  var transitionTimer = null;
  var breachTimer = null;

  if (missingPathEl) {
    missingPathEl.textContent = window.location.pathname || '/unknown';
  }

  // =========================================================================
  // Diegetic Objective Tracker (Clue-Driven, Non-Arcade)
  // =========================================================================
  function getCurrentObjectiveText() {
    if (state.escaped) return 'Manifest: Escape completed — returning to surface.';
    if (state.escapeRecovered) return 'Manifest: Return to The Bridge (Deck 01) and launch the escape skiff.';
    if (state.powerRestored && state.locked) return 'Manifest: Signal locked. Reach the Flooded Lower Deck (Deck 04) relay hatch.';
    if (state.powerRestored && !state.locked) return 'Manifest: Power online. Return to The Bridge and lock receiver to 47.40 Hz.';
    if (Object.keys(state.cluesFound).length >= 1) return 'Manifest: Restore auxiliary power in the Engine Room (Deck 03).';
    return 'Manifest: Search The Bridge and Crew Quarters for what happened to the crew.';
  }

  function updateObjectiveUI() {
    if (!diegeticObjective) return;
    if (!state.started) {
      diegeticObjective.hidden = true;
      return;
    }
    diegeticObjective.hidden = false;
    diegeticObjective.textContent = getCurrentObjectiveText();
  }

  // =========================================================================
  // Web Audio API — Layered Ambient Engine (Strictly OFF by default)
  // =========================================================================
  var audioCtx = null;
  var masterGain = null;
  var masterVolume = 0.7;

  // Ambient layer nodes (per-room soundscape)
  var ambientLayers = [];
  var ambientNoiseSource = null;
  var ambientNoiseGain = null;

  // Threat-reactive & room micro-event scheduled cue timers
  var threatAudioTimers = [];
  var roomAudioTimers = [];

  // Creature audio state
  var creatureAudioRevealed = false;

  // Room ambient presets: each room gets layered oscillators + filtered noise
  var ROOM_AMBIENCE = {
    bridge: {
      drone: { freq: 47.4, type: 'sine', vol: 0.025 },
      sub: { freq: 23.7, type: 'sine', vol: 0.018 },
      texture: { freq: 800, Q: 0.6, vol: 0.008, type: 'lowpass' },
      desc: 'Deep hull resonance, distant rumble'
    },
    corridor: {
      drone: { freq: 42.0, type: 'sine', vol: 0.022 },
      sub: { freq: 28.0, type: 'triangle', vol: 0.014 },
      texture: { freq: 600, Q: 1.2, vol: 0.010, type: 'bandpass' },
      desc: 'Metallic drone, pipe resonance'
    },
    quarters: {
      drone: { freq: 38.0, type: 'sine', vol: 0.020 },
      sub: { freq: 19.0, type: 'sine', vol: 0.016 },
      texture: { freq: 400, Q: 0.8, vol: 0.006, type: 'lowpass' },
      desc: 'Low unsettling tone, muffled hum'
    },
    engine: {
      drone: { freq: 58.0, type: 'sawtooth', vol: 0.018 },
      sub: { freq: 29.0, type: 'square', vol: 0.010 },
      texture: { freq: 1200, Q: 2.0, vol: 0.012, type: 'bandpass' },
      desc: 'Machinery rumble, electrical hum'
    },
    flooded: {
      drone: { freq: 34.0, type: 'sine', vol: 0.024 },
      sub: { freq: 17.0, type: 'sine', vol: 0.020 },
      texture: { freq: 300, Q: 0.4, vol: 0.014, type: 'lowpass' },
      desc: 'Underwater rumble, deep pressure'
    }
  };

  function ensureAudio() {
    if (!state.audioOn) return null;
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = masterVolume;
      masterGain.connect(audioCtx.destination);

      // Create persistent noise source for texture layers
      var bufferSize = audioCtx.sampleRate * 2;
      var noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      var output = noiseBuffer.getChannelData(0);
      for (var i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      ambientNoiseSource = audioCtx.createBufferSource();
      ambientNoiseSource.buffer = noiseBuffer;
      ambientNoiseSource.loop = true;
      ambientNoiseGain = audioCtx.createGain();
      ambientNoiseGain.gain.value = 0;
      ambientNoiseSource.connect(ambientNoiseGain);
      ambientNoiseGain.connect(masterGain);
      ambientNoiseSource.start();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function teardownAmbientLayers() {
    for (var i = 0; i < ambientLayers.length; i++) {
      var layer = ambientLayers[i];
      if (layer.osc && typeof layer.osc.stop === 'function') {
        try { layer.osc.stop(); } catch (e) { /* already stopped */ }
      }
      if (layer.osc && typeof layer.osc.disconnect === 'function') {
        try { layer.osc.disconnect(); } catch (e) { /* ok */ }
      }
      if (layer.filter && typeof layer.filter.disconnect === 'function') {
        try { layer.filter.disconnect(); } catch (e) { /* ok */ }
      }
      if (layer.gain && typeof layer.gain.disconnect === 'function') {
        try { layer.gain.disconnect(); } catch (e) { /* ok */ }
      }
    }
    ambientLayers = [];
  }

  function clearRoomAudio() {
    for (var i = 0; i < roomAudioTimers.length; i++) {
      window.clearTimeout(roomAudioTimers[i]);
    }
    roomAudioTimers = [];
  }

  function scheduleRoomEvents(roomId) {
    clearRoomAudio();
    if (!state.audioOn || !audioCtx) return;

    var cueMap = {
      bridge: 'hull-creak',
      corridor: 'hull-creak',
      quarters: 'distant-knock',
      engine: 'elec-crackle',
      flooded: 'water-drip'
    };
    var cue = cueMap[roomId];
    if (!cue) return;

    (function nextEvent() {
      var delay = 9000 + Math.random() * 9000;
      var t = window.setTimeout(function () {
        if (state.audioOn && state.started && !state.escaped && state.room === roomId) {
          playEnvironmentalCue(cue);
          nextEvent();
        }
      }, delay);
      roomAudioTimers.push(t);
    })();
  }

  function buildAmbientLayers(roomId) {
    if (!audioCtx || !masterGain) return;
    teardownAmbientLayers();

    var preset = ROOM_AMBIENCE[roomId];
    if (!preset) return;
    var now = audioCtx.currentTime;

    // Layer 1: Primary drone oscillator
    var droneOsc = audioCtx.createOscillator();
    var droneGain = audioCtx.createGain();
    droneOsc.type = preset.drone.type;
    droneOsc.frequency.value = preset.drone.freq;
    droneGain.gain.setValueAtTime(0, now);
    droneGain.gain.linearRampToValueAtTime(preset.drone.vol, now + 1.2);
    droneOsc.connect(droneGain);
    droneGain.connect(masterGain);
    droneOsc.start(now);
    ambientLayers.push({ osc: droneOsc, gain: droneGain, role: 'drone' });

    // Layer 2: Sub-harmonic undertone
    var subOsc = audioCtx.createOscillator();
    var subGain = audioCtx.createGain();
    subOsc.type = preset.sub.type;
    subOsc.frequency.value = preset.sub.freq;
    subGain.gain.setValueAtTime(0, now);
    subGain.gain.linearRampToValueAtTime(preset.sub.vol, now + 1.8);
    subOsc.connect(subGain);
    subGain.connect(masterGain);
    subOsc.start(now);
    ambientLayers.push({ osc: subOsc, gain: subGain, role: 'sub' });

    // Layer 3: Filtered noise texture
    var noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = preset.texture.type;
    noiseFilter.frequency.value = preset.texture.freq;
    noiseFilter.Q.value = preset.texture.Q;
    var texGain = audioCtx.createGain();
    texGain.gain.setValueAtTime(0, now);
    texGain.gain.linearRampToValueAtTime(preset.texture.vol, now + 2.0);

    // Reconnect noise through this filter path
    var noiseSplit = audioCtx.createGain();
    noiseSplit.gain.value = 1.0;
    ambientNoiseSource.connect(noiseSplit);
    noiseSplit.connect(noiseFilter);
    noiseFilter.connect(texGain);
    texGain.connect(masterGain);
    ambientLayers.push({ osc: noiseSplit, gain: texGain, role: 'texture', filter: noiseFilter });

    // Engine room power-up: louder when power restored
    if (roomId === 'engine' && state.powerRestored) {
      for (var j = 0; j < ambientLayers.length; j++) {
        var layer = ambientLayers[j];
        var current = layer.gain.gain.value || 0.01;
        layer.gain.gain.linearRampToValueAtTime(current * 1.6, now + 0.5);
      }
    }

    // Flooded room: add slow LFO modulation for underwater pressure feeling
    if (roomId === 'flooded') {
      var lfo = audioCtx.createOscillator();
      var lfoGain = audioCtx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.15;
      lfoGain.gain.value = 4;
      lfo.connect(lfoGain);
      lfoGain.connect(ambientLayers[0].osc.frequency);
      lfo.start(now);
      ambientLayers.push({ osc: lfo, gain: lfoGain, role: 'lfo' });
    }
  }

  function updateRoomAmbience() {
    if (!state.audioOn || !audioCtx) return;
    buildAmbientLayers(state.room);
    scheduleRoomEvents(state.room);
  }

  // =========================================================================
  // Threat-Reactive Audio Scheduling
  // =========================================================================
  function clearThreatAudio() {
    for (var i = 0; i < threatAudioTimers.length; i++) {
      window.clearTimeout(threatAudioTimers[i]);
    }
    threatAudioTimers = [];
  }

  function scheduleThreatAudio(level) {
    clearThreatAudio();
    if (!state.audioOn || !audioCtx) return;

    if (level === 1) {
      // Occasional distant metallic knock (every 8-15s)
      (function schedKnock() {
        var delay = 8000 + Math.random() * 7000;
        var t = window.setTimeout(function () {
          if (state.audioOn && state.threat >= 1) {
            playEnvironmentalCue('distant-knock');
            schedKnock();
          }
        }, delay);
        threatAudioTimers.push(t);
      })();
    } else if (level === 2) {
      // Heavier movement sounds (every 5-10s)
      (function schedStep() {
        var delay = 5000 + Math.random() * 5000;
        var t = window.setTimeout(function () {
          if (state.audioOn && state.threat >= 2) {
            playEnvironmentalCue('heavy-step');
            schedStep();
          }
        }, delay);
        threatAudioTimers.push(t);
      })();
    } else if (level === 3) {
      // Close breathing + irregular steps (every 3-6s)
      (function schedClose() {
        var delay = 3000 + Math.random() * 3000;
        var t = window.setTimeout(function () {
          if (state.audioOn && state.threat >= 3) {
            playEnvironmentalCue(Math.random() > 0.5 ? 'close-breath' : 'irregular-step');
            schedClose();
          }
        }, delay);
        threatAudioTimers.push(t);
      })();
    } else if (level === 4) {
      // Brief silence before breach (cut ambient momentarily)
      if (masterGain) {
        var now = audioCtx.currentTime;
        masterGain.gain.setValueAtTime(masterVolume, now);
        masterGain.gain.linearRampToValueAtTime(0.02, now + 0.3);
        var t = window.setTimeout(function () {
          if (masterGain && audioCtx) {
            masterGain.gain.linearRampToValueAtTime(masterVolume, audioCtx.currentTime + 0.8);
          }
        }, 1200);
        threatAudioTimers.push(t);
      }
    }
  }

  function playEnvironmentalCue(type) {
    if (!state.audioOn) return;
    var ctx = ensureAudio();
    if (!ctx || !masterGain) return;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var now = ctx.currentTime;

    if (type === 'distant-knock') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'heavy-step') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(68, now);
      osc.frequency.exponentialRampToValueAtTime(22, now + 0.28);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'close-breath') {
      // Filtered noise burst for breathing texture
      var noiseLen = 0.8;
      var bufSz = Math.ceil(ctx.sampleRate * noiseLen);
      var buf = ctx.createBuffer(1, bufSz, ctx.sampleRate);
      var ch = buf.getChannelData(0);
      for (var i = 0; i < bufSz; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSz) * Math.PI);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 1.5;
      var breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.05, now);
      breathGain.gain.exponentialRampToValueAtTime(0.001, now + noiseLen);
      src.connect(bp);
      bp.connect(breathGain);
      breathGain.connect(masterGain);
      src.start(now);
      return;
    } else if (type === 'irregular-step') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(85, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.15);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.22);
      // Double tap with slight delay
      var osc2 = ctx.createOscillator();
      var gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(72, now + 0.25);
      osc2.frequency.exponentialRampToValueAtTime(26, now + 0.40);
      gain2.gain.setValueAtTime(0, now);
      gain2.gain.setValueAtTime(0.045, now + 0.25);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc2.connect(gain2);
      gain2.connect(masterGain);
      osc2.start(now);
      osc2.stop(now + 0.48);
    } else if (type === 'creature-reveal') {
      // Dissonant chord when creature revealed by flashlight
      var freqs = [110, 139, 165];
      for (var f = 0; f < freqs.length; f++) {
        var ro = ctx.createOscillator();
        var rg = ctx.createGain();
        ro.type = 'sine';
        ro.frequency.value = freqs[f];
        rg.gain.setValueAtTime(0.03, now);
        rg.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        ro.connect(rg);
        rg.connect(masterGain);
        ro.start(now);
        ro.stop(now + 1.3);
      }
      return;
    } else if (type === 'creature-retreat') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(90, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.6);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.7);
    } else if (type === 'bulkhead-slam') {
      // Heavy metallic slam
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.35);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'hide-muffle') {
      // Muffle ambient — duck masterGain briefly
      if (masterGain) {
        masterGain.gain.setValueAtTime(masterVolume, now);
        masterGain.gain.linearRampToValueAtTime(masterVolume * 0.3, now + 0.4);
      }
      return;
    } else if (type === 'unhide-restore') {
      if (masterGain) {
        masterGain.gain.linearRampToValueAtTime(masterVolume, now + 0.6);
      }
      return;
    } else if (type === 'radio-static') {
      // Static noise texture for radio tuning
      var staticLen = 0.3;
      var sBuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * staticLen), ctx.sampleRate);
      var sCh = sBuf.getChannelData(0);
      for (var si = 0; si < sCh.length; si++) {
        sCh[si] = (Math.random() * 2 - 1) * 0.6;
      }
      var sSrc = ctx.createBufferSource();
      sSrc.buffer = sBuf;
      var sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.03, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + staticLen);
      sSrc.connect(sGain);
      sGain.connect(masterGain);
      sSrc.start(now);
      return;
    } else if (type === 'hatch-clank') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.2);
      gain.gain.setValueAtTime(0.10, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'hull-creak') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.linearRampToValueAtTime(62, now + 0.7);
      var creakFilter = ctx.createBiquadFilter();
      creakFilter.type = 'bandpass';
      creakFilter.frequency.value = 180;
      creakFilter.Q.value = 3.0;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.025, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(creakFilter);
      creakFilter.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (type === 'water-drip') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1150, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'elec-crackle') {
      var cLen = 0.14;
      var cBuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * cLen), ctx.sampleRate);
      var cCh = cBuf.getChannelData(0);
      for (var ci = 0; ci < cCh.length; ci++) {
        cCh[ci] = Math.random() > 0.7 ? (Math.random() * 2 - 1) : 0;
      }
      var cSrc = ctx.createBufferSource();
      cSrc.buffer = cBuf;
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      var cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.025, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + cLen);
      cSrc.connect(hp);
      hp.connect(cGain);
      cGain.connect(masterGain);
      cSrc.start(now);
      return;
    } else {
      gain.disconnect();
      return;
    }
  }

  // =========================================================================
  // Creature-Flashlight Audio Interaction
  // =========================================================================
  function onCreatureRevealed() {
    if (!creatureAudioRevealed && state.audioOn) {
      creatureAudioRevealed = true;
      playEnvironmentalCue('creature-reveal');
    }
  }

  function onCreatureHidden() {
    if (creatureAudioRevealed) {
      creatureAudioRevealed = false;
    }
  }

  function onCreatureRetreating() {
    if (state.audioOn) {
      playEnvironmentalCue('creature-retreat');
    }
  }

  // =========================================================================
  // One-Shot Gameplay Cues (Enhanced)
  // =========================================================================
  function playCue(type) {
    if (!state.audioOn) return;
    var ctx = ensureAudio();
    if (!ctx || !masterGain) return;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var now = ctx.currentTime;

    if (type === 'thud' || type === 'footstep') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(type === 'footstep' ? 92 : 76, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.32);
      gain.gain.setValueAtTime(type === 'footstep' ? 0.09 : 0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    } else if (type === 'scrape') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.45);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    } else if (type === 'breath') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.linearRampToValueAtTime(48, now + 0.65);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    } else if (type === 'breach') {
      // Cut ambient before impact
      if (masterGain) {
        masterGain.gain.setValueAtTime(0.02, now);
        masterGain.gain.linearRampToValueAtTime(masterVolume, now + 1.5);
      }
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(112, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.55);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    } else if (type === 'power') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.45);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      // After power-on, rebuild ambient with louder engine hum
      var rebuildTimer = window.setTimeout(function () {
        if (state.audioOn && state.room === 'engine') updateRoomAmbience();
      }, 600);
      threatAudioTimers.push(rebuildTimer);
    } else if (type === 'launch') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(130, now);
      osc.frequency.exponentialRampToValueAtTime(47.4, now + 0.85);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    } else if (type === 'lock') {
      // Signal lock tone — two-note confirmation
      osc.type = 'sine';
      osc.frequency.setValueAtTime(474, now);
      osc.frequency.setValueAtTime(632, now + 0.2);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.setValueAtTime(0.06, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(474, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    }
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 1.6);
  }

  // =========================================================================
  // Audio Controls (OFF by default, master volume slider)
  // =========================================================================
  var volumeSlider = document.getElementById('volume-slider');

  function setMasterVolume(val) {
    masterVolume = Math.max(0, Math.min(1, val));
    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(masterVolume, audioCtx.currentTime, 0.05);
    }
    if (volumeSlider) volumeSlider.value = masterVolume;
  }

  function toggleAudio() {
    state.audioOn = !state.audioOn;
    audioToggle.textContent = state.audioOn ? 'Audio: On' : 'Audio: Off';
    audioToggle.classList.toggle('is-on', state.audioOn);
    if (volumeSlider) volumeSlider.hidden = !state.audioOn;
    if (state.audioOn) {
      ensureAudio();
      if (state.started) {
        updateRoomAmbience();
        scheduleThreatAudio(state.threat);
      }
    } else {
      clearThreatAudio();
      clearRoomAudio();
      teardownAmbientLayers();
      creatureAudioRevealed = false;
      if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
    }
  }

  if (volumeSlider) {
    volumeSlider.addEventListener('input', function (e) {
      setMasterVolume(parseFloat(e.target.value));
    });
  }

  // =========================================================================
  // Flashlight & Hiding
  // =========================================================================
  function updateFlashlightOnCreature() {
    if (!creatureRig) return;
    var visible = creatureRig.classList.contains('is-visible');
    if (!visible || !state.flashlight || state.hiding) {
      creatureRig.classList.remove('is-lit', 'is-frozen');
      onCreatureHidden();
      return;
    }
    var dist = Math.abs(pointerX - creatureLeftPct);
    var lit = dist < 18;
    creatureRig.classList.toggle('is-lit', lit);
    creatureRig.classList.toggle('is-frozen', lit && creaturePose !== 'shadow');
    if (lit) {
      onCreatureRevealed();
    } else {
      onCreatureHidden();
    }
    if (creatureShadow) {
      var skew = Math.max(-18, Math.min(18, (creatureLeftPct - pointerX) * 0.8));
      creatureShadow.style.setProperty('--shadow-skew', skew.toFixed(1) + 'deg');
    }
  }

  function aimFlashlight(clientX, clientY) {
    pointerX = (clientX / Math.max(1, window.innerWidth)) * 100;
    pointerY = (clientY / Math.max(1, window.innerHeight)) * 100;
    flashlightLayer.style.setProperty('--fx', pointerX.toFixed(1) + '%');
    flashlightLayer.style.setProperty('--fy', pointerY.toFixed(1) + '%');
    updateFlashlightOnCreature();

    if (!reducedMotion.matches && state.started && !state.hiding) {
      var panX = ((pointerX - 50) / 50) * -1.4;
      var panY = ((pointerY - 50) / 50) * -1.0;
      sceneBg.style.transform = 'translate3d(' + panX.toFixed(2) + '%, ' + panY.toFixed(2) + '%, 0) scale(1.03)';
    }
  }

  window.addEventListener('pointermove', function (e) {
    aimFlashlight(e.clientX, e.clientY);
  }, { passive: true });

  window.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches[0]) {
      aimFlashlight(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: true });

  function toggleFlashlight() {
    state.flashlight = !state.flashlight;
    flashlightLayer.classList.toggle('is-off', !state.flashlight);
    flashlightBtn.textContent = state.flashlight ? 'Flashlight: On' : 'Flashlight: Off';
    flashlightBtn.classList.toggle('is-on', state.flashlight);
    if (!state.flashlight && state.watcherActive) {
      state.watcherActive = false;
      updateCreatureDisplay();
    }
    if (!state.flashlight && creatureRig && creatureRig.classList.contains('is-visible')) {
      playEnvironmentalCue('close-breath');
    }
    updateFlashlightOnCreature();
  }

  // =========================================================================
  // Graph-Based Enemy AI (Drifter, Watcher, Crawler) & Threat
  // =========================================================================
  function getNextRoomToward(fromRoom, targetRoom) {
    if (fromRoom === targetRoom) return fromRoom;
    var queue = [[fromRoom]];
    var visited = {};
    visited[fromRoom] = true;
    while (queue.length > 0) {
      var path = queue.shift();
      var node = path[path.length - 1];
      var neighbors = SHIP_GRAPH[node] || [];
      for (var i = 0; i < neighbors.length; i++) {
        var next = neighbors[i];
        if (next === targetRoom) return path.length === 1 ? next : path[1];
        if (!visited[next]) {
          visited[next] = true;
          queue.push(path.concat([next]));
        }
      }
    }
    return fromRoom;
  }

  function stepDrifter() {
    if (state.bulkheadSealed) {
      state.bulkheadSealed = false;
      narrativeText.textContent = 'Heavy metal groans against the sealed aft bulkhead. It held—for now.';
      return;
    }
    if (state.hiding) {
      state.drifter.room = 'corridor';
      narrativeText.textContent = 'You hold your breath in the dark as wet footsteps drag past the doorway.';
      return;
    }
    var next = getNextRoomToward(state.drifter.room, state.room);
    state.drifter.room = next;
    state.drifter.stepsMoved++;
  }

  function updateCreatureDisplay(options) {
    if (!creatureRig) return;
    if (sightingTimer) { window.clearTimeout(sightingTimer); sightingTimer = null; }

    if (!state.started || state.escaped) {
      creatureRig.classList.remove('is-visible', 'is-lit', 'is-frozen');
      return;
    }

    var mode = 'drifter';
    var distance = 'distant';
    var show = false;
    creaturePose = 'center';
    creatureLeftPct = 50;

    if (state.room === 'flooded') {
      mode = 'crawler';
      distance = state.threat >= 3 ? 'close' : 'mid';
      creatureLeftPct = 48;
      show = true;
    } else if (state.watcherActive && state.room === 'bridge') {
      mode = 'watcher';
      distance = 'distant';
      creatureLeftPct = 34;
      show = true;
    } else if (state.drifter.room === state.room && state.threat >= 1) {
      mode = 'drifter';
      distance = state.threat >= 4 ? 'close' : (state.threat >= 2 ? 'mid' : 'distant');
      // Controlled pose & placement variation so encounters never feel identical
      if (state.threat === 1) {
        creaturePose = 'shadow';
        creatureLeftPct = 44;
      } else if (state.threat === 2) {
        creaturePose = (state.drifter.stepsMoved % 2 === 0) ? 'doorway' : 'center';
        creatureLeftPct = creaturePose === 'doorway' ? 60 : 48;
      } else {
        creaturePose = 'center';
        creatureLeftPct = 50;
      }
      show = !state.hiding;
    } else if (state.room === 'corridor' && state.threat >= 1 && (SHIP_GRAPH.corridor.indexOf(state.drifter.room) !== -1)) {
      mode = 'drifter';
      distance = 'distant';
      creaturePose = state.threat === 1 ? 'shadow' : 'doorway';
      creatureLeftPct = creaturePose === 'doorway' ? 56 : 50;
      show = !state.hiding;
    }

    creatureRig.dataset.mode = mode;
    creatureRig.dataset.distance = distance;
    creatureRig.dataset.pose = creaturePose;
    creatureRig.dataset.anim = creaturePose === 'doorway' ? 'watching' : 'idle';
    creatureRig.style.left = creatureLeftPct + '%';
    creatureRig.classList.toggle('is-visible', show);
    if (doorframeOccluder) {
      doorframeOccluder.classList.toggle('is-active', show && creaturePose === 'doorway');
    }
    updateFlashlightOnCreature();

    // Physical lateral withdrawal into bulkhead shadow rather than UI fade-out
    if (show && distance === 'distant' && !(options && options.persist)) {
      sightingTimer = window.setTimeout(function () {
        if (state.threat < 3 && creatureRig) {
          creatureRig.dataset.anim = 'retreating';
          onCreatureRetreating();
          window.setTimeout(function () {
            if (creatureRig) creatureRig.classList.remove('is-visible', 'is-lit', 'is-frozen');
            onCreatureHidden();
          }, 750);
        }
      }, 4500);
    }
  }

  function setThreat(level, reasonText) {
    var prev = state.threat;
    state.threat = Math.max(0, Math.min(4, level));
    threatIndicator.dataset.threat = String(state.threat);
    threatIndicator.textContent = THREAT_LABELS[state.threat];

    emergencyWash.classList.toggle('is-active', state.threat >= 3 || state.room === 'engine');
    sceneBg.classList.toggle('is-dimmed', state.threat === 1 && state.room === 'corridor');

    if (state.threat > prev) {
      stepDrifter();
    } else if (state.threat === 0) {
      state.drifter.room = 'flooded';
    }

    updateCreatureDisplay({ persist: state.threat >= 2 });

    if (reasonText && state.started) {
      narrativeText.textContent = reasonText;
    }

    scheduleThreatAudio(state.threat);

    if (state.threat === 4) {
      triggerBreachSequence();
    } else if (state.threat > prev && state.threat === 1) {
      playCue('scrape');
    } else if (state.threat > prev && state.threat === 2) {
      playCue('thud');
    } else if (state.threat > prev && state.threat === 3) {
      playCue('breath');
    }
  }

  function triggerBreachSequence() {
    if (breachTimer) window.clearTimeout(breachTimer);

    // Phase A: Anticipation (approaching silhouette + scrape cue)
    playCue('scrape');
    if (creatureRig) {
      creatureRig.dataset.distance = 'mid';
      creatureRig.dataset.anim = 'approaching';
      creatureRig.classList.add('is-visible');
    }
    narrativeText.textContent = 'Something scrapes along the steel bulkhead ahead—then the corridor goes dead silent.';

    // Phase B: Breach Impact (550ms later)
    breachTimer = window.setTimeout(function () {
      playCue('breach');
      viewport.classList.add('is-breach');
      if (creatureRig) {
        creatureRig.dataset.distance = 'close';
        creatureRig.dataset.anim = 'breach';
      }
      narrativeText.textContent = 'A bulkhead slams shut behind you. The Drifter lunges into the doorway—retreat or hide!';

      breachTimer = window.setTimeout(function () {
        viewport.classList.remove('is-breach');
        if (state.threat === 4) {
          state.threat = 2;
          threatIndicator.dataset.threat = '2';
          threatIndicator.textContent = THREAT_LABELS[2];
          state.drifter.room = 'corridor';
          updateCreatureDisplay();
        }
        breachTimer = null;
      }, 2200);
    }, reducedMotion.matches ? 10 : 550);
  }

  // =========================================================================
  // Room Navigation & Cinematic Transitions
  // =========================================================================
  function applyRoomSwap(roomId) {
    var room = ROOMS[roomId];
    if (!room) return;
    state.room = roomId;
    state.hiding = false;
    state.watcherActive = false;
    flashlightLayer.classList.remove('is-hiding');

    hudRoomName.textContent = room.name;
    sceneBg.style.backgroundImage = "url('" + room.bg + "')";
    sceneBg.classList.toggle('scene-bg--engine', Boolean(room.isEngine));
    sceneBg.classList.toggle('is-powered', Boolean(room.isEngine && state.powerRestored));
    sceneBg.classList.toggle('scene-bg--corridor', roomId === 'corridor');
    sceneBg.classList.toggle('scene-bg--flooded', roomId === 'flooded');

    if (roomId === 'flooded') {
      narrativeText.textContent = 'Ripples spread across the black water near the relay hatch. Something is moving beneath the surface.';
    } else if (roomId === 'bridge' && state.threat > 2) {
      setThreat(2, 'You pull the bridge hatch shut behind you. The footsteps pause in the corridor.');
    } else {
      narrativeText.textContent = room.desc;
    }

    updateRoomAmbience();
    updateCreatureDisplay();
    emergencyWash.classList.toggle('is-active', state.threat >= 3 || roomId === 'engine');
    renderRoomControls();
    updateObjectiveUI();
  }

  function enterRoom(roomId, immediate) {
    var room = ROOMS[roomId];
    if (!room) return;
    if (transitionTimer) { window.clearTimeout(transitionTimer); transitionTimer = null; }

    if (immediate || reducedMotion.matches || !roomTransition) {
      applyRoomSwap(roomId);
      return;
    }

    playCue('footstep');
    if (transitionLabel) transitionLabel.textContent = room.name;
    roomTransition.classList.add('is-active');

    transitionTimer = window.setTimeout(function () {
      applyRoomSwap(roomId);
      roomTransition.classList.remove('is-active');
      transitionTimer = null;
    }, 220);
  }

  function renderRoomControls() {
    var room = ROOMS[state.room];
    roomActionsEl.innerHTML = '';
    room.actions.forEach(function (act) {
      if (act.requiresEscape && !state.escapeRecovered) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'game-link' + (act.primary || act.requiresEscape ? ' game-link--amber' : '');
      if (act.id === 'power' && state.powerRestored) {
        btn.textContent = 'Auxiliary Power Online';
      } else if (act.id === 'seal-bulkhead' && state.bulkheadSealed) {
        btn.textContent = 'Bulkhead Sealed';
      } else {
        btn.textContent = act.label;
      }
      btn.addEventListener('click', function () { handleAction(act.id); });
      roomActionsEl.appendChild(btn);
    });

    roomExitsEl.innerHTML = '';
    room.exits.forEach(function (ex) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'game-link game-link--muted';
      btn.textContent = ex.label;
      btn.addEventListener('click', function () { enterRoom(ex.to); });
      roomExitsEl.appendChild(btn);
    });
  }

  function showNote(kicker, body, extraAction) {
    noteTitle.textContent = kicker;
    noteBody.textContent = body;
    noteActions.innerHTML = '';

    if (extraAction) {
      var actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = 'game-link game-link--amber';
      actBtn.textContent = extraAction.label;
      actBtn.addEventListener('click', extraAction.onClick);
      noteActions.appendChild(actBtn);
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'game-link';
    closeBtn.textContent = 'Continue →';
    closeBtn.addEventListener('click', closeModals);
    noteActions.appendChild(closeBtn);

    noteModal.hidden = false;
  }

  function handleAction(actionId) {
    if (actionId === 'radio') {
      openRadio();
    } else if (actionId === 'bridge-log') {
      state.cluesFound.bridge = true;
      updateObjectiveUI();
      showNote('Bridge Logbook // 03:14 UTC', 'Surface relay dropped. Auxiliary power was cut in the Engine Room (Deck 03) to quiet the hull. Without it, the Bridge Receiver cannot lock 47.40 Hz.');
    } else if (actionId === 'window') {
      state.watcherActive = true;
      if (state.threat === 0) setThreat(1);
      else updateCreatureDisplay();
      narrativeText.textContent = 'Through the cracked bridge glass, a pale figure stands motionless on the bow deck—watching.';
    } else if (actionId === 'corridor-notice') {
      state.cluesFound.corridor = true;
      updateObjectiveUI();
      showNote('Bulkhead Order // Deck 02', 'Do not transmit below 35.00 Hz. Low-frequency sweeps draw The Drifter up from Deck 4. Seal the aft bulkhead or kill your flashlight if it enters the corridor.');
    } else if (actionId === 'seal-bulkhead') {
      state.bulkheadSealed = true;
      playEnvironmentalCue('bulkhead-slam');
      if (state.threat > 1) setThreat(state.threat - 1);
      renderRoomControls();
      narrativeText.textContent = 'You dog the heavy steel aft bulkhead shut. That will block The Drifter from advancing through the corridor.';
    } else if (actionId === 'hide') {
      state.hiding = !state.hiding;
      flashlightLayer.classList.toggle('is-hiding', state.hiding);
      playEnvironmentalCue(state.hiding ? 'hide-muffle' : 'unhide-restore');
      if (state.hiding && state.threat > 1) {
        state.threat = 1;
        threatIndicator.dataset.threat = '1';
        threatIndicator.textContent = THREAT_LABELS[1];
        scheduleThreatAudio(1);
      }
      updateCreatureDisplay();
      narrativeText.textContent = state.hiding
        ? 'You crouch low in the dark, concealing your light. Footsteps pass nearby without noticing you.'
        : ROOMS[state.room].desc;
    } else if (actionId === 'locker') {
      state.cluesFound.quarters = true;
      updateObjectiveUI();
      showNote("Crew Quarters // Officer's Log", '47.40 Hz is the carrier lock. Step 1: Restore auxiliary power in the Engine Room. Step 2: Lock 47.40 Hz on the Bridge Radio. Step 3: Recover the relay fragment on Deck 4.');
    } else if (actionId === 'bunks') {
      setThreat(Math.max(state.threat, 2), 'Something shifts behind the lower bunk. A wet boot scrapes the steel deck.');
    } else if (actionId === 'power') {
      if (state.powerRestored) {
        narrativeText.textContent = 'Auxiliary power is already online. Heavy machinery hums beneath the deck.';
      } else {
        state.powerRestored = true;
        sceneBg.classList.add('is-powered');
        playCue('power');
        updateRoomAmbience();
        setThreat(Math.max(1, state.threat - 1), 'Auxiliary breakers engage. Emergency power steadies—now return to The Bridge and tune the receiver to 47.40 Hz.');
        renderRoomControls();
        updateObjectiveUI();
        showNote('Engine Room // Auxiliary Power Restored', 'Auxiliary power is back online. The Bridge Radio Receiver can now lock onto 47.40 Hz—though the hum has stirred something on Deck 4.');
      }
    } else if (actionId === 'engine-note') {
      state.cluesFound.engine = true;
      updateObjectiveUI();
      showNote("Engineer's Clipboard", 'Restoring auxiliary power will feed the Bridge Radio and unlock the Deck 4 Relay Hatch, but watch for The Crawler in the flooded lower deck.');
    } else if (actionId === 'hatch') {
      if (!state.powerRestored || !state.locked) {
        narrativeText.textContent = 'The submerged relay hatch is magnetically sealed. Restore auxiliary power in the Engine Room and lock 47.40 Hz on the Bridge Radio first.';
        return;
      }
      state.escapeRecovered = true;
      playEnvironmentalCue('hatch-clank');
      updateObjectiveUI();
      renderRoomControls();
      showNote(
        'Deck 04 // Relay Fragment Recovered',
        'The 47.40 Hz lock opens the submerged relay hatch. Inside, the final evacuation beacon coordinates are intact. Return to The Bridge (Deck 01) immediately to launch the escape skiff.'
      );
    } else if (actionId === 'escape') {
      state.escaped = true;
      clearThreatAudio();
      clearRoomAudio();
      teardownAmbientLayers();
      playCue('launch');
      updateObjectiveUI();
      closeModals();
      if (endingStats) {
        var clueCount = Object.keys(state.cluesFound).length;
        endingStats.textContent = 'Clues recovered: ' + clueCount + '/4 · Final carrier: 47.40 Hz · Vessel 04 abandoned';
      }
      if (endingScreen) endingScreen.hidden = false;
    }
  }

  function restartGame() {
    if (transitionTimer) { window.clearTimeout(transitionTimer); transitionTimer = null; }
    if (breachTimer) { window.clearTimeout(breachTimer); breachTimer = null; }
    if (sightingTimer) { window.clearTimeout(sightingTimer); sightingTimer = null; }
    clearThreatAudio();
    clearRoomAudio();
    creatureAudioRevealed = false;
    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(masterVolume, audioCtx.currentTime, 0.05);
    }
    if (roomTransition) roomTransition.classList.remove('is-active');
    viewport.classList.remove('is-breach');
    closeModals();
    if (endingScreen) endingScreen.hidden = true;

    state.started = true;
    state.room = 'bridge';
    state.flashlight = true;
    state.hiding = false;
    state.bulkheadSealed = false;
    state.threat = 0;
    state.powerRestored = false;
    state.escapeRecovered = false;
    state.escaped = false;
    state.cluesFound = {};
    state.freq = INITIAL_FREQ;
    state.locked = false;
    state.wrongTuneCount = 0;
    state.drifter = { room: 'flooded', stepsMoved: 0 };
    state.watcherActive = false;

    flashlightLayer.classList.remove('is-off', 'is-hiding');
    flashlightBtn.textContent = 'Flashlight: On';
    flashlightBtn.classList.add('is-on');
    threatIndicator.dataset.threat = '0';
    threatIndicator.textContent = THREAT_LABELS[0];
    emergencyWash.classList.remove('is-active');

    updateRadioUI(false);
    applyRoomSwap('bridge');
  }

  function boardVessel() {
    state.started = true;
    entryScreen.hidden = true;
    gameHud.hidden = false;
    threatIndicator.hidden = false;
    flashlightBtn.hidden = false;
    pauseBtn.hidden = false;
    enterRoom('bridge');

    if (controlsHint && window.matchMedia('(pointer: coarse)').matches) {
      controlsHint.textContent = 'Drag to aim light · Tap actions below';
    }

    window.setTimeout(function () {
      if (controlsHint) controlsHint.style.opacity = '0.35';
    }, 8000);
  }

  // =========================================================================
  // Industrial Frequency Receiver (Target: 47.40 Hz)
  // =========================================================================
  function clampFreq(val) {
    return Math.min(MAX_FREQ, Math.max(MIN_FREQ, Math.round(val * 100) / 100));
  }

  function calculateStrength(freq) {
    var dist = Math.abs(freq - TARGET_FREQ);
    if (dist <= LOCK_TOLERANCE) return 100;
    return Math.max(4, Math.min(99, Math.round((1 - dist / MAX_DISTANCE) * 100)));
  }

  function renderTransmission(lines) {
    transmissionList.innerHTML = '';
    lines.forEach(function (txt) {
      var li = document.createElement('li');
      li.className = state.locked ? 'transmission-line--locked' : 'transmission-line--fragment';
      li.textContent = txt;
      transmissionList.appendChild(li);
    });
  }

  function updateWaveform() {
    if (!waveformPath) return;
    var strength = calculateStrength(state.freq);
    var stability = state.locked ? 1 : strength / 100;
    var amp = state.locked ? 22 : 6 + stability * 16;
    var cycles = state.locked ? 3 : 2 + (1 - stability) * 4;
    var d = '';
    for (var i = 0; i <= 72; i++) {
      var t = i / 72;
      var x = (t * 600).toFixed(1);
      var noise = state.locked ? 0 : (1 - stability) * 0.7;
      var y = 38 + (Math.sin(t * Math.PI * 2 * cycles + wavePhase) * amp + Math.sin(t * 29 + state.freq) * amp * noise) * Math.sin(t * Math.PI);
      d += (i === 0 ? 'M ' : ' L ') + x + ' ' + y.toFixed(1);
    }
    waveformPath.setAttribute('d', d);
  }

  function updateRadioUI(justLocked) {
    var strength = calculateStrength(state.freq);
    freqReadout.textContent = state.freq.toFixed(2) + ' Hz';
    freqSlider.value = state.freq.toFixed(1);
    strengthReadout.textContent = strength + '%';
    strengthFill.style.width = strength + '%';
    radioConsole.classList.toggle('is-locked', state.locked);

    if (state.locked) {
      radioStatus.textContent = 'SIGNAL LOCKED // 47.40 Hz';
      renderTransmission(TRANSMISSION_LINES);
      secondarySignal.hidden = false;
      if (justLocked) {
        playCue('lock');
        updateObjectiveUI();
        if (state.threat > 1) setThreat(1, 'The 47.40 Hz lock steadies the hull. The Flooded Lower Deck relay hatch is now unlocked.');
      }
    } else {
      secondarySignal.hidden = true;
      if (!state.powerRestored && strength >= 90) {
        radioStatus.textContent = 'AUXILIARY POWER OFFLINE (ENGINE ROOM)';
        renderTransmission(FRAGMENTS_NEAR);
      } else if (strength >= 80) {
        radioStatus.textContent = 'CARRIER STABILIZING';
        renderTransmission(FRAGMENTS_NEAR);
      } else if (strength >= 45) {
        radioStatus.textContent = 'WEAK CARRIER DETECTED';
        renderTransmission(FRAGMENTS_WEAK);
      } else {
        radioStatus.textContent = 'SEARCHING FOR CARRIER';
        renderTransmission(FRAGMENTS_FAR);
      }
    }
    updateWaveform();
  }

  var lastStaticAt = 0;

  function setFrequency(nextVal, bypassEscalation) {
    var prevDist = Math.abs(state.freq - TARGET_FREQ);
    var clamped = clampFreq(nextVal);
    var wasLocked = state.locked;

    if (Math.abs(clamped - TARGET_FREQ) <= LOCK_TOLERANCE) {
      if (!state.powerRestored) {
        state.freq = TARGET_FREQ;
        state.locked = false;
        updateRadioUI(false);
        return;
      }
      state.freq = TARGET_FREQ;
      state.locked = true;
      state.wrongTuneCount = 0;
    } else {
      state.freq = clamped;
      state.locked = false;
      var nowMs = Date.now();
      if (state.audioOn && nowMs - lastStaticAt > 180) {
        lastStaticAt = nowMs;
        playEnvironmentalCue('radio-static');
      }
      var newDist = Math.abs(state.freq - TARGET_FREQ);
      if (!bypassEscalation && newDist > prevDist + 0.4) {
        state.wrongTuneCount++;
        if (state.wrongTuneCount % 2 === 0 && state.threat < 4) {
          setThreat(state.threat + 1);
        }
      }
    }
    updateRadioUI(state.locked && !wasLocked);
  }

  function openRadio() {
    radioModal.hidden = false;
    updateRadioUI(false);
  }

  function closeModals() {
    radioModal.hidden = true;
    noteModal.hidden = true;
  }

  // =========================================================================
  // Subtle Suspended Dust Particles
  // =========================================================================
  var pCanvas = document.getElementById('ship-particles');
  var pCtx = pCanvas ? pCanvas.getContext('2d') : null;
  var dust = [];

  function initParticles() {
    if (!pCanvas || !pCtx) return;
    pCanvas.width = window.innerWidth;
    pCanvas.height = window.innerHeight;
    dust = [];
    var count = window.innerWidth < 640 ? 18 : 32;
    for (var i = 0; i < count; i++) {
      dust.push({
        x: Math.random() * pCanvas.width,
        y: Math.random() * pCanvas.height,
        r: 0.6 + Math.random() * 1.2,
        vy: 0.08 + Math.random() * 0.16,
        a: 0.08 + Math.random() * 0.16
      });
    }
  }

  function tickLoop() {
    if (!reducedMotion.matches) {
      wavePhase += state.locked ? 0.04 : 0.07;
      if (!radioModal.hidden) updateWaveform();

      if (pCtx && pCanvas) {
        pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
        for (var i = 0; i < dust.length; i++) {
          var d = dust[i];
          d.y += d.vy;
          if (d.y > pCanvas.height) { d.y = -4; d.x = Math.random() * pCanvas.width; }
          pCtx.beginPath();
          pCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          pCtx.fillStyle = 'rgba(220, 226, 232, ' + d.a + ')';
          pCtx.fill();
        }
      }
      waveRaf = requestAnimationFrame(tickLoop);
    }
  }

  // =========================================================================
  // Event Listeners & Keyboard Controls
  // =========================================================================
  if (boardBtn) boardBtn.addEventListener('click', boardVessel);
  if (restartBtn) restartBtn.addEventListener('click', restartGame);
  if (flashlightBtn) flashlightBtn.addEventListener('click', toggleFlashlight);
  if (audioToggle) audioToggle.addEventListener('click', toggleAudio);
  if (pauseBtn) {
    pauseBtn.addEventListener('click', function () {
      var clueCount = Object.keys(state.cluesFound).length;
      var statusSummary = 'Clues: ' + clueCount + '/4 · Aux Power: ' + (state.powerRestored ? 'Online' : 'Offline') + ' · 47.40 Hz: ' + (state.locked ? 'Locked' : 'Unlocked');
      showNote('Simulation Paused', 'Location: ' + ROOMS[state.room].name + '. ' + getCurrentObjectiveText() + ' (' + statusSummary + ')', {
        label: 'Return to Surface →',
        onClick: function () { window.location.href = '/'; }
      });
    });
  }

  if (closeRadioBtn) closeRadioBtn.addEventListener('click', closeModals);

  if (freqSlider) {
    freqSlider.addEventListener('input', function (e) {
      setFrequency(parseFloat(e.target.value), false);
    });
  }

  document.querySelectorAll('[data-tune-step]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var step = parseFloat(btn.getAttribute('data-tune-step'));
      setFrequency(state.freq + step, false);
    });
  });

  if (decodeBtn) {
    decodeBtn.addEventListener('click', function () {
      if (!state.powerRestored) {
        radioStatus.textContent = 'AUXILIARY POWER REQUIRED (DECK 03 — ENGINE ROOM)';
        return;
      }
      setFrequency(TARGET_FREQ, true);
    });
  }

  if (retryBtn) {
    retryBtn.addEventListener('click', function () {
      state.freq = INITIAL_FREQ;
      state.locked = false;
      updateRadioUI(false);
    });
  }

  document.addEventListener('keydown', function (e) {
    if (!state.started) return;
    if (e.key === 'Escape') {
      if (!radioModal.hidden || !noteModal.hidden) closeModals();
      else pauseBtn.click();
      return;
    }
    if (!radioModal.hidden || !noteModal.hidden) return;

    var k = e.key.toLowerCase();
    if (k === 'f') {
      toggleFlashlight();
    } else if (k === 'e') {
      var primaryBtn = roomActionsEl.querySelector('.game-link--amber') || roomActionsEl.querySelector('button');
      if (primaryBtn) primaryBtn.click();
    } else if (k === 'w' || e.key === 'ArrowUp') {
      var firstExit = ROOMS[state.room].exits[0];
      if (firstExit) enterRoom(firstExit.to);
    } else if (k === 's' || e.key === 'ArrowDown') {
      var exits = ROOMS[state.room].exits;
      if (exits.length > 0) enterRoom(exits[exits.length - 1].to);
    }
  });

  window.addEventListener('resize', initParticles);
  initParticles();
  updateRadioUI(false);
  tickLoop();

  window.__SHIP_GAME__ = {
    getState: function () { return state; },
    enterRoom: enterRoom,
    setThreat: setThreat,
    openRadio: openRadio,
    closeModals: closeModals,
    handleAction: handleAction,
    restartGame: restartGame,
    toggleAudio: toggleAudio,
    setMasterVolume: setMasterVolume,
    getAudioStatus: function () {
      return {
        audioOn: state.audioOn,
        masterVolume: masterVolume,
        layerCount: ambientLayers.length,
        hasCtx: Boolean(audioCtx)
      };
    },
    shineAtCreature: function () {
      pointerX = creatureLeftPct;
      pointerY = 42;
      flashlightLayer.style.setProperty('--fx', pointerX + '%');
      flashlightLayer.style.setProperty('--fy', pointerY + '%');
      updateFlashlightOnCreature();
    },
    stageEncounter: function (type) {
      if (!creatureRig) return;
      if (type === 'distant') {
        applyRoomSwap('corridor');
        state.threat = 1;
        state.drifter.room = 'flooded';
        creaturePose = 'shadow';
        creatureLeftPct = 50;
        creatureRig.dataset.mode = 'drifter';
        creatureRig.dataset.distance = 'distant';
        creatureRig.dataset.pose = 'shadow';
        creatureRig.dataset.anim = 'idle';
        creatureRig.style.left = '50%';
        creatureRig.classList.add('is-visible');
        if (doorframeOccluder) doorframeOccluder.classList.remove('is-active');
      } else if (type === 'doorway') {
        applyRoomSwap('corridor');
        state.threat = 2;
        state.drifter.room = 'corridor';
        creaturePose = 'doorway';
        creatureLeftPct = 55;
        creatureRig.dataset.mode = 'drifter';
        creatureRig.dataset.distance = 'mid';
        creatureRig.dataset.pose = 'doorway';
        creatureRig.dataset.anim = 'watching';
        creatureRig.style.left = '55%';
        creatureRig.classList.add('is-visible');
        if (doorframeOccluder) doorframeOccluder.classList.add('is-active');
      } else if (type === 'flashlight') {
        applyRoomSwap('corridor');
        state.threat = 2;
        state.drifter.room = 'corridor';
        creaturePose = 'center';
        creatureLeftPct = 50;
        creatureRig.dataset.mode = 'drifter';
        creatureRig.dataset.distance = 'mid';
        creatureRig.dataset.pose = 'center';
        creatureRig.dataset.anim = 'reacting';
        creatureRig.style.left = '50%';
        creatureRig.classList.add('is-visible');
        if (doorframeOccluder) doorframeOccluder.classList.remove('is-active');
        pointerX = 50;
        pointerY = 42;
        flashlightLayer.style.setProperty('--fx', '50%');
        flashlightLayer.style.setProperty('--fy', '42%');
        updateFlashlightOnCreature();
      }
    }
  };
})();
