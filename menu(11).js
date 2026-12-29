/* menu.js: menus and HUD styling on top of the game. It presses the game's own buttons, so game logic stays in one place. */
(() => {
const $ = id => document.getElementById(id);
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { } };
const icons = { Home: 'M3 11l9-8 9 8M5 10v10h14V10', Garage: 'M3 17v-4l2-5h14l2 5v4zM7 17v2M17 17v2M6 13h12', Events: 'M5 21V4h13l-3 4 3 4H5', Profile: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-8 15-8 16 0', Settings: 'M4 7h16M4 17h16M9 4v6M15 14v6' };
const nav = document.createElement('nav'), page = document.createElement('div');
nav.id = 'nav'; page.id = 'page';
nav.innerHTML = Object.entries(icons).map(([n, d]) => `<button data-tab="${n}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${n}</button>`).join('');
const fmt = t => t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : 'None yet';
const setting = (label, id) => `<div class="row"><span>${label}</span><button data-press="${id}">${$(id).textContent.replace(/^.*: /, '')}</button></div>`;
const mapNames = { frost: 'Frostline Mountains', desert: 'Desert Canyon', forest: 'Green Forest' };
const mapKey = () => mapNames[read('frostline.map')] ? read('frostline.map') : 'frost';
const pages = {
  Home: () => {
    const cars = globalThis.frostCars || { gt3rs: { title: 'Porsche 911 GT3 RS', mass: 1450, drive: 'RWD' } };
    const now = cars[read('frostline.car', 'gt3rs')] ? read('frostline.car', 'gt3rs') : 'gt3rs';
    const brand = t => t.startsWith('W Motors') ? 'W Motors' : t.startsWith('Roush') ? 'Ford' : t.split(' ')[0];
    const brands = [...new Set(Object.values(cars).map(c => brand(c.title)))].sort();
    const open = brands.includes(show.brand) ? show.brand : brand(cars[now].title);
    const list = Object.entries(cars).filter(([, c]) => brand(c.title) === open).sort((a, b) => a[1].title.localeCompare(b[1].title));
    return `<h2>${cars[now].title}</h2><p>Choose a brand, then a car</p><div class="brands">` +
      brands.map(g => `<button data-brand="${g}" aria-current="${g === open}">${g}</button>`).join('') + '</div><div class="cars">' +
      list.map(([k, c]) => `<button data-car="${k}" aria-current="${k === now}"><b>${c.title.replace(open + ' ', '')}</b><small>${Math.round(c.mass)} kg · ${c.drive}${k === now ? ' · selected' : ''}</small></button>`).join('') + '</div>';
  },
  Events: () => `<h2>Choose a map</h2>${Object.entries(mapNames).map(([k, n]) => `<div class="row"><span>${n}</span><button data-map="${k}">${k === mapKey() ? 'Selected' : 'Drive here'}</button></div>`).join('')}<p>Three-lap race or free drive.</p>${setting('Rivals', 'rivals')}<button class="go" data-act="race">Start race</button> <button data-act="free">Free drive</button>`,
  Profile: () => `<h2>Driver record</h2><dl><div><dt>Best lap</dt><dd>${fmt(+read('frostline.bestLap' + (mapKey() === 'frost' ? '' : '.' + mapKey()), 0))}</dd></div><div><dt>Races finished</dt><dd>${+read('frostline.finished', 0)}</dd></div></dl>`,
  Settings: () => `<h2>Settings</h2><div class="row"><span>Transmission</span><button data-act="trans">${manual() ? 'Manual' : 'Automatic'}</button></div>` + setting('Layout', 'layout') + setting('Graphics', 'quality') + setting('Auto resolution', 'autores') + setting('Driving aids', 'aids') + setting('Damage', 'dmg') + setting('Sound', 'sound') + controls() + '<button data-press="repair">Repair car</button> <button data-press="full">Fullscreen</button><p>Porsche GT3 RS model by Black Snow, CC BY 4.0, adapted.</p>'
};
const manual = () => $('auto').textContent === 'Manual';
let tab = null;
function show(name) {
  window.frostlinePC?.cancelRebind();
  const inGarage = document.body.classList.contains('garage');
  if (name && name !== 'Profile' && !inGarage) $('gbtn').click();
  if (name === 'Profile' && !inGarage) $('gbtn').click();
  if (!name && inGarage) $('gclose').click();
  tab = name;
  document.body.classList.toggle('menu', !!name);
  document.body.classList.toggle('home', !!name && name !== 'Garage');
  nav.hidden = !name; page.hidden = !name || name === 'Garage';
  if (pages[name]) page.innerHTML = pages[name]();
  page.classList.remove('enter'); if (name !== show.last) { void page.offsetWidth; page.classList.add('enter'); page.scrollTop = 0; }   // animate on tab changes only
  show.last = name;
  nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === name ? 'page' : 'false'));
}
nav.onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.tab); };
page.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const { act, press, key, car, map, brand } = b.dataset;
  if (brand) { show.brand = brand; const y = page.scrollTop; show(tab); page.scrollTop = y; return; }
  if (map && map !== mapKey()) { write('frostline.map', map); location.reload(); return; }
  if (car) { try { localStorage.setItem('frostline.car', car); location.reload(); } catch (_) { } return; }
  if (key) {
    b.textContent = 'Press a key (Esc cancels)';
    window.frostlinePC.rebind(key, () => { const y = page.scrollTop; show(tab); page.scrollTop = y; });
    return;
  }
  window.frostlinePC?.cancelRebind();
  if (act === 'keys') window.frostlinePC.restoreKeys();
  if (act === 'mouse') window.frostlinePC.toggleMouse();
  if (press) $(press).click();
  if (act === 'trans') { $('auto').click(); write('frostline.trans', manual() ? 'manual' : 'auto'); }
  if (act === 'race') { show(null); $('race').click(); return; }
  if (act === 'free') { show(null); return; }
  const y = page.scrollTop; show(tab); page.scrollTop = y;
};
/* the Controls section of Settings */
function controls() {
  const pc = window.frostlinePC; if (!pc) return '';
  const { keys } = pc;
  return '<div class="controls"><h3>Keyboard (click a key to change it)</h3>' +
    keys.ACTIONS.map(([a, t]) => `<div class="row"><span>${t}</span><button data-key="${a}">${keys.label(a)}</button></div>`).join('') +
    '<button data-act="keys">Restore default keys</button><p>Nitro: the car has none, so Shift is unused.</p>' +
    `<h3>Mouse</h3><p>Click menus and buttons. In the garage, drag to rotate and scroll to zoom.</p><div class="row"><span>Mouse steering</span><button data-act="mouse">${pc.mouse ? 'On' : 'Off'}</button></div>` +
    '<h3>Touch</h3><p>Steering arrows or wheel on the left, gas, brake and handbrake on the right. Shift buttons appear in manual.</p>' +
    `<p>Transmission: ${manual() ? 'Manual' : 'Automatic'}</p></div>`;
}

