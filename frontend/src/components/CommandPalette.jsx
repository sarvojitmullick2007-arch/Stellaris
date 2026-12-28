import React, { useEffect, useState } from 'react';
import { CornerDownLeft, PanelLeft, Pause, Play, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NAV_ITEMS } from './Sidebar';
import Modal from './Modal';


export default function CommandPalette({ onClose, onToggle, paused, onToggleStars }) {
  const { setActivePage } = useApp();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const actions = [...NAV_ITEMS];
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    actions.push({ id: 'stars', group: 'Actions', label: paused ? 'Resume star motion' : 'Pause star motion', icon: paused ? Play : Pause });
  }
  actions.push({ id: 'toggle', group: 'Actions', label: 'Toggle sidebar', icon: PanelLeft });
  const results = actions.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  const active = results[index];

  useEffect(() => {
    if (active) document.getElementById('cmd-' + active.id)?.scrollIntoView({ block: 'nearest' });
  }, [active, query]);

  function choose(item) {
    onClose();
    if (item.id === 'toggle') onToggle();
    else if (item.id === 'stars') onToggleStars();
    else setActivePage(item.id);
  }

  function handleKey(event) {
    if (!active || event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(active);
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setIndex((index + delta + results.length) % results.length);
    }
  }

  return (
    <Modal label="Command palette" className="palette" onClose={onClose}>
      <div>
        <div className="query">
          <Search size={19} />
          <input role="combobox" aria-label="Search pages and actions" aria-expanded="true"
            aria-controls="commands" aria-activedescendant={active && 'cmd-' + active.id}
            placeholder="Search pages and actions" value={query}
            onChange={e => { setQuery(e.target.value); setIndex(0); }} onKeyDown={handleKey} />
          <button onClick={onClose} aria-label="Close commands"><kbd>Esc</kbd></button>
        </div>
        <div id="commands" role="listbox" aria-label="Commands">
          {results.map((item, i) => (
            <React.Fragment key={item.id}>
              {results[i - 1]?.group !== item.group && <div className="category" role="presentation">{item.group}</div>}
              <div id={'cmd-' + item.id} role="option" aria-selected={index === i}
                onClick={() => choose(item)} onMouseMove={e => { if (e.movementX || e.movementY) setIndex(i); }}>
                <item.icon size={17} />{item.label}
                {index === i && <CornerDownLeft size={15} />}
              </div>
            </React.Fragment>
          ))}
        </div>
        {!active && <p role="status">No matching pages or actions.</p>}
      </div>
    </Modal>
  );
}
