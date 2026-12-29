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
async function loadCar(buffer, spec, flip = false) {
  const bitmap = window.createImageBitmap;
  window.createImageBitmap = undefined;             // makes GLTFLoader decode textures with <img>
  let gltf;
  try { gltf = await loader.parseAsync(buffer, ''); } finally { window.createImageBitmap = bitmap; }
  const model = gltf.scene, holder = new THREE.Group();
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
    return { body: holder, wheels: null, ...cockpit(holder), report: 'Model loaded. Its wheels are not separate named parts, so they will not spin or steer.' };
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
  picked.forEach((i, mesh) => groups[i].push({ mesh, spins: true }));
  for (const p of picked.size ? [] : meshes.map(info)) {
    if (Math.abs(p.c.x) < 0.55 || p.d.x > 0.5 || p.d.y > 0.9 || p.d.z > 0.9) continue;
    const i = quad(p.c, mid), c = moved[i];
    const off = Math.hypot(p.c.y - c.y, p.c.z - c.z);
    if (off > 0.27 || Math.abs(p.c.x - c.x) > 0.25) continue;
    groups[i].push({ mesh: p.o, spins: off < 0.04 && !/calip/i.test(p.names) });
  }
  const wheels = groups.map((group, i) => {
    const pivot = new THREE.Group(), spinner = new THREE.Group();
    pivot.position.copy(moved[i]);
    pivot.add(spinner);
    holder.add(pivot);
    holder.updateMatrixWorld(true);
    group.forEach(g => (g.spins ? spinner : pivot).attach(g.mesh));   // keeps world transform
    holder.remove(pivot);
    return { pivot, spinner };
  });
  return { body: holder, wheels, lights: tailLights(holder), ...cockpit(holder), report: 'Model loaded with four working wheels.' };
}

/* live instrument cluster: speedometer and rev counter drawn on a canvas, mounted in the car's dash */
/* driver's eye point and a turning steering wheel, when the model names its steering parts */
function cockpit(holder) {
  holder.updateMatrixWorld(true);
  const parts = [], box = new THREE.Box3();
  holder.traverse(o => {
    if (!o.isMesh) return;
    for (let n = o; n && n !== holder; n = n.parent) if (/steer(ing)?_?(wheel|\d)/i.test(n.name)) { parts.push(o); box.expandByObject(o); break; }
  });
  if (!parts.length) return { eye: null, steering: null };
  const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3());
  if (d.x > 0.6 || d.y > 0.6 || d.z > 0.6) return { eye: null, steering: null };
  const steering = new THREE.Group();
  steering.position.copy(c); holder.add(steering); holder.updateMatrixWorld(true);
  parts.forEach(m => steering.attach(m));
  holder.traverse(o => { if (/needle_tacho/i.test(o.name)) o.visible = false; });   // replaced by the live cluster
  const cluster = createCluster();
  cluster.mesh.position.set(c.x, c.y + 0.046, c.z + 0.14);
  holder.add(cluster.mesh);
  return { eye: [c.x, c.y + 0.29, c.z - 0.46], steering, cluster };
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