function start() {
  window.frostlineHome = () => show('Home');
  document.body.append(page, nav);
  if (read('frostline.trans', 'auto') === 'manual' && !manual()) $('auto').click();
  $('auto').hidden = true;                                   // transmission now lives in Settings
  $('gclose').addEventListener('click', () => { if (tab === 'Garage') show(null); });
  const back = document.createElement('button'); back.textContent = 'Return to garage';
  back.onclick = () => { $('free').click(); show('Home'); };
  $('again').parentElement.append(back);
  const home = document.createElement('button'); home.textContent = 'Home'; home.onclick = () => show('Home');
  $('quick').append(home);
  let done = false;
  setInterval(() => {
    document.body.classList.toggle('auto', !manual());
    $('dash').style.setProperty('--r', parseFloat($('bar').style.width) || 0);
    const finished = !$('results').hidden;
    if (finished && !done) write('frostline.finished', +read('frostline.finished', 0) + 1);
    done = finished;
  }, 80);
  let first = 'Home';
  try { if (sessionStorage.getItem('frostline.toGarage')) { sessionStorage.removeItem('frostline.toGarage'); first = 'Garage'; } } catch (_) { }
  show(first);
}
/* wait until the game has built its garage and the car download screen has gone */
const wait = setInterval(() => {
  if (!$('garage') || !$('boot').hidden || document.querySelector('progress')) return;
  clearInterval(wait); start();
}, 200);
})();
