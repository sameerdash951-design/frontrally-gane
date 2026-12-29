/* scenery.js: replaces the primitive scenery with the models packed in scenery.bin */
import * as THREE from 'three';
import { map } from './maps.js';

async function unpack() {
  const res = await fetch(new URL('./scenery.bin', document.baseURI));
  if (!res.ok) throw new Error(`scenery.bin missing (${res.status})`);
  let buf = await res.arrayBuffer();
  if (new Uint8Array(buf, 0, 1)[0] === 31) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const slice = ([o, l]) => buf.slice(base + o, base + o + l);
  const textures = await Promise.all(head.tex.map(t => new Promise((done, fail) => {
    const img = new Image(), url = URL.createObjectURL(new Blob([slice(t)], { type: 'image/webp' }));
    img.onload = () => { URL.revokeObjectURL(url); const x = new THREE.Texture(img); x.flipY = false; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; x.needsUpdate = true; done(x); };
    img.onerror = fail; img.src = url;
  })));
  const props = {};
  for (const [name, p] of Object.entries(head.props)) props[name] = { size: p.size, parts: p.parts.map(d => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(slice(d.p)), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(slice(d.u)), 2));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(slice(d.i)), 1));
    geo.computeVertexNormals();
    const map = d.tex >= 0 ? textures[d.tex] : null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: d.normal >= 0 ? textures[d.normal] : null, roughness: 0.85,
      alphaTest: d.alpha ? 0.45 : 0, side: THREE.DoubleSide });
    if (!map) mat.color.setRGB(...d.color);
    return { geo, mat };
  }) };
  return { props, snow: head.snow && head.snow.map(i => textures[i]) };
}

