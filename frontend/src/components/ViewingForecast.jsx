import React, { useEffect, useRef, useState } from 'react';
import { Telescope, LoaderCircle } from 'lucide-react';
import { api } from '../api/client';
import './ViewingForecast.css';

const fields = [
  ['cloud_cover','Cloud cover','%'], ['visibility','Visibility',' km'],
  ['relative_humidity_2m','Humidity','%'], ['us_aqi','US AQI',''],
  ['pm2_5','PM2.5',' µg/m³'], ['pm10','PM10',' µg/m³'],
  ['illumination','Moon illumination','%'], ['moon_altitude','Moon altitude','°'],
];
const value = (n, unit) => n == null ? 'Unavailable' : Number(n.toFixed(1)) + unit;

function Results({ data, now, refresh }) {
  const { current_conditions: current, hourly_forecast: hours, timezone: timeZone } = data;
  const picks = [data.best_window, ...data.alternative_windows].filter(r => r && Date.parse(r.start)>now);
  const best = picks[0];
  const [hover, setHover] = useState(null);
  const point = hover || best || hours[0];
  const progress = (now-Date.parse(data.generated_at))/(Date.parse(hours.at(-1).end)-Date.parse(data.generated_at));
  const format = (date, options) => new Date(date).toLocaleString('en-IN', { timeZone, ...options });
  const date = d => format(d, { weekday:'short', day:'numeric', month:'short' });
  const time = d => format(d, {hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const range = r => date(r.start)+' · '+time(r.start)+' – '+time(r.end);
  return <details open className="view-result">
    <summary className="card-title">Intelligent Observation Forecast</summary>
    <div className="view-body">
      <div>{data.location} · {date(current.time)} · {time(current.time)}
        {current.ldr && ' · LDR '+current.ldr + (current.ldr==='HIGH'?' (dark)':' (light)')}
        {current.lux != null && ' · Measured '+current.lux+' lux'}
      </div>
      {best ? <>
        <div className="eyebrow">Best viewing window</div>
        <h2 className="font-display">{range(best)}</h2>
        <strong>{best.quality} · {best.score}/100 · Daily ML {best.classification || 'unavailable'} · Starts in {Math.ceil((Date.parse(best.start)-now)/60000)} min</strong>
        <p>{best.explanation}</p>
        <div className="table-wrap"><table>
          <thead><tr>{['Parameter','Current hour','Recommended window','Change'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{fields.map(([key,label,unit])=>{
            const delta = best[key] == null || current[key] == null ? null : +(best[key]-current[key]).toFixed(1);
            const better = key==='visibility' ? delta>0 : delta<0;
            return <tr key={key}><td>{label}</td><td>{value(current[key],unit)}</td><td>{value(best[key],unit)}</td>
              <td style={{color:delta && !key.startsWith('moon') && key!=='illumination' ? (better?'var(--status-success)':'var(--status-warning)') : undefined}}>
                {delta==null?'Unavailable':(delta>0?'↑ ':delta<0?'↓ ':'')+value(Math.abs(delta),unit==='%'?' pp':unit)}
              </td></tr>;
          })}</tbody>
        </table></div>
      </> : <p>{data.best_window?'Viewing windows elapsed. Recalculate for updated times.':data.explanation}</p>}
      <div className="card-title">Hourly suitability · {point.score ?? 'Unavailable'}{point.score!=null && '/100'}</div>
      <div aria-live="polite">{range(point)} · {point.dark?'Night':point.sun>=0?'Day':'Twilight'} · Cloud {value(point.cloud_cover,'%')}</div>
      <div className="view-bars" aria-label="Hourly suitability from forecast time">
        <i title="Current time" style={{position:'absolute',height:'100%',left:Math.max(0, Math.min(100,progress*100))+'%',borderLeft:'2px solid white',pointerEvents:'none'}} />
        {hours.map(r=>{
          const rank = picks.indexOf(r);
          const tip = range(r)+' · '+(r.score==null?'Unavailable':r.score+'/100');
          return <button type="button" key={r.start} title={tip} aria-label={tip} onFocus={()=>setHover(r)} onMouseEnter={()=>setHover(r)} onClick={()=>setHover(r)}
            style={{background:r.dark?'#83c5e511':'#f2b66d20'}}>
            <span style={{height:Math.max(2,r.score)+'%',background:rank===0?'var(--accent)':rank>0?'var(--status-success)':r.score?'var(--data)':'var(--text-muted)'}} />
          </button>;
        })}
      </div>
      <div className="view-axis"><span>Now · {time(current.time)}</span><span>{date(hours.at(-1).end)} · {time(hours.at(-1).end)}</span></div>
      <small>Gold · best / Green · alternatives / Shaded amber · daylight or twilight</small>
      {picks.slice(1).map(r=><div key={r.start}><strong>{range(r)} · {r.score}/100</strong><p>{r.explanation}</p></div>)}
      <details><summary>How the score works</summary>
        <p>Cloud 32, visibility 16, rain risk 14, moonlight 12, humidity 10, daily ML class 8 and particulates 8. Available weights are normalized to 100. A score of 60+, less than 60% cloud, under 50% rain risk and at least 5 km visibility and US AQI ?150 when available qualify during full darkness.</p>
        <p>{data.data_sources.join(' · ')}</p>
      </details>
      <small>{data.limitations.join(' ')}</small>
      <button className="btn" onClick={refresh}>Recalculate</button>
    </div>
  </details>;
}

export default function ViewingForecast({ active, sample, latest, deviceId }) {
  const [now,setNow] = useState(Date.now);
  const [data,setData] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const pending = useRef(null);
  const real = latest?.reading;
  const device = active ? sample?.reading.device_id : real?.device_id;
  const expiry = active ? Date.parse(sample?.expires_at) : Date.parse(real?.recorded_at)+(latest?.offline_seconds ?? 120)*1000;
  const enabled = !!device && (!deviceId || device===deviceId) && now<expiry &&
    (active || (latest?.connection_status==='connected' && !real?.is_simulated && !['error','saturated'].includes(real?.sensor_status)));
  useEffect(()=>{
    const timer = setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    setData(null);
    setBusy(false);
    setError('');
    return ()=>{ pending.current?.abort(); pending.current=null; };
  },[device,enabled]);
  async function run(){
    if (!enabled || pending.current) return;
    const controller = new AbortController();
    pending.current=controller;
    setBusy(true);
    setError('');
    setData(null);
    try {
      const result = await api.viewingTime(device,active,controller.signal);
      if (!controller.signal.aborted) setData(result);
    } catch(e) {
      if (!controller.signal.aborted) setError(e.message || 'Forecast service unavailable.');
    } finally {
      if (pending.current===controller) { pending.current=null; setBusy(false); }
    }
  }
  return <>
    <button className="btn" onClick={run} disabled={!enabled || busy} title={enabled?'Rank upcoming dark hours':'Start Live Readings or connect a TSL2591'}>
      {busy?<LoaderCircle className="spin" size={16}/>:<Telescope size={16}/>} Find Best Viewing Time
    </button>
    {busy && <div className="view-result view-loading" role="status">Checking weather and astronomical darkness…</div>}
    {error && <div className="view-result" role="alert">{error}</div>}
    {enabled && data && <Results data={data} now={now} refresh={run}/>}
  </>;
}
