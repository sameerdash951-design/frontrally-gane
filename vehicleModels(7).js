import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { normalMap } from '../renderer.js';
import { createCluster } from '../ui.js';

/* vehicleModels.js: load a GLB/GLTF car the player picks, fit it to the physics, find its wheels. */

const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/');
const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
const WHEEL = /wheel|tyre|tire|(?<![a-z])rim(?![a-z])/i, NOT_WHEEL = /steer|arch|well|spare/i;

function disposeModel(root) {
  root.traverse(o => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

/* returns {body, wheels: [FL, FR, RL, RR] or null, report} in car space (origin = centre of mass) */
/* some files store several parts' points in one shared list: give every part only its own, so it is measured and placed correctly */
function ownPoints(root) {
  root.traverse(o => {
    const g = o.geometry;
    if (!o.isMesh || !g.index) return;
    const index = g.index.array, map = new Map(), next = new Uint32Array(index.length);
    for (let i = 0; i < index.length; i++) { let k = map.get(index[i]); if (k === undefined) map.set(index[i], k = map.size); next[i] = k; }
    if (map.size === g.attributes.position.count) return;
    const own = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const data = new Float32Array(map.size * a.itemSize), get = ['getX', 'getY', 'getZ', 'getW'];
      for (const [from, to] of map) for (let c = 0; c < a.itemSize; c++) data[to * a.itemSize + c] = a[get[c]](from);
      own.setAttribute(name, new THREE.BufferAttribute(data, a.itemSize));
    }
    own.setIndex(new THREE.BufferAttribute(next, 1));
    for (const s of g.groups) own.addGroup(s.start, s.count, s.materialIndex);
    o.geometry = own;
  });
}
/* GT3 RS rev counter: turn the model's own needle about its hub and remove the second needle painted on the face */
function liveTacho(holder) {
  const parts = [], faces = new Set();
  holder.traverse(o => {
    if (!o.isMesh) return;
    if (/needle_tacho/i.test(o.name + ' ' + o.parent?.name)) parts.push(o);
    if (/gauges_9000.*_0$/.test(o.material.name) && o.material.map) faces.add(o.material.map);
  });
  const hubs = parts.filter(o => /ID08/.test(o.material.name));
  if (!hubs.length) return null;
  faces.forEach(eraseNeedle);
  holder.updateMatrixWorld(true);
  const pivot = new THREE.Group();
  new THREE.Box3().setFromObject(hubs[0]).getCenter(pivot.position);
  holder.add(pivot);
  holder.updateMatrixWorld(true);
  parts.forEach(o => pivot.attach(o));
  return { pivot, axis: new THREE.Vector3(0, 0.13, -0.99).normalize().applyQuaternion(holder.children[0].quaternion) };
}
function eraseNeedle(texture) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d'); g.drawImage(texture.image, 0, 0, 1024, 1024);
  const image = g.getImageData(0, 0, 1024, 1024), d = image.data, len = Math.hypot(112, 54), ux = -112 / len, uy = -54 / len;
  for (let y = 250; y < 480; y++) for (let x = 390; x < 640; x++) {
    const dx = x - 552, dy = y - 397, along = dx * ux + dy * uy, across = Math.abs(dx * uy - dy * ux), i = (y * 1024 + x) * 4;
    if (across > 10) continue;
    const stroke = (along > 14 && along < 123) || (along < -14 && along > -48);
    const tip = along >= 123 && along < 150 && d[i] > 90 && d[i + 2] < d[i + 1] - 35;
    if (stroke || tip) d[i] = d[i + 1] = d[i + 2] = along > 96 ? 105 : 38;
  }
  g.putImageData(image, 0, 0);
  texture.image = canvas; texture.needsUpdate = true;
}
async function loadCar(buffer, spec, flip = false) {
  const bitmap = window.createImageBitmap;
  window.createImageBitmap = undefined;             // makes GLTFLoader decode textures with <img>
  let gltf;
  try { gltf = await loader.parseAsync(buffer, ''); } finally { window.createImageBitmap = bitmap; }
  const model = gltf.scene, holder = new THREE.Group();
  ownPoints(model);
  holder.add(model);
  const bounds = () => { holder.updateMatrixWorld(true); return new THREE.Box3().setFromObject(holder); };
  let size = bounds().getSize(new THREE.Vector3());
  if (size.x > size.z) model.rotation.y = Math.PI / 2;            // length should run along z
  if (flip) model.rotation.y += Math.PI;
  model.scale.multiplyScalar(spec.size[2] / bounds().getSize(new THREE.Vector3()).z);   // real length first: files use different units
  holder.updateMatrixWorld(true);
  if (spec.paint) model.traverse(o => { const m = o.material; if (o.isMesh && spec.paint.test(m.name) && !/carpaint/.test(m.name)) m.name = 'carpaint ' + m.name; });
  upgradePaint(model);

  const meshes = [];
  model.traverse(o => { if (o.isMesh) meshes.push(o); });
  const info = o => {
    const b = new THREE.Box3().setFromObject(o);
    const names = [o.name, o.parent?.name, ...[].concat(o.material).map(m => m.name)].join(' ');
    return { o, names, c: b.getCenter(new THREE.Vector3()), d: b.getSize(new THREE.Vector3()), b };
  };
  /* first find the four wheels by name, away from the centre line */
  const named = meshes.map(info).filter(p => WHEEL.test(p.names) && !NOT_WHEEL.test(p.names) && Math.abs(p.c.x) > 0.4 && p.d.z < 1.3 && p.d.x < 1);
  const lf = spec.wheelbase * (1 - spec.frontWeight), lr = spec.wheelbase * spec.frontWeight, mid = (lf - lr) / 2;
  const quad = (c, zm) => (c.z > zm ? 0 : 2) + (c.x > 0 ? 0 : 1);
  const zMid = named.reduce((a, p) => a + p.c.z / named.length, 0);
  const boxes = [new THREE.Box3(), new THREE.Box3(), new THREE.Box3(), new THREE.Box3()];
  named.forEach(p => boxes[quad(p.c, zMid)].union(p.b));

  if (boxes.some(b => b.isEmpty())) {                              // no separate wheels: fit by overall size
    size = bounds().getSize(new THREE.Vector3());
    model.scale.setScalar(spec.size[2] / size.z);
    const box = bounds(), centre = box.getCenter(new THREE.Vector3());
    model.position.set(-centre.x, -box.min.y - spec.comHeight, -centre.z + mid);
    holder.updateMatrixWorld(true);
    return { body: holder, wheels: null, ...(spec.sw && !spec.namedWheel ? cutWheel(holder, spec) : cockpit(holder)), report: 'Model loaded. Its wheels are not separate named parts, so they will not spin or steer.' };
  }

  const picked = new Map();                                        // cars with known part names
  if (spec.wheelPick) {
    boxes.forEach(b => b.makeEmpty());
    const middle = bounds().getCenter(new THREE.Vector3());
    for (const p of meshes.map(info)) {
      let chain = '';
      for (let n = p.o; n && n !== holder; n = n.parent) chain += n.name + ' / ';
      const i = spec.wheelPick(chain, [].concat(p.o.material)[0].name, p.c.clone().sub(middle));
      if (i !== null) { picked.set(p.o, i); boxes[i].union(p.b); }
    }
  }

  /* scale by wheelbase and line the model's wheel centres up with the physics wheels */
  const centres = boxes.map(b => b.getCenter(new THREE.Vector3()));
  const base = (centres[0].z + centres[1].z - centres[2].z - centres[3].z) / 2;
  const scale = spec.wheelbase / base;
  model.scale.multiplyScalar(scale);
  const avg = centres.reduce((a, c) => a.addScaledVector(c, scale / 4), new THREE.Vector3());
  model.position.set(-avg.x, spec.radius[0] - spec.comHeight - avg.y, mid - avg.z);
  holder.updateMatrixWorld(true);
  const moved = centres.map(c => c.multiplyScalar(scale).add(model.position));

  /* everything sitting on a wheel axle belongs to that wheel: tyre, rim, disc, calliper */
  const groups = [[], [], [], []];
  for (const p of picked.size ? [] : meshes.map(info)) {
    if (Math.abs(p.c.x) < 0.55 || p.d.x > 0.5 || p.d.y > 0.9 || p.d.z > 0.9) continue;
    const i = quad(p.c, mid), c = moved[i];
    const off = Math.hypot(p.c.y - c.y, p.c.z - c.z);
    if (off > 0.27 || Math.abs(p.c.x - c.x) > 0.25) continue;
    groups[i].push({ mesh: p.o, spins: off < 0.04 && !/calip/i.test(p.names) });
  }
  const wheels = picked.size ? bakeWheels(holder, picked, moved, spec) : groups.map((group, i) => {
    const pivot = new THREE.Group(), spinner = new THREE.Group();
    pivot.position.copy(moved[i]);
    pivot.add(spinner);
    holder.add(pivot);
    holder.updateMatrixWorld(true);
    group.forEach(g => (g.spins ? spinner : pivot).attach(g.mesh));   // keeps world transform
    holder.remove(pivot);
    return { pivot, spinner };
  });
  if (picked.size) wheels.forEach((w, i) => w.pivot.userData.home = [moved[i].x, moved[i].z]);   // stay in the model's own arches
  return { body: holder, wheels, lights: tailLights(holder), ...(spec.sw && !spec.namedWheel ? cutWheel(holder, spec) : cockpit(holder)), report: 'Model loaded with four working wheels.' };
}

