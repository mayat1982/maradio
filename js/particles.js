/**
 * 粒子背景系统 — Canvas 全屏粒子动画
 * 跟随主题HSL联动，鼠标交互，情绪响应
 */
(function() {
  'use strict';

  const canvas = document.createElement('canvas');
  canvas.id = 'particleCanvas';
  canvas.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:0;pointer-events:none;';
  document.body.prepend(canvas);

  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);

  let W, H, particles = [];
  let mouse = { x: -9999, y: -9999 };
  let animId = null;

  const COUNT = 90;
  let speedFactor = 1;

  // ─── Resize ──────────────────────────────────────────────
  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  // ─── Particle ────────────────────────────────────────────
  class Particle {
    constructor() { this.reset(); }
    reset() {
      this.x = Math.random() * W;
      this.y = Math.random() * H;
      this.size = 1.5 + Math.random() * 4;
      this.speedX = (Math.random() - 0.5) * 0.3;
      this.speedY = -(0.2 + Math.random() * 0.6);
      this.opacity = 0.15 + Math.random() * 0.5;
      this.hueOffset = Math.random() * 60 - 30;
      this.pulse = Math.random() * Math.PI * 2;
      this.pulseSpeed = 0.005 + Math.random() * 0.01;
      this.baseSize = this.size;
    }
    update() {
      this.x += this.speedX * speedFactor;
      this.y += this.speedY * speedFactor;

      this.pulse += this.pulseSpeed;
      this.size = this.baseSize + Math.sin(this.pulse) * 0.5;

      // Wrap around
      if (this.y < -10) { this.y = H + 10; this.x = Math.random() * W; }
      if (this.x < -10) this.x = W + 10;
      if (this.x > W + 10) this.x = -10;

      // Mouse repel
      const dx = this.x - mouse.x;
      const dy = this.y - mouse.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 120) {
        const force = (120 - dist) / 120 * 0.5;
        this.x += dx / dist * force;
        this.y += dy / dist * force;
      }
    }
    draw() {
      const hue = getHue() + this.hueOffset;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue}, 60%, 60%, ${this.opacity})`;
      ctx.fill();
    }
  }

  // ─── Color from theme ────────────────────────────────────
  function getHue() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--hue-primary').trim();
    return parseInt(raw) || 256;
  }

  function getSecondaryHue() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--hue-secondary').trim();
    return parseInt(raw) || 330;
  }

  // ─── Connections (constellation lines) ──────────────────
  function drawConnections() {
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 140) {
          const alpha = (1 - dist / 140) * 0.15;
          const hue = (getHue() + getSecondaryHue()) / 2;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `hsla(${hue}, 50%, 50%, ${alpha})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    }
  }

  // ─── Init particles ─────────────────────────────────────
  function initParticles() {
    particles = [];
    for (let i = 0; i < COUNT; i++) {
      particles.push(new Particle());
    }
  }

  // ─── Mood reactivity ────────────────────────────────────
  window.__radioParticleSetMood = function(mood) {
    switch (mood) {
      case 'energetic': speedFactor = 2.0; break;
      case 'happy':     speedFactor = 1.4; break;
      case 'calm':      speedFactor = 0.7; break;
      case 'sad':       speedFactor = 0.4; break;
      case 'nostalgic': speedFactor = 0.5; break;
      default:          speedFactor = 1.0; break;
    }
  };

  // ─── Audio reactivity (beat pulse) ──────────────────────
  let audioReact = 0;
  window.__radioParticleBeat = function() {
    audioReact = 1;
  };

  // ─── Loop ────────────────────────────────────────────────
  function loop() {
    ctx.clearRect(0, 0, W, H);

    for (const p of particles) {
      p.update();
      p.draw();
    }

    drawConnections();

    // Audio reaction decay
    if (audioReact > 0) {
      audioReact *= 0.95;
      if (audioReact < 0.01) audioReact = 0;
    }

    animId = requestAnimationFrame(loop);
  }

  // ─── Start ───────────────────────────────────────────────
  initParticles();
  loop();

  // Re-init on resize for uniform distribution
  window.addEventListener('resize', () => {
    // Keep particles in bounds naturally via update()
  });

  // Mouse tracking
  document.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  document.addEventListener('mouseleave', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  });

  // Touch support
  document.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
  });
  document.addEventListener('touchend', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  });

  console.log('✨ 粒子系统已启动');
})();
