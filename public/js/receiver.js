(function () {
  'use strict';

  const MIN_FREQ = 10.0;
  const MAX_FREQ = 90.0;
  const INITIAL_FREQ = 21.4;
  const TARGET_FREQ = 47.4;
  const LOCK_TOLERANCE = 0.6;
  const MAX_DISTANCE = 30.0;

  const TRANSMISSION_LINES = [
    '"...IF ANYONE IS RECEIVING THIS..."',
    '"WE DID NOT LOSE CONTACT WITH THE SURFACE."',
    '"THE SURFACE STOPPED ANSWERING US."',
    '"...IT IS LISTENING NOW..."'
  ];

  const FRAGMENTS_WEAK = [
    '"...IF ANYONE ██ █████████ THIS..."',
    '"WE ███ NOT LOSE ███████ WITH ███ SURFACE."',
    '"THE SURFACE ███████ █████████ US."',
    '"...IT IS █████████ NOW..."'
  ];

  const FRAGMENTS_NEAR = [
    '"...IF ANYONE IS RECEIVING ████..."',
    '"WE DID NOT LOSE CONTACT WITH ███ SURFACE."',
    '"THE SURFACE STOPPED ANSWERING ██."',
    '"...IT IS LISTENING ███..."'
  ];

  const FRAGMENTS_FAR = [
    '░░░ ▒▒▒ ▓▓▓ ·· ░░░░░░░░░ ·· ▒▒▒',
    '▓▓ ·· ░░░░ ▒▒▒▒▒▒ ░░░ ▓▓▓ ·· ░░░░░',
    '▒▒▒ ░░░░░░ ·· ▓▓▓▓▓▓▓ ░░░ ▒▒▒ ··',
    '··· ░░░░ ▒▒▒ ▓▓ ·· ░░░░░ ▒▒▒'
  ];

  // DOM References
  const missingPathEl = document.getElementById('missing-path');
  const receiverPanel = document.getElementById('receiver-panel');
  const heroPanel = document.getElementById('hero-panel');
  const freqReadout = document.getElementById('freq-readout');
  const strengthReadout = document.getElementById('strength-readout');
  const strengthFill = document.getElementById('strength-fill');
  const statusReadout = document.getElementById('status-readout');
  const headerStatusEl = document.getElementById('header-receiver-status');
  const freqSlider = document.getElementById('freq-slider');
  const tuneButtons = document.querySelectorAll('[data-tune-step]');
  const decodeBtn = document.getElementById('decode-btn');
  const revealNowBtn = document.getElementById('reveal-now-btn');
  const retryBtn = document.getElementById('retry-btn');
  const waveformPath = document.getElementById('waveform-path');
  const waterfallCanvas = document.getElementById('spectral-waterfall');
  const transmissionList = document.getElementById('transmission-lines');
  const secondarySignal = document.getElementById('secondary-signal');

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let currentFreq = INITIAL_FREQ;
  let isLocked = false;
  let secondaryActive = false;
  let lastPhase = '';
  let revealTimers = [];
  let wavePhase = 0;
  let animationFrameId = null;

  if (missingPathEl) {
    missingPathEl.textContent = window.location.pathname || '/';
  }

  function dispatchSignalEvent(justLocked) {
    window.dispatchEvent(new CustomEvent('abyssal:signal', {
      detail: {
        freq: currentFreq,
        strength: calculateStrength(currentFreq),
        locked: isLocked,
        justLocked: Boolean(justLocked),
        secondary: secondaryActive
      }
    }));
  }

  function roundFreq(value) {
    return Math.round(value * 100) / 100;
  }

  function clampFreq(value) {
    return Math.min(MAX_FREQ, Math.max(MIN_FREQ, roundFreq(value)));
  }

  function calculateStrength(freq) {
    const distance = Math.abs(freq - TARGET_FREQ);
    if (distance <= LOCK_TOLERANCE) return 100;
    const raw = (1 - distance / MAX_DISTANCE) * 100;
    return Math.max(4, Math.min(99, Math.round(raw)));
  }

  function getPhase(strength, locked) {
    if (locked) return 'locked';
    if (strength >= 80) return 'near';
    if (strength >= 45) return 'weak';
    return 'far';
  }

  function getStatusLabel(phase) {
    switch (phase) {
      case 'locked': return 'SIGNAL LOCKED';
      case 'near': return 'CARRIER STABILIZING';
      case 'weak': return 'WEAK CARRIER DETECTED';
      default: return 'SEARCHING FOR CARRIER';
    }
  }

  function clearRevealTimers() {
    revealTimers.forEach(function (id) { window.clearTimeout(id); });
    revealTimers = [];
  }

  function renderFragmentLines(lines, revealedCount) {
    if (!transmissionList) return;
    transmissionList.innerHTML = '';
    lines.forEach(function (text, index) {
      var li = document.createElement('li');
      li.className = 'transmission-line';
      if (isLocked) {
        li.classList.add('transmission-line--locked');
        if (index < revealedCount) li.classList.add('is-visible');
      } else {
        li.classList.add('is-visible', 'transmission-line--fragment');
      }
      li.textContent = text;
      transmissionList.appendChild(li);
    });
  }

  function showSecondarySignal() {
    if (!secondarySignal) return;
    secondaryActive = true;
    secondarySignal.hidden = false;
    secondarySignal.classList.add('is-visible');
    dispatchSignalEvent(false);
  }

  function hideSecondarySignal() {
    if (!secondarySignal) return;
    secondaryActive = false;
    secondarySignal.hidden = true;
    secondarySignal.classList.remove('is-visible');
  }

  function revealFullTransmission(immediate) {
    clearRevealTimers();

    if (immediate || reducedMotionQuery.matches) {
      renderFragmentLines(TRANSMISSION_LINES, TRANSMISSION_LINES.length);
      if (revealNowBtn) revealNowBtn.hidden = true;
      showSecondarySignal();
      return;
    }

    renderFragmentLines(TRANSMISSION_LINES, 1);
    if (revealNowBtn) revealNowBtn.hidden = false;

    var lineNodes = transmissionList.querySelectorAll('.transmission-line');
    lineNodes.forEach(function (node, idx) {
      if (idx === 0) return;
      var timer = window.setTimeout(function () {
        node.classList.add('is-visible');
        if (idx === lineNodes.length - 1 && revealNowBtn) {
          revealNowBtn.hidden = true;
        }
      }, idx * 450);
      revealTimers.push(timer);
    });

    var twistTimer = window.setTimeout(function () {
      showSecondarySignal();
    }, 1850);
    revealTimers.push(twistTimer);
  }

  function buildWaveformPath(strength, locked, phaseOffset) {
    var width = 600;
    var height = 96;
    var midY = height / 2;
    var points = 84;
    var stability = locked ? 1 : strength / 100;
    var amplitude = locked ? 26 : 7 + stability * 19;
    var cycles = locked ? 3 : 2 + (1 - stability) * 4;
    var d = '';

    for (var i = 0; i <= points; i++) {
      var t = i / points;
      var x = (t * width).toFixed(1);
      var baseWave = Math.sin(t * Math.PI * 2 * cycles + phaseOffset);
      var noiseFactor = locked ? 0 : (1 - stability) * 0.72;
      var harmonic =
        Math.sin(t * 29 + currentFreq * 0.7 + phaseOffset * 1.4) * 0.6 +
        Math.cos(t * 47 - currentFreq * 1.1) * 0.4;
      var envelope = Math.sin(t * Math.PI);
      var y = midY + (baseWave * amplitude + harmonic * amplitude * noiseFactor) * envelope;
      d += (i === 0 ? 'M ' : ' L ') + x + ' ' + y.toFixed(1);
    }
    return d;
  }

  function updateWaveform() {
    if (!waveformPath) return;
    var strength = calculateStrength(currentFreq);
    waveformPath.setAttribute('d', buildWaveformPath(strength, isLocked, wavePhase));
  }

  // =========================================================================
  // Spectral Waterfall Visualization (Canvas 2D)
  // =========================================================================
  var wfCtx = waterfallCanvas ? waterfallCanvas.getContext('2d') : null;
  var wfRows = [];
  var WF_COLS = 96;
  var WF_HISTORY = 26;

  function initWaterfall() {
    if (!waterfallCanvas || !wfCtx) return;
    wfRows = [];
    for (var r = 0; r < WF_HISTORY; r++) {
      wfRows.push(generateSpectrumRow(r * 0.35));
    }
  }

  function generateSpectrumRow(seed) {
    var row = new Float32Array(WF_COLS);
    var targetNorm = (TARGET_FREQ - MIN_FREQ) / (MAX_FREQ - MIN_FREQ);
    var tunedNorm = (currentFreq - MIN_FREQ) / (MAX_FREQ - MIN_FREQ);
    var proximity = calculateStrength(currentFreq) / 100;

    for (var i = 0; i < WF_COLS; i++) {
      var xNorm = i / (WF_COLS - 1);
      // Ambient ocean noise floor
      var noise = 0.08 + 0.14 * Math.abs(Math.sin(i * 1.7 + seed * 2.3) * Math.cos(i * 0.6 - seed));
      // Hidden 47.40 Hz carrier ridge (grows clearer as operator tunes closer)
      var distTarget = Math.abs(xNorm - targetNorm);
      var carrier = Math.exp(-Math.pow(distTarget * 28, 2)) * (0.28 + proximity * 0.72);
      // Faint secondary harmonic around tuned cursor
      var distTuned = Math.abs(xNorm - tunedNorm);
      var cursorGlow = Math.exp(-Math.pow(distTuned * 42, 2)) * 0.18;
      row[i] = Math.min(1, noise + carrier + cursorGlow);
    }
    return row;
  }

  function drawWaterfall() {
    if (!waterfallCanvas || !wfCtx) return;
    var w = waterfallCanvas.width;
    var h = waterfallCanvas.height;
    wfCtx.clearRect(0, 0, w, h);

    var cellW = w / WF_COLS;
    var cellH = h / WF_HISTORY;

    for (var r = 0; r < wfRows.length; r++) {
      var row = wfRows[r];
      var y = r * cellH;
      var ageFade = 1 - (r / WF_HISTORY) * 0.55;
      for (var c = 0; c < WF_COLS; c++) {
        var val = row[c];
        if (val < 0.12) continue;
        var alpha = val * ageFade * (isLocked ? 0.85 : 0.65);
        if (isLocked && val > 0.65) {
          wfCtx.fillStyle = 'rgba(242, 139, 139, ' + alpha.toFixed(2) + ')';
        } else {
          wfCtx.fillStyle = 'rgba(94, 194, 214, ' + alpha.toFixed(2) + ')';
        }
        wfCtx.fillRect(c * cellW, y, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Tuned frequency marker line
    var tunedX = ((currentFreq - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)) * w;
    wfCtx.strokeStyle = isLocked ? 'rgba(242, 139, 139, 0.85)' : 'rgba(228, 237, 247, 0.55)';
    wfCtx.lineWidth = 1.5;
    wfCtx.beginPath();
    wfCtx.moveTo(tunedX, 0);
    wfCtx.lineTo(tunedX, h);
    wfCtx.stroke();
  }

  function stepWaterfall() {
    if (!wfCtx) return;
    wfRows.unshift(generateSpectrumRow(wavePhase));
    if (wfRows.length > WF_HISTORY) wfRows.pop();
    drawWaterfall();
  }

  function updateUI(options) {
    var opts = options || {};
    var strength = calculateStrength(currentFreq);
    var phase = getPhase(strength, isLocked);
    var statusText = getStatusLabel(phase);

    if (freqReadout) freqReadout.textContent = currentFreq.toFixed(2) + ' Hz';
    if (freqSlider) freqSlider.value = currentFreq.toFixed(1);
    if (strengthReadout) strengthReadout.textContent = strength + '%';
    if (strengthFill) strengthFill.style.width = strength + '%';

    if (phase !== lastPhase) {
      if (statusReadout) {
        statusReadout.textContent = statusText;
        statusReadout.dataset.phase = phase;
      }
      if (headerStatusEl) {
        headerStatusEl.textContent = isLocked ? 'SIGNAL LOCKED // 47.40 Hz' : statusText;
      }
      lastPhase = phase;
    }

    if (receiverPanel) {
      receiverPanel.classList.toggle('is-locked', isLocked);
      receiverPanel.classList.toggle('is-near', phase === 'near');
    }
    if (heroPanel) {
      heroPanel.classList.toggle('is-locked', isLocked);
    }

    if (!isLocked) {
      if (revealNowBtn) revealNowBtn.hidden = true;
      hideSecondarySignal();
      if (phase === 'near') renderFragmentLines(FRAGMENTS_NEAR, FRAGMENTS_NEAR.length);
      else if (phase === 'weak') renderFragmentLines(FRAGMENTS_WEAK, FRAGMENTS_WEAK.length);
      else renderFragmentLines(FRAGMENTS_FAR, FRAGMENTS_FAR.length);
    } else if (opts.justLocked) {
      revealFullTransmission(Boolean(opts.immediate));
    }

    dispatchSignalEvent(Boolean(opts.justLocked));
    updateWaveform();
    drawWaterfall();
  }

  function setFrequency(nextValue, options) {
    var opts = options || {};
    var clamped = clampFreq(nextValue);
    var wasLocked = isLocked;

    if (Math.abs(clamped - TARGET_FREQ) <= LOCK_TOLERANCE) {
      currentFreq = TARGET_FREQ;
      isLocked = true;
    } else {
      currentFreq = clamped;
      isLocked = false;
      clearRevealTimers();
    }

    updateUI({
      justLocked: isLocked && !wasLocked,
      immediate: Boolean(opts.immediate)
    });
  }

  function decodeImmediately() {
    currentFreq = TARGET_FREQ;
    isLocked = true;
    lastPhase = '';
    updateUI({ justLocked: true, immediate: true });
    if (transmissionList) {
      transmissionList.scrollIntoView({ behavior: reducedMotionQuery.matches ? 'auto' : 'smooth', block: 'nearest' });
    }
  }

  function resetReceiver() {
    clearRevealTimers();
    currentFreq = INITIAL_FREQ;
    isLocked = false;
    lastPhase = '';
    hideSecondarySignal();
    updateUI();
    if (freqSlider) freqSlider.focus();
  }

  var wfTick = 0;
  function startWaveformLoop() {
    if (reducedMotionQuery.matches) {
      updateWaveform();
      drawWaterfall();
      return;
    }

    function tick() {
      wavePhase += isLocked ? 0.04 : 0.065;
      updateWaveform();
      wfTick++;
      if (wfTick % 5 === 0) stepWaterfall();
      animationFrameId = requestAnimationFrame(tick);
    }

    if (animationFrameId === null) {
      animationFrameId = requestAnimationFrame(tick);
    }
  }

  function handleReducedMotionChange() {
    if (reducedMotionQuery.matches && animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
      updateWaveform();
      drawWaterfall();
    } else if (!reducedMotionQuery.matches && animationFrameId === null) {
      startWaveformLoop();
    }
  }

  // Event Listeners
  if (freqSlider) {
    freqSlider.addEventListener('input', function (e) {
      setFrequency(parseFloat(e.target.value));
    });
  }

  tuneButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var step = parseFloat(btn.getAttribute('data-tune-step'));
      setFrequency(currentFreq + step);
    });
  });

  if (decodeBtn) decodeBtn.addEventListener('click', decodeImmediately);

  if (revealNowBtn) {
    revealNowBtn.addEventListener('click', function () {
      revealFullTransmission(true);
    });
  }

  if (retryBtn) retryBtn.addEventListener('click', resetReceiver);

  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
  }

  // Initial render
  initWaterfall();
  updateUI();
  startWaveformLoop();
})();
