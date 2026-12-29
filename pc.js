/* pc.js: everything specific to playing on a computer: key actions, pause, mouse steering and
   choosing between the desktop and touch layouts. The game passes in what each action does. */
import * as keys from './keys.js';

const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { } };
const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function createPC(game) {
  const $ = id => document.getElementById(id), body = document.body;
  let paused = false, waiting = null, mouseOn = read('frostline.mouse', 'off') === 'on', mouseX = 0;
  const blocked = () => body.classList.contains('menu') || body.classList.contains('garage');

  /* layout: follows the pointer the device has, then whatever the player actually uses */
  const layout = pc => { body.classList.toggle('pc', pc); hint(); };
  const hint = () => {
    $('keyhint').textContent = ['throttle', 'brake', 'left', 'right', 'handbrake', 'camera', 'reset', 'pause']
      .map((a, i) => `${keys.label(a).split(' / ')[0]} ${['gas', 'brake', 'left', 'right', 'handbrake', 'camera', 'reset', 'pause'][i]}`).join(' · ');
  };
  const overlay = document.createElement('div');
  overlay.id = 'pause'; overlay.hidden = true;
  overlay.innerHTML = '<div><h2>Paused</h2><button data-p="resume">Resume</button><button data-p="reset">Reset car</button><button data-p="home">Quit to home</button><p></p></div>';
  const hintbar = document.createElement('div'); hintbar.id = 'keyhint';
  const button = document.createElement('button'); button.id = 'pausebtn'; button.textContent = 'Pause';
  body.append(overlay, hintbar);
  $('quick').append(button);

  function pause(on) {
    if (on === paused || (on && blocked())) return;
    paused = on; overlay.hidden = !on; body.classList.toggle('paused', on);
    keys.releaseAll(); game.release();
    overlay.querySelector('p').textContent = keys.ACTIONS.map(([a, t]) => `${t}: ${keys.label(a)}`).join('  ·  ');
    game.paused(on);
  }
  button.onclick = () => pause(true);
  overlay.addEventListener('click', e => {
    const what = e.target.dataset.p; if (!what) return;
    pause(false);
    if (what === 'reset') game.reset();
    if (what === 'home') game.home();
  });

  addEventListener('keydown', e => {
    if (waiting) {                                   // the Settings page is waiting for a new key
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== 'Escape') keys.bind(waiting.action, e.code);
      const done = waiting.done; waiting = null; hint(); done(); return;
    }
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = keys.actionOf(e.code); if (!action) return;
    layout(true);
    if (blocked()) return;                           // menus keep normal Space, Enter and scrolling
    e.preventDefault();                              // no page scrolling, no button "clicks" from Space
    if (action === 'pause') { if (!e.repeat) pause(!paused); return; }
    if (paused) return;
    keys.press(e.code);
    if (e.repeat) return;
    if (action === 'camera') game.camera();
    if (action === 'reset') game.reset();
    if (action === 'gearUp') game.gear(1);
    if (action === 'gearDown') game.gear(-1);
  }, true);
  addEventListener('keyup', e => { if (keys.lift(e.code) && !typing(e.target) && !blocked()) e.preventDefault(); }, true);
  addEventListener('blur', () => keys.releaseAll());
  /* a clicked button must not keep the keyboard focus while driving */
  addEventListener('click', e => { if (e.detail && !blocked()) e.target.closest?.('button')?.blur(); });
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') layout(false); }, true);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mouseX = e.clientX / innerWidth * 2 - 1; });
  layout(matchMedia('(hover: hover) and (pointer: fine)').matches);

  return {
    get paused() { return paused; },
    pause,
    /* -1..1 from the mouse position, only when the player switched it on; a small dead zone in the middle */
    mouseSteer() {
      if (!mouseOn || !body.classList.contains('pc') || blocked()) return 0;
      const x = Math.max(-1, Math.min(1, mouseX / 0.6));
      return Math.abs(x) < 0.05 ? 0 : Math.sign(x) * ((Math.abs(x) - 0.05) / 0.95) ** 1.25;
    },
    get mouse() { return mouseOn; },
    toggleMouse() { mouseOn = !mouseOn; write('frostline.mouse', mouseOn ? 'on' : 'off'); },
    rebind(action, done) { waiting = { action, done }; },
    cancelRebind() { waiting = null; },
    restoreKeys() { keys.restore(); hint(); },
    keys
  };
}
