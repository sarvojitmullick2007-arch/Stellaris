import React, { useEffect, useRef } from 'react';

const TEXT_INPUT_SELECTOR = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):not([type="color"]):not([type="image"])',
  'textarea',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[role="textbox"]',
].join(', ');

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'select',
  'summary',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="option"]',
  '[role="menuitem"]',
  '[role="tab"]',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="range"]',
  'input[type="file"]',
  'input[type="color"]',
].join(', ');

function isTypingElement(el) {
  return Boolean(el && el.closest && el.closest(TEXT_INPUT_SELECTOR));
}

function getInteractiveState(el) {
  if (!el || !el.closest) return { interactive: false, disabled: false };
  const target = el.closest(INTERACTIVE_SELECTOR);
  if (!target) return { interactive: false, disabled: false };
  const disabled = Boolean(target.disabled || target.getAttribute('aria-disabled') === 'true');
  return { interactive: !disabled, disabled };
}

/**
 * Global celestial 4-point star cursor active across the entire STELLARIS site.
 * Automatically restores the native I-beam text cursor while hovering or typing
 * inside text inputs, textareas, and contenteditable regions.
 */
export default function StarCursor() {
  const starRef = useRef(null);
  const trailRef = useRef(null);

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const starEl = starRef.current;
    const trailCanvas = trailRef.current;
    if (!starEl) return undefined;

    document.body.classList.add('has-star-cursor');

    let visible = false;
    let overText = false;
    let typingHidden = false;
    let pressed = false;
    let pointerX = -100;
    let pointerY = -100;
    let lastTrailX = -100;
    let lastTrailY = -100;
    let interactive = false;
    let disabled = false;

    const setClasses = () => {
      const show = visible && !overText && !typingHidden;
      starEl.classList.toggle('is-visible', show);
      starEl.classList.toggle('is-hover', show && interactive);
      starEl.classList.toggle('is-disabled', show && disabled);
      starEl.classList.toggle('is-pressed', show && pressed);
    };

    const positionStar = (x, y) => {
      starEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    // Subtle trailing stardust sparks (skipped for prefers-reduced-motion)
    let ctx = null;
    let sparks = [];
    let animId = null;

    const resizeCanvas = () => {
      if (!trailCanvas || reducedMotion) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      trailCanvas.width = Math.floor(window.innerWidth * dpr);
      trailCanvas.height = Math.floor(window.innerHeight * dpr);
      trailCanvas.style.width = `${window.innerWidth}px`;
      trailCanvas.style.height = `${window.innerHeight}px`;
      ctx = trailCanvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnSparks = (x, y, count, burst = false) => {
      if (reducedMotion || !ctx) return;
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = burst ? 0.6 + Math.random() * 1.9 : 0.15 + Math.random() * 0.45;
        sparks.push({
          x: x + (Math.random() - 0.5) * (burst ? 4 : 6),
          y: y + (Math.random() - 0.5) * (burst ? 4 : 6),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: burst ? 0.9 + Math.random() * 1.5 : 0.6 + Math.random() * 1.1,
          life: 0,
          maxLife: burst ? 22 + Math.random() * 14 : 18 + Math.random() * 14,
          tint: i % 3 === 0 ? '191, 219, 254' : i % 3 === 1 ? '255, 255, 255' : '226, 232, 240',
        });
      }
      if (sparks.length > 72) {
        sparks = sparks.slice(sparks.length - 72);
      }
    };

    const renderTrail = () => {
      if (!ctx || reducedMotion) return;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.96;
        s.vy *= 0.96;
        s.life += 1;

        const t = s.life / s.maxLife;
        const alpha = Math.max(0, (1 - t) * 0.72);
        const r = s.size * (1 - t * 0.4);

        ctx.fillStyle = `rgba(${s.tint}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
        }
      }

      if (sparks.length > 0) {
        animId = requestAnimationFrame(renderTrail);
      } else {
        animId = null;
      }
    };

    const ensureLoop = () => {
      if (!reducedMotion && ctx && !animId && sparks.length > 0) {
        animId = requestAnimationFrame(renderTrail);
      }
    };

    if (!reducedMotion && trailCanvas) {
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);
    }

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch') return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      visible = true;
      typingHidden = false;

      const target = document.elementFromPoint(pointerX, pointerY) || e.target;
      overText = isTypingElement(target);
      const state = overText ? { interactive: false, disabled: false } : getInteractiveState(target);
      interactive = state.interactive;
      disabled = state.disabled;

      positionStar(pointerX, pointerY);
      setClasses();

      if (!overText && !reducedMotion) {
        const dist = Math.hypot(pointerX - lastTrailX, pointerY - lastTrailY);
        if (dist > 14) {
          lastTrailX = pointerX;
          lastTrailY = pointerY;
          spawnSparks(pointerX, pointerY, dist > 38 ? 2 : 1, false);
          ensureLoop();
        }
      }
    };

    const onPointerDown = (e) => {
      if (e.pointerType === 'touch') return;
      pressed = true;
      const target = e.target;
      overText = isTypingElement(target);
      setClasses();
      if (!overText && !typingHidden && !disabled) {
        spawnSparks(e.clientX, e.clientY, 6, true);
        ensureLoop();
      }
    };

    const onPointerUp = () => {
      pressed = false;
      setClasses();
    };

    const onPointerLeave = () => {
      visible = false;
      setClasses();
    };

    const onKeyDown = () => {
      if (isTypingElement(document.activeElement)) {
        typingHidden = true;
        setClasses();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);
    window.addEventListener('keydown', onKeyDown, { passive: true });

    return () => {
      document.body.classList.remove('has-star-cursor');
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div className="star-cursor-layer" aria-hidden="true">
      <canvas ref={trailRef} className="star-cursor-trail" />
      <div ref={starRef} className="star-cursor">
        <span className="star-cursor-halo" />
        <svg viewBox="0 0 28 28" className="star-cursor-svg" fill="none">
          <path
            d="M14 1.5 L16.2 11.8 L26.5 14 L16.2 16.2 L14 26.5 L11.8 16.2 L1.5 14 L11.8 11.8 Z"
            fill="url(#starCursorGrad)"
          />
          <circle cx="14" cy="14" r="1.9" fill="#ffffff" />
          <defs>
            <radialGradient id="starCursorGrad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="52%" stopColor="#e2eeff" />
              <stop offset="100%" stopColor="#93c5fd" />
            </radialGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}
