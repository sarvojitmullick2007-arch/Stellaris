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

function isTypingElement(el) {
  return Boolean(el && el.closest && el.closest(TEXT_INPUT_SELECTOR));
}

function isInOpenDialog(el) {
  return Boolean(el && el.closest && el.closest(MODAL_DIALOG_SELECTOR));
}

function isNativePickerElement(el) {
  if (!el || !el.closest) return false;
  if (el.closest(NATIVE_PICKER_SELECTOR)) return true;
  const label = el.closest('label');
  return Boolean(
    label && label.control && label.control.matches && label.control.matches(NATIVE_PICKER_SELECTOR)
  );
}

function getInteractiveState(el) {
  if (!el || !el.closest) return { interactive: false, disabled: false };
  const target = el.closest(INTERACTIVE_SELECTOR);
  if (!target) return { interactive: false, disabled: false };
  const disabled = Boolean(target.disabled || target.getAttribute('aria-disabled') === 'true');
  return { interactive: !disabled, disabled };
}

function getTargetAtPoint(x, y, fallback) {
  if (
    x >= 0 &&
    y >= 0 &&
    x <= window.innerWidth &&
    y <= window.innerHeight &&
    typeof document.elementFromPoint === 'function'
  ) {
    return document.elementFromPoint(x, y) || fallback || null;
  }
  return fallback || null;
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
    const anyFineQuery = window.matchMedia('(any-pointer: fine)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const starEl = starRef.current;
    const trailCanvas = trailRef.current;
    if (!starEl) return undefined;

    let visible = false;
    let activeFine = false;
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

    const enableBodyCursor = () => {
      if (anyFineQuery.matches && activeFine && !nativePopupOpen) {
        document.body.classList.add('has-star-cursor');
      }
    };

    const disableBodyCursor = () => {
      document.body.classList.remove('has-star-cursor');
    };

    const setClasses = () => {
      const hiddenForNative = overNativePicker || nativePopupOpen || overDialog || overText;
      const show = activeFine && visible && !hiddenForNative && !typingHidden;
      starEl.classList.toggle('is-native-hidden', overNativePicker || nativePopupOpen);
      starEl.classList.toggle('is-visible', show);
      starEl.classList.toggle('is-hover', show && interactive);
      starEl.classList.toggle('is-disabled', show && disabled);
      starEl.classList.toggle('is-pressed', show && pressed);
    };

    const positionStar = (x, y) => {
      starEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const syncTargetState = (fallback) => {
      const target = getTargetAtPoint(pointerX, pointerY, fallback);
      overDialog = isInOpenDialog(target);
      overNativePicker = isNativePickerElement(target);
      overText = !overNativePicker && isTypingElement(target);
      const state =
        overText || overDialog || overNativePicker
          ? { interactive: false, disabled: false }
          : getInteractiveState(target);
      interactive = state.interactive;
      disabled = state.disabled;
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

    const clearTrail = () => {
      sparks = [];
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      if (ctx) {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    const hideImmediatelyForNativePopup = () => {
      nativePopupOpen = true;
      visible = false;
      pressed = false;
      disableBodyCursor();
      clearTrail();
      setClasses();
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

    const onReducedMotionChange = (e) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        clearTrail();
      } else if (trailCanvas) {
        resizeCanvas();
      }
    };

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch') {
        activeFine = false;
        visible = false;
        disableBodyCursor();
        clearTrail();
        setClasses();
        return;
      }

      activeFine = true;
      nativePopupOpen = false;
      pointerX = e.clientX;
      pointerY = e.clientY;
      visible = true;
      typingHidden = false;
      enableBodyCursor();

      syncTargetState(e.target);
      positionStar(pointerX, pointerY);
      setClasses();

      if (overNativePicker || overText || overDialog) {
        clearTrail();
      } else if (!reducedMotion) {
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
      if (e.pointerType === 'touch') {
        activeFine = false;
        visible = false;
        disableBodyCursor();
        clearTrail();
        setClasses();
        return;
      }
      if (isNativePickerElement(e.target)) {
        hideImmediatelyForNativePopup();
        return;
      }
      activeFine = true;
      nativePopupOpen = false;
      pointerX = e.clientX;
      pointerY = e.clientY;
      visible = true;
      pressed = true;
      enableBodyCursor();
      syncTargetState(e.target);
      positionStar(pointerX, pointerY);
      setClasses();
      if (!overText && !overDialog && !overNativePicker && !typingHidden && !disabled) {
        spawnSparks(e.clientX, e.clientY, 6, true);
        ensureLoop();
      }
    };

    const onNativeChange = (e) => {
      if (isNativePickerElement(e.target)) {
        hideImmediatelyForNativePopup();
      }
    };

    const onPointerUp = () => {
      pressed = false;
      setClasses();
    };

    const onPointerLeave = () => {
      visible = false;
      pressed = false;
      disableBodyCursor();
      clearTrail();
      setClasses();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        onPointerLeave();
      }
    };

    const onScroll = () => {
      if (!visible || !activeFine) return;
      syncTargetState(null);
      if (overNativePicker) clearTrail();
      setClasses();
    };

    const onKeyDown = (e) => {
      if (
        isNativePickerElement(document.activeElement) &&
        (e.key === 'Enter' ||
          e.key === ' ' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowUp' ||
          (e.altKey && e.key === 'ArrowDown'))
      ) {
        hideImmediatelyForNativePopup();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Tab' || e.key === 'Escape') {
        typingHidden = false;
        setClasses();
        return;
      }
      if (overText && isTypingElement(document.activeElement)) {
        typingHidden = true;
        setClasses();
      }
    };

    const onFocusOut = () => {
      typingHidden = false;
      setClasses();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('change', onNativeChange, { passive: true, capture: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.addEventListener('mouseleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onPointerLeave);
    window.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
    window.addEventListener('focusout', onFocusOut, { passive: true });
    reducedMotionQuery.addEventListener?.('change', onReducedMotionChange);

    return () => {
      disableBodyCursor();
      clearTrail();
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('change', onNativeChange, { capture: true });
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('mouseleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('focusout', onFocusOut);
      reducedMotionQuery.removeEventListener?.('change', onReducedMotionChange);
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