/* live instrument cluster: speedometer and rev counter drawn on a canvas, mounted in the car's dash */
/* driver's eye point and a turning steering wheel, when the model names its steering parts */
function cockpit(holder) {
  holder.updateMatrixWorld(true);
  const parts = [], box = new THREE.Box3();
  holder.traverse(o => {
    if (!o.isMesh) return;
    for (let n = o; n && n !== holder; n = n.parent) if (/steer(ing)?_?(wheel|\d)|^INT_Steer/i.test(n.name)) { parts.push(o); box.expandByObject(o); break; }
  });
  const size = new THREE.Box3().setFromObject(holder), s = size.getSize(new THREE.Vector3());
  const seat = [0.14 * s.x, size.min.y + 0.75 * s.y, (size.min.z + size.max.z) / 2 - 0.02 * s.z];   // driver's head, tested against the real cabins
  if (!parts.length) return { eye: seat, steering: null };
  const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
  if (d.x > 0.6 || d.y > 0.6 || d.z > 0.6) return { eye: seat, steering: null };
  const steering = new THREE.Group();
  steering.position.copy(c); holder.add(steering); holder.updateMatrixWorld(true);
  parts.forEach(m => steering.attach(m));
  return { eye: [c.x, c.y + 0.29, c.z - 0.46], steering, tacho: liveTacho(holder) };
}

