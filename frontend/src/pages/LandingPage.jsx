import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import CinematicNightSky from '../components/CinematicNightSky';
import TelescopeScene from '../components/TelescopeScene';

gsap.registerPlugin(ScrollTrigger);

function StellarisEmblem({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="10.5" stroke="rgba(226, 232, 240, 0.55)" strokeWidth="0.9" />
      <path d="M14 4.5 L15.6 12.4 L23.5 14 L15.6 15.6 L14 23.5 L12.4 15.6 L4.5 14 L12.4 12.4 Z" fill="#f8fafc" fillOpacity="0.9" />
    </svg>
  );
}

export default function LandingPage({ onGetStarted }) {
  const [scrolled, setScrolled] = useState(false);

  // Shared mutable state read directly inside CinematicNightSky's rAF loop (zero React re-renders)
  const warpRef = useRef({
    warp: 0,
    starBoost: 1,
    spaceShift: 0,
    travel: 0,
    particleAlpha: 0,
  });

  const journeyRef = useRef(null);
  const stageRef = useRef(null);
  const heroCopyRef = useRef(null);
  const scrollHintRef = useRef(null);
  const heroVisualRef = useRef(null);
  const lensAnchorRef = useRef(null);
  const lensBloomRef = useRef(null);
  const lensIrisRef = useRef(null);
  const lensCoreRef = useRef(null);
  const lensSpikeHRef = useRef(null);
  const lensSpikeVRef = useRef(null);
  const spaceVeilRef = useRef(null);
  const exploreLayerRef = useRef(null);
  const orbitArtRef = useRef(null);
  const eyebrowRef = useRef(null);
  const exploreTitleRef = useRef(null);
  const pillarsRef = useRef(null);
  const exploreTriggerRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const journey = journeyRef.current;
    if (!stage || !journey) return undefined;

    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const resetWarp = () => {
        warpRef.current.warp = 0;
        warpRef.current.starBoost = 1;
        warpRef.current.spaceShift = 0;
        warpRef.current.travel = 0;
        warpRef.current.particleAlpha = 0;
      };
      resetWarp();

      const getEyepieceCoords = () => {
        const stageRect = stage.getBoundingClientRect();
        const svgEl = stage.querySelector('.telescope-svg');
        const svgRect = svgEl ? svgEl.getBoundingClientRect() : stageRect;
        const target = stage.querySelector('#eyepiece-target');

        if (target && svgRect.width > 0 && svgRect.height > 0) {
          const r = target.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          return {
            stageX: cx - stageRect.left,
            stageY: cy - stageRect.top,
            svgOriginX: cx - svgRect.left,
            svgOriginY: cy - svgRect.top,
            dxToCenter: stageRect.width / 2 - (cx - stageRect.left),
            dyToCenter: stageRect.height / 2 - (cy - stageRect.top),
          };
        }

        return {
          stageX: stageRect.width * 0.68,
          stageY: stageRect.height * 0.52,
          svgOriginX: svgRect.width * 0.68,
          svgOriginY: svgRect.height * 0.52,
          dxToCenter: -stageRect.width * 0.18,
          dyToCenter: -stageRect.height * 0.02,
        };
      };

      let coords = getEyepieceCoords();

      const applyLensOrigin = () => {
        coords = getEyepieceCoords();
        const svgEl = stage.querySelector('.telescope-svg');
        if (svgEl) {
          gsap.set(svgEl, { transformOrigin: `${coords.svgOriginX}px ${coords.svgOriginY}px` });
        }
        if (lensAnchorRef.current) {
          gsap.set(lensAnchorRef.current, {
            left: `${coords.stageX}px`,
            top: `${coords.stageY}px`,
            x: 0,
            y: 0,
          });
        }
      };

      applyLensOrigin();

      const observerEl = stage.querySelector('.scroll-observer');
      const telescopeEl = stage.querySelector('.scroll-telescope');
      const tripodEl = stage.querySelector('.scroll-tripod');
      const ridgeEl = stage.querySelector('.scroll-ridge');
      const svgEl = stage.querySelector('.telescope-svg');
      const pillarItems = pillarsRef.current
        ? Array.from(pillarsRef.current.querySelectorAll('.journey-pillar'))
        : [];

      // Explicit initial resting states for deterministic scrub forward & reverse
      gsap.set(exploreLayerRef.current, { opacity: 0, pointerEvents: 'none' });
      gsap.set(eyebrowRef.current, { opacity: 0, y: 20 });
      gsap.set(exploreTitleRef.current, { opacity: 0, y: 26 });
      gsap.set(pillarItems, { opacity: 0, y: 26 });
      gsap.set(orbitArtRef.current, { opacity: 0, scale: 0.9 });
      gsap.set(lensCoreRef.current, { opacity: 0, scale: 0.25 });
      gsap.set(lensBloomRef.current, { opacity: 0, scale: 0.15 });
      gsap.set(lensIrisRef.current, { opacity: 0, scale: 0.08 });
      gsap.set([lensSpikeHRef.current, lensSpikeVRef.current], { opacity: 0, scaleX: 0.1, scaleY: 0.1 });
      gsap.set(spaceVeilRef.current, { opacity: 0 });

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: journey,
          start: 'top top',
          end: '+=240%',
          pin: stage,
          scrub: 0.72,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onRefreshInit: () => {
            if (svgEl) gsap.set(svgEl, { clearProps: 'transform' });
            if (telescopeEl) gsap.set(telescopeEl, { clearProps: 'transform' });
            if (observerEl) gsap.set(observerEl, { clearProps: 'transform' });
          },
          onRefresh: () => {
            applyLensOrigin();
          },
          onUpdate: (self) => {
            if (exploreLayerRef.current) {
              exploreLayerRef.current.style.pointerEvents = self.progress > 0.74 ? 'auto' : 'none';
            }
          },
        },
      });

      exploreTriggerRef.current = tl.scrollTrigger;

      // === PHASE 1 (0.00 -> 0.28): HERO EXIT — Boy steps away, telescope tilts skyward, push begins ===
      tl.to(
        heroCopyRef.current,
        { y: -56, opacity: 0, duration: 0.22, ease: 'power2.in' },
        0.0
      );
      tl.to(
        scrollHintRef.current,
        { y: 18, opacity: 0, duration: 0.12, ease: 'power1.in' },
        0.0
      );
      tl.to(
        observerEl,
        { x: -115, y: 26, opacity: 0, duration: 0.26, ease: 'power2.inOut' },
        0.02
      );
      tl.to(
        telescopeEl,
        { rotation: -14, svgOrigin: '786 368', duration: 0.28, ease: 'power2.inOut' },
        0.02
      );
      tl.to(
        warpRef.current,
        { starBoost: 1.5, duration: 0.34, ease: 'power1.inOut' },
        0.0
      );

      // Gentle push toward eyepiece then deep lens zoom
      tl.to(
        svgEl,
        { scale: 2.05, duration: 0.26, ease: 'power1.inOut' },
        0.04
      );

      // === PHASE 2 (0.24 -> 0.56): TELESCOPE LENS TRANSITION ===
      tl.to(
        ridgeEl,
        { opacity: 0, duration: 0.2, ease: 'power2.in' },
        0.2
      );
      tl.to(
        tripodEl,
        { opacity: 0, duration: 0.18, ease: 'power2.in' },
        0.24
      );
      tl.to(
        svgEl,
        { scale: 11.5, duration: 0.28, ease: 'power2.in' },
        0.30
      );
      tl.to(
        heroVisualRef.current,
        { opacity: 0, duration: 0.16, ease: 'power2.in' },
        0.42
      );

      // Anchor tracks cleanly from eyepiece position toward viewport center for the lens portal
      tl.to(
        lensAnchorRef.current,
        {
          x: () => coords.dxToCenter,
          y: () => coords.dyToCenter,
          duration: 0.2,
          ease: 'power2.inOut',
        },
        0.30
      );

      // Bright celestial core & delicate optical spikes appear at lens center
      tl.to(
        lensCoreRef.current,
        { opacity: 1, scale: 1.35, duration: 0.14, ease: 'power2.out' },
        0.28
      );
      tl.to(
        [lensSpikeHRef.current, lensSpikeVRef.current],
        { opacity: 0.82, scaleX: 1, scaleY: 1, duration: 0.15, ease: 'power2.out' },
        0.30
      );

      // Expanding circular iris light ring & atmospheric bloom originating from the lens
      tl.to(
        lensIrisRef.current,
        { opacity: 0.86, scale: 1, duration: 0.08, ease: 'power2.out' },
        0.34
      );
      tl.to(
        lensIrisRef.current,
        { scale: 22, opacity: 0, duration: 0.24, ease: 'power2.inOut' },
        0.39
      );
      tl.to(
        lensBloomRef.current,
        { opacity: 0.72, scale: 4.5, duration: 0.14, ease: 'power2.out' },
        0.34
      );
      tl.to(
        lensBloomRef.current,
        { scale: 16, opacity: 0, duration: 0.22, ease: 'power2.inOut' },
        0.46
      );
      tl.to(
        [lensCoreRef.current, lensSpikeHRef.current, lensSpikeVRef.current],
        { opacity: 0, scale: 2.8, duration: 0.16, ease: 'power2.in' },
        0.46
      );

      // Brief dark-space veil softens the handoff into the star warp
      tl.to(spaceVeilRef.current, { opacity: 0.42, duration: 0.12, ease: 'power1.in' }, 0.36);
      tl.to(spaceVeilRef.current, { opacity: 0, duration: 0.16, ease: 'power2.out' }, 0.48);

      // === PHASE 3 (0.40 -> 0.84): SPACE TRAVEL ANIMATION ===
      tl.to(
        warpRef.current,
        { warp: 1, particleAlpha: 0.95, duration: 0.16, ease: 'power2.inOut' },
        0.42
      );
      tl.to(
        warpRef.current,
        { travel: 1, duration: 0.46, ease: 'power1.inOut' },
        0.40
      );
      tl.to(
        warpRef.current,
        { spaceShift: 1, duration: 0.36, ease: 'power2.inOut' },
        0.44
      );
      tl.to(
        warpRef.current,
        { warp: 0, particleAlpha: 0.16, starBoost: 1.18, duration: 0.22, ease: 'power2.out' },
        0.64
      );

      // === PHASE 4 (0.68 -> 1.00): EXPLORATION SECTION PROGRESSIVE REVEAL ===
      tl.to(
        exploreLayerRef.current,
        { opacity: 1, duration: 0.08, ease: 'none' },
        0.68
      );
      tl.to(
        orbitArtRef.current,
        { opacity: 1, scale: 1, duration: 0.26, ease: 'power2.out' },
        0.68
      );
      tl.to(
        eyebrowRef.current,
        { opacity: 1, y: 0, duration: 0.12, ease: 'power2.out' },
        0.72
      );
      tl.to(
        exploreTitleRef.current,
        { opacity: 1, y: 0, duration: 0.14, ease: 'power2.out' },
        0.77
      );
      tl.to(
        pillarItems,
        { opacity: 1, y: 0, duration: 0.13, stagger: 0.045, ease: 'power2.out' },
        0.84
      );

      return () => {
        exploreTriggerRef.current = null;
        resetWarp();
      };
    });

    return () => {
      mm.revert();
    };
  }, []);

  const scrollTo = (id) => {
    if (id === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (id === 'explore' && exploreTriggerRef.current) {
      window.scrollTo({ top: exploreTriggerRef.current.end, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="stellar-experience view-fade" id="home">
      <CinematicNightSky intensity="full" warpRef={warpRef} />

      {/* Minimal Transparent Navigation Bar */}
      <header className={`stellar-nav ${scrolled ? 'scrolled' : ''}`}>
        <button className="stellar-logo-btn" onClick={() => scrollTo('home')} aria-label="STELLARIS Home">
          <StellarisEmblem size={21} />
          <span className="stellar-logo-text">STELLARIS</span>
        </button>

        <nav className="stellar-nav-links" aria-label="Landing navigation">
          <button className="stellar-nav-link" onClick={() => scrollTo('home')}>Home</button>
          <button className="stellar-nav-link" onClick={() => scrollTo('explore')}>Explore</button>
          <button className="stellar-nav-link" onClick={() => scrollTo('about')}>About</button>
          <button className="stellar-nav-cta" onClick={onGetStarted}>Get Started</button>
        </nav>
      </header>

      {/* Pinned Scroll-Triggered Journey: Observation -> Lens Portal -> Space Travel -> Exploration */}
      <section className="observation-journey" ref={journeyRef} aria-label="Observation to Exploration">
        <div className="journey-stage" ref={stageRef}>
          {/* Hero Layer */}
          <div className="stellar-hero journey-hero-layer">
            <div className="stellar-hero-inner">
              <div className="stellar-hero-copy" ref={heroCopyRef}>
                <h1 className="stellar-hero-brand hero-reveal d1">STELLARIS</h1>
                <div className="stellar-hero-tagline hero-reveal d2">Into the Infinity.</div>
                <div className="stellar-hero-rule hero-reveal d2" aria-hidden="true" />
                <h2 className="stellar-hero-heading hero-reveal d3">
                  Explore the Universe Beyond What Meets the Eye.
                </h2>
                <p className="stellar-hero-desc hero-reveal d4">
                  Discover the perfect conditions for astronomical observation through intelligent environmental
                  sensing, atmospheric information and advanced sky analysis.
                </p>
                <button className="stellar-cta-btn hero-reveal d5" onClick={onGetStarted}>
                  <span>Get Started</span>
                  <span className="arrow" aria-hidden="true">→</span>
                </button>
              </div>
              <div aria-hidden="true" />
            </div>

            {/* Animated Boy & Telescope placed seamlessly on the right horizon */}
            <div className="stellar-hero-visual" ref={heroVisualRef}>
              <TelescopeScene />
            </div>

            <div className="stellar-hero-scrim" aria-hidden="true" />

            <button className="stellar-scroll-hint" ref={scrollHintRef} onClick={() => scrollTo('explore')}>
              <span className="stellar-scroll-line" aria-hidden="true" />
              <span>Scroll to explore</span>
            </button>
          </div>

          {/* Unmasked Expanding Telescope Lens Portal & Celestial Beacon */}
          <div className="lens-portal-layer" aria-hidden="true">
            <div className="lens-anchor" ref={lensAnchorRef}>
              <div className="lens-bloom" ref={lensBloomRef} />
              <div className="lens-iris-ring" ref={lensIrisRef} />
              <div className="lens-spike lens-spike-h" ref={lensSpikeHRef} />
              <div className="lens-spike lens-spike-v" ref={lensSpikeVRef} />
              <div className="lens-star-core" ref={lensCoreRef} />
            </div>
          </div>

          {/* Subtle deep-space vignette handoff */}
          <div className="journey-space-veil" ref={spaceVeilRef} aria-hidden="true" />

          {/* Exploration Section — revealed smoothly inside the same continuous space canvas */}
          <section className="journey-explore" id="explore" ref={exploreLayerRef}>
            <div className="explore-orbit-art" ref={orbitArtRef} aria-hidden="true">
              <svg viewBox="0 0 1200 600" fill="none" preserveAspectRatio="xMidYMid meet">
                <ellipse cx="600" cy="340" rx="520" ry="185" stroke="rgba(165, 194, 240, 0.12)" strokeWidth="0.9" />
                <ellipse cx="600" cy="340" rx="370" ry="112" stroke="rgba(196, 181, 253, 0.11)" strokeWidth="0.7" strokeDasharray="3 8" />
                <circle cx="968" cy="242" r="3" fill="#dbeafe" fillOpacity="0.65" />
                <circle cx="290" cy="398" r="2.1" fill="#e9d5ff" fillOpacity="0.58" />
              </svg>
            </div>

            <div className="stellar-section journey-explore-inner">
              <div className="stellar-section-eyebrow" ref={eyebrowRef}>Explore the Observatory</div>
              <h2 className="stellar-section-title" ref={exploreTitleRef}>
                Every clear night holds a quiet window into deep time. STELLARIS helps you read it.
              </h2>

              <div className="stellar-pillars" ref={pillarsRef}>
                <div className="journey-pillar">
                  <div className="stellar-pillar-num">01 / SENSING</div>
                  <div className="stellar-pillar-title">Ambient Light Telemetry</div>
                  <p className="stellar-pillar-desc">
                    Real-time local illuminance in lux from ESP32 and TSL2591 hardware over Wi-Fi—honestly
                    distinguished from simulated readings and uncalibrated magnitudes.
                  </p>
                </div>
                <div className="journey-pillar">
                  <div className="stellar-pillar-num">02 / ATMOSPHERE</div>
                  <div className="stellar-pillar-title">Air Quality &amp; Sky Analysis</div>
                  <p className="stellar-pillar-desc">
                    CPCB NAQI particulate monitoring paired with OpenCV smartphone night-sky image analysis
                    to surface brightness, contrast, and indicative cloud-like cover.
                  </p>
                </div>
                <div className="journey-pillar">
                  <div className="stellar-pillar-num">03 / EPHEMERIS</div>
                  <div className="stellar-pillar-title">Precision Celestial Mechanics</div>
                  <p className="stellar-pillar-desc">
                    Skyfield JPL DE421 calculations for the Sun, Moon, and every planet—altitudes, azimuths,
                    rise and transit windows, lunar phase, and astronomical twilight.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>

      {/* About Section — Calm, Poetic */}
      <section className="stellar-section" id="about">
        <div className="stellar-about-band" style={{ paddingTop: 56 }}>
          <div>
            <div className="stellar-section-eyebrow">About STELLARIS</div>
            <h2 className="stellar-section-title">
              Built for curious observers, students, and quiet nights beneath the stars.
            </h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <p className="stellar-pillar-desc" style={{ fontSize: 15 }}>
              STELLARIS brings together environmental hardware sensing, atmospheric particulate context,
              night-sky image diagnostics, and ephemeris astronomy in a single observatory console.
              Offline devices and unavailable data feeds are never fabricated—every reading carries its
              true source and timestamp.
            </p>
            <div>
              <button className="stellar-cta-btn" style={{ marginTop: 8 }} onClick={onGetStarted}>
                <span>Begin Your Observation</span>
                <span className="arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="stellar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StellarisEmblem size={16} />
          <span className="stellar-logo-text" style={{ fontSize: 12 }}>STELLARIS</span>
          <span className="serif-italic" style={{ fontSize: 15, color: 'rgba(203, 213, 225, 0.72)' }}>
            — Into the Infinity.
          </span>
        </div>
        <div>ESP32 · TSL2591 · OpenCV · Skyfield DE421</div>
      </footer>
    </div>
  );
}
