import React, { useEffect, useRef } from 'react';

/**
 * Full-bleed cinematic deep-black night sky canvas featuring:
 * - Thousands of tiny realistic stars at staggered brightness tiers
 * - Subtle independent twinkling animations
 * - Distant drifting midnight-blue, violet, and silver nebula haze
 * - Faint diagonal Milky Way dust band rising above the right horizon
 * - Occasional peaceful diagonal shooting stars
 * - Gentle mouse-driven parallax (disabled under prefers-reduced-motion)
 * - Optional scroll-driven warpRef ({ warp, starBoost, spaceShift, travel, particleAlpha })
 *   that turns the SAME continuous starfield into radial light trails and depth-layered
 *   cosmic particles during the Observation -> Exploration telescope transition.
 */
export default function CinematicNightSky({ intensity = 'full', warpRef = null }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: false });
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars = [];
    let cosmicParticles = [];
    let shootingStars = [];
    let nextShootAt = performance.now() + 1400 + Math.random() * 1800;
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;

    const starPalette = [
      [255, 255, 255], // crisp white
      [226, 236, 255], // cool blue-white
      [205, 222, 250], // soft silver-blue
      [246, 240, 255], // faint silver-violet
      [255, 244, 226], // warm distant star
    ];

    const buildStars = () => {
      const area = width * height;
      const densityDiv = intensity === 'subtle' ? 1400 : 880;
      const maxStars = intensity === 'subtle' ? 950 : 1950;
      const count = Math.min(maxStars, Math.max(420, Math.floor(area / densityDiv)));

      stars = Array.from({ length: count }, (_, idx) => {
        // Cluster ~28% of stars along a faint diagonal Milky Way band on the right-upper sky
        const inMilkyWay = idx % 7 < 2;
        let x;
        let y;
        if (inMilkyWay) {
          const u = Math.random();
          const spread = (Math.random() + Math.random() - 1) * width * 0.22;
          x = width * (0.42 + u * 0.62) + spread;
          y = height * (0.92 - u * 1.05) + (Math.random() - 0.5) * height * 0.2;
        } else {
          x = Math.random() * width;
          y = Math.random() * height;
        }

        const roll = Math.random();
        const tier = roll > 0.986 ? 3 : roll > 0.9 ? 2 : 1;
        const depth = tier === 3 ? 1.0 : tier === 2 ? 0.55 : 0.22;
        const r =
          tier === 3
            ? 1.35 + Math.random() * 0.7
            : tier === 2
              ? 0.8 + Math.random() * 0.45
              : 0.35 + Math.random() * 0.42;

        const baseAlpha =
          tier === 3
            ? 0.75 + Math.random() * 0.22
            : tier === 2
              ? 0.36 + Math.random() * 0.34
              : 0.14 + Math.random() * 0.32;

        // Keep left-center calm so hero typography has effortless contrast
        const rgb = starPalette[idx % starPalette.length];

        return {
          x,
          y,
          r,
          baseAlpha,
          phase: Math.random() * Math.PI * 2,
          speed: 0.004 + Math.random() * 0.014,
          twinkleAmp: tier === 3 ? 0.22 : tier === 2 ? 0.18 : 0.1,
          rgb,
          tier,
          depth,
        };
      });

      // Depth-layered cosmic dust particles for the scroll-driven space travel phase
      cosmicParticles = Array.from({ length: intensity === 'subtle' ? 0 : 120 }, (_, idx) => ({
        angle: Math.random() * Math.PI * 2,
        baseRadius: 0.08 + Math.random() * 0.85,
        speed: 0.85 + Math.random() * 1.45,
        size: 0.7 + Math.random() * 1.9,
        alpha: 0.18 + Math.random() * 0.45,
        rgb: starPalette[idx % starPalette.length],
        layer: (idx % 3) + 1,
      }));
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
    };

    const onMouseMove = (e) => {
      pointerX = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    };

    const spawnShootingStar = (now) => {
      const startX = width * (0.22 + Math.random() * 0.72);
      const startY = height * (0.02 + Math.random() * 0.28);
      const angle = (20 + Math.random() * 16) * (Math.PI / 180);
      const speed = 26 + Math.random() * 14;
      shootingStars.push({
        x: startX,
        y: startY,
        vx: -Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 190 + Math.random() * 130,
        life: 0,
        maxLife: 19 + Math.random() * 12,
      });
      // Occasionally fire a quiet companion meteor shortly after
      if (intensity !== 'subtle' && Math.random() < 0.24) {
        nextShootAt = now + 450 + Math.random() * 750;
      } else {
        nextShootAt = now + (intensity === 'subtle' ? 5000 : 2400) + Math.random() * 3400;
      }
    };

    resize();
    window.addEventListener('resize', resize);
    if (!reducedMotion) {
      window.addEventListener('mousemove', onMouseMove, { passive: true });
    }

    const render = (now) => {
      if (!reducedMotion) {
        smoothX += (pointerX - smoothX) * 0.035;
        smoothY += (pointerY - smoothY) * 0.035;
      }

      // Read live scroll-controlled warp state without triggering React re-renders
      const ws = (!reducedMotion && warpRef && warpRef.current)
        ? warpRef.current
        : { warp: 0, starBoost: 1, spaceShift: 0, travel: 0, particleAlpha: 0 };

      const warp = Math.max(0, Math.min(1, ws.warp || 0));
      const starBoost = Math.max(1, Math.min(1.65, ws.starBoost || 1));
      const spaceShift = Math.max(0, Math.min(1, ws.spaceShift || 0));
      const travel = Math.max(0, Math.min(1, ws.travel || 0));
      const particleAlpha = Math.max(0, Math.min(1, ws.particleAlpha || 0));
      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxDim = Math.max(width, height);

      // Deep black primary night sky
      ctx.fillStyle = '#020308';
      ctx.fillRect(0, 0, width, height);

      // Slow subtle atmospheric sky illumination & distant nebula clouds
      const drift = reducedMotion ? 0 : now * 0.000045;
      const nebShiftX = Math.sin(drift) * 28 - smoothX * 12;
      const nebShiftY = Math.cos(drift * 0.8) * 16 - smoothY * 8;

      // Right-upper midnight blue nebula wash smoothly drifts center-wide in Exploration
      const blueCx = width * (0.78 - spaceShift * 0.26) + nebShiftX;
      const blueCy = height * (0.32 + spaceShift * 0.14) + nebShiftY;
      const nebBlue = ctx.createRadialGradient(
        blueCx,
        blueCy,
        0,
        blueCx,
        blueCy,
        maxDim * (0.48 + spaceShift * 0.12)
      );
      nebBlue.addColorStop(0, `rgba(30, 58, 128, ${0.20 + spaceShift * 0.05})`);
      nebBlue.addColorStop(0.45, 'rgba(20, 32, 76, 0.09)');
      nebBlue.addColorStop(1, 'rgba(2, 3, 8, 0)');
      ctx.fillStyle = nebBlue;
      ctx.fillRect(0, 0, width, height);

      // Delicate distant violet nebula whisper shifts subtly for Exploration depth
      const violetCx = width * (0.64 - spaceShift * 0.14) - nebShiftX * 0.7;
      const violetCy = height * (0.22 + spaceShift * 0.24) + nebShiftY * 0.6;
      const nebViolet = ctx.createRadialGradient(
        violetCx,
        violetCy,
        0,
        violetCx,
        violetCy,
        maxDim * (0.36 + spaceShift * 0.1)
      );
      nebViolet.addColorStop(0, `rgba(88, 62, 148, ${0.14 + spaceShift * 0.06})`);
      nebViolet.addColorStop(0.5, 'rgba(46, 30, 88, 0.05)');
      nebViolet.addColorStop(1, 'rgba(2, 3, 8, 0)');
      ctx.fillStyle = nebViolet;
      ctx.fillRect(0, 0, width, height);

      // Subtle silver horizon glow near bottom right fades gently during Exploration
      const horizonFade = 1 - spaceShift * 0.65;
      if (horizonFade > 0.02) {
        const horizonGlow = ctx.createRadialGradient(
          width * 0.72,
          height * 0.94,
          0,
          width * 0.72,
          height * 0.94,
          maxDim * 0.42
        );
        horizonGlow.addColorStop(0, `rgba(130, 160, 210, ${0.14 * horizonFade})`);
        horizonGlow.addColorStop(0.45, `rgba(34, 52, 98, ${0.06 * horizonFade})`);
        horizonGlow.addColorStop(1, 'rgba(2, 3, 8, 0)');
        ctx.fillStyle = horizonGlow;
        ctx.fillRect(0, 0, width, height);
      }

      // Faint diagonal Milky Way dust veil gently rotates toward Exploration framing
      ctx.save();
      ctx.translate(width * (0.72 - spaceShift * 0.22), height * (0.46 + spaceShift * 0.06));
      ctx.rotate(-0.68 + spaceShift * 0.24);
      const mwGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, width * 0.52);
      mwGrad.addColorStop(0, `rgba(176, 198, 240, ${0.055 + spaceShift * 0.02})`);
      mwGrad.addColorStop(0.45, 'rgba(105, 128, 196, 0.025)');
      mwGrad.addColorStop(1, 'rgba(2, 3, 8, 0)');
      ctx.scale(1.4, 0.42);
      ctx.fillStyle = mwGrad;
      ctx.beginPath();
      ctx.arc(0, 0, width * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Thousands of realistic twinkling stars — seamlessly stretch into delicate trails during warp
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (!reducedMotion) {
          s.phase += s.speed;
        }
        const tw = reducedMotion ? 0 : Math.sin(s.phase) * s.twinkleAmp;
        const alpha = Math.max(0.05, Math.min(1, (s.baseAlpha + tw) * starBoost));
        const baseX = s.x - smoothX * s.depth * 14;
        const baseY = s.y - smoothY * s.depth * 10;

        const dx = baseX - cx;
        const dy = baseY - cy;
        const radialScale = 1 + (warp * 0.24 + travel * 0.09) * s.depth;
        const px = cx + dx * radialScale;
        const py = cy + dy * radialScale;
        const [r, g, b] = s.rgb;

        // Delicate radial light trail when traveling through the lens
        if (warp > 0.025 && (s.tier >= 2 || i % 3 === 0)) {
          const dist = Math.hypot(dx, dy) || 1;
          const distFactor = Math.min(1.35, dist / (maxDim * 0.46));
          const trailLen = warp * (12 + s.depth * 86) * distFactor;
          const tx = px - (dx / dist) * trailLen;
          const ty = py - (dy / dist) * trailLen;

          const trailGrad = ctx.createLinearGradient(px, py, tx, ty);
          trailGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(0.95, alpha * (0.45 + warp * 0.55))})`);
          trailGrad.addColorStop(0.55, `rgba(175, 210, 255, ${alpha * warp * 0.28})`);
          trailGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');

          ctx.strokeStyle = trailGrad;
          ctx.lineWidth = s.tier === 3 ? 1.55 : s.tier === 2 ? 1.05 : 0.72;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }

        if (s.tier === 3) {
          const halo = ctx.createRadialGradient(px, py, 0, px, py, s.r * (5.2 + warp * 1.4));
          halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.42})`);
          halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(px, py, s.r * (5.2 + warp * 1.4), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle layered cosmic particles gliding toward the screen during space travel
      if (particleAlpha > 0.015 && cosmicParticles.length > 0) {
        const halfDiag = Math.hypot(cx, cy);
        for (let i = 0; i < cosmicParticles.length; i += 1) {
          const p = cosmicParticles[i];
          const progress = (p.baseRadius + travel * p.speed * (0.55 + p.layer * 0.35)) % 1.15;
          const rad = progress * halfDiag * 1.08;
          const px = cx + Math.cos(p.angle) * rad;
          const py = cy + Math.sin(p.angle) * rad;
          const depthScale = 0.4 + progress * 1.85;
          const edgeFade = progress < 0.14
            ? progress / 0.14
            : progress > 0.85
              ? Math.max(0, (1.15 - progress) / 0.3)
              : 1;
          const pa = p.alpha * particleAlpha * edgeFade;
          if (pa <= 0.01) continue;

          const [r, g, b] = p.rgb;
          const streak = warp * (10 + progress * 48) * (p.layer / 2);
          if (streak > 3) {
            const tx = cx + Math.cos(p.angle) * Math.max(0, rad - streak);
            const ty = cy + Math.sin(p.angle) * Math.max(0, rad - streak);
            const pg = ctx.createLinearGradient(px, py, tx, ty);
            pg.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${pa})`);
            pg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
            ctx.strokeStyle = pg;
            ctx.lineWidth = Math.max(0.65, p.size * 0.52 * depthScale * 0.5);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(tx, ty);
            ctx.stroke();
          }

          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${pa * 0.9})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size * depthScale * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Occasional diagonal shooting stars
      if (!reducedMotion) {
        if (now >= nextShootAt) {
          spawnShootingStar(now);
        }

        for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
          const st = shootingStars[i];
          st.x += st.vx;
          st.y += st.vy;
          st.life += 1;

          const progress = st.life / st.maxLife;
          const opacity = progress < 0.15 ? progress / 0.15 : Math.max(0, 1 - (progress - 0.15) / 0.85);

          const mag = Math.hypot(st.vx, st.vy) || 1;
          const tailX = st.x - (st.vx / mag) * st.length;
          const tailY = st.y - (st.vy / mag) * st.length;

          const grad = ctx.createLinearGradient(st.x, st.y, tailX, tailY);
          grad.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
          grad.addColorStop(0.18, `rgba(219, 234, 254, ${opacity * 0.72})`);
          grad.addColorStop(0.55, `rgba(147, 197, 253, ${opacity * 0.22})`);
          grad.addColorStop(1, 'rgba(147, 197, 253, 0)');

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.65;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(st.x, st.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();

          // Subtle luminous meteor head halo
          const headGlow = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, 6);
          headGlow.addColorStop(0, `rgba(255, 255, 255, ${opacity * 0.95})`);
          headGlow.addColorStop(1, 'rgba(191, 219, 254, 0)');
          ctx.fillStyle = headGlow;
          ctx.beginPath();
          ctx.arc(st.x, st.y, 6, 0, Math.PI * 2);
          ctx.fill();

          if (st.life >= st.maxLife) {
            shootingStars.splice(i, 1);
          }
        }
      }

      if (!reducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    render(performance.now());

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [intensity, warpRef]);

  return (
    <canvas
      ref={canvasRef}
      className="stellar-night-canvas"
      aria-hidden="true"
    />
  );
}