/* the direction a wheel is thinnest in: its axle (power iteration on trace*I - covariance) */
function axleOf(points) {
  const n = points.length / 3, m = [0, 0, 0];
  for (let i = 0; i < points.length; i++) m[i % 3] += points[i] / n;
  let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] - m[0], y = points[i + 1] - m[1], z = points[i + 2] - m[2];
    xx += x * x; yy += y * y; zz += z * z; xy += x * y; xz += x * z; yz += y * z;
  }
  let v = [1, 0, 0];
  for (let k = 0; k < 60; k++) {
    const w = [(yy + zz) * v[0] - xy * v[1] - xz * v[2], -xy * v[0] + (xx + zz) * v[1] - yz * v[2], -xz * v[0] - yz * v[1] + (xx + yy) * v[2]];
    const len = Math.hypot(...w) || 1; v = w.map(c => c / len);
  }
  return v;
}

/* tyre and rim often share one material: give the inner triangles their own, so rims can be recoloured alone */
const rims = new WeakMap();
function splitRim(geo, material, radius) {
  if (!geo.index || /brake|calip/i.test(material.name)) return material;
  const at = geo.attributes.position, index = geo.index.array, tyre = [], rim = [];
  for (let t = 0; t < index.length; t += 3) {
    let r = 0;
    for (let k = 0; k < 3; k++) r += Math.hypot(at.getY(index[t + k]), at.getZ(index[t + k])) / 3;
    (r < radius ? rim : tyre).push(index[t], index[t + 1], index[t + 2]);
  }
  if (!rim.length) return material;
  geo.setIndex(tyre.concat(rim));
  geo.clearGroups(); geo.addGroup(0, tyre.length, 0); geo.addGroup(tyre.length, rim.length, 1);
  if (!rims.has(material)) { const m = material.clone(); m.name = 'rim ' + material.name; rims.set(material, m); }
  return [material, rims.get(material)];
}

