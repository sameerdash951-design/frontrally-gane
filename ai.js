import * as THREE from 'three';
import { createVehicle, stepVehicle } from '../car/vehicle.js';
import { createDamage, impact } from '../car/damage.js';
import { dent } from '../car/dents.js';

/* A rival driver only presses the controls; the car itself runs the same stepVehicle() as the player's. */
const LEVELS = { Easy: 0.6, Medium: 0.78, Hard: 0.92, Traffic: 0.35 };
function createRivalDriver(track, i) {
  const r = { i, run: 0, lane: i % 2 ? 3 : -3, at: 0, v: 0, mistake: 0, finish: 0, stuck: 0 };
  r.drive = (dt, car, p, q, others, level) => {
    const n = track.count, a = track.samples[r.at], g = LEVELS[level] * (1 - i * 0.03) * (r.mistake > 0 ? 1.25 : 1);
    const v = Math.max(0, car.speed); r.v = v;
    let want = level === 'Traffic' ? 19 + i * 2 : 90;          // traffic cruises at about 70-85 km/h
    for (let k = 0; k < 40; k++) {
      const s = track.samples[(r.at + k) % n], c = Math.abs(s.curve), grip = g * (s.snow ? 0.5 : 1);
      if (c > 0.002) want = Math.min(want, Math.sqrt(grip * 9.81 / c + 2 * grip * 7 * Math.max(0, k - 2) * track.spacing));
    }
    let aim = level === 'Traffic' ? -3 : a.curve ? Math.sign(a.curve) * 1.8 : (i - 1) * 2;
    for (const o of others) {
      const gap = (((o.run - r.run) % track.total) + track.total * 1.5) % track.total - track.total / 2;
      if (o !== r && gap < -3 && gap > -12) aim = o.lane * 0.6;            // defend against a car behind
      if (o === r || gap <= 0 || gap > 18 || Math.abs(o.lane - r.lane) > 2.6) continue;
      aim = o.lane > 0 ? o.lane - 3.4 : o.lane + 3.4;
      if (gap < 7) want = Math.min(want, o.v + 1);
    }
    r.mistake -= dt;
    if (r.mistake < -8 && Math.random() < dt * 0.05) r.mistake = 1.2;
    r.lane += Math.max(-3 * dt, Math.min(3 * dt, aim - r.lane));
    const t = track.samples[(r.at + Math.round((7 + v * 0.45) / track.spacing)) % n];
    const dx = t.x + t.lx * r.lane - p.x, dz = t.z + t.lz * r.lane - p.z;
    const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const delta = Math.atan(2 * car.spec.wheelbase * lx / (lx * lx + lz * lz));
    const lock = car.spec.steerLock / (1 + Math.pow(v / 27, 1.5));
    return {
      steer: Math.max(-1, Math.min(1, -delta / lock)),
      throttle: Math.max(0, Math.min(1, (want - v) * 0.4)),
      brake: v > want + 1.5 ? Math.min(1, (v - want) * 0.18) : 0, handbrake: false
    };
  };
  r.track = (p) => {
    const at = track.nearest(p.x, p.z).index, a = track.samples[at], n = track.count;
    let d = at - r.at; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    r.at = at; r.run += d * track.spacing;
    return (p.x - a.x) * a.lx + (p.z - a.z) * a.lz;
  };
  return r;
}
/* rival copy of a model: the original geometry and materials, merged per material to save draw calls */
const thinner = await import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.21.0/meshopt_simplifier.module.js')
  .then(async m => { await m.MeshoptSimplifier.ready; return m.MeshoptSimplifier; }).catch(() => null);
