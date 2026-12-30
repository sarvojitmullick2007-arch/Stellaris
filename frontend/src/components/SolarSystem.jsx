import React, { useEffect, useRef } from 'react';

// Decorative orbits. Sizes, spacing and periods are compressed for visibility.
const planets = [
  ['Mercury', 37, 3, '#b6a79b', 12],
  ['Venus', 53, 5, '#e9c18a', 18],
  ['Earth', 70, 5.5, '#4da9e8', 25],
  ['Mars', 87, 4, '#d97b52', 33],
  ['Jupiter', 113, 11, '#dbb48c', 48],
  ['Saturn', 143, 8, '#ead4a3', 65],
  ['Uranus', 170, 6, '#91d8de', 82],
  ['Neptune', 195, 6, '#477ee2', 104],
];

export default function SolarSystem() {
  const bodies = useRef(null);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame;
    let elapsed = 0;
    let previous;
    const draw = () => {
      const nodes = [...bodies.current.children];
      nodes.forEach(node => {
        const index = Number(node.dataset.planet);
        if (index === -1) return;
        const [, orbit, , , period] = planets[index];
        const angle = elapsed / period * Math.PI * 2 + index * 2.4;
        const x = Math.cos(angle) * orbit;
        const y = Math.sin(angle) * orbit * 0.43;
        node.setAttribute('transform', `translate(${x} ${y})`);
        node.dataset.depth = y;
      });
      nodes.sort((a, b) => Number(a.dataset.depth) - Number(b.dataset.depth))
        .forEach(node => bodies.current.appendChild(node));
    };
    const tick = now => {
      if (previous !== undefined && !document.hidden) elapsed += Math.min(now - previous, 50) / 1000;
      previous = now;
      draw();
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      previous = undefined;
      draw();
      if (!motion.matches) frame = requestAnimationFrame(tick);
    };
    start();
    motion.addEventListener('change', start);
    return () => { cancelAnimationFrame(frame); motion.removeEventListener('change', start); };
  }, []);

  return (
    <figure style={{ width: '100%', maxWidth: 440, margin: '0 auto' }}>
      <svg viewBox="-220 -125 440 250" style={{ display: 'block', width: '100%', overflow: 'visible' }} role="img" aria-label="Animated solar system with eight planets orbiting the Sun">
        <defs>
          <radialGradient id="planner-sun"><stop stopColor="#fff8cf" /><stop offset=".5" stopColor="#ffd578" /><stop offset="1" stopColor="#ed862e" /></radialGradient>
          <radialGradient id="planner-corona"><stop stopColor="#ffbb55" stopOpacity=".4" /><stop offset="1" stopColor="#ff9d30" stopOpacity="0" /></radialGradient>
          <radialGradient id="planner-shade" cx="30%" cy="24%" r="80%"><stop stopColor="#ffffff" stopOpacity=".3" /><stop offset=".4" stopColor="#ffffff" stopOpacity="0" /><stop offset="1" stopColor="#020812" stopOpacity=".92" /></radialGradient>
        </defs>
        <circle r="62" fill="url(#planner-corona)" />
        {planets.map(([name, orbit]) => <ellipse key={name} rx={orbit} ry={orbit * .43} fill="none" stroke="#83aeca" strokeOpacity=".13" strokeWidth=".6" />)}
        <g ref={bodies}>
          <g data-planet="-1" data-depth="0"><circle r="18" fill="url(#planner-sun)" /></g>
          {planets.map(([name, , radius, color], index) => (
            <g key={name} data-planet={index} data-depth="0">
              <title>{name}</title>
              {name === 'Saturn' && <ellipse rx="15" ry="4" transform="rotate(-23)" fill="none" stroke="#cab68d" strokeWidth="3" opacity=".7" />}
              <circle r={radius} fill={color} />
              {name === 'Jupiter' && <path d="M -9 -4 Q 0 -1 9 -4 M -10 2 Q 0 5 10 2" fill="none" stroke="#977357" strokeWidth="2" opacity=".6" />}
              {name === 'Earth' && <path d="M -3 -4 L 1 -3 L 2 0 L -1 2 L -2 4" fill="none" stroke="#7bc195" strokeWidth="2" />}
              <circle r={radius} fill="url(#planner-shade)" />
            </g>
          ))}
        </g>
      </svg>
    </figure>
  );
}
