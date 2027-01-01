import { useEffect, useRef } from 'react';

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

const MODAL_DIALOG_SELECTOR = 'dialog[open]';

const NATIVE_PICKER_SELECTOR = [
  'select',
  'input[type="date"]',
  'input[type="time"]',
  'input[type="datetime-local"]',
  'input[type="month"]',
  'input[type="week"]',
  'input[type="color"]',
  'input[type="file"]',
].join(', ');

const NATIVE_OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);
const SPARK_TINTS = ['rgba(191,219,254,', 'rgba(255,255,255,', 'rgba(226,232,240,'];
const MAX_SPARKS = 72;

const matchesClosest = (el, selector) => Boolean(el?.closest?.(selector));

function isNativePickerElement(el) {
  if (!el?.closest) return false;
  if (el.closest(NATIVE_PICKER_SELECTOR)) return true;
  const control = el.closest('label')?.control;
  return Boolean(control?.matches?.(NATIVE_PICKER_SELECTOR));
}

function getInteractiveState(el) {
  const target = el?.closest?.(INTERACTIVE_SELECTOR);
  if (!target) return { interactive: false, disabled: false };
  const disabled = Boolean(target.disabled || target.getAttribute('aria-disabled') === 'true');
  return { interactive: !disabled, disabled };
}

/**
 * Global celestial 4-point star cursor active across the entire STELLARIS site.
 * Automatically restores native cursors on touch devices, while typing inside
 * text inputs/textareas/contenteditable regions, over native OS popups (<select>,
 * date/time/color/file pickers), and inside top-layer modal dialogs.
 */
