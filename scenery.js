/* scenery.js: replaces the primitive scenery with the models packed in scenery.bin */
import * as THREE from 'three';
import { map } from './maps.js';

async function unpack(file = 'scenery.bin') {
  const res = await fetch(new URL('./' + file, document.baseURI));
  if (!res.ok) throw new Error(`${file} missing (${res.status})`);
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
  return { props, snow: head.snow && head.snow.map(i => textures[i]), ground: head.ground && head.ground.map(i => textures[i]) };
}

async function addScenery({ scene, physics, track, spots, ground, hide }) {
  const { props, snow } = await unpack();
  const extra = map.pack ? await unpack(map.pack) : null;
  if (extra) Object.assign(props, Object.fromEntries(Object.entries(extra.props).map(([k, v]) => ['x_' + k, v])));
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
  if (!map.pack) peaks.forEach((list, k) => place('mountain' + k, list, false));
  else themed();

  if (snow && !map.ground) {
    const [colour, normal] = snow;
    colour.colorSpace = THREE.SRGBColorSpace; colour.repeat.set(160, 160); normal.repeat.set(160, 160);
    ground.material.map = colour; ground.material.normalMap = normal; ground.material.needsUpdate = true;
  }
  /* desert and forest: their own models, scattered beside the road and ringed on the horizon */
  function themed() {
    const taken = [];
    /* count, models, distance from the road, height in metres, solid trunk or body radius as a share of height */
    function scatter(count, names, near, far, lo, hi, solidShare = 0, shadow = true) {
      const lists = names.map(() => []);
      for (let i = 0, n = 0; i < count * 8 && n < count; i++) {
        const p = track.samples[Math.floor(rand() * track.count)], side = rand() < 0.5 ? 1 : -1, off = near + rand() * (far - near);
        const x = p.x + p.lx * off * side, z = p.z + p.lz * off * side, k = Math.floor(rand() * names.length);
        const [w, h, d] = props['x_' + names[k]].size, s = (lo + rand() * (hi - lo)) / h, reach = Math.max(w, d) * s / 2;
        if (!clear(x, z, Math.max(near, reach * 0.8 + 8)) || taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + reach * 0.6)) continue;
        if (reach > 2) taken.push({ x, z, r: reach * 0.6 });
        lists[k].push({ x, z, yaw: rand() * 6.3, s }); n++;
        if (solidShare && off < 24) solid(x, z, h * s * solidShare, Math.min(2, h * s / 2), h * s * solidShare, 0, 'Scenery');
      }
      lists.forEach((list, k) => place('x_' + names[k], list, shadow));
    }
    /* big shapes far out, sized by their width */
    function ring(name, count, radius, width) {
      const list = [], [w, , d] = props['x_' + name].size;
      for (let i = 0; i < count; i++) {
        const a = (i + rand() * 0.4) / count * Math.PI * 2, s = width * (0.8 + rand() * 0.5) / Math.max(w, d);
        list.push({ x: 80 + Math.cos(a) * radius, z: 40 + Math.sin(a) * radius, y: -2, yaw: rand() * 6.3, s });
      }
      place('x_' + name, list, false);
    }
    if (map.surface === 'Sand') {
      scatter(14, ['mesa', 'cliff'], 45, 110, 12, 24);
      scatter(110, ['boulder'], 11, 60, 0.6, 2.4, 0.7);
      scatter(130, ['cactus0', 'cactus1', 'cactus2', 'cactus3'], 10, 55, 1.8, 4.5, 0.08);
      scatter(70, ['plant0', 'plant1', 'plant2'], 9, 35, 0.6, 1.4, 0, false);
      scatter(30, ['dead'], 11, 50, 2.5, 4.5, 0.08);
      ring('cliff', 8, 430, 150);
      ring('terrain', 7, 370, 130);
      /* one natural rock arch spanning the road on a straight stretch */
      const p = track.samples.find((q, i) => i > track.count * 0.3 && Math.abs(q.curve) < 0.004) || track.samples[Math.floor(track.count / 3)];
      const [w, , d] = props.x_arch.size;
      place('x_arch', [{ x: p.x, z: p.z, y: -1, yaw: p.yaw + (w >= d ? 0 : Math.PI / 2), s: 36 / Math.max(w, d) }]);
    } else {
      scatter(320, ['tree0', 'tree1', 'tree2', 'tree3'], 10, 32, 6, 12, 0.025);
      scatter(350, ['tree0', 'tree1', 'tree2', 'tree3'], 32, 90, 7, 14, 0, false);
      scatter(10, ['hut'], 18, 34, 8, 10, 0.3);
      scatter(45, ['leaf0', 'leaf1', 'leaf2'], 11, 28, 6, 10, 0.03);   // broadleaf trees: detailed, so only a few
      scatter(60, ['boulder'], 10, 40, 0.5, 1.8, 0.7);
      ring('falls', 10, 390, 200);
    }
    if (extra.ground) {
      const [colour, normal] = extra.ground;
      colour.colorSpace = THREE.SRGBColorSpace; colour.repeat.set(220, 220); normal.repeat.set(220, 220);
      ground.material.map = colour; ground.material.normalMap = normal; ground.material.needsUpdate = true;
    }
    if (map.sky) loadSky().catch(e => console.error(e));      // large file: arrives after the scenery
  }
  async function loadSky() {
    const [{ EXRLoader }, { fetchAsset }] = await Promise.all([import('three/addons/loaders/EXRLoader.js'), import('./loader.js')]);
    const url = URL.createObjectURL(new Blob([await fetchAsset(new URL(map.sky, document.baseURI).href, () => { })]));
    const texture = await new EXRLoader().loadAsync(url);
    URL.revokeObjectURL(url);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = scene.environment = texture;
    scene.children.filter(o => o.renderOrder === -1).forEach(o => o.visible = false);   // the painted sky
  }
  scene.fog.far = 950;                        // let the peaks show through the haze
  hide.forEach(o => o.visible = false);       // old shapes stay if anything above failed
}

export { addScenery };
