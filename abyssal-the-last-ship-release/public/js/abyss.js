/**
 * ABYSSAL SEDIMENT & ENVIRONMENT LAYER
 * Subtle, transparent Canvas 2D marine-snow / suspended sediment overlay
 * that sits over the real deep-ocean photography without obscuring it.
 * Respects prefers-reduced-motion.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('abyss-canvas');
  if (!canvas) return;

  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var particles = [];
  var w = 0;
  var h = 0;
  var rafId = null;
  var pointerDriftX = 0;
  var signalIntensity = 0.15;

  window.addEventListener('pointermove', function (e) {
    if (reducedMotion.matches) return;
    pointerDriftX = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 0.16;
  }, { passive: true });

  window.addEventListener('abyssal:signal', function (e) {
    var d = e.detail || {};
    if (typeof d.strength === 'number') {
      signalIntensity = 0.15 + (d.strength / 100) * 0.25;
    }
  });

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initParticles() {
    var count = w < 768 ? 22 : 44;
    particles = [];
    for (var i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 1.3,
        vy: -(0.06 + Math.random() * 0.16),
        vx: (Math.random() - 0.5) * 0.08,
        alpha: 0.08 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function render(now) {
    ctx.clearRect(0, 0, w, h);
    var t = (now || 0) * 0.0006;

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!reducedMotion.matches) {
        p.y += p.vy;
        p.x += p.vx + Math.sin(t + p.phase) * 0.06 + pointerDriftX;
        if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
        if (p.x < -6) p.x = w + 6;
        if (p.x > w + 6) p.x = -6;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(218, 228, 236, ' + (p.alpha * (0.85 + signalIntensity * 0.4)).toFixed(3) + ')';
      ctx.fill();
    }

    if (!reducedMotion.matches) {
      rafId = requestAnimationFrame(render);
    }
  }

  resize();
  initParticles();
  render(performance.now());

  window.addEventListener('resize', function () {
    resize();
    if (reducedMotion.matches) render(performance.now());
  });

  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', function () {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      render(performance.now());
    });
  }
})();
