import { rotate } from '../car/vehicle.js';
import { $ } from '../ui.js';

const PAINTS = ['#c9ced6', '#f2f2ee', '#101114', '#c4121f', '#ff5a00', '#f2c200', '#0f7a43', '#1459d9', '#5a2ca0'];
const METAL = ['#c9ced6', '#3a3d42', '#0b0b0d', '#b08d57', '#c4121f', '#1459d9'];
const FINISH = { Gloss: [0.2, 0.28, 1], Metallic: [0.6, 0.36, 1], Matte: [0.3, 0.72, 0] };
function createGarage(canvas, visual) {
  const look = {};
  try { Object.assign(look, JSON.parse(localStorage.getItem('frostline.look')) || {}); } catch (_) { }
  const el = document.createElement('div'); el.id = 'garage'; el.hidden = true;
  const row = (title, key, list, swatch) => `<div><b>${title}</b>${list.map(v => `<button data-k="${key}" data-v="${v}" aria-label="${title} ${v}"${swatch ? ` class="sw" style="background:${v}"` : ''}>${swatch ? '' : v}</button>`).join('')}</div>`;
  el.innerHTML = '<div class="head">Porsche 911 GT3 RS · drag to rotate, pinch to zoom <button id="gclose">Drive</button></div><div class="sheet">' +
    row('Paint', 'paint', PAINTS, true) + row('Finish', 'finish', Object.keys(FINISH)) + row('Rims', 'rim', METAL, true) + row('Calipers', 'caliper', METAL, true) +
    '<p>In-game figures: 514 hp · 465 Nm · 1450 kg · rear-wheel drive · 7 gears · 0–100 km/h 4.0 s · top speed 307 km/h · 100–0 km/h 36 m</p></div>';
  document.body.appendChild(el);
  const apply = () => {
    const v = visual(); if (!v) return;
    [v.body, ...(v.wheels || []).map(w => w.pivot)].forEach(root => root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (look.paint && /carpaint/i.test(m.name)) { m.color.set(look.paint); m.map = null; m.needsUpdate = true; }
      if (look.finish && /carpaint/i.test(m.name)) [m.metalness, m.roughness, m.clearcoat] = FINISH[look.finish];
      if (look.rim && /wheels_chrome|GT3RS_black/i.test(m.name)) m.color.set(look.rim);
      if (look.caliper && /caliper/i.test(m.name)) { m.color.set(look.caliper); m.map = null; m.needsUpdate = true; }
    }));
  };
  el.addEventListener('click', e => {
    const { k, v } = e.target.dataset; if (!k) return;
    look[k] = v; apply();
    try { localStorage.setItem('frostline.look', JSON.stringify(look)); } catch (_) { }
  });
  let yaw = 0.7, pitch = 0.22, dist = 6.5, gap = 0;
  const touches = new Map();
  canvas.addEventListener('pointerdown', e => { touches.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  addEventListener('pointermove', e => {
    const last = touches.get(e.pointerId); if (!last || el.hidden) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) { yaw -= (e.clientX - last[0]) * 0.008; pitch = Math.max(0.03, Math.min(1.1, pitch + (e.clientY - last[1]) * 0.005)); return; }
    const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (gap) dist = Math.max(3.6, Math.min(11, dist * gap / d));
    gap = d;
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { touches.delete(e.pointerId); gap = 0; });
  canvas.addEventListener('wheel', e => { dist = Math.max(3.6, Math.min(11, dist + e.deltaY * 0.005)); });
  const open = on => { el.hidden = !on; document.body.classList.toggle('garage', on); };
  el.querySelector('#gclose').onclick = () => open(false);
  return {
    apply, open, get active() { return !el.hidden; },
    view(camera, p) {
      camera.up.set(0, 1, 0); camera.fov = 45; camera.near = 0.2; camera.updateProjectionMatrix();
      camera.position.set(p.x + Math.sin(yaw) * Math.cos(pitch) * dist, p.y + Math.sin(pitch) * dist, p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.lookAt(p.x, p.y - 0.55, p.z);             // keeps the car above the options
    }
  };
}


export { PAINTS, METAL, FINISH, createGarage };