export default function StarCursor() {
  const starRef = useRef(null);
  const trailRef = useRef(null);

  useEffect(() => {
    const starEl = starRef.current;
    if (!starEl) return undefined;

    const anyFineQuery = window.matchMedia('(any-pointer: fine)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const trailCanvas = trailRef.current;
    const controller = new AbortController();
    const { signal } = controller;

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let visible = false;
    let activeFine = false;
    let bodyCursorOn = false;
    let overText = false;
    let overDialog = false;
    let overNativePicker = false;
    let nativePopupOpen = false;
    let typingHidden = false;
    let pressed = false;
    let pointerX = -100;
    let pointerY = -100;
    let lastTrailX = -100;
    let lastTrailY = -100;
    let interactive = false;
    let disabled = false;
    let reducedMotion = reducedMotionQuery.matches;
    let lastClassMask = -1;

    const setBodyCursor = (enabled) => {
      if (enabled === bodyCursorOn) return;
      bodyCursorOn = enabled;
      document.body.classList.toggle('has-star-cursor', enabled);
    };

    const syncClasses = () => {
      const nativeHidden = overNativePicker || nativePopupOpen;
      const show = activeFine && visible && !nativeHidden && !overDialog && !overText && !typingHidden;
      const mask =
        (nativeHidden ? 1 : 0) |
        (show ? 2 : 0) |
        (show && interactive ? 4 : 0) |
        (show && disabled ? 8 : 0) |
        (show && pressed ? 16 : 0);

      if (mask === lastClassMask) return;
      lastClassMask = mask;
      starEl.classList.toggle('is-native-hidden', nativeHidden);
      starEl.classList.toggle('is-visible', show);
      starEl.classList.toggle('is-hover', show && interactive);
      starEl.classList.toggle('is-disabled', show && disabled);
      starEl.classList.toggle('is-pressed', show && pressed);
    };

    const syncTargetState = (fallback) => {
      const target =
        pointerX >= 0 && pointerY >= 0 && pointerX <= viewW && pointerY <= viewH
          ? document.elementFromPoint(pointerX, pointerY) || fallback
          : fallback;
      overDialog = matchesClosest(target, MODAL_DIALOG_SELECTOR);
      overNativePicker = isNativePickerElement(target);
      overText = !overNativePicker && matchesClosest(target, TEXT_INPUT_SELECTOR);
      const state =
        overText || overDialog || overNativePicker
          ? { interactive: false, disabled: false }
          : getInteractiveState(target);
      interactive = state.interactive;
      disabled = state.disabled;
    };

    const moveStarIfVisible = () => {
      if (activeFine && visible && !overNativePicker && !nativePopupOpen && !overDialog && !overText && !typingHidden) {
        starEl.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;
      }
    };

    // Subtle trailing stardust sparks (skipped for prefers-reduced-motion)
    let ctx = null;
    let sparks = [];
    let animId = null;

    const resizeCanvas = () => {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      if (!trailCanvas || reducedMotion) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      trailCanvas.width = Math.floor(viewW * dpr);
      trailCanvas.height = Math.floor(viewH * dpr);
      trailCanvas.style.width = `${viewW}px`;
      trailCanvas.style.height = `${viewH}px`;
      ctx = trailCanvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const clearTrail = () => {
      if (sparks.length === 0 && !animId) return;
      sparks.length = 0;
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      if (ctx) ctx.clearRect(0, 0, viewW, viewH);
    };

    const hideCursor = (markNativePopup = false) => {
      if (markNativePopup) nativePopupOpen = true;
      visible = false;
      pressed = false;
      setBodyCursor(false);
      clearTrail();
      syncClasses();
    };

    const spawnSparks = (x, y, count, burst = false) => {
      if (reducedMotion || !ctx) return;
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = burst ? 0.6 + Math.random() * 1.9 : 0.15 + Math.random() * 0.45;
        const spread = burst ? 4 : 6;
        sparks.push({
          x: x + (Math.random() - 0.5) * spread,
          y: y + (Math.random() - 0.5) * spread,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: burst ? 0.9 + Math.random() * 1.5 : 0.6 + Math.random() * 1.1,
          life: 0,
          maxLife: (burst ? 22 : 18) + Math.random() * 14,
          color: SPARK_TINTS[i % 3],
        });
      }
      if (sparks.length > MAX_SPARKS) {
        sparks.splice(0, sparks.length - MAX_SPARKS);
      }
      if (!animId) animId = requestAnimationFrame(renderTrail);
    };

    const renderTrail = () => {
      if (!ctx || reducedMotion) {
        animId = null;
        return;
      }
      ctx.clearRect(0, 0, viewW, viewH);

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.96;
        s.vy *= 0.96;
        s.life += 1;

        if (s.life >= s.maxLife) {
          const last = sparks.pop();
          if (i < sparks.length) sparks[i] = last;
          continue;
        }

        const t = s.life / s.maxLife;
        ctx.fillStyle = `${s.color}${(1 - t) * 0.72})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      animId = sparks.length > 0 ? requestAnimationFrame(renderTrail) : null;
    };

    const disableForTouch = () => {
      activeFine = false;
      hideCursor(false);
    };

    const onReducedMotionChange = (e) => {
      reducedMotion = e.matches;
      if (reducedMotion) clearTrail();
      else resizeCanvas();
    };

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch') {
        disableForTouch();
        return;
      }

      activeFine = true;
      nativePopupOpen = false;
      pointerX = e.clientX;
      pointerY = e.clientY;
      visible = true;
      typingHidden = false;
      setBodyCursor(anyFineQuery.matches);

      syncTargetState(e.target);
      syncClasses();
      moveStarIfVisible();

      if (overNativePicker || overText || overDialog) {
        clearTrail();
      } else if (!reducedMotion) {
        const dist = Math.hypot(pointerX - lastTrailX, pointerY - lastTrailY);
        if (dist > 14) {
          lastTrailX = pointerX;
          lastTrailY = pointerY;
          spawnSparks(pointerX, pointerY, dist > 38 ? 2 : 1, false);
        }
      }
    };

    const onPointerDown = (e) => {
      if (e.pointerType === 'touch') {
        disableForTouch();
        return;
      }
      if (isNativePickerElement(e.target)) {
        hideCursor(true);
        return;
      }
      activeFine = true;
      nativePopupOpen = false;
      pointerX = e.clientX;
      pointerY = e.clientY;
      visible = true;
      pressed = true;
      setBodyCursor(anyFineQuery.matches);
      syncTargetState(e.target);
      syncClasses();
      moveStarIfVisible();
      if (!overText && !overDialog && !overNativePicker && !typingHidden && !disabled) {
        spawnSparks(pointerX, pointerY, 6, true);
      }
    };

    const onPointerUp = () => {
      if (!pressed) return;
      pressed = false;
      syncClasses();
    };

    const onNativeChange = (e) => {
      if (isNativePickerElement(e.target)) hideCursor(true);
    };

    const onScroll = () => {
      if (!visible || !activeFine) return;
      syncTargetState(null);
      if (overNativePicker) clearTrail();
      syncClasses();
    };

    const onKeyDown = (e) => {
      if (
        isNativePickerElement(document.activeElement) &&
        (NATIVE_OPEN_KEYS.has(e.key) || (e.altKey && e.key === 'ArrowDown'))
      ) {
        hideCursor(true);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Tab' || e.key === 'Escape') {
        typingHidden = false;
        syncClasses();
      } else if (overText && matchesClosest(document.activeElement, TEXT_INPUT_SELECTOR)) {
        typingHidden = true;
        syncClasses();
      }
    };

    const onFocusOut = () => {
      if (!typingHidden) return;
      typingHidden = false;
      syncClasses();
    };

    const onVisibilityChange = () => {
      if (document.hidden) hideCursor(false);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { signal });
    window.addEventListener('pointermove', onPointerMove, { passive: true, signal });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true, signal });
    window.addEventListener('change', onNativeChange, { passive: true, capture: true, signal });
    window.addEventListener('pointerup', onPointerUp, { passive: true, signal });
    window.addEventListener('pointercancel', onPointerUp, { passive: true, signal });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true, signal });
    document.addEventListener('mouseleave', () => hideCursor(false), { signal });
    document.addEventListener('visibilitychange', onVisibilityChange, { signal });
    window.addEventListener('blur', () => hideCursor(false), { signal });
    window.addEventListener('keydown', onKeyDown, { passive: true, capture: true, signal });
    window.addEventListener('focusout', onFocusOut, { passive: true, signal });
    reducedMotionQuery.addEventListener?.('change', onReducedMotionChange);

    return () => {
      controller.abort();
      reducedMotionQuery.removeEventListener?.('change', onReducedMotionChange);
      setBodyCursor(false);
      clearTrail();
    };
  }, []);

  return (
    <div className="star-cursor-layer" aria-hidden="true">
      <canvas ref={trailRef} className="star-cursor-trail" />
      <div ref={starRef} className="star-cursor">
        <span className="star-cursor-halo" />
        <svg viewBox="0 0 28 28" className="star-cursor-svg" fill="none">
          <defs>
            <radialGradient id="starCursorGrad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="52%" stopColor="#e2eeff" />
              <stop offset="100%" stopColor="#93c5fd" />
            </radialGradient>
          </defs>
          <path
            d="M14 1.5 L16.2 11.8 L26.5 14 L16.2 16.2 L14 26.5 L11.8 16.2 L1.5 14 L11.8 11.8 Z"
            fill="url(#starCursorGrad)"
          />
          <circle cx="14" cy="14" r="1.9" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
}
