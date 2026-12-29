import { rotate } from '../car/vehicle.js';
import { $ } from '../ui.js';

const PAINTS = ['#c9ced6', '#f2f2ee', '#101114', '#c4121f', '#ff5a00', '#f2c200', '#0f7a43', '#1459d9', '#5a2ca0'];
const METAL = ['#c9ced6', '#3a3d42', '#0b0b0d', '#b08d57', '#c4121f', '#1459d9'];
const FINISH = { Gloss: [0.2, 0.28, 1], Metallic: [0.6, 0.36, 1], Matte: [0.3, 0.72, 0] };
function createGarage(canvas, visual) {
  const car = globalThis.frostCar, key = 'frostline.look.' + car.name, look = {};
  try { Object.assign(look, JSON.parse(localStorage.getItem(key)) || {}); } catch (_) { }
  const el = document.createElement('div'); el.id = 'garage'; el.hidden = true;
  const row = (title, k, list) => `<div><b>${title}</b>${list.map(v => `<button class="sw" data-k="${k}" data-v="${v}" aria-label="${title} ${v}" style="background:${v}"></button>`).join('')}<input type="color" data-k="${k}" aria-label="${title}: any colour" value="${look[k] || '#888888'}" style="pointer-events:auto;width:44px;height:30px"></div>`;
  el.innerHTML = `<div class="head">${car.title || ''} · drag to rotate, pinch to zoom <button id="gclose">Drive</button></div><div class="sheet">` +
    row('Paint', 'paint', PAINTS) + row('Rims', 'rim', METAL) + row('Calipers', 'caliper', METAL) + row('Glass', 'glass', METAL) + row('Interior', 'interior', METAL) + row('Trim', 'trim', METAL) +
    `<div><b>Finish</b>${Object.keys(FINISH).map(v => `<button data-k="finish" data-v="${v}">${v}</button>`).join('')}<button data-reset>Original colours</button></div><p></p></div>`;
  document.body.appendChild(el);
  const apply = () => {
    const v = visual(); if (!v) return;
    const hits = {};
    [v.body, ...(v.wheels || []).map(w => w.pivot)].forEach(root => root.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        for (const [k, pattern] of Object.entries(car.colours)) {
          if (!pattern.test(m.name) || !m.color) continue;
          hits[k] = (hits[k] || 0) + 1;
          if (!look[k]) continue;
          m.color.set(look[k]);
          if (k !== 'glass') { m.map = null; m.vertexColors = false; m.needsUpdate = true; }
          if (k === 'rim' || k === 'caliper') {          // satin finish with a little glow, so the colour reads behind the spokes and in shade
            m.metalness = 0.45; m.roughness = 0.35; m.metalnessMap = m.roughnessMap = null; m.emissive?.set(look[k]).multiplyScalar(0.12);
          }
        }
        if (look.finish && car.colours.paint.test(m.name)) [m.metalness, m.roughness, m.clearcoat] = FINISH[look.finish];
      }
    }));
    for (const k of Object.keys(car.colours)) { const row = el.querySelector(`[data-k="${k}"]`)?.parentElement; if (row) row.hidden = !hits[k]; }
  };
  const choose = (k, v) => { look[k] = v; apply(); try { localStorage.setItem(key, JSON.stringify(look)); } catch (_) { } };
  el.addEventListener('click', e => {
    if ('reset' in e.target.dataset) {
      try { localStorage.removeItem(key); sessionStorage.setItem('frostline.toGarage', '1'); } catch (_) { }
      location.reload(); return;
    }
    const { k, v } = e.target.dataset; if (k && v) choose(k, v);
  });
  el.addEventListener('input', e => { if (e.target.type === 'color') choose(e.target.dataset.k, e.target.value); });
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
