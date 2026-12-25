import React, { useEffect, useRef } from 'react';

/**
 * Multi-depth astronomical starfield canvas with subtle twinkling,
 * faint Milky Way dust gradient, bright-star diffraction spikes,
 * and faint constellation threads. Respects prefers-reduced-motion.
 */
export default function StarfieldBg() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const buildScene = () => {
      const count = Math.min(220, Math.floor((width * height) / 8500));
      const palette = [
        [226, 240, 255],
        [248, 250, 255],
        [186, 224, 255],
        [253, 232, 198],
      ];

      const stars = Array.from({ length: count }, (_, idx) => {
        const tier = idx < 7 ? 'hero' : idx < 45 ? 'mid' : 'deep';
        const rgb = palette[idx % palette.length];
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: tier === 'hero' ? 1.7 + Math.random() * 0.7 : tier === 'mid' ? 1.0 + Math.random() * 0.5 : 0.4 + Math.random() * 0.55,
          baseAlpha: tier === 'hero' ? 0.78 : tier === 'mid' ? 0.46 : 0.22 + Math.random() * 0.2,
          phase: Math.random() * Math.PI * 2,
          speed: 0.004 + Math.random() * 0.01,
          rgb,
          tier,
        };
      });

      const anchors = stars.slice(0, 18);
      const links = [];
      for (let i = 0; i < anchors.length; i++) {
        for (let j = i + 1; j < anchors.length; j++) {
          const dx = anchors[i].x - anchors[j].x;
          const dy = anchors[i].y - anchors[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist > 70 && dist < 210 && links.length < 11) {
            links.push([anchors[i], anchors[j]]);
          }
        }
      }

      return { stars, links };
    };

    let scene = buildScene();

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      scene = buildScene();
    };
    window.addEventListener('resize', onResize);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      const dust = ctx.createLinearGradient(0, height * 0.15, width, height * 0.85);
      dust.addColorStop(0, 'rgba(56, 189, 248, 0)');
      dust.addColorStop(0.5, 'rgba(99, 102, 241, 0.035)');
      dust.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = dust;
      ctx.fillRect(0, 0, width, height);

      ctx.lineWidth = 0.6;
      for (const [a, b] of scene.links) {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (const s of scene.stars) {
        if (!reducedMotion) s.phase += s.speed;
        const twinkle = reducedMotion ? 0 : Math.sin(s.phase) * 0.16;
        const alpha = Math.max(0.08, Math.min(0.95, s.baseAlpha + twinkle));
        const [r, g, b] = s.rgb;

        if (s.tier === 'hero') {
          const halo = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 5.5);
          halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.5})`);
          halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 5.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.34})`;
          ctx.lineWidth = 0.7;
          const spike = s.r * 4.2;
          ctx.beginPath();
          ctx.moveTo(s.x - spike, s.y);
          ctx.lineTo(s.x + spike, s.y);
          ctx.moveTo(s.x, s.y - spike);
          ctx.lineTo(s.x, s.y + spike);
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        animId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="starfield-canvas" aria-hidden="true" />;
}