/* full detail close up, a quarter of the triangles further away */
function detailLevels(root, skip) {
  const near = rivalParts(root, skip);
  if (!thinner) return near;
  if (near.children.reduce((n, m) => n + m.geometry.index.count, 0) > 750000) for (const m of near.children) {   // very heavy models: thin close up too
    const index = new Uint32Array(m.geometry.index.array);
    if (index.length > 600) m.geometry.setIndex(new THREE.BufferAttribute(thinner.simplify(index, m.geometry.attributes.position.array, 3, Math.floor(index.length / 6) * 3, 0.01)[0], 1));
  }
  const far = new THREE.Group();
  for (const m of near.children) {
    const geo = m.geometry.clone(), index = new Uint32Array(geo.index.array), pos = geo.attributes.position.array;
    if (index.length > 600) geo.setIndex(new THREE.BufferAttribute(thinner.simplify(index, pos, 3, Math.floor(index.length / 12) * 3, 0.02)[0], 1));
    const copy = new THREE.Mesh(geo, m.material); copy.castShadow = m.castShadow; copy.receiveShadow = true; far.add(copy);
  }
  const lod = new THREE.LOD(); lod.addLevel(near, 0); lod.addLevel(far, 18);
  return lod;
}
function rivalParts(root, skip) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  const visit = o => {
    if (o === skip || !o.visible) return;
    if (o.isMesh) {
      const whole = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
      const slices = Array.isArray(o.material) ? o.geometry.groups.map(s => [o.material[s.materialIndex], s.start, s.count]) : [[o.material, 0, whole]];
      for (const [material, first, size] of slices) {
      const g = groups.get(material) || { pos: [], nor: [], uv: [], idx: [] }; groups.set(material, g);
      const A = o.geometry.attributes, P = o.userData.original || A.position, N = o.userData.originalNormal || A.normal, U = A.uv, I = o.geometry.index;
      const base = g.pos.length / 3;
      m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m4); g.pos.push(v.x, v.y, v.z);
        if (N) v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); else v.set(0, 1, 0);
        g.nor.push(v.x, v.y, v.z); g.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      }
      const flip = m4.determinant() < 0, at = t => base + (I ? I.getX(t) : t);
      for (let t = first; t < first + size; t += 3) g.idx.push(at(t), at(t + (flip ? 2 : 1)), at(t + (flip ? 1 : 2)));
      }
    }
    o.children.forEach(visit);
  };
  visit(root);
  const out = new THREE.Group();
  for (const [material, g] of groups) {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(g.pos);
    let index = new Uint32Array(g.idx);
    /* keep only the vertices the triangles use */
    const remap = new Map(), P = [], N = [], U = [];
    index = index.map(i => {
      let k = remap.get(i);
      if (k === undefined) { k = remap.size; remap.set(i, k); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); U.push(g.uv[i * 2], g.uv[i * 2 + 1]); }
      return k;
    });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geo, material); geo.computeBoundingSphere(); mesh.receiveShadow = true; mesh.castShadow = geo.boundingSphere.radius > 0.3; out.add(mesh);
  }
  return out;
}
function repaint(group, colour) {
  group.traverse(m => {
    if (!m.isMesh || !/carpaint/i.test(m.material.name)) return;
    m.material = m.material.clone(); m.material.map = null; m.material.color.set(colour); m.userData.ownPaint = true;
  });
  return group;
}
function release(root) {                         // free only what belongs to one rival
  root.traverse(o => { if (o.userData.original) o.geometry.dispose(); if (o.userData.ownPaint) o.material.dispose(); });
}