/* copy each wheel's vertices into its own straight, centred frame, so no tilt or scaling in the file can make it wobble */
function bakeWheels(holder, picked, centres, spec) {
  holder.updateMatrixWorld(true);
  return centres.map((centre, i) => {
    const parts = [...picked].filter(([, k]) => k === i).map(([mesh]) => {
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      if (mesh.matrixWorld.determinant() < 0 && geo.index) {          // mirrored part: keep faces pointing outwards
        const a = geo.index.array;
        for (let t = 0; t < a.length; t += 3) { const s = a[t]; a[t] = a[t + 2]; a[t + 2] = s; }
      }
      return { mesh, geo };
    });
    const box = new THREE.Box3(), points = [], p = new THREE.Vector3();
    for (const { geo } of parts) {
      const at = geo.attributes.position;
      for (let v = 0; v < at.count; v++) { p.fromBufferAttribute(at, v); box.expandByPoint(p); points.push(p.x, p.y, p.z); }
    }
    const mid = box.getCenter(new THREE.Vector3()), axle = new THREE.Vector3(...axleOf(points));
    if (axle.x < 0) axle.negate();
    const straight = new THREE.Quaternion();
    if (axle.x > 0.85) straight.setFromUnitVectors(axle, new THREE.Vector3(1, 0, 0));
    const pivot = new THREE.Group(), spinner = new THREE.Group();
    pivot.position.copy(centre); pivot.add(spinner);
    for (const { mesh, geo } of parts) {
      geo.translate(-mid.x, -mid.y, -mid.z).applyQuaternion(straight);
      const copy = new THREE.Mesh(geo, splitRim(geo, mesh.material, spec.radius[i < 2 ? 0 : 1] * spec.rimSize));
      copy.name = mesh.name; copy.castShadow = mesh.castShadow;
      spinner.add(copy);
      mesh.parent.remove(mesh); mesh.geometry.dispose();
    }
    return { pivot, spinner };
  });
}

/* models with one merged interior: cut the steering wheel's triangles into their own part so it can turn,
   put live dials behind it and seat the driver the same distance back in every car */
