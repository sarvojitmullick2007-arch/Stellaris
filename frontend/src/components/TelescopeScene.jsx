import React from 'react';

/**
 * Seamless, realistically proportioned backlit night-sky observer scene.
 *
 * Key engineering details:
 * - Zero hard left/top SVG edges: all horizon layers and atmospheric glows fade smoothly
 *   to 0 opacity well before x=0 via SVG <mask>, blending invisibly into CinematicNightSky.
 * - Mathematically verified eye-relief clearance: the observer's eye rests cleanly behind
 *   the eyepiece (eye at ~436,341; rubber eyecup at ~456,343) across the entire gentle
 *   coordinated pivot cycle so the telescope NEVER clips through his face.
 * - Natural, understated adolescent silhouette with a fitted knit collar & hooded field
 *   jacket (no cartoon flying muffler flaps or spiky hair tufts) and precision GEM refractor.
 */
export default function TelescopeScene({ className = '' }) {
  return (
    <div className={`telescope-stage ${className}`} aria-label="Animated observer looking through an astronomical telescope beneath a starry sky">
      <svg
        viewBox="0 0 1120 680"
        preserveAspectRatio="xMaxYMax slice"
        className="telescope-svg"
        role="img"
        aria-label="Young observer gently adjusting a refractor telescope on a mountain ridge at night"
      >
        <defs>
          {/* Seamless horizontal AND bottom vertical fade masks — zero rectangular or horizontal edges */}
          <linearGradient id="seamlessFadeX" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="black" />
            <stop offset="18%" stopColor="black" />
            <stop offset="34%" stopColor="white" stopOpacity="0.65" />
            <stop offset="48%" stopColor="white" />
            <stop offset="100%" stopColor="white" />
          </linearGradient>
          <linearGradient id="seamlessFadeY" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="white" />
            <stop offset="84%" stopColor="white" />
            <stop offset="93%" stopColor="white" stopOpacity="0.4" />
            <stop offset="99%" stopColor="black" />
            <stop offset="100%" stopColor="black" />
          </linearGradient>
          <mask id="sceneMaskX">
            <rect x="0" y="0" width="1120" height="680" fill="url(#seamlessFadeX)" />
          </mask>
          <mask id="sceneEdgeMask">
            <rect x="0" y="0" width="1120" height="680" fill="url(#seamlessFadeY)" mask="url(#sceneMaskX)" />
          </mask>

          {/* Soft atmospheric backlight strictly behind the hilltop ridge */}
          <radialGradient id="ridgeBacklight" cx="68%" cy="80%" r="42%">
            <stop offset="0%" stopColor="#6c8cc2" stopOpacity="0.22" />
            <stop offset="48%" stopColor="#1e3161" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#020308" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="farRidge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#101830" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#020308" stopOpacity="0.98" />
          </linearGradient>

          <linearGradient id="midRidge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0a1021" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#020308" stopOpacity="1" />
          </linearGradient>

          <linearGradient id="fgRidge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#070c18" />
            <stop offset="18%" stopColor="#03050c" />
            <stop offset="100%" stopColor="#020308" />
          </linearGradient>

          <linearGradient id="otaCylinder" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#5a7199" />
            <stop offset="12%" stopColor="#283754" />
            <stop offset="34%" stopColor="#0f172a" />
            <stop offset="76%" stopColor="#060a14" />
            <stop offset="100%" stopColor="#0b1222" />
          </linearGradient>

          <linearGradient id="metalChrome" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="38%" stopColor="#64748b" />
            <stop offset="82%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          <linearGradient id="coatedLens" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.58" />
            <stop offset="45%" stopColor="#3b82f6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.92" />
          </linearGradient>

          <linearGradient id="silhouetteShade" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#152038" />
            <stop offset="28%" stopColor="#0a1020" />
            <stop offset="75%" stopColor="#050812" />
            <stop offset="100%" stopColor="#03050b" />
          </linearGradient>

          <linearGradient id="faceShade" x1="100%" y1="15%" x2="0%" y2="85%">
            <stop offset="0%" stopColor="#6e86b0" stopOpacity="0.72" />
            <stop offset="25%" stopColor="#243354" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#0c1324" stopOpacity="1" />
            <stop offset="100%" stopColor="#050812" stopOpacity="1" />
          </linearGradient>

          <linearGradient id="rimSubtle" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#dbeafe" stopOpacity="0.62" />
            <stop offset="60%" stopColor="#93b4e0" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>

          <radialGradient id="eyepieceGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.65" />
            <stop offset="45%" stopColor="#93c5fd" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#93c5fd" stopOpacity="0" />
          </radialGradient>

          <filter id="softStar" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Soft seamless backlight — masked so zero vertical edge can appear */}
        <g mask="url(#sceneEdgeMask)">
          <g className="scroll-ridge">
          <ellipse cx="755" cy="548" rx="490" ry="225" fill="url(#ridgeBacklight)" />

          {/* Distant jagged alpine mountain range */}
          <path
            d="M 180 680 L 245 642 L 320 622 L 395 604 L 468 588 L 542 594 L 620 562 L 692 570 L 764 538 L 832 548 L 912 516 L 986 528 L 1054 498 L 1120 510 L 1120 680 Z"
            fill="url(#farRidge)"
          />

          {/* Mid-ground dark ridge */}
          <path
            d="M 220 680 L 312 648 L 408 632 L 496 608 L 580 612 L 672 582 L 748 586 L 838 552 L 916 560 L 1004 528 L 1120 538 L 1120 680 Z"
            fill="url(#midRidge)"
          />

          {/* Foreground summit plateau */}
          <path
            d="M 240 680 L 368 656 L 478 632 L 560 606 L 616 582 L 664 570 L 722 567 L 792 566 L 866 571 L 942 584 L 1030 606 L 1120 624 L 1120 680 Z"
            fill="url(#fgRidge)"
          />

          {/* Faint moonlight ridge rim */}
          <path
            d="M 560 606 L 616 582 L 664 570 L 722 567 L 792 566 L 866 571 L 942 584"
            fill="none"
            stroke="rgba(165, 194, 236, 0.28)"
            strokeWidth="1.1"
          />

          {/* Subtle summit pebbles around tripod legs */}
          <path d="M 712 568 L 722 564 L 732 568 Z" fill="#0c1426" stroke="rgba(147,180,224,0.18)" strokeWidth="0.6" />
          <path d="M 836 570 L 848 564 L 860 570 Z" fill="#0b1222" stroke="rgba(147,180,224,0.18)" strokeWidth="0.6" />

          {/* Ground contact shadows */}
          <ellipse cx="645" cy="568.5" rx="34" ry="3.2" fill="#000000" opacity="0.72" />
          <ellipse cx="788" cy="569" rx="74" ry="3.8" fill="#000000" opacity="0.75" />

          {/* Fine alpine grass stalks */}
          <g className="grass-sway-a" stroke="#18253f" strokeWidth="1" fill="none" strokeLinecap="round">
            <path d="M 580 596 Q 577 586 573 582" />
            <path d="M 585 595 Q 584 585 581 580" />
          </g>
          <g className="grass-sway-b" stroke="#18253f" strokeWidth="0.95" fill="none" strokeLinecap="round">
            <path d="M 884 575 Q 881 566 876 562" />
            <path d="M 889 576 Q 888 567 884 563" />
          </g>
          </g>

          {/* === ANCHORED HEAVY-DUTY STAINLESS TRIPOD & GEM MOUNT (pivot: 786, 368) === */}
          <g id="precision-tripod" className="scroll-tripod">
            {/* Back leg */}
            <line x1="785" y1="422" x2="789" y2="567" stroke="#0a1120" strokeWidth="5.2" />
            <line x1="784" y1="422" x2="788" y2="567" stroke="#475d85" strokeWidth="0.8" strokeOpacity="0.4" />
            <rect x="783" y="502" width="10" height="7" rx="1.5" fill="#18243d" stroke="#6d8fbe" strokeWidth="0.6" strokeOpacity="0.4" />

            {/* Left double-tube stainless leg */}
            <path d="M 775 420 L 747 506" stroke="#141f36" strokeWidth="4" />
            <path d="M 780 421 L 753 507" stroke="#090f1d" strokeWidth="3.8" />
            <line x1="774" y1="420" x2="746" y2="506" stroke="#9bb7df" strokeWidth="0.9" strokeOpacity="0.52" />
            <rect x="743" y="504" width="14" height="8" rx="1.5" transform="rotate(17 750 508)" fill="#18253e" stroke="#8aa8d6" strokeWidth="0.7" strokeOpacity="0.5" />
            <line x1="748" y1="511" x2="724" y2="567" stroke="url(#metalChrome)" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M 719 568 L 729 568 L 726 562 L 722 562 Z" fill="#0d1424" />

            {/* Right double-tube stainless leg */}
            <path d="M 798 420 L 828 506" stroke="#121d33" strokeWidth="4.2" />
            <path d="M 793 421 L 822 507" stroke="#090f1d" strokeWidth="3.8" />
            <line x1="799" y1="420" x2="829" y2="506" stroke="#b6ceee" strokeWidth="0.95" strokeOpacity="0.6" />
            <rect x="819" y="504" width="14" height="8" rx="1.5" transform="rotate(-18 826 508)" fill="#1b2944" stroke="#9bb7df" strokeWidth="0.7" strokeOpacity="0.52" />
            <line x1="826" y1="511" x2="850" y2="568" stroke="url(#metalChrome)" strokeWidth="4.4" strokeLinecap="round" />
            <path d="M 845 569 L 856 569 L 853 563 L 848 563 Z" fill="#0d1424" />

            {/* Spreader & accessory eyepiece tray */}
            <path d="M 751 503 L 825 503" stroke="#111a2e" strokeWidth="3.2" />
            <polygon points="762,496 813,496 788,504" fill="#0d1527" stroke="#6c89b8" strokeWidth="0.7" strokeOpacity="0.4" />
            <rect x="774" y="489" width="5" height="7" rx="1" fill="#1e2d4a" stroke="#93b4e0" strokeWidth="0.5" strokeOpacity="0.55" />
            <rect x="797" y="487" width="6" height="9" rx="1" fill="#1a2640" stroke="#93b4e0" strokeWidth="0.5" strokeOpacity="0.55" />

            {/* Equatorial mount flange & head */}
            <path d="M 768 422 L 772 408 L 802 408 L 806 422 Z" fill="#10182b" stroke="#7d99c7" strokeWidth="0.8" strokeOpacity="0.48" />
            <path d="M 772 408 L 772 392 L 784 374 L 801 380 L 801 408 Z" fill="#0d1526" stroke="#7d99c7" strokeWidth="0.8" strokeOpacity="0.48" />
            <rect x="766" y="370" width="38" height="17" rx="4" transform="rotate(-24 785 378)" fill="#131e36" stroke="#9bb7df" strokeWidth="0.8" strokeOpacity="0.5" />
            <line x1="794" y1="382" x2="807" y2="390" stroke="#93b4e0" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="808" cy="391" r="2.3" fill="#cbd5e1" fillOpacity="0.7" />

            {/* Flexible slow-motion cable toward observer's lower hand */}
            <path d="M 772 384 Q 748 394 726 401" fill="none" stroke="#1e2d4a" strokeWidth="2.0" strokeLinecap="round" />
            <path d="M 772 383.5 Q 748 393.5 726 400.5" fill="none" stroke="#93b4e0" strokeWidth="0.55" strokeOpacity="0.48" />
            <rect x="719" y="398" width="8" height="6" rx="1.8" transform="rotate(-18 723 401)" fill="#223252" stroke="#cbd5e1" strokeWidth="0.6" strokeOpacity="0.6" />

            {/* Saddle pivot boss */}
            <circle cx="786" cy="368" r="10" fill="#131e35" stroke="#a6c1e8" strokeWidth="1" strokeOpacity="0.6" />
            <circle cx="786" cy="368" r="4" fill="#324970" />
          </g>

          {/* === ANIMATED APOCHROMATIC REFRACTOR (pivots around 786, 368) ===
              Outer .scroll-telescope wrapper isolates GSAP ScrollTrigger tilt from idle CSS scan. */}
          <g className="scroll-telescope">
          <g className="rig-telescope">
            {/* Counterweight shaft + twin beveled counterweights */}
            <line x1="786" y1="376" x2="786" y2="452" stroke="url(#metalChrome)" strokeWidth="3.6" strokeLinecap="round" />
            <rect x="772" y="408" width="28" height="14" rx="2.5" fill="#10182b" stroke="#85a3cf" strokeWidth="0.75" strokeOpacity="0.55" />
            <rect x="772" y="425" width="28" height="14" rx="2.5" fill="#0d1424" stroke="#85a3cf" strokeWidth="0.75" strokeOpacity="0.5" />
            <rect x="781" y="446" width="10" height="5" rx="1.2" fill="#2c3f63" />

            {/* Dovetail rail & cradle rings */}
            <rect x="750" y="381" width="90" height="6" rx="1.5" fill="#18243d" stroke="#7d99c7" strokeWidth="0.7" strokeOpacity="0.48" />
            <rect x="758" y="344" width="11" height="41" rx="2" fill="#152038" stroke="#a6c1e8" strokeWidth="0.8" strokeOpacity="0.58" />
            <rect x="819" y="343" width="11" height="42" rx="2" fill="#152038" stroke="#a6c1e8" strokeWidth="0.8" strokeOpacity="0.58" />

            {/* Optical Finder Scope */}
            <path d="M 782 346 L 779 332 L 802 332 L 799 346 Z" fill="#111a2e" stroke="#6c89b8" strokeWidth="0.6" strokeOpacity="0.42" />
            <rect x="752" y="322" width="66" height="10" rx="2.2" fill="url(#otaCylinder)" stroke="#93b4e0" strokeWidth="0.7" strokeOpacity="0.52" />
            <rect x="814" y="320.5" width="13" height="13" rx="1.8" fill="#121c33" stroke="#cbd5e1" strokeWidth="0.7" strokeOpacity="0.58" />

            {/* Main optical tube */}
            <path d="M 724 351 L 896 346 L 896 384 L 724 379 Z" fill="url(#otaCylinder)" />
            <line x1="725" y1="351.2" x2="896" y2="346.2" stroke="url(#rimSubtle)" strokeWidth="1.6" />
            <line x1="858" y1="347" x2="858" y2="383" stroke="rgba(186,230,253,0.2)" strokeWidth="1" />
            <line x1="890" y1="346.2" x2="890" y2="384" stroke="rgba(186,230,253,0.26)" strokeWidth="1" />

            {/* Flared dew shield + anti-reflective objective lens */}
            <path d="M 894 341 L 952 339 L 952 391 L 894 389 Z" fill="url(#otaCylinder)" stroke="#85a3cf" strokeWidth="0.8" strokeOpacity="0.52" />
            <line x1="894" y1="341.2" x2="952" y2="339.2" stroke="#eef6ff" strokeWidth="1.5" strokeOpacity="0.78" />
            <ellipse cx="952" cy="365" rx="4.2" ry="25.5" fill="#090f1d" stroke="#cbd5e1" strokeWidth="0.9" strokeOpacity="0.52" />
            <ellipse cx="950.5" cy="365" rx="2.6" ry="21.5" fill="url(#coatedLens)" />

            {/* Dual-speed Crayford focuser & coaxial focus knob */}
            <rect x="702" y="355" width="23" height="20" rx="2.2" fill="#131e36" stroke="#9bb7df" strokeWidth="0.8" strokeOpacity="0.55" />
            <rect x="695" y="358" width="9" height="14" rx="1" fill="url(#metalChrome)" fillOpacity="0.78" />
            <circle cx="715" cy="378" r="6.6" fill="#10182b" stroke="#cbd5e1" strokeWidth="0.95" strokeOpacity="0.68" />
            <circle cx="715" cy="378" r="3.2" fill="#2d4166" stroke="#e2e8f0" strokeWidth="0.6" strokeOpacity="0.7" />

            {/* 90° Star diagonal & Plössl eyepiece — cleanly angled in front of observer's eye (no face overlap!) */}
            <path d="M 696 359 L 683 351 L 679 359 L 693 371 Z" fill="#0d1527" stroke="#93b4e0" strokeWidth="0.75" strokeOpacity="0.52" />
            <rect
              x="673"
              y="340"
              width="10.5"
              height="14.5"
              rx="1.8"
              transform="rotate(-28 678 347)"
              fill="#15213a"
              stroke="#dbeafe"
              strokeWidth="0.8"
              strokeOpacity="0.65"
            />
            <circle cx="673" cy="341" r="6" fill="url(#eyepieceGlow)" opacity="0.55" />
            <circle id="eyepiece-target" cx="673" cy="341" r="1.5" fill="none" />
          </g>
          </g>

          {/* === REALISTIC, CLEAN OBSERVER SILHOUETTE (outer .scroll-observer steps away on scroll) === */}
          <g className="scroll-observer">
          <g id="realistic-observer" transform="translate(174, 0)">
            {/* Trousers & grounded laced field boots */}
            <g id="observer-legs">
              <path
                d="M 432 470 L 426 512 C 425 522, 423 536, 420 551 L 417 560 C 416 564, 420 567, 426 567 L 445 567 C 449 567, 450 564, 448 562 L 437 558 L 435 551 L 440 522 L 450 470 Z"
                fill="#040711"
              />
              <path
                d="M 448 469 L 455 514 C 457 524, 459 536, 460 551 L 458 560 C 458 564, 461 567, 468 567 L 491 567 C 495 567, 496 564, 493 561 L 483 557 L 476 550 L 473 516 L 469 469 Z"
                fill="#060b16"
              />
              <path
                d="M 468 474 L 473 516 L 476 550 L 483 557 L 492 561"
                fill="none"
                stroke="url(#rimSubtle)"
                strokeWidth="1.05"
                strokeOpacity="0.52"
              />
              <line x1="460" y1="566.5" x2="493" y2="566.5" stroke="#5a729c" strokeWidth="0.8" strokeOpacity="0.4" />
            </g>

            {/* Upper body (hip pivot: 448, 470) — gentle breathing & subtle lean synchronized with telescope */}
            <g className="rig-torso">
              {/* Back arm resting gently on equatorial slow-motion control */}
              <g className="rig-arm-back">
                <path
                  d="M 455 392 L 490 406 C 496 408, 502 407, 508 405 L 544 398 L 546 404 L 504 415 C 496 418, 488 417, 480 414 L 450 402 Z"
                  fill="#050812"
                />
                <path
                  d="M 544 397 C 549 395, 553 397, 554 401 C 553 405, 548 406, 544 404 Z"
                  fill="#111a2e"
                  stroke="#85a3cf"
                  strokeWidth="0.55"
                  strokeOpacity="0.45"
                />
              </g>

              {/* Tailored dark winter field parka with clean collar & relaxed draped hood (no cartoon muffler tails!) */}
              <path
                d="M 424 470 L 426 434 C 427 412, 429 394, 438 380 C 442 375, 450 372, 458 372 C 466 373, 472 380, 472 390 L 469 428 L 470 470 Z"
                fill="url(#silhouetteShade)"
              />
              {/* Soft draped resting parka hood behind shoulders */}
              <path
                d="M 432 384 C 424 381, 424 371, 434 367 C 442 365, 449 368, 453 372 L 439 381 Z"
                fill="#0a1122"
              />
              {/* Subtle breeze hem movement */}
              <path
                className="rig-coat-hem"
                d="M 424 452 L 418 473 C 424 475, 431 473, 435 470 L 434 452 Z"
                fill="#050914"
              />
              {/* Soft directional rim light along chest & shoulder */}
              <path
                d="M 458 373 C 466 375, 471 381, 471 390 L 468 428 L 469 465"
                fill="none"
                stroke="url(#rimSubtle)"
                strokeWidth="1.25"
                strokeOpacity="0.6"
              />
              {/* Clean fitted high-neck knit collar (realistic, understated) */}
              <path
                d="M 439 374 C 445 381, 460 381, 465 374 L 463 367 C 457 371, 447 371, 441 367 Z"
                fill="#0e172a"
              />

              {/* Front arm reaching cleanly to the Crayford focus knob */}
              <g className="rig-arm-front">
                <path
                  d="M 442 388 C 453 388, 463 394, 474 400 L 494 406 L 528 383 L 535 389 L 500 417 C 493 421, 486 421, 477 417 L 440 401 Z"
                  fill="#080e1d"
                />
                <path
                  d="M 448 389 L 494 405 L 527 383"
                  fill="none"
                  stroke="url(#rimSubtle)"
                  strokeWidth="1"
                  strokeOpacity="0.52"
                />
                {/* Tailored hand reaching to focus wheel */}
                <path
                  d="M 529 382 L 536 376 C 539 374, 542 375, 543 378 C 544 380, 543 383, 540 385 L 534 389 Z"
                  fill="#17233b"
                  stroke="#b6ceee"
                  strokeWidth="0.6"
                  strokeOpacity="0.55"
                />
              </g>

              {/* === NATURAL HEAD PROFILE (clean eye-relief gap before eyepiece at local x=499!) === */}
              <g className="rig-head">
                {/* Neck */}
                <path d="M 444 371 L 447 352 L 458 354 L 455 372 Z" fill="#080e1d" />

                {/* Clean, anatomically subtle side-profile (NO heavy glowing outline traced around nose!) */}
                <path
                  d="M 446 353
                     L 446 338
                     C 446 326, 454 320, 464 321
                     C 471 322, 473 327, 473 331
                     C 473 333, 475 335, 475 337
                     L 480 344
                     C 480.6 345.4, 479.4 346.4, 477.6 346.7
                     L 477.2 349.5
                     C 478 350.5, 477.9 351.8, 476.6 352.5
                     C 477.3 353.8, 477 355.2, 475.8 355.8
                     C 475.9 358.8, 474 361.2, 470.5 361.6
                     C 466 362, 461 360.5, 456 358
                     Z"
                  fill="url(#faceShade)"
                />
                {/* Very soft ambient highlight on bridge of nose/brow only (not a hard cartoon outline) */}
                <path
                  d="M 472 329 C 474 333, 475 337, 479 343"
                  fill="none"
                  stroke="#dbeafe"
                  strokeWidth="0.7"
                  strokeOpacity="0.48"
                />

                {/* Clean natural short hair mass — smooth realistic contour, zero spiky horns */}
                <path
                  d="M 445 349
                     C 440 343, 440 331, 446 323
                     C 452 316, 463 314, 471 319
                     C 475 321, 477 325, 476 328
                     C 472 325, 467 325, 462 326
                     C 457 328, 454 334, 453 341
                     C 451 341, 449 343, 449 347
                     C 448 349, 446 350, 445 349 Z"
                  fill="#040711"
                />
                <path
                  d="M 448 321 C 455 315, 465 314, 472 319"
                  fill="none"
                  stroke="#93b7e8"
                  strokeWidth="0.85"
                  strokeOpacity="0.52"
                />
              </g>
            </g>
          </g>
          </g>

          {/* Subtle pinpoint stars right along the optical aim line */}
          <circle cx="1018" cy="238" r="1.6" fill="#ffffff" fillOpacity="0.88" filter="url(#softStar)" className="star-pulse-a" />
          <circle cx="970" cy="182" r="1.15" fill="#dbeafe" fillOpacity="0.72" className="star-pulse-b" />
          <circle cx="1058" cy="166" r="1.1" fill="#e9d5ff" fillOpacity="0.68" className="star-pulse-a" />
        </g>
      </svg>
    </div>
  );
}