/* rivals: real dynamic cars with the player's spec, suspension, tyres, gearbox and damage */
function createRivals(physics, scene, track, spec) {
  const paint = [0x1459d9, 0xf2c200, 0x15151a];
  let cars = [];
  const templates = new Map();                   // one copy of each car model, shared by its rivals
  const clear = () => { cars.forEach(c => { c.meshes.forEach(m => { scene.remove(m); release(m); }); physics.world.removeRigidBody(c.body); }); cars = []; };
  const put = (c, x, z, yaw) => { c.reset({ x, z, yaw }); c.car.gear = 1; c.car.wheels.forEach(w => w.omega = 0); };
  const offset = new THREE.Vector3(), spinQ = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  return {
    get cars() { return cars; }, clear,
    grid(visual, others = []) {
      clear();
      const roster = [...others, { visual, spec }];
      const template = v => {
        if (!templates.has(v.body)) templates.set(v.body, { body: detailLevels(v.body), wheels: v.wheels.map(w => {
          const pivot = new THREE.Group();
          pivot.add(rivalParts(w.spinner), rivalParts(w.pivot, w.spinner));   // turning parts, then callipers
          return pivot;
        }) });
        return templates.get(v.body);
      };
      cars = paint.map((colour, i) => {
        const entry = roster[i % roster.length], lite = template(entry.visual);
        const rig = physics.addCar(entry.spec), car = createVehicle(entry.spec); car.damage = createDamage();
        const body = repaint(lite.body.clone(), colour), wheels = lite.wheels.map(w => w.clone()), meshes = [body, ...wheels];
        meshes.forEach(m => scene.add(m));
        const c = { ...rig, car, meshes, wheels, colour, spec: entry.spec, name: entry.spec.title.split(' ').pop(), driver: createRivalDriver(track, i), hitWait: 0, before: null };
        const x = i % 2 ? 3 : -3, z = [9, -8, -16][i];
        put(c, x, z, 0); c.driver.at = track.nearest(x, z).index; c.driver.run = z;
        return c;
      });
    },
    /* free drive: the same cars, spread along the road ahead of the player in the right-hand lane */
    cruise(visual, others, from) {
      this.grid(visual, others);
      cars.forEach((c, i) => {
        const at = (from + 30 + i * 45) % track.count, a = track.samples[at];
        put(c, a.x - a.lx * 3, a.z - a.lz * 3, a.yaw);
        Object.assign(c.driver, { at, lane: -3, run: (30 + i * 45) * track.spacing });
      });
    },
    /* call before world.step() */
    drive(dt, player, level, time, goal, state) {
      const all = [player, ...cars.map(c => c.driver)];
      cars.forEach(c => {
        const p = c.body.translation(), q = c.body.rotation(), d = c.driver;
        const off = d.track(p);
        const input = state === 'countdown' ? { steer: 0, throttle: 0, brake: 1, handbrake: true } : d.drive(dt, c.car, p, q, all, level);
        d.stuck = state === 'racing' && (Math.abs(c.car.speed) < 1.5 || Math.abs(off) > 16) ? d.stuck + dt : 0;
        if (d.stuck > 3 || p.y < -5) { const a = track.samples[d.at]; put(c, a.x, a.z, a.yaw); d.stuck = 0; }
        if (!d.finish && d.run >= goal) d.finish = time;
        stepVehicle(c.car, c.body, input, c.ground, dt);
        const v = c.body.linvel(); c.before = [v.x, v.y, v.z];
      });
    },
    /* call after world.step(): collision damage, same rule as the player */
    settle(dt) {
      cars.forEach(c => {
        const v = c.body.linvel(), dv = new THREE.Vector3(v.x - c.before[0], v.y - c.before[1] + 9.81 * dt, v.z - c.before[2]);
        c.hitWait -= dt;
        if (dv.lengthSq() > 4.8 && c.hitWait <= 0) {
          c.hitWait = 0.6; dv.applyQuaternion(spinQ.copy(c.body.rotation()).invert());
          const hit = impact(c.car.damage, [dv.x, dv.y, dv.z]);
          if (hit) dent(c.meshes[0], hit, c.spec);
        }
      });
    },
    draw() {
      cars.forEach(c => {
        const root = c.meshes[0]; root.position.copy(c.body.translation()); root.quaternion.copy(c.body.rotation());
        c.wheels.forEach((w, i) => {
          const s = c.car.wheels[i];
          w.position.copy(offset.set(s.mount[0], s.mount[1] - s.length, s.mount[2]).applyQuaternion(root.quaternion).add(root.position));
          w.quaternion.copy(root.quaternion).multiply(spinQ.setFromAxisAngle(Y, s.steer));
          w.children[0].quaternion.setFromAxisAngle(X, s.spin);
        });
      });
    }
  };
}


export { LEVELS, createRivalDriver, rivalParts, repaint, release, createRivals };
