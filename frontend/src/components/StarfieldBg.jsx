import React, { useEffect, useRef } from 'react';

// The catalog is a decorative equatorial panorama, independent of site telemetry.
// Source and format are documented in public/stars-LICENSE.txt.
const colors = ['#bad8ff', '#e5efff', '#fff6df', '#ffca94'];

function makeHalo(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext('2d');
  const light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, color);
  light.addColorStop(.16, color + '55');
  light.addColorStop(.48, color + '15');
  light.addColorStop(1, color + '00');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 64, 64);
  return sprite;
}

export default function StarfieldBg({ paused }) {
  const ref = useRef(null);
  const syncMotion = useRef(null);
  useEffect(() => { syncMotion.current?.(); }, [paused]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const controller = new AbortController();
    const halos = colors.map(makeHalo);
    let stars = [];
    let frame, previous, width, height, scale;
    let elapsed = 0;

    // A short decorative meteor across the open sky, separate from catalog stars.
    function meteor() {
      const t = (elapsed - 2) % 18;
      if (t <= 0 || t >= 1.35 || motion.matches) return;
      const cycle = Math.floor((elapsed - 2) / 18);
      const travel = Math.min(width * .55, 510);
      const length = travel * .34;
      ctx.save();
      ctx.translate(width * (.97 - .07 * (cycle % 3)) - t * travel * .68,
        height * (width < 820 ? .57 : .09) + t * travel * .23);
      ctx.rotate(-.326);
      ctx.globalAlpha = .88 * Math.sin(Math.PI * t / 1.35);
      const trail = ctx.createLinearGradient(0, 0, length, 0);
      trail.addColorStop(0, '#fff8e4');
      trail.addColorStop(.25, '#bde3ff99');
      trail.addColorStop(1, '#82bbff00');
      ctx.fillStyle = trail;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(length, 0);
      ctx.lineTo(0, 1);
      ctx.fill();
      ctx.drawImage(halos[1], -11, -11, 22, 22);
      ctx.restore();
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-0.18);
      const center = 77 - elapsed * .44;
      for (const star of stars) {
        const delta = star.ra - center;
        const x = (delta - 360 * Math.round(delta / 360)) * scale;
        if (Math.abs(x) > width / 2 + height * .1 + 24) continue;
        const y = -star.dec * scale;
        if (Math.abs(y) > height / 2 + width * .1 + 24) continue;

        const shimmer = Math.sin(star.phase + elapsed * star.speed);
        ctx.globalAlpha = Math.min(1, star.alpha * (1 + .26 * shimmer));
        const r = star.radius;
        ctx.fillStyle = colors[star.tint];
        if (star.mag < 3.8) {
          const h = r * (8 + shimmer);
          ctx.drawImage(halos[star.tint], x - h, y - h, h * 2, h * 2);
          if (star.mag < 1.8) {
            ctx.fillRect(x - r * 3, y - .25, r * 6, .5);
            ctx.fillRect(x - .25, y - r * 3, .5, r * 6);
          }
        }
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
      meteor();
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      scale = Math.max(width / 136, (height + width * .18) / 98);
      draw();
    }

    function tick(now) {
      if (now - previous >= 1000 / 30 - 1) {
        elapsed += Math.min(now - previous, 100) / 1000;
        previous = now;
        draw();
      }
      frame = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(frame);
      if (!stars.length || document.hidden || motion.matches || canvas.dataset.paused === 'true') return;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }

    syncMotion.current = sync;
    window.addEventListener('resize', resize);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    fetch('/stars.json', { signal: controller.signal })
      .then(response => response.json())
      .then(rows => {
        if (controller.signal.aborted) return;
        stars = rows.map(([ra, dec, mag, bv], index) => ({
          ra, dec, mag,
          tint: bv < .1 ? 0 : bv < .6 ? 1 : bv < 1.1 ? 2 : 3,
          radius: .49 + Math.max(0, 6 - mag) ** 1.38 * .125,
          alpha: Math.min(.96, .34 + (6 - mag) * .15),
          phase: index * 2.4,
          speed: 1.1 + (index % 19) / 12,
        }));
        resize();
        sync();
      })
      .catch(error => {
        if (!controller.signal.aborted) console.warn('Unable to load star background', error);
      });

    return () => {
      controller.abort();
      syncMotion.current = null;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return <canvas ref={ref} className="starfield-canvas" data-paused={paused} aria-hidden="true" />;
}
