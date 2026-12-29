import { rotate } from './car/vehicle.js';
import { $ } from './ui.js';

/* controls.js: draggable steering wheel, pedals (multitouch) and keyboard. */
function createControls() {
  const $ = id => document.getElementById(id), keys = {}, held = {};
  const wheel = { angle: 0, id: null, last: 0 };
  const w = $('wheelbox');
  const at = e => {
    const r = w.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
    return [Math.atan2(dy, dx), Math.hypot(dx, dy)];
  };
  w.addEventListener('pointerdown', e => {
    e.preventDefault(); try { w.setPointerCapture(e.pointerId); } catch (_) { }
    wheel.id = e.pointerId; wheel.last = at(e)[0]; wheel.x = e.clientX;
  });
  w.addEventListener('pointermove', e => {
    if (e.pointerId !== wheel.id) return;
    const [a, dist] = at(e);
    let d = Math.atan2(Math.sin(a - wheel.last), Math.cos(a - wheel.last));
    if (dist < w.offsetWidth * 0.18) d = (e.clientX - wheel.x) / 70;    // near the hub, drag sideways
    wheel.last = a; wheel.x = e.clientX;
    wheel.angle = Math.max(-2.2, Math.min(2.2, wheel.angle + d));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    w.addEventListener(type, e => { if (e.pointerId === wheel.id) wheel.id = null; });

  /* if steering-wheel.png is in the game folder it replaces the drawn wheel, otherwise nothing changes */
  let picture = null;
  const image = new Image();
  image.onload = () => {
    picture = image; image.alt = ''; image.draggable = false;
    image.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none';
    w.replaceChildren(image);
  };
  image.src = new URL('./steering-wheel.png', import.meta.url).href;

  const releases = [];
  for (const name of ['gas', 'brake', 'hand']) {
    const el = $(name), ids = new Set();
    const update = () => { held[name] = ids.size > 0; el.classList.toggle('on', ids.size > 0); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { } ids.add(e.pointerId); update(); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      el.addEventListener(type, e => { ids.delete(e.pointerId); update(); });
    releases.push(() => { ids.clear(); update(); });
  }
  /* arrow buttons: one touch area, so a thumb can slide from left to right without lifting */
  const pad = $('arrows'), thumbs = new Map();
  let turn = 0;
  const side = e => { const l = $('steerl').getBoundingClientRect(), r = $('steerr').getBoundingClientRect(); return e.clientX < (l.right + r.left) / 2 ? -1 : 1; };
  const lit = () => { const s = [...thumbs.values()]; $('steerl').classList.toggle('on', s.includes(-1)); $('steerr').classList.toggle('on', s.includes(1)); };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (_) { } thumbs.set(e.pointerId, side(e)); lit(); });
  pad.addEventListener('pointermove', e => { if (thumbs.has(e.pointerId)) { thumbs.set(e.pointerId, side(e)); lit(); } });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(type, e => { thumbs.delete(e.pointerId); lit(); });
  releases.push(() => { thumbs.clear(); lit(); });

  addEventListener('keydown', e => { keys[e.code] = true; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); });
  addEventListener('keyup', e => keys[e.code] = false);
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; releases.forEach(r => r()); wheel.id = null; });
  addEventListener('contextmenu', e => e.preventDefault());

  const input = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  return {
    read(dt) {
      if (wheel.id === null) wheel.angle *= Math.exp(-dt * 9);
      const key = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      const x = wheel.angle / 2.2;
      /* a quick ramp, so a tap makes a small correction and a hold gives full lock */
      const want = Math.max(-1, Math.min(1, [...thumbs.values()].reduce((a, b) => a + b, 0)));
      turn = want ? Math.sign(want) * Math.min(1, (Math.sign(turn) === want ? Math.abs(turn) : 0.25) + dt * 3.5) : 0;
      input.steer = key || turn || Math.sign(x) * Math.abs(x) ** 1.25;
      input.throttle = held.gas || keys.KeyW || keys.ArrowUp ? 1 : 0;
      input.brake = held.brake || keys.KeyS || keys.ArrowDown ? 1 : 0;
      input.handbrake = !!(held.hand || keys.Space);
      if (picture) picture.style.transform = `rotate(${(wheel.angle * 57.3).toFixed(1)}deg)`;
      else $('wheelg').setAttribute('transform', `rotate(${(wheel.angle * 57.3).toFixed(1)})`);
      return input;
    }
  };
}


export { createControls };