function cutWheel(holder, spec) {
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder), L = box.max.z - box.min.z, [fx, fy, fz, fr] = spec.sw;
  const c = new THREE.Vector3((box.min.x + box.max.x) / 2 + fx * L, box.max.y + fy * L, (box.min.z + box.max.z) / 2 + fz * L), R = fr * L;
  const pivot = new THREE.Group(); pivot.position.copy(c);
  const meshes = [], p = new THREE.Vector3(), mats = new Map(), ball = new THREE.Sphere(c, R * 1.2);
  holder.traverse(o => { if (o.isMesh && o.geometry.index && !Array.isArray(o.material)) meshes.push(o); });
  for (const mesh of spec.fixedWheel ? [] : meshes) {
    if (!new THREE.Box3().setFromObject(mesh).intersectsSphere(ball)) continue;
    const at = mesh.geometry.attributes.position, index = mesh.geometry.index.array, inside = new Uint8Array(at.count);
    for (let v = 0; v < at.count; v++) {
      p.fromBufferAttribute(at, v).applyMatrix4(mesh.matrixWorld).sub(c);
      inside[v] = Math.hypot(p.x, p.y) < R * 1.08 && Math.abs(p.z - 0.33 * p.y) < 0.075 ? 1 : 0;
    }
    /* turn whole connected pieces only (rim, spokes, hub), so dial faces and dashboard behind the wheel stay still */
    const root = new Int32Array(at.count).map((_, v) => v), seen = new Map();
    const find = v => { while (root[v] !== v) v = root[v] = root[root[v]]; return v; };
    const join = (a, b) => { root[find(a)] = find(b); };
    for (let v = 0; v < at.count; v++) {
      const k = `${Math.round(at.getX(v) * 1e4)},${Math.round(at.getY(v) * 1e4)},${Math.round(at.getZ(v) * 1e4)}`;
      seen.has(k) ? join(v, seen.get(k)) : seen.set(k, v);
    }
    for (let t = 0; t < index.length; t += 3) { join(index[t], index[t + 1]); join(index[t], index[t + 2]); }
    const pieces = new Map();
    for (let v = 0; v < at.count; v++) {
      const id = find(v), q = pieces.get(id) || { n: 0, inside: 0, reach: 0, x: 0, y: 0, z: 0 };
      p.fromBufferAttribute(at, v).applyMatrix4(mesh.matrixWorld).sub(c);
      q.n++; q.inside += inside[v]; q.reach = Math.max(q.reach, Math.hypot(p.x, p.y)); q.x += p.x; q.y += p.y; q.z += p.z;
      pieces.set(id, q);
    }
    const turns = q => q.inside / q.n > 0.8 && (q.reach > 0.75 * R || (!spec.fixedHub && Math.hypot(q.x, q.y) / q.n < 0.45 * R && Math.abs(q.z - 0.33 * q.y) / q.n < 0.035));
    const keep = [], turn = [];
    for (let t = 0; t < index.length; t += 3) (turns(pieces.get(find(index[t]))) ? turn : keep).push(index[t], index[t + 1], index[t + 2]);
    if (!turn.length) continue;
    const geo = mesh.geometry.clone(); geo.setIndex(turn); geo.applyMatrix4(mesh.matrixWorld).translate(-c.x, -c.y, -c.z);
    mesh.geometry.setIndex(keep);
    const part = new THREE.Mesh(geo, mesh.material); part.frustumCulled = false;
    pivot.add(part);
  }
  holder.add(pivot);
  return { eye: [c.x, c.y + 0.29, c.z - 0.55], steering: pivot };
}

/* tail lamps that brighten under braking */
function tailLights(holder) {
  const made = new Map();
  holder.traverse(o => {
    if (!o.isMesh || !/RED_GLASS|brake_?light|tail_?light/i.test(`${o.name} ${o.parent?.name} ${o.material.name}`) || !o.material.emissive) return;
    if (!made.has(o.material)) { const m = o.material.clone(); m.emissive.set(0xff1000); m.emissiveIntensity = 0.1; made.set(o.material, m); }
    o.material = made.get(o.material);
  });
  return [...made.values()];
}

/* glossy metallic paint with a clear coat */
function upgradePaint(model) {
  const made = new Map();
  model.traverse(o => {
    if (!o.isMesh || !/carpaint/i.test(o.material.name)) return;
    if (!made.has(o.material)) {
      const m = o.material;
      made.set(m, new THREE.MeshPhysicalMaterial({ name: m.name, color: m.color, map: m.map, normalMap: m.normalMap,
        metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, side: m.side }));
    }
    o.material = made.get(o.material);
  });
}


export { draco, loader, WHEEL, NOT_WHEEL, disposeModel, loadCar, cockpit, upgradePaint };
