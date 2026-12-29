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
const pages = {
  Home: () => '<h2>Porsche 911 GT3 RS</h2><p>Drag to rotate, pinch to zoom.</p><dl><div><dt>Power</dt><dd>514 hp</dd></div><div><dt>Torque</dt><dd>465 Nm</dd></div><div><dt>Weight</dt><dd>1450 kg</dd></div><div><dt>Top speed</dt><dd>307 km/h</dd></div></dl><button class="go" data-act="race">Start race</button> <button data-act="free">Free drive</button>',
  Events: () => `<h2>Frostline circuit</h2><p>Three laps on snow and tarmac.</p>${setting('Rivals', 'rivals')}<button class="go" data-act="race">Start race</button> <button data-act="free">Free drive</button>`,
  Profile: () => `<h2>Driver record</h2><dl><div><dt>Best lap</dt><dd>${fmt(+read('frostline.bestLap', 0))}</dd></div><div><dt>Races finished</dt><dd>${+read('frostline.finished', 0)}</dd></div></dl>`,
  Settings: () => `<h2>Settings</h2><div class="row"><span>Transmission</span><button data-act="trans">${manual() ? 'Manual' : 'Automatic'}</button></div>` + setting('Layout', 'layout') + setting('Graphics', 'quality') + setting('Driving aids', 'aids') + setting('Damage', 'dmg') + setting('Sound', 'sound') + '<button data-press="repair">Repair car</button> <button data-press="full">Fullscreen</button><p>Porsche GT3 RS model by Black Snow, CC BY 4.0, adapted.</p>'
};
const manual = () => $('auto').textContent === 'Manual';
let tab = null;
function show(name) {
  const inGarage = document.body.classList.contains('garage');
  if (name && name !== 'Profile' && !inGarage) $('gbtn').click();
  if (name === 'Profile' && !inGarage) $('gbtn').click();
  if (!name && inGarage) $('gclose').click();
  tab = name;
  document.body.classList.toggle('menu', !!name);
  document.body.classList.toggle('home', !!name && name !== 'Garage');
  nav.hidden = !name; page.hidden = !name || name === 'Garage';
  if (pages[name]) page.innerHTML = pages[name]();
  nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === name ? 'page' : 'false'));
}
nav.onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.tab); };
page.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const { act, press } = b.dataset;
  if (press) $(press).click();
  if (act === 'trans') { $('auto').click(); write('frostline.trans', manual() ? 'manual' : 'auto'); }
  if (act === 'race') { show(null); $('race').click(); return; }
  if (act === 'free') { show(null); return; }
  show(tab);
};
addEventListener('keydown', e => { if (!manual() && (e.code === 'KeyE' || e.code === 'KeyQ')) e.stopImmediatePropagation(); }, true);

function start() {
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
  show('Home');
}
/* wait until the game has built its garage and the car download screen has gone */
const wait = setInterval(() => {
  if (!$('garage') || !$('boot').hidden || document.querySelector('progress')) return;
  clearInterval(wait); start();
}, 200);
})();
