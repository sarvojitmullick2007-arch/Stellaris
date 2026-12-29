import React from 'react';

// Project the far and near halves of the same rings behind and in front of the globe.
function Rings({ near }) {
  return (
    <g fill="none" stroke="url(#ring-light)">
      {Array.from({ length: 68 }, (_, i) => {
        const radius = 108 + i * 1.24;
        if ((i > 39 && i < 44) || i === 59) return null;
        const density = i < 15 ? .16 : i < 40 ? .86 : i < 62 ? .55 : .18;
        return (
          <path key={i} strokeWidth="1.45" opacity={density * (.77 + .23 * Math.cos(i * 2.4))}
            d={`M${-radius} 0 A${radius} ${radius} 0 0 ${near ? 0 : 1} ${radius} 0`} />
        );
      })}
    </g>
  );
}

export default React.memo(function RingedPlanet() {
  return (
    <svg className="ringed-planet" viewBox="-215 -125 430 250" aria-hidden="true">
      <defs>
        <radialGradient id="atmosphere">
          <stop offset=".45" stopColor="#a3dfff" stopOpacity=".42" />
          <stop offset=".57" stopColor="#5aa5df" stopOpacity=".18" />
          <stop offset="1" stopColor="#376e9b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ring-light">
          <stop stopColor="#bc875c" />
          <stop offset=".18" stopColor="#ffdea5" />
          <stop offset=".4" stopColor="#fff4dc" />
          <stop offset=".7" stopColor="#d2aa7e" />
          <stop offset="1" stopColor="#876c5e" />
        </linearGradient>
        <linearGradient id="cloud-color" x2="0" y2="1">
          {['#759ab7','#eff5f2','#92b9cb','#5688af','#bad2da','#648bad','#355576','#9bb6c4','#4b7093'].map((color, i) =>
            <stop key={color} offset={i / 8} stopColor={color} />
          )}
        </linearGradient>
        <radialGradient id="night-side" cx=".18" cy=".12" r=".88">
          <stop stopColor="#fff5da" stopOpacity=".64" />
          <stop offset=".33" stopColor="#93c0ef" stopOpacity=".04" />
          <stop offset=".54" stopColor="#102541" stopOpacity=".42" />
          <stop offset=".73" stopColor="#07101e" stopOpacity=".94" />
          <stop offset="1" stopColor="#050810" />
        </radialGradient>
        <linearGradient id="limb" x2=".45" y2="1">
          <stop stopColor="#fffbe6" />
          <stop offset=".5" stopColor="#abdbff" stopOpacity=".32" />
          <stop offset="1" stopColor="#5d7e9c" stopOpacity=".1" />
        </linearGradient>
        <radialGradient id="moon-light" cx=".18" cy=".2" r=".82">
          <stop stopColor="#fff8e5" />
          <stop offset=".5" stopColor="#b7ac9d" />
          <stop offset=".76" stopColor="#373842" />
          <stop offset="1" stopColor="#0a0e15" />
        </radialGradient>
        <clipPath id="globe"><circle r="82" /></clipPath>
      </defs>
      <circle r="155" cy="-18" fill="url(#atmosphere)" />
      <g transform="rotate(-19)">
        <g transform="scale(1 .205)"><Rings /></g>
        <g clipPath="url(#globe)">
          <circle r="82" fill="url(#cloud-color)" />
          <g className="cloud-bands">
            {Array.from({ length: 100 }, (_, i) => {
              const y = i * 1.68 - 85;
              const wave = 2 * Math.cos(i * .32);
              return <path key={i} fill="none" stroke={i % 3 ? '#fff6dc' : '#082549'}
                strokeWidth={.4 + (i % 5) * .42} opacity={.09 + .07 * Math.sin(i * 3.8)}
                d={`M-116 ${y} q42 ${10 + wave} 76 11 t72 ${wave} t84 -11`} />;
            })}
          </g>
          <path d="M-86 3 Q0 46 86 3" stroke="#07111f" opacity=".46" strokeWidth="7" fill="none" />
          <circle r="82" fill="url(#night-side)" />
        </g>
        <circle r="82" fill="none" stroke="url(#limb)" strokeWidth="1.4" />
        <g transform="scale(1 .205)"><Rings near /></g>
      </g>
      <g className="planet-moon">
        <circle cx="-116" cy="-56" r="13" fill="url(#moon-light)" />
        <circle cx="-120" cy="-60" r="2.8" fill="#5f5248" opacity=".2" />
        <circle cx="-123" cy="-55" r="1.5" fill="#5f5248" opacity=".2" />
      </g>
    </svg>
  );
});