async function addScenery({ scene, physics, track, spots, ground, hide }) {
  const { props, snow } = await unpack();
  const dummy = new THREE.Object3D();
  /* one instanced mesh per part and per 90 m cell, so off-screen cells are skipped */
  function place(name, list, shadow = true) {
    const cells = new Map();
    for (const t of list) { const k = shadow ? `${Math.floor(t.x / 90)},${Math.floor(t.z / 90)}` : 'all'; cells.set(k, [...(cells.get(k) || []), t]); }
    for (const items of cells.values()) for (const { geo, mat } of props[name].parts) {
      const m = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((t, i) => {
        dummy.position.set(t.x, t.y || 0, t.z); dummy.rotation.set(0, t.yaw || 0, 0);
        dummy.scale.set(t.sx || t.s, t.sy || t.s, t.sz || t.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      });
      m.castShadow = shadow; m.receiveShadow = shadow; m.computeBoundingSphere(); scene.add(m);
    }
  }
  let seed = 41;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clear = (x, z, d) => track.nearest(x, z).dist > d && !(x > -104 && x < -4 && z > -24 && z < 66);
  const solid = (x, z, hw, h, hd, yaw, name) => physics.fixed(x, h, z, hw, h, hd, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), 1, name);

  const houses = [];
  for (let i = 0; i < 3000 && houses.length < map.houses; i++) {
    const p = track.samples[Math.floor(rand() * track.count)], side = rand() < 0.5 ? 1 : -1, off = 22 + rand() * 14;
    const x = p.x + p.lx * off * side, z = p.z + p.lz * off * side;
    if (clear(x, z, 18) && houses.every(h => Math.hypot(h.x - x, h.z - z) > 28)) houses.push({ x, z, yaw: p.yaw - side * Math.PI / 2, s: 1.1 });
  }
  place('chalet', houses);
  houses.forEach(h => solid(h.x, h.z, 5.5, 2.8, 5, h.yaw, 'Chalet'));

  /* firs stand on the old tree spots, so their trunk colliders still match */
  const firHeight = props.fir.size[1];
  place('fir', spots.filter((t, i) => i % 2 === 0 || t.d < 30).filter(t => houses.every(h => Math.hypot(h.x - t.x, h.z - t.z) > 9))
    .map(t => ({ x: t.x, z: t.z, yaw: rand() * 6.3, s: t.s * 8 / firHeight, sy: t.s * (7 + rand() * 3) / firHeight })));

  const rocks = [[], [], []], ice = [];
  for (let i = 0; i < 4000; i++) {
    const p = track.samples[Math.floor(rand() * track.count)], side = rand() < 0.5 ? 1 : -1, off = 11 + rand() * 30;
    const x = p.x + p.lx * off * side, z = p.z + p.lz * off * side;
    if (!clear(x, z, 10.5) || houses.some(h => Math.hypot(h.x - x, h.z - z) < 9)) continue;
    const k = Math.floor(rand() * 3), s = 0.4 + rand() * 1.1;
    if (rocks[0].length + rocks[1].length + rocks[2].length < map.rocks) rocks[k].push({ x, z, y: -0.15 * s, yaw: rand() * 6.3, s });
    else if (ice.length < map.ice) ice.push({ x, z, yaw: rand() * 6.3, s: 0.5 + rand() });
    else break;
  }
  rocks.forEach((list, k) => { place('rock' + k, list); list.forEach(r => r.s > 0.9 && solid(r.x, r.z, r.s, r.s * 0.5, r.s * 0.7, r.yaw, 'Rock')); });
  place('ice0' in props ? 'ice0' : 'ice', ice);

  const rails = [], lamps = [], signs = [[], [], [], []], tall = props.sign0.size[1];
  let lastSign = -99;
  track.samples.forEach((p, i) => {
    const bend = Math.abs(p.curve) > 0.016, side = p.curve > 0 ? -1 : 1;
    if (bend) {
      const x = p.x + p.lx * 9 * side, z = p.z + p.lz * 9 * side;
      if (track.nearest(x, z).dist > 8) rails.push({ x, z, y: 0.1, yaw: p.yaw + Math.PI / 2, sx: track.spacing * 1.25 / props.rail.size[0], sy: 2.8, sz: 2 });
      /* a warning sign a little before the bend, facing the driver */
      const a = track.samples[(i - 8 + track.count) % track.count];
      if (i - lastSign > 20 && Math.abs(a.curve) <= 0.016) signs[(i >> 2) % 4].push({ x: a.x + a.lx * 8.6 * side, z: a.z + a.lz * 8.6 * side, yaw: a.yaw + Math.PI, s: 2.6 / tall });
      lastSign = i;
    } else if (i % 12 === 0) {
      const d = i % 24 ? 1 : -1, x = p.x + p.lx * 8.8 * d, z = p.z + p.lz * 8.8 * d;
      if (clear(x, z, 8)) lamps.push({ x, z, yaw: p.yaw + d * Math.PI / 2, s: 7 / props.lamp0.size[1] });
    }
  });
  place('rail', rails);
  signs.forEach((list, k) => place('sign' + k, list));
  place('lamp0', lamps);
  lamps.forEach(l => solid(l.x, l.z, 0.15, 3, 0.15, 0, 'Lamp post'));

  const peaks = [[], []];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, name = 'mountain' + i % 2, s = (260 + rand() * 80) / Math.max(props[name].size[0], props[name].size[2]);
    peaks[i % 2].push({ x: 80 + Math.cos(a) * 500, z: 40 + Math.sin(a) * 500, y: -3, yaw: rand() * 6.3, s, sy: s * (1.4 + rand() * 0.7) });
  }
  if (map.tint) for (const name of ['mountain0', 'mountain1', 'rock0', 'rock1', 'rock2']) for (const { mat } of props[name].parts) mat.color.set(map.tint);
  peaks.forEach((list, k) => place('mountain' + k, list, false));

  if (snow && !map.ground) {
    const [colour, normal] = snow;
    colour.colorSpace = THREE.SRGBColorSpace; colour.repeat.set(160, 160); normal.repeat.set(160, 160);
    ground.material.map = colour; ground.material.normalMap = normal; ground.material.needsUpdate = true;
  }
  scene.fog.far = 950;                        // let the peaks show through the haze
  hide.forEach(o => o.visible = false);       // old shapes stay if anything above failed
}

export { addScenery };
